# Traductor de lenguaje de signos con IA

Proyecto de Fin de Grado del ciclo de **Desarrollo de Aplicaciones Web** (UAX FP).

- **Autor:** Jonathan Roncero Prieto
- **Tutora:** Luz María Álvarez Moreno

Aplicación web que reconoce las letras del **alfabeto dactilológico** con la webcam (o con una
imagen subida) usando un modelo **YOLOv8** entrenado por mí, y va formando palabras en tiempo
real. Los usuarios registrados pueden guardar sus traducciones y consultarlas en su historial.

![Página Traducir en el ordenador](docs/capturas/pc_traducir.png)

## Funcionalidades

- **Traducción por webcam:** se envía un fotograma cada 300 ms al servidor, se dibuja la caja
  con la letra y su confianza, y si la misma letra se detecta **6 fotogramas seguidos** se añade
  al texto (constante `FRAMES_PARA_ACEPTAR` en `frontend/js/traducir.js`).
- **Recuadro guía:** solo se envía al modelo el recorte cuadrado de 640×640 donde va la mano.
- **Botones** para añadir un espacio, borrar la última letra y limpiar el texto.
- **Traducción por imagen subida** (JPG, PNG o WEBP de hasta 5 MB).
- **Registro e inicio de sesión** con contraseña cifrada (PBKDF2 + salt) y token.
- **Historial** de traducciones por usuario: ver y borrar.
- **Diseño responsive** (móvil, tablet y escritorio), hecho con CSS propio mobile-first.
- **API REST** documentada automáticamente por FastAPI en `/docs`.

## Stack

| Parte | Tecnología |
|---|---|
| Backend | Python, FastAPI, Uvicorn |
| IA | Ultralytics YOLOv8 (modelo propio `best.pt`), PyTorch, Pillow |
| Base de datos | SQLite con el módulo `sqlite3` de Python (2 tablas: `usuarios` y `traducciones`) |
| Frontend | HTML5, CSS3 y JavaScript vanilla (sin frameworks ni build) |
| Tests | pytest + `TestClient` de FastAPI |
| Despliegue | Docker + Azure App Service (Linux B1) y Azure Container Registry |

El backend también sirve el frontend como archivos estáticos, así que todo funciona con **un
solo servidor**.

## Estructura de carpetas

```
tfg-traductor-signos/
├── backend/
│   ├── main.py          # app FastAPI: rutas de la API y archivos estáticos
│   ├── database.py      # conexión SQLite y creación de las tablas
│   ├── detector.py      # carga de best.pt e inferencia con YOLOv8
│   └── modelo/best.pt   # modelo entrenado
├── frontend/
│   ├── index.html       # página Traducir (webcam + subir imagen)
│   ├── historial.html   # historial de traducciones
│   ├── cuenta.html      # login y registro
│   ├── css/estilos.css
│   └── js/              # comun.js, traducir.js, historial.js, cuenta.js
├── tests/test_api.py    # tests de la API
├── notebooks/           # notebook de entrenamiento (Google Colab)
├── docs/                # capturas, diagramas y explicaciones de cada fase
├── Dockerfile
├── requirements.txt
└── README.md
```

## Instalación y arranque en Windows

Necesito **Python 3.11 o 3.12** y **Git**. Todos los comandos son de **PowerShell** y se
ejecutan desde la carpeta del proyecto.

1. Clonar el repositorio:

   ```powershell
   git clone https://github.com/DevJonAI/tfg-traductor-signos.git
   cd tfg-traductor-signos
   ```

2. Crear el entorno virtual:

   ```powershell
   python -m venv .venv
   ```

3. Activarlo (si PowerShell no deja ejecutar scripts, antes:
   `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`):

   ```powershell
   .\.venv\Scripts\Activate.ps1
   ```

4. Instalar las dependencias (tarda un rato porque instala PyTorch):

   ```powershell
   pip install -r requirements.txt
   ```

5. Comprobar que está el modelo en `backend\modelo\best.pt`.

6. Arrancar el servidor:

   ```powershell
   uvicorn backend.main:app --reload
   ```

7. Abrir **http://localhost:8000** en Chrome o Edge. La documentación de la API está en
   **http://localhost:8000/docs**.

La base de datos `backend\signos.db` se crea sola la primera vez que arranca el servidor. Si
quiero usar otro archivo, pongo su ruta en la variable de entorno `RUTA_BD`:

```powershell
$env:RUTA_BD = "C:\ruta\otra.db"
```

## Tests

Hay 6 tests en `tests/test_api.py`, uno por cada parte importante de la API (salud, clases,
detección con archivo no válido y con imagen válida, registro + login, e historial con
guardar y borrar). Usan una **base de datos temporal**, así que no tocan `signos.db`.

```powershell
python -m pytest -v
```

## Docker

Con **Docker Desktop** abierto:

```powershell
# construir la imagen (la primera vez tarda unos minutos)
docker build -t traductor-signos .

# arrancar el contenedor en el puerto 8000
docker run --rm -p 8000:8000 traductor-signos
```

Y abrir **http://localhost:8000**. El puerto se puede cambiar con la variable `PORT`:

```powershell
docker run --rm -e PORT=9000 -p 9000:9000 traductor-signos
```

La imagen usa `python:3.12-slim` e instala **PyTorch en versión CPU**, que pesa mucho menos que
la versión con CUDA. Ojo: la base de datos está dentro del contenedor, así que se pierde al
borrarlo. Para conservarla, se puede guardar en una carpeta del ordenador:

```powershell
docker run --rm -p 8000:8000 -e RUTA_BD=/datos/signos.db -v ${PWD}\datos:/datos traductor-signos
```

## Despliegue en Azure

La app está publicada en **https://tfg-signos-2612.azurewebsites.net** (contenedor Docker en Azure
App Service, con la BD SQLite en el disco persistente `/home`). Para desplegar o actualizar:

```powershell
az login
.\scripts\desplegar_azure.ps1                  # la primera vez (crea todo)
.\scripts\desplegar_azure.ps1 -SoloActualizar  # para subir una versión nueva
```

Pasos, pruebas, tiempos, coste (≈ 18 $/mes) y plan de contingencia en [docs/despliegue_azure.md](docs/despliegue_azure.md).

## Probar en el móvil con cloudflared

El navegador solo deja usar la cámara en `localhost` o con **https**. Para probar la webcam desde
el móvil uso un túnel de Cloudflare, que da una dirección https pública y temporal:

1. Instalar cloudflared (una sola vez):

   ```powershell
   winget install --id Cloudflare.cloudflared
   ```

2. Con el servidor arrancado en el puerto 8000, en otra terminal:

   ```powershell
   cloudflared tunnel --url http://localhost:8000
   ```

3. Abrir en el móvil la dirección `https://....trycloudflare.com` que sale en la terminal.

El túnel deja la aplicación accesible desde internet mientras está abierto, así que lo cierro
con `Ctrl + C` al terminar de probar.

## Resultados del modelo

El modelo actual es un **YOLOv8n** reentrenado con los dos datasets unidos (compvi + ASL), con
26 clases de la A a la Z.

**Métricas en el conjunto de validación (986 imágenes):**

| Precisión | Recall | F1 | mAP50 | mAP50-95 |
|:---:|:---:|:---:|:---:|:---:|
| 0,822 | 0,881 | 0,851 | 0,920 | 0,811 |

**Prueba real con 52 fotos de mi mano** (2 por letra: una con pared lisa y otra con el fondo de
casa), comparando el primer modelo (solo dataset compvi) con el reentrenado:

| | Primer modelo | Modelo reentrenado |
|---|:---:|:---:|
| **Acierto total** (52 fotos) | 26,9 % | **71,2 %** |
| Pared lisa (26 fotos) | 34,6 % | 69,2 % |
| Fondo de casa (26 fotos) | 19,2 % | 73,1 % |
| Fotos sin ninguna detección | 20 | 1 |

El primer modelo tenía un mAP50 alto en su propio dataset, pero con fotos nuevas acertaba muy
poco porque no generalizaba a otras manos y fondos. Al unir un segundo dataset más variado, el
acierto con mis fotos casi se triplica.

![Resultados del modelo reentrenado con mis 52 fotos](docs/capturas/mis_fotos_despues.png)

*En verde, las letras acertadas; en rojo, los fallos (letra real → letra detectada y confianza).*

## Créditos de los datasets

El modelo está entrenado con imágenes de estos datasets de Roboflow Universe, publicados con
licencia **[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)**:

- **Lenguaje de signos** – workspace `compvi`:
  https://universe.roboflow.com/compvi/lenguaje-de-signos
- **ASL** – workspace `american-sign-language-xgsyz`:
  https://universe.roboflow.com/american-sign-language-xgsyz/asl-ybz8z
