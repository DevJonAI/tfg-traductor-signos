# desplegar_azure.ps1
# Script para desplegar la app en Azure App Service (contenedor Docker) desde PowerShell.
# Antes hay que haber hecho "az login". Se lanza desde la raíz del proyecto:
#   .\scripts\desplegar_azure.ps1                       -> despliegue completo (crea todo)
#   .\scripts\desplegar_azure.ps1 -SoloActualizar       -> solo sube la imagen nueva y reinicia
#   .\scripts\desplegar_azure.ps1 -EmailAviso tu@correo -> además crea el presupuesto con aviso
# Aquí NO hay ninguna contraseña: las credenciales del registro se las pide az a Azure al vuelo.

param(
    [switch]$SoloActualizar,
    [string]$EmailAviso = ""
)

# ---------- Nombres de los recursos (el ACR y la web app tienen que ser únicos en todo Azure) ----------
$GRUPO    = "rg-tfg-signos"
# Mi suscripción de estudiante solo deja estas regiones: polandcentral, belgiumcentral,
# germanywestcentral, switzerlandnorth e italynorth.
# El registro lo creé en Alemania, pero allí la suscripción tiene 0 de cuota para planes B1,
# así que el plan y la web app van en Italia (que además es la más cercana a España).
$REGION     = "germanywestcentral"   # grupo de recursos y registro (ACR)
$REGION_APP = "italynorth"           # plan B1 y web app
$ACR      = "acrtfgsignos2612"
$PLAN     = "plan-tfg-signos"
$WEBAPP   = "tfg-signos-2612"
$IMAGEN   = "tfg-signos:latest"

# Si un comando de az falla, paro el script en vez de seguir a ciegas
function Comprobar($mensaje) {
    if ($LASTEXITCODE -ne 0) { Write-Host "ERROR: $mensaje" -ForegroundColor Red; exit 1 }
}

$SERVIDOR_ACR = "$ACR.azurecr.io"

if (-not $SoloActualizar) {
    # 1) Proveedores (solo hace falta la primera vez en la suscripción)
    az provider register -n Microsoft.Web --wait
    az provider register -n Microsoft.ContainerRegistry --wait

    # 2) Grupo de recursos: una "carpeta" donde meto todo para poder verlo y borrarlo junto
    az group create -n $GRUPO -l $REGION -o none; Comprobar "crear el grupo"

    # 3) Registro de contenedores (ACR) Basic. Activo el usuario admin para que la web app
    #    pueda descargar la imagen (es lo más sencillo de configurar)
    az acr create -g $GRUPO -n $ACR --sku Basic --admin-enabled true -l $REGION -o none; Comprobar "crear el ACR"
}

# 4) Construyo la imagen y la subo al ACR.
#    Primero pruebo "az acr build" (la construye Azure). Si mi suscripción no deja usar
#    ACR Tasks, la construyo en mi PC con Docker y hago push.
az acr build -r $ACR -t $IMAGEN . --no-logs -o none
if ($LASTEXITCODE -ne 0) {
    Write-Host "az acr build no está permitido, construyo en local con Docker..." -ForegroundColor Yellow
    az acr login -n $ACR; Comprobar "login en el ACR"
    docker build -t "$SERVIDOR_ACR/$IMAGEN" .; Comprobar "docker build"
    docker push "$SERVIDOR_ACR/$IMAGEN"; Comprobar "docker push"
}

if (-not $SoloActualizar) {
    # 5) Plan de App Service: la "máquina" Linux B1 (1 núcleo, 1,75 GB de RAM)
    az appservice plan create -g $GRUPO -n $PLAN --is-linux --sku B1 -l $REGION_APP -o none; Comprobar "crear el plan"

    # 6) Web app que ejecuta mi contenedor. Ojo: aquí pongo solo "tfg-signos:latest" porque az ya le
    #    añade delante el servidor del registro (si lo pongo yo, sale repetido).
    #    Las credenciales del ACR se las paso sin escribirlas aquí:
    #    las leo de Azure en el momento y van directas a la configuración de la web app.
    $usuarioAcr  = az acr credential show -n $ACR --query username -o tsv
    $passwordAcr = az acr credential show -n $ACR --query "passwords[0].value" -o tsv
    az webapp create -g $GRUPO -p $PLAN -n $WEBAPP `
        --container-image-name $IMAGEN `
        --container-registry-url "https://$SERVIDOR_ACR" `
        --container-registry-user $usuarioAcr `
        --container-registry-password $passwordAcr -o none
    Comprobar "crear la web app"

    # 7) Variables de entorno de la app:
    #    - WEBSITES_PORT: el puerto en el que escucha uvicorn dentro del contenedor
    #    - WEBSITES_ENABLE_APP_SERVICE_STORAGE: monta /home como disco persistente
    #    - RUTA_BD: guardo la BD en /home/data para que no se pierda al reiniciar
    #    - START_TIME_LIMIT: le doy 10 minutos para arrancar (la imagen pesa y carga el modelo)
    az webapp config appsettings set -g $GRUPO -n $WEBAPP -o none --settings `
        WEBSITES_PORT=8000 `
        WEBSITES_ENABLE_APP_SERVICE_STORAGE=true `
        RUTA_BD=/home/data/signos.db `
        WEBSITES_CONTAINER_START_TIME_LIMIT=600
    Comprobar "poner las variables"

    # 8) Solo HTTPS y Always On (para que no se "duerma" y el primer usuario no espere)
    az webapp update -g $GRUPO -n $WEBAPP --https-only true -o none; Comprobar "activar solo HTTPS"
    az webapp config set -g $GRUPO -n $WEBAPP --always-on true -o none; Comprobar "activar Always On"

    # 9) Presupuesto de 25 $/mes con aviso por email al 80 % (solo si me pasan el correo)
    if ($EmailAviso -ne "") {
        $SUSCRIPCION = az account show --query id -o tsv
        $inicio = (Get-Date -Day 1).ToString("yyyy-MM-01")
        $cuerpo = @{
            properties = @{
                category   = "Cost"
                amount     = 25
                timeGrain  = "Monthly"
                timePeriod = @{ startDate = $inicio; endDate = "2027-12-31" }
                notifications = @{
                    aviso80 = @{ enabled = $true; operator = "GreaterThan"; threshold = 80; contactEmails = @($EmailAviso) }
                }
            }
        } | ConvertTo-Json -Depth 6 -Compress
        $archivo = (New-TemporaryFile).FullName
        # lo escribo sin BOM (Set-Content en PowerShell 5.1 lo mete y az rest no lo entiende)
        [IO.File]::WriteAllText($archivo, $cuerpo)
        az rest --method put `
            --uri "https://management.azure.com/subscriptions/$SUSCRIPCION/providers/Microsoft.Consumption/budgets/presupuesto-tfg-signos?api-version=2023-05-01" `
            --body "@$archivo" -o none
        Remove-Item $archivo
    }
} else {
    # Solo actualizo: reinicio para que descargue la imagen nueva
    az webapp restart -g $GRUPO -n $WEBAPP; Comprobar "reiniciar"
}

Write-Host "Listo: https://$WEBAPP.azurewebsites.net" -ForegroundColor Green
