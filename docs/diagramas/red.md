# Diagrama de red y despliegue

Dónde está físicamente cada pieza y por dónde viajan los datos. Los detalles del despliegue están en
`docs/despliegue_azure.md`.

```mermaid
flowchart LR
    subgraph CLI["Usuarios"]
        direction TB
        MOVIL["📱 Móvil / tablet<br/>navegador + cámara"]
        PC["💻 PC<br/>navegador + webcam"]
    end

    INTERNET(("Internet<br/>HTTPS :443"))
    MOVIL --> INTERNET
    PC --> INTERNET

    subgraph AZ["Microsoft Azure · suscripción Azure for Students · grupo rg-tfg-signos"]
        direction LR
        subgraph IT["Región italynorth (Milán)"]
            direction TB
            FE["Front-end de App Service<br/>certificado *.azurewebsites.net<br/>solo HTTPS (http → 301)"]
            subgraph PLAN["App Service Plan Linux B1 · plan-tfg-signos<br/>1 vCPU · 1,75 GB RAM · Always On"]
                direction TB
                subgraph WEB["Web App tfg-signos-2612"]
                    CONT["Contenedor Docker<br/>python:3.12-slim + torch CPU<br/>uvicorn backend.main:app :8000"]
                end
            end
            HOME[("/home (almacenamiento persistente)<br/>/home/data/signos.db")]
            FE -->|"HTTP → WEBSITES_PORT=8000"| CONT
            CONT -->|"RUTA_BD"| HOME
        end
        subgraph DE["Región germanywestcentral (Frankfurt)"]
            ACR[("Azure Container Registry Basic<br/>acrtfgsignos2612.azurecr.io<br/>imagen tfg-signos:latest")]
        end
        ACR -->|"pull de la imagen<br/>al arrancar/reiniciar"| CONT
        BUDGET["Presupuesto 25 $/mes<br/>aviso por email al 80 %"]
    end

    INTERNET -->|"https://tfg-signos-2612.azurewebsites.net"| FE

    subgraph DEV["Mi PC (desarrollo, Windows)"]
        direction TB
        CODIGO["Código del proyecto<br/>+ backend/modelo/best.pt"]
        DOCKER["Docker Desktop<br/>docker build"]
        SCRIPT["scripts/desplegar_azure.ps1<br/>az CLI"]
        CODIGO --> DOCKER
    end

    DOCKER -->|"docker push"| ACR
    SCRIPT -->|"az ... (crear/configurar/reiniciar)"| AZ

    GH[("GitHub<br/>DevJonAI/tfg-traductor-signos")]
    CODIGO -->|"git push"| GH

    subgraph GOO["Google (entrenamiento)"]
        direction TB
        RF[("Roboflow Universe<br/>datasets compvi + ASL")]
        COLAB["Google Colab<br/>GPU Tesla T4"]
        DRIVE[("Google Drive<br/>TFG_signos/runs/")]
        RF -->|"descarga"| COLAB
        COLAB <-->|"runs y best.pt"| DRIVE
    end

    DRIVE -.->|"descargo best.pt"| CODIGO
```

## Qué viaja por cada conexión

| Conexión | Protocolo | Qué viaja |
|---|---|---|
| Navegador → Azure | HTTPS (443) | Páginas, JSON de la API y frames JPEG de 640×640 (`multipart/form-data`) |
| Front-end de Azure → contenedor | HTTP interno al puerto 8000 | La misma petición, ya sin cifrar dentro de la red de Azure |
| Contenedor → `/home` | Disco de red montado por App Service | Lecturas y escrituras de SQLite en `/home/data/signos.db` |
| ACR → Web App | HTTPS (con usuario/clave del registro guardados en la configuración de la web app) | La imagen Docker (≈ 0,6 GB) cuando el contenedor arranca |
| Mi PC → ACR | HTTPS (`docker push`) | La imagen construida en local (en mi suscripción `az acr build` no está permitido) |
| Mi PC → GitHub | HTTPS (`git push`) | Código, documentación y `best.pt` |
| Roboflow → Colab → Drive | HTTPS | Datasets, resultados del entrenamiento y pesos del modelo |

**Por qué dos regiones:** la suscripción de estudiante solo permite 5 regiones y en
`germanywestcentral` tiene 0 de cuota para planes B1, así que el plan y la web app están en `italynorth`
y el registro se quedó en Alemania. No afecta al uso: la imagen solo se descarga al arrancar.

**Por qué HTTPS es obligatorio:** el navegador solo deja usar la cámara (`navigator.mediaDevices`) en
HTTPS o en `localhost`. Azure da el certificado de `*.azurewebsites.net` sin configurar nada.
