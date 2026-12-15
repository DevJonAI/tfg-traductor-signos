# Fase 5 – Despliegue en Azure (explicación)

La app está publicada en **https://tfg-signos-2612.azurewebsites.net**.
El manual completo (pasos, pruebas, tiempos, coste y plan de contingencia) está en `docs/despliegue_azure.md`.

## Qué hace cada archivo

| Archivo | Qué hace |
|---|---|
| `backend/database.py` | Un solo cambio: al arrancar crea la carpeta donde va la BD si no existe (`os.makedirs(..., exist_ok=True)`). En Azure la BD está en `/home/data/signos.db` y la carpeta `data` no existe la primera vez; sin esto `sqlite3.connect` falla. |
| `scripts/desplegar_azure.ps1` | Todos los comandos `az` del despliegue en un script, para poder repetirlo. Sin parámetros crea todo; con `-SoloActualizar` solo reconstruye la imagen, la sube y reinicia; con `-EmailAviso` crea además el presupuesto. No contiene ninguna contraseña. |
| `docs/despliegue_azure.md` | El manual de despliegue: requisitos, recursos, pasos, pruebas hechas, rendimiento, coste y plan B. |

## Las piezas en Azure (de lo más general a lo más concreto)

- **Grupo de recursos** `rg-tfg-signos`: una carpeta que agrupa todo. Si lo borro, se borra todo y deja de cobrar.
- **Azure Container Registry** `acrtfgsignos2612` (Basic): un "Docker Hub privado" donde subo mi imagen.
- **App Service Plan** `plan-tfg-signos` (Linux B1): la máquina virtual que pago (1 núcleo, 1,75 GB RAM).
- **Web App** `tfg-signos-2612`: le digo "ejecuta esta imagen del registro" y Azure se encarga de arrancar
  el contenedor, darle la URL `https://...azurewebsites.net` con su certificado y reiniciarlo si se cae.
- **Presupuesto** de 25 $/mes que me manda un email si el gasto pasa del 80 %.

## Recorrido de una petición de principio a fin (en Azure)

Por ejemplo, alguien inicia sesión desde el móvil:

1. El navegador hace `POST https://tfg-signos-2612.azurewebsites.net/api/login`.
2. La petición llega al **front-end de Azure** (un proxy que tiene Microsoft delante de todas las web apps).
   Ahí se hace el HTTPS: el certificado `*.azurewebsites.net` es de Azure, yo no he tenido que hacer nada.
   Si alguien entra por `http://`, por tener "solo HTTPS" activado le devuelve un 301 a `https://`.
3. El proxy reenvía la petición, ya en HTTP normal, al **puerto 8000 de mi contenedor**
   (por eso pongo `WEBSITES_PORT=8000`, que es donde escucha uvicorn).
4. Dentro del contenedor es exactamente igual que en mi PC: uvicorn → FastAPI → `login()` en `main.py`.
5. `database.obtener_conexion()` abre `/home/data/signos.db`. La carpeta `/home` no está dentro del
   contenedor: es un **disco de red de Azure** que se monta ahí porque puse
   `WEBSITES_ENABLE_APP_SERVICE_STORAGE=true`. Por eso los datos sobreviven a reinicios y a imágenes nuevas.
6. Se comprueba la contraseña con pbkdf2, se genera el token y FastAPI devuelve el JSON, que hace el camino
   de vuelta por el proxy hasta el móvil.

Y el despliegue en sí (lo que hace el script):

1. `docker build` en mi PC con el `Dockerfile` de la fase 4 (en mi suscripción `az acr build` no está permitido).
2. `docker push` al registro `acrtfgsignos2612.azurecr.io`.
3. La web app tiene configurada la imagen `acrtfgsignos2612.azurecr.io/tfg-signos:latest` y las credenciales
   del registro (Azure las guarda en su configuración, no en mi repo). Al arrancar o reiniciar, la descarga
   y la ejecuta.

## Lo que pasó de verdad (y cómo lo resolví)

- **Regiones bloqueadas**: la suscripción de la universidad solo deja 5 regiones (Polonia, Bélgica,
  Alemania, Suiza, Italia). Ninguna de las que pensaba usar (España, West/North Europe, Francia).
- **Cuota 0 de B1 en Alemania**: el registro se creó allí, pero el plan B1 no. Lo creé en Italia (Milán),
  que sí tiene cuota y además es la más cercana a España.
- **ACR Tasks no permitidas**: `az acr build` da `TasksOperationsNotAllowed`, así que construyo en local.
- **Nombre de imagen duplicado**: `az webapp create` le pone delante el servidor del registro; si yo también lo
  pongo, sale `acr.../acr.../tfg-signos`. En el script paso solo `tfg-signos:latest`.

## Resultados medidos

- Todas las pruebas contra la URL pública bien: salud, clases, páginas, registro, login, guardar traducción.
- **Persistencia**: tras `restart` y tras `stop` + `start` el usuario y su historial siguen ahí.
- **Arranque**: ≈ 3,5 min la primera vez, ≈ 1,7 min en frío después.
- **`/api/detectar`**: inferencia media 734 ms en el servidor (456-1.915 ms); petición completa 1,65 s de media
  desde Madrid con `curl`. Desde el móvil con la propia app: 527 ms de modelo y 659 ms en total, unos 1,5 frames por segundo, así que una letra tarda unos 4 s en aceptarse.
- **Coste**: ≈ 13,1 $ (B1) + ≈ 5,1 $ (ACR) = **≈ 18 $/mes**. Con los 100 $ de crédito, unos 5 meses.

## 5 preguntas típicas de tribunal

**1. ¿Por qué App Service con contenedor y no una máquina virtual?**
Porque con una VM tendría que instalar y mantener yo el sistema operativo, Docker, el HTTPS, los reinicios…
App Service es un PaaS: le doy la imagen y Azure se encarga del resto (certificado, URL, reinicios, logs).
Y como uso el mismo `Dockerfile` que en local, lo que funciona en mi PC funciona igual en Azure.

**2. SQLite en la nube, ¿no es mala idea? ¿Qué pasa con los datos al reiniciar?**
El contenedor es "de usar y tirar": todo lo que guarda dentro se pierde al reiniciar. Por eso la BD no está
dentro sino en `/home`, que es almacenamiento persistente de Azure. Lo he comprobado reiniciando y parando la
app. SQLite tiene el límite de que solo escribe un proceso a la vez, así que no escalaría a varias instancias,
pero para un TFG con una sola instancia y pocos usuarios va de sobra. Si creciera, cambiaría a Azure SQL o PostgreSQL.

**3. ¿Cómo has evitado subir contraseñas al repositorio?**
El script no tiene ninguna clave: las credenciales del registro las pide a Azure con `az acr credential show`
en el momento y van directas a la configuración de la web app. Mi correo para el presupuesto se pasa como
parámetro. La sesión de Azure es la de `az login`, que se guarda en mi PC, no en el proyecto.

**4. ¿Por qué tarda más la detección en Azure que en tu ordenador?**
El plan B1 tiene 1 núcleo de CPU y no tiene GPU, y YOLOv8 hace muchos cálculos por imagen (~0,7 s de media).
Además hay que subir la imagen por internet. Lo elegí porque es el plan más barato que permite Always On y
contenedores. Para que la web no se atasque, el frontend no manda un frame nuevo hasta recibir la respuesta del anterior.

**5. ¿Qué haces si Azure falla el día de la defensa?**
Tengo el plan B en el manual: arrancar el mismo contenedor en mi portátil con `docker run` y abrir
`localhost:8000`. Si el tribunal quiere entrar desde su móvil, `cloudflared tunnel --url http://localhost:8000`
me da una URL `https://` pública temporal sin configurar nada (y el HTTPS hace falta para la webcam en el móvil).
