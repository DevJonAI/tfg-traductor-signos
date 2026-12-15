# Diagrama de casos de uso

Mermaid no tiene un diagrama de casos de uso propio, así que lo dibujo con un `flowchart`:
los actores son las cajas de la izquierda, los casos de uso son los óvalos dentro del sistema,
y las flechas punteadas son relaciones `<<include>>` / `<<extend>>`.

El **usuario registrado** hereda todos los casos del **usuario anónimo** (puede traducir igual),
y además puede guardar, ver y borrar sus traducciones. En el código, "registrado" quiere decir
que hay un token guardado en `localStorage` (función `haySesion()` de `comun.js`).

```mermaid
flowchart LR
    AN["👤 Usuario anónimo"]
    RE["👤 Usuario registrado"]
    RE -->|"hereda de"| AN

    subgraph SIS["Sistema: Traductor de lenguaje de signos"]
        direction TB
        CU01(["CU01 Traducir con la webcam"])
        CU02(["CU02 Traducir subiendo una imagen"])
        CU03(["CU03 Registrarse"])
        CU04(["CU04 Iniciar sesión"])
        CU05(["CU05 Guardar traducción"])
        CU06(["CU06 Consultar historial"])
        CU07(["CU07 Borrar traducción"])
        CU08(["CU08 Cerrar sesión"])
    end

    AN --- CU01
    AN --- CU02
    AN --- CU03
    AN --- CU04
    RE --- CU05
    RE --- CU06
    RE --- CU07
    RE --- CU08

    CU03 -.->|"«include»<br/>entra solo al registrarse"| CU04
    CU05 -.->|"«extend»<br/>tras formar el texto"| CU01
    CU05 -.->|"«extend»<br/>tras detectar la letra"| CU02
    CU07 -.->|"«extend»<br/>desde la lista"| CU06
```

---

## CU01 – Traducir con la webcam

| Campo | Contenido |
|---|---|
| **Descripción** | El usuario enciende la cámara y hace letras con la mano dentro del recuadro guía. Cada 300 ms se envía el recorte al servidor; si la misma letra sale 6 frames seguidos se añade al texto. Puede añadir espacios, borrar la última letra, limpiar el texto y cambiar entre cámara frontal y trasera. |
| **Actor** | Usuario anónimo (y, por herencia, usuario registrado) |
| **Precondiciones** | El navegador tiene cámara y el usuario da permiso. La web se abre por HTTPS o desde `localhost` (si no, `navigator.mediaDevices` no existe y sale un aviso). El servidor tiene el modelo cargado. |
| **Postcondiciones** | El texto formado queda en pantalla (en memoria del navegador, no se guarda en ninguna parte hasta CU05). No cambia nada en la BD. |
| **Datos de entrada** | Frames de la cámara (pedidos a 640×480). De cada frame se recorta el cuadrado central (70 % del lado corto) y se envía como JPEG de 640×640 (calidad 0,9) en el campo `imagen` de un `multipart/form-data`. Botones: Activar/Parar cámara, Cambiar cámara, Espacio, Borrar letra, Limpiar. |
| **Datos de salida** | JSON `{detecciones: [{letra, confianza, caja}], tiempo_ms}` ordenado por confianza. En pantalla: cajas sobre el vídeo, letra actual con su confianza y la barra de progreso (n/6), el texto formado y "Modelo: X ms · Total (ida y vuelta): Y ms". |
| **Tablas de BD** | Ninguna |
| **Clases / funciones** | `traducir.js`: `encenderCamara()`, `apagarCamara()`, `detectarFrame()`, `calcularRecuadro()`, `dibujarRecuadro()`, `recolocarCajas()`, `dibujarCajas()`, `procesarLetra()`, `reiniciarRacha()`, `pintarIndicador()`, `anadirLetra()`, `pintarTexto()`. `comun.js`: `llamarApi()`. `main.py`: `detectar()`. `detector.py`: `detectar()` |
| **Página / interfaz** | `index.html`, pestaña **Webcam** |

## CU02 – Traducir subiendo una imagen

| Campo | Contenido |
|---|---|
| **Descripción** | El usuario elige una foto. Se comprueba tipo y tamaño en el navegador, se envía al servidor y se muestra la letra con más confianza y las cajas dibujadas sobre la foto. |
| **Actor** | Usuario anónimo (y usuario registrado) |
| **Precondiciones** | El archivo es JPG, PNG o WEBP y pesa como mucho 5 MB (se comprueba en `traducir.js` y otra vez en `main.py`). |
| **Postcondiciones** | Se ve el resultado en pantalla. Si hay detección y hay sesión, se activa el botón "Guardar traducción". No cambia la BD. |
| **Datos de entrada** | Archivo de imagen (campo `imagen` del formulario `multipart/form-data`). |
| **Datos de salida** | JSON `{detecciones, tiempo_ms}`. En pantalla: "Letra detectada: «X» con un N % de confianza (T ms)" o "No he encontrado ninguna letra". Errores 400: formato no permitido, imagen vacía, más de 5 MB o "El archivo no es una imagen válida". |
| **Tablas de BD** | Ninguna |
| **Clases / funciones** | `traducir.js`: manejador `change` de `#entrada-imagen`, `dibujarCajas()`, `porcentaje()`. `comun.js`: `llamarApi()`. `main.py`: `detectar()`. `detector.py`: `detectar()` (aplica `ImageOps.exif_transpose` para las fotos giradas del móvil) |
| **Página / interfaz** | `index.html`, pestaña **Subir imagen** |

## CU03 – Registrarse

| Campo | Contenido |
|---|---|
| **Descripción** | El usuario rellena nombre, email y contraseña. Si el registro va bien, se inicia sesión automáticamente con los mismos datos (incluye CU04) y se le lleva a Traducir. |
| **Actor** | Usuario anónimo |
| **Precondiciones** | No hay sesión iniciada (si la hay, `cuenta.html` muestra el nombre y "Cerrar sesión" en vez de los formularios). |
| **Postcondiciones** | Nueva fila en `usuarios` con la contraseña hasheada (pbkdf2-SHA256, 100.000 iteraciones, salt aleatorio). Sesión iniciada como en CU04. |
| **Datos de entrada** | `POST /api/registro` con JSON `{nombre, email, password}`. Validaciones: nombre no vacío, email con "@" y ".", contraseña de 6 caracteres o más, email no repetido (se guarda en minúsculas). |
| **Datos de salida** | 201 `{id, nombre, email}`. Errores 400 con el motivo (p. ej. "Ya existe un usuario con ese email"); 422 si falta un campo. |
| **Tablas de BD** | `usuarios` (SELECT para ver si existe el email, INSERT) |
| **Clases / funciones** | `cuenta.js`: manejador `submit` de `#form-registro`, `entrar()`. `comun.js`: `llamarApi()`, `mostrarMensaje()`. `main.py`: `DatosRegistro`, `registro()`, `hashear_password()`. `database.py`: `obtener_conexion()` |
| **Página / interfaz** | `cuenta.html`, pestaña **Registro** |

## CU04 – Iniciar sesión

| Campo | Contenido |
|---|---|
| **Descripción** | El usuario escribe email y contraseña. Si son correctos, el servidor genera un token nuevo, el navegador lo guarda y se va a la página de Traducir. |
| **Actor** | Usuario anónimo (al terminar pasa a ser usuario registrado) |
| **Precondiciones** | El usuario existe en la tabla `usuarios`. |
| **Postcondiciones** | Columna `token` del usuario actualizada con un token nuevo de 64 caracteres hexadecimales (`secrets.token_hex(32)`). En el navegador, `token` y `nombre` guardados en `localStorage`. Redirección a `index.html`. |
| **Datos de entrada** | `POST /api/login` con JSON `{email, password}` |
| **Datos de salida** | 200 `{token, nombre}`. 401 "Email o contraseña incorrectos" (el mismo mensaje si falla el email o la contraseña, para no revelar qué emails existen). |
| **Tablas de BD** | `usuarios` (SELECT por email, UPDATE del token) |
| **Clases / funciones** | `cuenta.js`: manejador `submit` de `#form-login`, `entrar()`. `comun.js`: `llamarApi()`, `guardarSesion()`. `main.py`: `DatosLogin`, `login()`, `comprobar_password()`, `hashear_password()` |
| **Página / interfaz** | `cuenta.html`, pestaña **Iniciar sesión** |

## CU05 – Guardar traducción

| Campo | Contenido |
|---|---|
| **Descripción** | Con sesión iniciada, el usuario guarda el texto formado con la webcam o la letra detectada en una imagen. |
| **Actor** | Usuario registrado |
| **Precondiciones** | Hay token en `localStorage` (sin sesión el botón está oculto y se enseña el enlace "Inicia sesión"). En webcam, hay al menos una letra aceptada; en imagen, hay una detección. |
| **Postcondiciones** | Nueva fila en `traducciones` ligada al usuario del token. En webcam, el texto de pantalla se vacía. |
| **Datos de entrada** | `POST /api/traducciones` con cabecera `Authorization: Bearer <token>` y JSON `{texto, origen: "webcam" \| "imagen", confianza_media}`. `num_letras` y `fecha` los calcula el servidor. |
| **Datos de salida** | 201 `{id, texto, origen, num_letras, confianza_media, fecha}` y el mensaje "Traducción guardada. La tienes en Historial.". 400 si el texto está vacío o la confianza no está entre 0 y 1; 401 si el token no vale (se cierra la sesión en el navegador). |
| **Tablas de BD** | `usuarios` (SELECT por token en `usuario_actual()`), `traducciones` (INSERT) |
| **Clases / funciones** | `traducir.js`: manejadores `click` de `#boton-guardar` y `#boton-guardar-imagen`, `calcularConfianzaMedia()`. `comun.js`: `llamarApi()`. `main.py`: `DatosTraduccion`, `guardar_traduccion()`, `usuario_actual()` |
| **Página / interfaz** | `index.html` (pestañas Webcam y Subir imagen) |

## CU06 – Consultar historial

| Campo | Contenido |
|---|---|
| **Descripción** | El usuario ve sus traducciones guardadas, de la más nueva a la más antigua, con origen, fecha, número de letras y confianza media. |
| **Actor** | Usuario registrado |
| **Precondiciones** | Hay sesión. Si no, `historial.js` no llama a la API y enseña el aviso con el botón "Ir a Cuenta". |
| **Postcondiciones** | Ninguna (solo lectura). |
| **Datos de entrada** | `GET /api/historial` con `Authorization: Bearer <token>` |
| **Datos de salida** | 200 con la lista `[{id, texto, origen, num_letras, confianza_media, fecha}]` (solo las del usuario del token, `ORDER BY fecha DESC, id DESC`). En pantalla, una tarjeta por traducción y el contador "Tienes N traducciones guardadas". 401 si el token no vale. |
| **Tablas de BD** | `usuarios` (SELECT por token), `traducciones` (SELECT por `usuario_id`) |
| **Clases / funciones** | `historial.js`: `cargarHistorial()`, `crearTarjeta()`, `formatearFecha()`, `pintarContador()`. `comun.js`: `llamarApi()`, `haySesion()`. `main.py`: `historial()`, `usuario_actual()` |
| **Página / interfaz** | `historial.html` |

## CU07 – Borrar traducción

| Campo | Contenido |
|---|---|
| **Descripción** | Desde el historial, el usuario pulsa "Borrar" en una tarjeta, confirma, y la traducción se elimina. |
| **Actor** | Usuario registrado |
| **Precondiciones** | Hay sesión y la traducción es suya. |
| **Postcondiciones** | La fila desaparece de `traducciones` y la tarjeta de la pantalla; el contador se actualiza. |
| **Datos de entrada** | Confirmación en `confirm()`. `DELETE /api/traducciones/{id}` con `Authorization: Bearer <token>` |
| **Datos de salida** | 200 `{mensaje: "Traducción borrada"}`. 404 "Esa traducción no existe o no es tuya" (el `DELETE` filtra también por `usuario_id`, así nadie borra traducciones de otro). |
| **Tablas de BD** | `usuarios` (SELECT por token), `traducciones` (DELETE) |
| **Clases / funciones** | `historial.js`: `borrar()`, `pintarContador()`. `comun.js`: `llamarApi()`, `mostrarMensaje()`. `main.py`: `borrar_traduccion()`, `usuario_actual()` |
| **Página / interfaz** | `historial.html` |

## CU08 – Cerrar sesión

| Campo | Contenido |
|---|---|
| **Descripción** | El usuario pulsa "Cerrar sesión" en la página de Cuenta y vuelve a ser anónimo. |
| **Actor** | Usuario registrado |
| **Precondiciones** | Hay sesión. |
| **Postcondiciones** | Se borran `token` y `nombre` de `localStorage` y la página se recarga mostrando los formularios. **No hay llamada al servidor**: el token sigue en la columna `usuarios.token` hasta el siguiente login, que lo sustituye. (La sesión también se cierra sola si una petición con token recibe un 401.) |
| **Datos de entrada** | Clic en `#boton-cerrar` |
| **Datos de salida** | La página de Cuenta sin sesión; el menú muestra "Sin sesión iniciada". |
| **Tablas de BD** | Ninguna |
| **Clases / funciones** | `cuenta.js`: manejador `click` de `#boton-cerrar`, `pintarPagina()`. `comun.js`: `cerrarSesion()`, `prepararMenu()` |
| **Página / interfaz** | `cuenta.html` |
