# Fase 3 – Frontend (explicación)

## Cómo arrancarlo

```powershell
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --reload
```

Abro **http://localhost:8000** en Chrome o Edge. El propio FastAPI sirve las páginas, así que
no hace falta ningún otro servidor ni ningún proceso de build.

## Pasos para probar la webcam (esto no lo podía probar yo)

1. Arranco el servidor y abro **http://localhost:8000** (tiene que ser `localhost`: con la IP
   del ordenador el navegador no deja usar la cámara si no hay https).
2. Voy a **Cuenta → Crear cuenta**, me registro y me lleva solo a la página Traducir. Arriba
   tiene que poner "Hola, <mi nombre>".
3. En la pestaña **Webcam** pulso **Activar cámara** y le doy permiso al navegador.
4. Compruebo que debajo del vídeo sale "Modelo: ~45 ms · Total (ida y vuelta): ~xx ms" y que se actualiza.
5. Hago una letra fácil (por ejemplo la **Y** o la **L**) delante de la cámara, con buena luz y
   la mano a unos 40-60 cm:
   - tiene que salir un recuadro verde con la letra y el % encima de la mano;
   - debajo del texto tiene que contar "Viendo «Y»: 1/10, 2/10…";
   - al llegar a 10/10 (unos 3 segundos) la letra se añade al texto grande.
6. Sigo haciendo la misma letra: **no** se debe repetir. Retiro la mano un momento ("No veo
   ninguna letra") y la vuelvo a hacer: ahora sí se añade otra vez.
7. Pruebo los botones **Espacio**, **Borrar letra** y **Limpiar**.
8. Formo una palabra corta y pulso **Guardar traducción**: tiene que salir "Traducción guardada".
9. Pulso **Parar cámara**: el vídeo se para y se apaga la luz de la webcam.
10. Voy a **Historial**: tiene que salir mi palabra con origen "Webcam", la fecha y la confianza media.
11. Pruebo también en el móvil (mismo wifi): solo funcionará la pestaña **Subir imagen**,
    porque para la cámara hace falta https o localhost (ver decisiones).

## Qué hace cada archivo

| Archivo | Qué hace |
|---|---|
| `frontend/index.html` | Página Traducir. Tiene dos pestañas: Webcam (vídeo + canvas para las cajas + texto y botones) y Subir imagen. |
| `frontend/historial.html` | Página con la lista de mis traducciones. |
| `frontend/cuenta.html` | Login y registro en dos pestañas, o mi nombre y "Cerrar sesión" si ya he entrado. |
| `frontend/css/estilos.css` | Los estilos de las 3 páginas, mobile-first, con dos `@media`: 600px (tablet) y 900px (escritorio). |
| `frontend/js/comun.js` | Lo que comparten las 3 páginas: guardar o leer el token en `localStorage`, la función `llamarApi()` para hacer todos los `fetch`, mostrar mensajes y marcar el menú. |
| `frontend/js/traducir.js` | La webcam (`getUserMedia`), enviar un frame cada 300 ms, dibujar las cajas, formar palabras con la regla de los 10 frames, subir imágenes y guardar. |
| `frontend/js/historial.js` | Pide `GET /api/historial`, crea una tarjeta por traducción y borra con `DELETE`. |
| `frontend/js/cuenta.js` | Formularios de login y registro, y cerrar sesión. |
| `backend/detector.py` | Cambio pequeño: aplico la rotación EXIF de las fotos (ver decisiones). |

El menú está escrito en el HTML de cada página (son solo 3), y `comun.js` marca en cuál estoy
y enseña el nombre del usuario.

## Recorrido completo: de la mano al texto

1. Pulso "Activar cámara" → `navigator.mediaDevices.getUserMedia()` pide permiso y me da el
   stream de la webcam, que pongo en el `<video>`.
2. `setInterval` llama a `detectarFrame()` cada 300 ms.
3. `detectarFrame()` copia el frame del vídeo a un canvas oculto con `drawImage` y lo convierte
   en un JPEG con `canvas.toBlob(..., "image/jpeg", 0.8)`.
4. Meto el JPEG en un `FormData` con el nombre `imagen` y llamo a `llamarApi("/detectar", "POST", formulario)`.
5. En el servidor pasa lo de la fase 2: se valida, YOLO detecta y se devuelve
   `{detecciones: [...], tiempo_ms}`.
6. Borro el canvas de encima del vídeo y dibujo cada caja con `strokeRect` y la etiqueta con `fillText`.
7. Le paso la detección con más confianza a `procesarLetra()`:
   - si es la misma letra que en el frame anterior → `repeticiones++`;
   - si es otra → empiezo de nuevo en 1;
   - si no hay ninguna → pongo el contador a 0;
   - cuando `repeticiones` llega **exactamente** a 10 → añado la letra al texto, junto con la
     media de confianza de esos 10 frames.
8. Al pulsar "Guardar traducción" calculo la media de las confianzas de todas las letras y
   llamo a `POST /api/traducciones` con `{texto, origen: "webcam", confianza_media}` y la
   cabecera `Authorization: Bearer <token>` (la añade `llamarApi` sola).

## Decisiones que he tomado (y por qué)

- **No mando `num_letras` desde el frontend**: en la fase 2 decidí que lo calcule el servidor
  a partir del texto, así nadie puede mandar un número falso. El frontend envía `texto`,
  `origen` y `confianza_media`.
- **Si el servidor no ha contestado todavía, me salto el frame** (`esperandoRespuesta`). Si no,
  con un ordenador lento se irían acumulando peticiones y el vídeo iría con retraso.
- **Para repetir una letra (ej. "LL") hay que retirar la mano un momento.** Uso `=== 10` y no
  `>= 10` para que, si mantengo la letra, no se añada sin parar.
- **Confianza de cada letra = media de sus 10 frames**, y la confianza media de la traducción
  es la media de sus letras (los espacios no cuentan).
- **En "Subir imagen" se guarda la letra con más confianza** de la foto (`texto` = esa letra,
  `confianza_media` = su confianza). Una foto = un signo.
- **Vídeo sin efecto espejo**: lo muestro tal cual lo da la cámara para que las cajas cuadren
  sin tener que voltear coordenadas.
- **Los canvas se ajustan al tamaño del vídeo en cada frame**: la webcam a veces tarda en dar
  su resolución real, y así las cajas siempre cuadran.
- **Rotación EXIF** (cambio en `backend/detector.py`): las fotos del móvil guardan el giro en
  los metadatos EXIF. El navegador lo aplica al mostrarlas, pero Pillow no, así que el modelo
  veía la foto girada y las cajas no coincidían. Ahora uso `ImageOps.exif_transpose`.
- **Valido el tipo y el tamaño también en el navegador**, para avisar antes de enviar nada.
  El servidor lo sigue validando igualmente (nunca me fío solo del cliente).
- **Cerrar sesión solo borra el token del navegador** (no hay endpoint de logout porque no lo
  pedía la fase 2). Si el servidor responde 401 a un token, `llamarApi` cierra la sesión sola.
- **La cámara en el móvil necesita https**: los navegadores solo permiten `getUserMedia` en
  `localhost` o con https. Desde el móvil por la IP del ordenador solo va "Subir imagen", y la
  página lo avisa con un mensaje. Se resolverá al desplegar con https.
- **El aviso del modelo** ("reconoce el alfabeto dactilológico ASL (A-Z) con una sola mano")
  está en el pie de las 3 páginas.
- **Accesibilidad**: `label` en todos los campos, botones de al menos 48 px de alto, letra base
  de 18 px, colores con buen contraste, contorno naranja visible al navegar con el teclado,
  `aria-live` en el texto traducido y en los resultados, `role="alert"` en los errores,
  `aria-selected` en las pestañas y `aria-label` en los botones de borrar del historial.

## Pruebas que he hecho

He arrancado el servidor con una base de datos de prueba y he controlado un **Chrome headless**
(sin ventana) desde un script, usando el protocolo de DevTools. Son 55 comprobaciones y han
salido todas bien, sin ningún error de JavaScript en la consola:

- las 4 rutas (`/`, `/index.html`, `/historial.html`, `/cuenta.html`) cargan con su CSS y con el menú marcado;
- sin sesión: el botón de guardar está oculto y el historial pide iniciar sesión;
- registro → login automático → página Traducir con "Hola, Prueba" y el token en `localStorage`;
- subir la foto de una **Y** → "Letra detectada: «Y» con un 100 %", caja verde dibujada → guardar;
- una foto negra no da ninguna letra, y un `.txt` da error de formato;
- webcam con la **cámara falsa de Chrome**: llegan detecciones cada 300 ms (~45 ms del modelo),
  y al cambiar de pestaña se apaga;
- formación de palabras (simulando lo que devolvería el modelo): 9 frames no añaden nada, el
  10.º sí, mantener la letra no la repite, cambiar de letra reinicia la cuenta, retirar la mano
  permite repetir, Borrar/Espacio/Limpiar funcionan, y guarda "HOLA Y" con una confianza media del 76 %;
- historial: salen las 2 traducciones (la más nueva primero), borrar una funciona y sigue borrada al recargar;
- cerrar sesión, email repetido, contraseña incorrecta y login correcto;
- un token falso en `localStorage` → el servidor responde 401 y se cierra la sesión sola.

También he revisado capturas en móvil (375 px), tablet (768 px) y escritorio (1280 px).
Lo único que no he podido comprobar es la imagen real de la webcam: la cámara falsa de Chrome
headless no muestra imagen, por eso están arriba los pasos para probarla.

## 5 preguntas típicas del tribunal

**1. ¿Cómo funciona la detección en tiempo real si el modelo está en el servidor?**
No envío vídeo, envío fotos. Cada 300 ms copio el frame actual del `<video>` a un canvas, lo
convierto a JPEG y lo mando a `POST /api/detectar` con `fetch`. El servidor contesta en unos
45 ms con las cajas, y las dibujo en otro canvas colocado encima del vídeo con
`position: absolute`. Como cada frame tarda bastante menos de 300 ms, se ve casi en directo.

**2. ¿Cómo formas las palabras? ¿Por qué 10 frames?**
Cuento cuántos frames seguidos sale la misma letra. Con 10 (unos 3 segundos a 300 ms por frame)
la añado. Sirve para filtrar errores: mientras muevo la mano de una letra a otra, el modelo
puede ver una letra equivocada durante 1 o 2 frames, pero difícilmente 10 seguidos. Como la
añado al llegar exactamente a 10, mantener la mano no la repite; para repetirla la retiro.

**3. ¿Dónde guardas la sesión y qué pasa si alguien la manipula?**
El token que devuelve el login lo guardo en `localStorage`, y `llamarApi()` lo envía en la
cabecera `Authorization: Bearer`. Si alguien lo cambia a mano, el servidor no encuentra a ningún
usuario con ese token y responde 401; entonces el frontend borra la sesión. La seguridad está
en el servidor: aunque alguien tocara el JavaScript, el backend solo le devuelve y le deja
borrar lo que pertenece al usuario de ese token.

**4. ¿Qué significa mobile-first y cómo lo has aplicado?**
Escribo primero los estilos para la pantalla más pequeña (una columna, botones en 2 columnas,
el nombre del usuario en su propia línea) y con `@media (min-width: 600px)` y
`@media (min-width: 900px)` voy añadiendo cambios para pantallas más grandes: en escritorio la
cámara queda a la izquierda y el texto a la derecha con CSS Grid. Lo he comprobado con capturas
a 375, 768 y 1280 px.

**5. ¿Cómo evitas que un texto malicioso guardado en el historial ejecute código (XSS)?**
En el historial creo los elementos con `document.createElement` y pongo el texto con
`textContent`, nunca con `innerHTML`. Así, si alguien guardara `<script>…</script>` como texto,
se vería literalmente en pantalla y no se ejecutaría.
