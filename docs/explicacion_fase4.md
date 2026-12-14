# Fase 4 – Tests, Docker y README (explicación)

## Qué hace cada archivo

| Archivo | Qué hace |
|---|---|
| `tests/test_api.py` | 6 tests automáticos de la API. Usan el `TestClient` de FastAPI, que hace peticiones a la app "de mentira" (sin arrancar uvicorn ni abrir ningún puerto). |
| `Dockerfile` | La receta para crear una imagen de Docker con todo lo necesario para ejecutar la app: Python, las librerías, el backend, el frontend y el modelo. |
| `.dockerignore` | La lista de cosas que **no** se copian a la imagen: el entorno virtual, git, la base de datos, los notebooks, los docs y los tests. Así la imagen pesa menos y no se cuela mi `signos.db`. |
| `README.md` | La portada del repositorio: qué es, cómo instalarlo en Windows, cómo pasar los tests, cómo usar Docker, cómo probar en el móvil y los créditos de los datasets. |

No he tenido que tocar `backend/database.py`: ya leía la ruta de la base de datos de la variable
de entorno `RUTA_BD` (y si no existe, usa `backend/signos.db`).

## Los 6 tests

| Test | Qué comprueba |
|---|---|
| `test_salud` | `GET /api/salud` devuelve `estado: ok` y `modelo_cargado: true`. |
| `test_clases_son_26_letras` | `GET /api/clases` devuelve las 26 letras. |
| `test_detectar_archivo_que_no_es_imagen` | Subir un `.txt` a `POST /api/detectar` da **400**. |
| `test_detectar_imagen_valida` | Genero una imagen gris de 640×640 con Pillow, la subo y da **200** con una lista de detecciones. |
| `test_registro_login_y_historial_sin_token` | Registro + login devuelve un token, y `GET /api/historial` sin token da **401**. |
| `test_guardar_ver_y_borrar_traduccion` | Con el token guardo "HOLA", compruebo que sale en el historial, la borro y compruebo que ya no está. |

Se ejecutan con:

```powershell
.\.venv\Scripts\python.exe -m pytest -v
```

Uso `python -m pytest` (y no solo `pytest`) porque así Python añade la carpeta actual a las
rutas de importación y el test puede hacer `from backend.main import app`.

## Recorrido de un test de principio a fin

Por ejemplo, `test_guardar_ver_y_borrar_traduccion`:

1. Al cargar `test_api.py`, lo primero que hago es crear una carpeta temporal y poner
   `os.environ["RUTA_BD"]` apuntando a `test.db` dentro de ella.
2. **Después** importo `backend.main`. Al importarse, `database.py` lee `RUTA_BD` y
   `main.py` llama a `crear_tablas()`, que crea las tablas en la BD temporal. Si importara la
   app antes de cambiar la variable, los tests escribirían en mi `signos.db` de verdad.
3. También se importa `detector.py`, que carga `best.pt` (por eso los tests tardan unos segundos).
4. `registrar_y_entrar()` hace `POST /api/registro` y `POST /api/login`, y me devuelve la cabecera
   `Authorization: Bearer <token>`.
5. `POST /api/traducciones` con esa cabecera → FastAPI ejecuta `usuario_actual()`, encuentra al
   usuario por el token, se guarda la fila y responde 201 con el `id`.
6. `GET /api/historial` → compruebo con `assert` que está la traducción con ese `id`.
7. `DELETE /api/traducciones/{id}` → 200, y vuelvo a pedir el historial para ver que ya no está.
8. Si algún `assert` falla, pytest marca el test en rojo y me dice qué línea y qué valores.

## Recorrido de Docker de principio a fin

1. `docker build -t traductor-signos .` lee el `Dockerfile` línea a línea:
   - parte de `python:3.12-slim` (un Linux Debian mínimo con Python);
   - instala `libgl1` y `libglib2.0-0`, que necesita OpenCV (Ultralytics lo usa por dentro);
   - instala **torch y torchvision en versión CPU** desde el repositorio de PyTorch. Lo hago antes
     del `requirements.txt` para que, cuando Ultralytics pida torch, ya esté instalado y pip no
     se baje la versión con CUDA (que pesa varios GB y en un servidor sin GPU no sirve);
   - instala el resto de `requirements.txt`;
   - copia `backend/` (con `best.pt`) y `frontend/`.
2. `docker run -p 8000:8000 traductor-signos` arranca un contenedor que ejecuta el `CMD`:
   `uvicorn backend.main:app --host 0.0.0.0 --port ${PORT:-8000}`.
   - `0.0.0.0` hace que uvicorn escuche en todas las interfaces del contenedor; con `127.0.0.1`
     solo se podría entrar desde dentro del propio contenedor.
   - `${PORT:-8000}` significa "el valor de PORT, o 8000 si no existe". Muchos servicios de
     hosting te dicen en qué puerto escuchar con esa variable.
   - `-p 8000:8000` conecta el puerto 8000 de mi ordenador con el 8000 del contenedor.

Lo he probado: la imagen se construye bien, con `-e PORT=9000` escucha en el 9000,
`/api/salud` dice que el modelo está cargado, `/api/clases` da 26 letras, la página principal
carga y torch es la versión `+cpu`. La imagen ocupa unos 600 MB comprimida (2,7 GB descomprimida
en disco, casi todo PyTorch).

Docker avisa de que es mejor escribir el `CMD` en formato JSON (`["uvicorn", ...]`). Lo dejo en
formato normal porque en formato JSON no se sustituye la variable `${PORT}`.

## Cambio al modelo reentrenado

Al final de la fase cambié `backend/modelo/best.pt` por el modelo reentrenado (YOLOv8n con los
datasets compvi + ASL unidos). Para cambiar de modelo **solo hay que sustituir el archivo**: el
código no depende de un modelo concreto.

- `detector.py` saca las letras de `modelo.names`, que va dentro del propio `best.pt`. El primer
  modelo tenía las clases desordenadas (0=A, 1=B, 2=K...) y el nuevo las tiene en orden
  (0=A ... 25=Z), pero como siempre uso `modelo.names[numero]` funciona igual con los dos. Solo
  he cambiado el comentario, que hablaba del orden del modelo antiguo.
- Pasé los 6 tests con el modelo nuevo y pasaron todos sin tocar nada. El de `/api/clases` es
  el que me avisaría si el modelo nuevo no tuviera las 26 letras.
- Reconstruí la imagen de Docker (el `best.pt` se copia dentro al construirla, así que si no la
  reconstruyo seguiría llevando el antiguo) y comprobé `/api/salud` y `/api/clases`.
- Resultado: con mis 52 fotos el acierto pasa del **26,9 % al 71,2 %** (las métricas completas
  están en el README, en "Resultados del modelo").

## 5 preguntas típicas de tribunal

**1. ¿Por qué los tests no usan la base de datos real?**
Porque los tests crean usuarios y traducciones, y no quiero llenar mi base de datos de datos de
prueba ni que el resultado dependa de lo que ya haya guardado. La ruta de la BD se lee de la
variable de entorno `RUTA_BD`; en los tests la apunto a un archivo en una carpeta temporal antes
de importar la app, así cada ejecución empieza con una BD vacía.

**2. ¿Qué es el TestClient y por qué no arrancas el servidor para probar?**
Es una herramienta de FastAPI (basada en la librería httpx) que llama a la app directamente,
como si fuera un navegador, pero sin abrir ningún puerto. Es más rápido, no depende de que haya
un servidor encendido y se puede ejecutar en cualquier ordenador con un solo comando.

**3. ¿Por qué el test de detección usa una imagen gris y no una foto de una mano?**
Porque lo que quiero comprobar en ese test es el **funcionamiento de la API** (que acepta la
imagen, que el modelo se ejecuta y que la respuesta tiene el formato correcto), no la precisión
del modelo. La precisión la mido aparte, con las métricas del entrenamiento y mi set de prueba
propio. Además, así el test no depende de un archivo de imagen ni de cómo salga el modelo
reentrenado.

**4. ¿Qué ventaja tiene Docker y por qué usas torch en versión CPU?**
Docker empaqueta la app con su versión de Python y todas sus librerías, así funciona igual en mi
ordenador que en un servidor, sin instalar nada más que Docker. Uso torch CPU porque los
servidores normales y baratos no tienen GPU, y la versión con CUDA haría la imagen varios GB más
grande sin ninguna ventaja. Con un modelo pequeño como YOLOv8n la CPU va sobrada para una
detección cada 300 ms.

**5. ¿Por qué hace falta cloudflared para probar la cámara en el móvil?**
Por seguridad, los navegadores solo dejan usar la cámara (`getUserMedia`) en páginas `https` o
en `localhost`. Si abro la app en el móvil con la IP del ordenador (`http://192.168...`), no es
ninguna de las dos cosas y la cámara se bloquea. `cloudflared` crea un túnel con una dirección
`https://....trycloudflare.com` que lleva a mi `localhost:8000`, así el móvil la ve como segura.
