# Fase 2 – Backend (explicación)

## Cómo arrancarlo y probarlo

```powershell
# Solo la primera vez: crear el entorno e instalar
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt

# Arrancar el servidor (desde la raíz del proyecto)
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --reload
```

Después abro http://127.0.0.1:8000/docs: FastAPI genera ahí una página donde puedo probar
todos los endpoints a mano (botón "Try it out"). La página http://127.0.0.1:8000/ es un
index.html provisional hasta la fase 3.

Para las rutas privadas, en /docs primero hago login, copio el token y lo pongo en la cabecera.
Desde PowerShell sería, por ejemplo:

```powershell
$r = Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8000/api/login -ContentType "application/json" -Body '{"email":"ana@test.com","password":"secreto1"}'
Invoke-RestMethod -Uri http://127.0.0.1:8000/api/historial -Headers @{ Authorization = "Bearer $($r.token)" }
```

## Qué hace cada archivo

| Archivo | Qué hace |
|---|---|
| `requirements.txt` | Lista de librerías que hay que instalar (FastAPI, Uvicorn, Ultralytics, etc.). |
| `backend/database.py` | Abre la conexión con SQLite (`signos.db`) y crea las tablas `usuarios` y `traducciones` si no existen. |
| `backend/detector.py` | Carga mi modelo `best.pt` **una sola vez** al arrancar y tiene la función `detectar()`, que recibe los bytes de una imagen y devuelve las letras encontradas con su confianza, su caja y los ms que tardó. |
| `backend/main.py` | La aplicación FastAPI: define todos los endpoints, valida lo que llega, hashea contraseñas, comprueba tokens y sirve la carpeta `frontend/`. |
| `frontend/index.html` | Página provisional para comprobar que el servidor sirve los estáticos. |

## Endpoints

| Método y ruta | ¿Token? | Qué hace |
|---|---|---|
| GET `/api/salud` | No | `{"estado":"ok","modelo_cargado":true}` |
| GET `/api/clases` | No | Las 26 letras del modelo, de la A a la Z |
| POST `/api/detectar` | No | Recibe una imagen (campo `imagen`) y devuelve `{detecciones:[{letra, confianza, caja}], tiempo_ms}` |
| POST `/api/registro` | No | Crea un usuario (`nombre`, `email`, `password`) → 201 |
| POST `/api/login` | No | Comprueba email y contraseña y devuelve `{token, nombre}` |
| POST `/api/traducciones` | Sí | Guarda `{texto, origen, confianza_media}` del usuario → 201 |
| GET `/api/historial` | Sí | Lista las traducciones del usuario, de la más nueva a la más antigua |
| DELETE `/api/traducciones/{id}` | Sí | Borra una traducción, solo si es del usuario |

Códigos de error que uso: **400** = datos incorrectos (con un mensaje claro en `detail`),
**401** = sin token o con un token no válido, **404** = la traducción no existe o no es tuya,
**422** = falta un campo o tiene un tipo incorrecto (este lo genera FastAPI automáticamente).

## Recorrido de una petición: detectar una letra

1. El navegador hace `POST /api/detectar` con la foto en un formulario (`multipart/form-data`).
2. Uvicorn recibe la petición y se la pasa a FastAPI, que la dirige a la función `detectar()` de `main.py`.
3. Compruebo el tipo (`content_type` tiene que ser jpeg, png o webp). Si no lo es → 400.
4. Leo los bytes y compruebo que no estén vacíos y que no pasen de 5 MB. Si no se cumple → 400.
5. Llamo a `detector.detectar(bytes)`: Pillow convierte los bytes en una imagen (si no es una imagen real → 400).
6. Le paso la imagen al modelo YOLO, que ya estaba cargado en memoria, con `conf=0.5` y mido el tiempo.
7. Recorro las cajas que devuelve, traduzco el número de clase a una letra con `modelo.names` y lo meto todo en una lista de diccionarios.
8. FastAPI convierte el diccionario a JSON y se lo devuelve al navegador.

## Recorrido de una petición privada: ver mi historial

1. El navegador hace `GET /api/historial` con la cabecera `Authorization: Bearer <token>`.
2. Antes de ejecutar la ruta, FastAPI llama a `usuario_actual()` gracias a `Depends`.
3. `usuario_actual()` comprueba que la cabecera empieza por `Bearer ` y busca en la tabla `usuarios` quién tiene ese token. Si nadie lo tiene → 401.
4. Si lo encuentra, la ruta recibe al usuario y hace `SELECT ... WHERE usuario_id = ?` con **su** id, así nunca puede ver las traducciones de otra persona.

## Decisiones que he tomado (y por qué)

- **Python 3.12**: era la versión que tenía instalada (3.12.10) y Ultralytics funciona bien con ella.
- **Los números de clase del modelo no van en orden alfabético** (0=A, 1=B, 2=K, 3=L…). Pasa porque al entrenar, las carpetas "0"…"25" se ordenaron como texto ("0", "1", "10", "11"…). No es un error: el `best.pt` guarda su propia tabla `names` correcta. Por eso saco la letra siempre con `modelo.names[numero]`, y `/api/clases` devuelve la lista ordenada de la A a la Z.
- **Calentamiento del modelo**: la primera predicción tardaba unos 2,9 s y las siguientes unos 45 ms. Por eso al arrancar hago una predicción con una imagen negra, y el primer usuario ya no lo nota.
- **`num_letras` lo calcula el servidor** a partir del texto (sin contar los espacios), así no me fío de lo que mande el cliente. El cliente solo envía `texto`, `origen` y `confianza_media`.
- **Un token por usuario**: cada login genera un token nuevo y lo guarda en `usuarios.token`. Si inicio sesión en otro dispositivo, el token anterior deja de valer. Es lo más simple con la tabla que tengo.
- **El token no caduca.** Para un TFG me vale; en producción le añadiría una fecha de caducidad.
- **Validación del email sencilla** (que tenga "@" y "."), para no añadir librerías fuera del stack.
- **Contraseña de al menos 6 caracteres.**
- **Borrar algo que no es tuyo devuelve 404** (y no 403): así no le confirmo a nadie que esa traducción existe.
- **La ruta de la base de datos se puede cambiar** con la variable de entorno `RUTA_BD` (por defecto, `backend/signos.db`). Me servirá para los tests y para Docker. El archivo `.db` está en el `.gitignore`.
- **Commits**: como no tenía los códigos de tarea (T), los he numerado yo dentro de cada funcionalidad (R02F01T01, T02…).

## Pruebas que he hecho

Con el servidor arrancado y una base de datos aparte, he probado 38 casos: todos los endpoints,
los casos correctos y los de error (tipo no permitido, archivo falso, más de 5 MB, email repetido,
contraseña incorrecta, sin token, token falso, origen inválido, un usuario intentando borrar lo de
otro…). Todos devolvieron el código esperado.

Para las imágenes de prueba recorté casillas de `docs/capturas/ejemplo_clases.png`. El modelo
detectó bien B (0,81), C (0,91 en png y 0,87 en webp), L (0,86) e Y (0,995). En A y V no detectó
nada por encima de 0,5, pero eran recortes de 240 px ampliados a partir de una figura, así que
no lo considero un fallo del código. Con una imagen negra devuelve una lista vacía, que es lo correcto.

## 5 preguntas típicas del tribunal

**1. ¿Por qué cargas el modelo al arrancar y no en cada petición?**
Cargar `best.pt` tarda bastante (leer el archivo, crear la red en memoria). Si lo hiciera en cada
petición, cada detección tardaría segundos. Al estar en una variable a nivel de módulo, Python
solo ejecuta esa línea una vez, al importar `detector.py`, y luego todas las peticiones
reutilizan el mismo modelo (unos 45 ms por imagen en CPU).

**2. ¿Cómo guardas las contraseñas? ¿Por qué no las guardas tal cual?**
Nunca guardo la contraseña. Genero un *salt* aleatorio (`secrets.token_hex(16)`) y calculo
`pbkdf2_hmac("sha256", password, salt, 100000)`, que es SHA-256 aplicado 100.000 veces.
Guardo `salt$hash`. En el login vuelvo a calcular el hash con el mismo salt y comparo.
El salt hace que dos usuarios con la misma contraseña tengan hashes diferentes, y las
100.000 iteraciones hacen que probar contraseñas a lo bruto sea muy lento.

**3. ¿Cómo sabe el servidor quién es el usuario en cada petición?**
En el login genero un token aleatorio de 64 caracteres con `secrets.token_hex(32)` y lo guardo
en la tabla `usuarios`. El frontend lo envía en cada petición privada en la cabecera
`Authorization: Bearer <token>`. La función `usuario_actual` (que uso con `Depends`) busca
qué usuario tiene ese token. Si no hay ninguno, responde 401.

**4. ¿Cómo evitas que un usuario vea o borre las traducciones de otro?**
Todas las consultas de las rutas privadas filtran por el id del usuario que sale del token:
`WHERE usuario_id = ?`. En el borrado pongo `WHERE id = ? AND usuario_id = ?`, así que si la
traducción es de otro no se borra nada y devuelvo 404. Lo he comprobado intentando borrar una
traducción de "Ana" con el token de "Luis".

**5. ¿Por qué SQLite con `sqlite3` y no un ORM o una base de datos como MySQL?**
SQLite es un único archivo, no necesita un servidor aparte y viene incluido en Python. Para dos
tablas y el volumen de un TFG va sobrado. Escribir el SQL a mano con `?` me deja ver exactamente
qué consulta se ejecuta, y los parámetros `?` evitan la inyección SQL porque los datos nunca se
pegan dentro del texto de la consulta.
