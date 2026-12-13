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

---

## Cambios después de probarlo en el móvil (R05F01)

Al probar la webcam desde el móvil, detectaba letras pero costaba mucho usarla. He cambiado
cuatro cosas, todas en el frontend (el backend no se toca):

1. **Modo espejo con la cámara frontal.** Antes el vídeo salía "al revés" (si movía la mano a
   la derecha, en pantalla iba a la izquierda) y era muy difícil colocarla. Ahora, con la
   cámara frontal, el vídeo se ve como un espejo normal. Con la trasera se ve tal cual.
   *Esto sustituye la decisión anterior de "Vídeo sin efecto espejo".*
2. **Botón «Cambiar cámara»** para pasar de la frontal a la trasera y al revés.
3. **Indicador grande debajo del vídeo** con la letra que se está viendo ahora mismo y una
   barra que se va llenando hasta que la letra se añade (y entonces se pone verde). Antes esto
   era una línea de texto pequeña en la tarjeta de la derecha, y en el móvil quedaba debajo
   del todo, fuera de la pantalla.
4. **6 frames en vez de 10** para aceptar una letra (unos 2 segundos en vez de 3). El número
   está en la constante `FRAMES_PARA_ACEPTAR` al principio de `traducir.js`, así lo puedo
   ajustar en un solo sitio.

### Archivos que he tocado

| Archivo | Cambio |
|---|---|
| `frontend/index.html` | Indicador (letra grande + barra) debajo del vídeo y botón «Cambiar cámara» al lado de «Activar cámara». Quito la línea "Viendo «Y»" de la tarjeta del texto porque ahora va dentro del indicador. |
| `frontend/css/estilos.css` | Clase `.espejo` (`transform: scaleX(-1)`), estilos del indicador y de la barra, y los dos botones de la cámara en dos columnas. |
| `frontend/js/traducir.js` | Constante `FRAMES_PARA_ACEPTAR = 6`, variable `modoCamara`, `facingMode` en `getUserMedia`, parámetro `espejo` en `dibujarCajas()`, función `pintarIndicador()` y el botón de cambiar cámara. |
| `CLAUDE.md` | La regla de formación de palabras pasa de 10 a 6 frames. |

### Cómo funciona el espejo (lo más importante de explicar)

Hay **tres cosas** distintas y solo volteo una de ellas:

- **El vídeo que se ve**: lo volteo con CSS, `transform: scaleX(-1)`. Solo cambia cómo se
  pinta en pantalla, los píxeles del vídeo siguen igual.
- **El frame que mando al servidor**: **no** se voltea. Sale de `drawImage(video, ...)`, que
  copia el vídeo original sin el CSS. Así el modelo recibe la imagen tal como la da la
  cámara (que es como se entrenó: una L hecha con la mano derecha sigue siendo esa L).
- **Las cajas**: el servidor me las devuelve en coordenadas de la imagen sin voltear, pero el
  vídeo de debajo está volteado. Si las dibujara tal cual, la caja saldría en el lado
  contrario a la mano. Así que, al dibujar, volteo la x de cada caja:
  `x nueva = ancho − x`. Como al voltear la izquierda pasa a ser la derecha, el nuevo `x1`
  sale de `x2` y el nuevo `x2` sale de `x1`. La `y` no cambia.

¿Por qué no volteo también el canvas con CSS, que sería una línea? Porque entonces el texto de
las etiquetas ("L 92%") también saldría en espejo y no se leería. Volteando solo las
coordenadas, la caja cuadra con la mano y el texto se escribe normal.

### Cómo cambio de cámara

`getUserMedia` recibe `facingMode: "user"` (frontal) o `"environment"` (trasera). Lo paso sin
`exact`, así que es una preferencia: en el ordenador, que solo tiene una webcam, la usa sin
dar error. Una cámara ya abierta no se puede cambiar, así que el botón apaga la cámara
(`apagarCamara()`) y la vuelve a encender pidiendo la otra. El espejo se activa solo cuando
`modoCamara` es `"user"`: si miro a la cámara trasera, lo que veo no es un reflejo mío.

### Cómo funciona la barra

`pintarIndicador()` se llama en cada frame. Pone la letra en grande y calcula
`progreso = repeticiones / FRAMES_PARA_ACEPTAR` (con `Math.min` para que no pase de 1), y le
pongo al relleno de la barra `width = progreso × 100 %`. Cuando llega al 100 % le añado la
clase `completa` y se pone verde. Si no se ve ninguna letra, `reiniciarRacha()` deja la barra
vacía y la letra en "–".

### Cómo probarlo

1. Con el servidor arrancado, abro **http://localhost:8000** en el ordenador y activo la
   cámara: el vídeo tiene que verse como un espejo (levanto la mano derecha y sale a la
   derecha de la pantalla).
2. Hago una letra: la caja verde tiene que quedar **encima de la mano** y el texto "L 92%" se
   tiene que leer normal, no al revés.
3. Debajo del vídeo, la letra sale en grande y la barra se llena en unos 2 segundos (6/6);
   al llenarse se pone verde y la letra aparece en el texto.
4. Si quito la mano, la barra se vacía y sale "–".
5. En el móvil (hace falta https para la cámara): pulso **Cambiar cámara**. Con la trasera el
   vídeo **no** va en espejo y las cajas siguen cuadrando. Vuelvo a pulsar y vuelve la frontal
   en espejo.

### 2 preguntas más que me pueden hacer

**¿Si el vídeo va en espejo, el modelo recibe la mano al revés?**
No. El espejo es solo CSS en el `<video>`. El frame lo saco con `drawImage`, que copia los
píxeles originales del vídeo sin aplicar el CSS, así que al servidor le llega la imagen sin
voltear. Lo único que volteo a mano son las coordenadas x de las cajas al dibujarlas.

**¿Por qué has bajado de 10 a 6 frames? ¿No habrá más errores?**
Con 10 frames (unos 3 segundos) en el móvil se hacía muy lento y cansado. Con 6 (unos 2
segundos) sigue filtrando los errores de 1 o 2 frames que salen mientras cambio de una letra a
otra, que es para lo que sirve la regla. Lo tengo en la constante `FRAMES_PARA_ACEPTAR` para
poder ajustarlo en un solo sitio si en las pruebas veo que hace falta.

---

## Segunda prueba en el móvil: recuadro guía y recorte (R05F01 + R02F01)

Con los cambios anteriores la webcam era cómoda, pero **casi no detectaba nada**. El motivo:
en las fotos del dataset con las que entrené, **la mano ocupa casi toda la imagen**. En la
webcam, en cambio, la mano sale pequeña y con mucho fondo (la habitación, la cara, etc.).
Además, YOLO reduce la imagen entera a 640 px, así que una mano pequeña se queda en muy pocos
píxeles. El modelo está viendo algo muy distinto de lo que aprendió.

### Qué he cambiado

1. **Quito el modo espejo.** El vídeo se ve tal cual con cualquier cámara y he borrado el código
   que daba la vuelta a las cajas. *Esto deshace el punto 1 de la sección anterior.* Así el
   recorte y las cajas son más fáciles de explicar: no hay que voltear nada.
2. **Recuadro guía.** Encima del vídeo pinto un cuadrado blanco discontinuo, centrado, cuyo
   lado es el **70 % del lado más corto** del vídeo, con el texto "Pon la mano aquí".
3. **Solo envío el recuadro.** Al capturar el frame recorto ese cuadrado, lo estiro a
   **640x640** y lo mando como JPEG de calidad 0.9 (antes 0.8, porque ahora la imagen es más
   pequeña y quiero que los dedos se vean nítidos).
4. **Confianza mínima 0.25** (antes 0.5), en la constante `CONFIANZA_MINIMA` de
   `backend/detector.py`. 0.25 es el valor por defecto de YOLO.
5. **El indicador muestra también la confianza** de la letra en el frame actual ("Confianza: 87 %").

### ¿Por qué recorto el recuadro?

Para que **la mano le llegue al modelo grande, como en el entrenamiento**. Si la mano ocupa
casi todo el cuadrado y solo mando el cuadrado, el modelo recibe una imagen muy parecida a las
del dataset: la mano grande y casi sin fondo. Además, lo mando a 640x640, que es el tamaño con
el que entrené, así que YOLO no tiene que reducirla y la mano conserva todo el detalle.

Es más fácil de explicar que cualquier alternativa (por ejemplo, detectar primero dónde está
la mano con otro modelo): **le pido al usuario que ponga la mano en un sitio fijo** y solo miro
ahí.

### ¿Por qué bajo la confianza mínima a 0.25?

Con la webcam las condiciones (luz, cámara, fondo) no son las del dataset, y el modelo da
confianzas más bajas aunque acierte la letra. Con 0.5 se descartaban muchas detecciones
buenas. Bajarla a 0.25 deja pasar algún error más, pero **la regla de los 6 frames seguidos lo
filtra**: una letra equivocada difícilmente sale 6 veces seguidas. Y ahora el % se ve en el
indicador, así que puedo comprobar con qué seguridad detecta cada letra.

### Cómo recoloco las cajas (lo más importante de explicar)

El servidor me devuelve las cajas en coordenadas del **recorte de 640x640**, pero yo las
dibujo encima del **vídeo entero**. La función `recolocarCajas()` hace dos pasos con cada
coordenada:

1. **Escalar:** el recuadro medía `lado` píxeles en el vídeo (por ejemplo 336 en un vídeo de
   640x480, porque 480 × 0,7 = 336) y lo estiré a 640. Para deshacerlo multiplico por
   `lado / 640`.
2. **Desplazar:** la esquina (0, 0) del recorte es la esquina (x, y) del recuadro en el vídeo,
   así que le sumo `x` a las coordenadas horizontales e `y` a las verticales.

Ejemplo con un vídeo de 640x480: el recuadro es `x = 152, y = 72, lado = 336`. Si el servidor
dice que la mano empieza en x = 320 del recorte, en el vídeo es `152 + 320 × 336/640 = 152 + 168 = 320`.

El recorte lo hago con la versión de 9 parámetros de `drawImage`:
`drawImage(video, x, y, lado, lado, 0, 0, 640, 640)`. Los cuatro primeros números dicen **qué
trozo del vídeo cojo** y los cuatro últimos **dónde y a qué tamaño lo pinto** en el canvas oculto.

### Archivos que he tocado

| Archivo | Cambio |
|---|---|
| `frontend/js/traducir.js` | Quito el espejo. Nuevas constantes `TAMANO_RECUADRO = 0.7` y `LADO_ENVIO = 640`, y funciones `calcularRecuadro()`, `dibujarRecuadro()` y `recolocarCajas()`. `detectarFrame()` recorta el recuadro y lo envía a 640x640 con calidad 0.9. El indicador muestra la confianza. |
| `frontend/index.html` | Línea "Confianza: –" en el indicador. |
| `frontend/css/estilos.css` | Quito la clase `.espejo` y añado el estilo de la línea de confianza. |
| `backend/detector.py` | `CONFIANZA_MINIMA = 0.25` con su comentario. |

La pestaña **Subir imagen** no cambia: ahí se envía la foto entera, porque en una foto
normalmente ya encuadro yo la mano.

### Cómo probarlo

1. Recargo **http://localhost:8000** (el servidor con `--reload` ya ha cogido el cambio de
   `detector.py`) y activo la cámara.
2. Tiene que salir el cuadrado blanco discontinuo en el centro con "Pon la mano aquí", y el
   vídeo **sin** efecto espejo.
3. Pongo la mano dentro del cuadrado, ocupándolo casi entero: la caja verde tiene que quedar
   encima de la mano (dentro del cuadrado), no desplazada ni más pequeña.
4. En el indicador sale la letra, "Confianza: xx %" y la barra se llena hasta 6/6.
5. Si saco la mano del cuadrado, aunque siga en el vídeo, **no** debe detectarla.
6. En el móvil, pruebo con las dos cámaras: el cuadrado sigue centrado y las cajas cuadran
   también con el vídeo en vertical.

### 2 preguntas más que me pueden hacer

**¿Por qué tu aplicación solo mira dentro de un cuadrado y no en todo el vídeo?**
Porque el modelo lo entrené con fotos en las que la mano ocupa casi toda la imagen. En la
webcam la mano salía pequeña y con mucho fondo, y casi no detectaba nada. Recortando el
cuadrado y mandándolo a 640x640, la mano llega grande, como en el entrenamiento. Es una
forma sencilla de adaptar la entrada a lo que el modelo sabe hacer, sin tener que
reentrenarlo.

**¿Bajar la confianza a 0.25 no hace que se cuelen letras equivocadas?**
En un frame suelto, sí puede pasar. Pero para añadir una letra al texto tiene que salir la
misma 6 frames seguidos, y un error casual no suele repetirse tanto. Con 0.5, en cambio, el
modelo descartaba letras correctas porque con la webcam da confianzas más bajas que con las
fotos del dataset. Además, el indicador enseña el %, así que puedo ver en directo con qué
seguridad detecta cada letra.
