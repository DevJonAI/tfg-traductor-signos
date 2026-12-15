# Manual de despliegue en Azure

La aplicación está publicada en **https://tfg-signos-2612.azurewebsites.net**.
Se despliega como un **contenedor Docker** (el mismo `Dockerfile` del proyecto) en **Azure App Service**,
y la base de datos SQLite se guarda en el disco persistente `/home` que ofrece App Service.

## 1. Requisitos

- Suscripción de Azure (yo uso *Azure for Students*: 100 $ de crédito, sin tarjeta).
- [Azure CLI](https://learn.microsoft.com/cli/azure/install-azure-cli) instalada y sesión iniciada con `az login`.
- Docker Desktop arrancado: en mi suscripción `az acr build` no está permitido y la imagen se construye en local (también sirve para el plan B).
- PowerShell (Windows).

## 2. Recursos que se crean

| Recurso | Nombre | Para qué sirve |
|---|---|---|
| Grupo de recursos | `rg-tfg-signos` (Alemania) | "Carpeta" que agrupa todo lo demás |
| Container Registry (Basic) | `acrtfgsignos2612` (Alemania) | Guarda la imagen Docker de la app |
| App Service Plan Linux B1 | `plan-tfg-signos` (Italia) | La máquina donde corre (1 vCPU, 1,75 GB RAM) |
| Web App (contenedor) | `tfg-signos-2612` (Italia) | La aplicación en sí, con su URL `*.azurewebsites.net` |
| Presupuesto | `presupuesto-tfg-signos` | Avisa por email si el gasto del mes pasa del 80 % de 25 $ |

**Regiones.** La suscripción de estudiante de la UAX tiene una política ("Allowed resource deployment regions")
que solo deja desplegar en `polandcentral`, `belgiumcentral`, `germanywestcentral`, `switzerlandnorth` e
`italynorth`: ni España, ni West/North Europe, ni Francia. Lo comprobé con:

```powershell
az policy assignment list --query "[].{n:displayName,p:parameters}" -o json
```

El grupo y el registro están en `germanywestcentral` (Frankfurt), pero al crear el plan B1 allí Azure devolvió
*"Current Limit (B1 App Service instances): 0"*: la suscripción no tiene cuota de B1 en esa región. En
`italynorth` (Milán) sí la tiene, así que el plan y la web app están en Italia, que además es la región
permitida más cercana a España. Que el registro y la app estén en regiones distintas no es problema: la
app solo descarga la imagen al arrancar.

**ACR Tasks.** `az acr build` devuelve `TasksOperationsNotAllowed` en esta suscripción, así que la imagen se
construye en mi PC con Docker y se sube con `docker push` (el script lo hace solo si falla lo primero).

## 3. Despliegue paso a paso

Todo está en el script `scripts/desplegar_azure.ps1`. Desde la raíz del proyecto:

```powershell
az login
.\scripts\desplegar_azure.ps1 -EmailAviso "mi_correo@ejemplo.com"
```

Lo que hace, en orden:

1. Registra los proveedores `Microsoft.Web` y `Microsoft.ContainerRegistry` (solo la primera vez).
2. Crea el grupo de recursos y el Container Registry Basic.
3. Construye la imagen con `az acr build` (la construye Azure, no mi PC). Si las ACR Tasks no estuvieran
   permitidas, la construye en local con `docker build` y la sube con `docker push`.
4. Crea el plan Linux B1 y la Web App apuntando a la imagen `acrtfgsignos2612.azurecr.io/tfg-signos:latest`.
   Las credenciales del registro se leen de Azure en ese momento: **no hay ninguna contraseña en el repo**.
5. Configura las variables de entorno:

   | Variable | Valor | Por qué |
   |---|---|---|
   | `WEBSITES_PORT` | `8000` | Puerto en el que escucha uvicorn dentro del contenedor |
   | `WEBSITES_ENABLE_APP_SERVICE_STORAGE` | `true` | Monta `/home` como almacenamiento persistente |
   | `RUTA_BD` | `/home/data/signos.db` | La BD va a `/home`, que no se borra al reiniciar ni al actualizar |
   | `WEBSITES_CONTAINER_START_TIME_LIMIT` | `600` | Margen de 10 min para arrancar (la imagen es grande) |

6. Activa **solo HTTPS** y **Always On** (para que el contenedor no se duerma).
7. Si se le pasa `-EmailAviso`, crea el presupuesto de 25 $/mes.

### Comprobar que funciona

```powershell
$URL = "https://tfg-signos-2612.azurewebsites.net"
Invoke-RestMethod "$URL/api/salud"
Invoke-RestMethod "$URL/api/clases"
```

Y abrir la URL en el navegador. Los logs del contenedor se ven con:

```powershell
az webapp log tail -g rg-tfg-signos -n tfg-signos-2612
```

### Pruebas hechas contra la URL pública (15/12/2026)

| Prueba | Resultado |
|---|---|
| `GET /api/salud` | 200 `{"estado":"ok","modelo_cargado":true}` |
| `GET /api/clases` | 200, las 26 letras A-Z |
| `/`, `/cuenta.html`, `/historial.html`, `/js/traducir.js` | 200 |
| `http://...` (sin S) | 301 → `https://...` (solo HTTPS funciona) |
| Registro + login + guardar traducción "HOLA" | 201 / 200 / 201 |
| `az webapp restart` y luego login + historial | El usuario y su traducción siguen ahí |
| `az webapp stop` + `start` (contenedor nuevo) y luego login + historial | Siguen ahí; el fichero está en `/home/data/signos.db` (visto con Kudu) |

**Tiempos de arranque:** primer despliegue ≈ 3,5 min (descarga la imagen); arranque en frío tras `stop/start` ≈ 1,7 min.

### Rendimiento de `/api/detectar` en el servidor

Imagen JPEG de 640×576 (96 KB), 10 peticiones seguidas desde mi casa (Madrid) tras una de calentamiento:

| Medida | Media | Mínimo | Máximo |
|---|---|---|---|
| Inferencia en el servidor (`tiempo_ms` que devuelve la API) | 734 ms | 456 ms | 1.915 ms |
| Tiempo total de la petición (red + subida + inferencia) | 1,65 s | 0,95 s | 2,34 s |
| `GET /api/salud` (solo red, para comparar) | 0,14 s | 0,11 s | 0,18 s |

**Medida real desde el móvil** (la propia app la muestra debajo de la cámara, captura `docs/capturas/movil_texto.png`):
**Modelo 527,3 ms · Total (ida y vuelta) 659 ms** en un frame. El total es bastante menor que el de `curl`
porque el navegador reutiliza la conexión HTTPS, mientras que cada `curl` abre una nueva (TLS desde cero).
Con ~659 ms por frame salen ~1,5 frames por segundo y una letra (6 frames) tarda unos 4 s.

El plan B1 tiene 1 núcleo y sin GPU, así que YOLOv8 tarda ~0,5-0,9 s por imagen. Como el frontend no manda
un frame nuevo hasta que llega la respuesta del anterior, con la webcam en Azure salen **~1,5 frames por segundo** (medido en el móvil)
(en vez de los ~3 de `INTERVALO_MS = 300`), y aceptar una letra (`FRAMES_PARA_ACEPTAR = 6`) tarda unos 4 s.
Es el precio de la opción barata: un plan con más CPU lo mejoraría, pero costaría bastante más y para
el TFG no compensa. Si en la defensa quiero que vaya fluido, puedo usar el plan B (Docker en mi PC, ver abajo).

## 4. Cómo actualizar la app (nueva versión del código)

```powershell
.\scripts\desplegar_azure.ps1 -SoloActualizar
```

Vuelve a construir la imagen con la misma etiqueta `latest`, la sube al registro y reinicia la web app para
que descargue la nueva (si solo cambia el código, Docker reutiliza las capas pesadas y tarda unos segundos;
luego el contenedor tarda 1-2 min en arrancar). Los usuarios y traducciones **no se pierden**, porque la BD está en `/home/data`,
fuera de la imagen.

## 5. Coste estimado

| Recurso | Precio | Al mes |
|---|---|---|
| App Service Plan B1 Linux | 0,018 $/hora | ≈ 13,1 $ |
| Container Registry Basic (incluye 10 GB; la imagen ocupa 0,6 GB) | 0,1666 $/día | ≈ 5,1 $ |
| Almacenamiento `/home` (10 GB incluidos en B1) y tráfico entre regiones al descargar la imagen | incluido / céntimos | ≈ 0 $ |
| **Total** | | **≈ 18 $/mes** |

Con los 100 $ de crédito de estudiante da para unos **5 meses**. El presupuesto avisa al pasar de 20 $ (80 % de 25 $).

Para no gastar cuando no haga falta (por ejemplo, después de la defensa):

```powershell
az webapp stop -g rg-tfg-signos -n tfg-signos-2612        # para la app (el plan B1 se sigue cobrando)
az group delete -n rg-tfg-signos                           # borra todo y deja de cobrar
```

## 6. Plan de contingencia (si Azure falla el día de la defensa)

**Plan B – Docker en local:**

```powershell
docker build -t tfg-signos .
docker run -p 8000:8000 -v ${PWD}/datos:/home/data -e RUTA_BD=/home/data/signos.db tfg-signos
```

Y abrir http://localhost:8000. La webcam funciona en `localhost` aunque no sea HTTPS.

**Plan C – Enseñarla desde fuera con cloudflared** (por si el tribunal quiere entrar desde su móvil):

```powershell
winget install Cloudflare.cloudflared
cloudflared tunnel --url http://localhost:8000
```

Saca una URL `https://xxxx.trycloudflare.com` temporal con HTTPS (necesario para la webcam en el móvil),
sin cuenta ni configuración.

**Plan D – Sin Docker:** `uvicorn backend.main:app` con el entorno virtual, como en desarrollo.
