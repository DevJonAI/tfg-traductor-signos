// traducir.js
// Página principal. Tiene dos pestañas:
//  - Webcam: cada 300 ms mando un frame al servidor, dibujo las cajas y voy formando el texto.
//  - Subir imagen: mando una foto, la dibujo con sus cajas y puedo guardar la letra.

// Cuántos frames seguidos tiene que salir la misma letra para añadirla al texto.
// Con 6 frames y un frame cada 300 ms son unos 2 segundos con la mano quieta.
// Lo tenía en 10, pero probándolo en el móvil se hacía demasiado lento.
const FRAMES_PARA_ACEPTAR = 6;
// Cada cuánto capturo un frame de la webcam (en milisegundos)
const INTERVALO_MS = 300;

// ---------- Dibujar cajas (lo uso en las dos pestañas) ----------
// Recibe el contexto de un canvas y la lista de detecciones que devuelve /api/detectar.
// Las coordenadas de las cajas vienen en píxeles de la imagen enviada, y el canvas tiene
// ese mismo tamaño, así que puedo dibujarlas tal cual.
// (En la webcam antes las paso a coordenadas de pantalla con recolocarCajas)
function dibujarCajas(ctx, detecciones) {
    // El grosor y la letra dependen del tamaño de la imagen, para que se vean igual en todas
    const grosor = Math.max(2, Math.round(ctx.canvas.width / 200));
    const tamanoLetra = Math.max(16, Math.round(ctx.canvas.width / 25));
    ctx.lineWidth = grosor;
    ctx.font = "bold " + tamanoLetra + "px sans-serif";

    for (const deteccion of detecciones) {
        const [x1, y1, x2, y2] = deteccion.caja;
        const etiqueta = deteccion.letra + " " + Math.round(deteccion.confianza * 100) + "%";

        // El rectángulo de la caja
        ctx.strokeStyle = "#00e676";
        ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);

        // La etiqueta con fondo verde encima de la caja (si no cabe arriba, la pongo dentro)
        const altoEtiqueta = tamanoLetra + 8;
        const anchoEtiqueta = ctx.measureText(etiqueta).width + 12;
        const yEtiqueta = Math.max(0, y1 - altoEtiqueta);
        ctx.fillStyle = "#00e676";
        ctx.fillRect(x1, yEtiqueta, anchoEtiqueta, altoEtiqueta);
        ctx.fillStyle = "#000000";
        ctx.fillText(etiqueta, x1 + 6, yEtiqueta + tamanoLetra);
    }
}

// Convierto un número entre 0 y 1 en un porcentaje sin decimales
function porcentaje(valor) {
    return Math.round(valor * 100) + " %";
}

// ======================================================================
// ---------- Pestaña "Webcam" ----------
// ======================================================================

const video = document.getElementById("video");
const lienzoCajas = document.getElementById("lienzo-cajas");
const ctxCajas = lienzoCajas.getContext("2d");
const avisoCamara = document.getElementById("aviso-camara");
const botonCamara = document.getElementById("boton-camara");
const estadoWebcam = document.getElementById("estado-webcam");
const textoTraducido = document.getElementById("texto-traducido");
const letraActual = document.getElementById("letra-actual");
const indicadorLetra = document.getElementById("indicador-letra");
const barraRelleno = document.getElementById("barra-relleno");
const indicadorConfianza = document.getElementById("indicador-confianza");
const botonCambiarCamara = document.getElementById("boton-cambiar-camara");
const botonEspacio = document.getElementById("boton-espacio");
const botonBorrar = document.getElementById("boton-borrar");
const botonLimpiar = document.getElementById("boton-limpiar");
const botonGuardar = document.getElementById("boton-guardar");
const mensajeWebcam = document.getElementById("mensaje-webcam");

// Canvas que no se ve: lo uso solo para sacar la foto de cada frame del vídeo
const lienzoCaptura = document.createElement("canvas");

let camara = null;              // el stream de la webcam (null si está apagada)
let intervalo = null;           // el temporizador de setInterval
let esperandoRespuesta = false; // true mientras el servidor no ha contestado al frame anterior
// Qué cámara pido: "user" es la frontal (la de los selfis) y "environment" la trasera.
// En el ordenador solo hay una webcam y el navegador usa esa sin más.
let modoCamara = "user";

// ---------- Recuadro guía ----------
// En las fotos del dataset la mano ocupa casi toda la imagen, pero en la webcam sale pequeña
// y con mucho fondo, y así el modelo casi no detecta nada. Por eso pinto un cuadrado en el
// centro del vídeo, le pido al usuario que ponga la mano ahí y SOLO mando ese trozo.
const TAMANO_RECUADRO = 0.7;  // el lado del cuadrado es el 70 % del lado más corto del vídeo
const LADO_ENVIO = 640;       // el recorte lo mando a 640x640, el tamaño con el que entrené

// Calculo dónde está el cuadrado (en píxeles del vídeo) a partir del tamaño del vídeo
function calcularRecuadro() {
    const ancho = video.videoWidth;
    const alto = video.videoHeight;
    const lado = Math.round(Math.min(ancho, alto) * TAMANO_RECUADRO);
    return {
        x: Math.round((ancho - lado) / 2),  // centrado en horizontal
        y: Math.round((alto - lado) / 2),   // centrado en vertical
        lado: lado,
    };
}

// Pinto el cuadrado guía (discontinuo y blanco) con el texto "Pon la mano aquí"
function dibujarRecuadro(ctx, recuadro) {
    const tamanoLetra = Math.max(16, Math.round(recuadro.lado / 14));
    ctx.setLineDash([12, 8]);
    ctx.lineWidth = Math.max(2, Math.round(ctx.canvas.width / 250));
    ctx.strokeStyle = "#ffffff";
    ctx.strokeRect(recuadro.x, recuadro.y, recuadro.lado, recuadro.lado);
    ctx.setLineDash([]);  // lo vuelvo a dejar continuo para las cajas

    ctx.font = "bold " + tamanoLetra + "px sans-serif";
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.fillText("Pon la mano aquí", recuadro.x + recuadro.lado / 2, recuadro.y + tamanoLetra + 8);
    ctx.textAlign = "left";  // lo dejo como estaba para las etiquetas de las cajas
}

// Las cajas que devuelve el servidor están en coordenadas del recorte de 640x640.
// Para dibujarlas sobre el vídeo hago dos cosas:
//  1. Escalo: el recorte medía "lado" píxeles y lo mandé a 640, así que multiplico por lado/640.
//  2. Sumo la posición del recuadro: la esquina (0,0) del recorte es la (x,y) del recuadro.
function recolocarCajas(detecciones, recuadro) {
    const escala = recuadro.lado / LADO_ENVIO;
    const recolocadas = [];
    for (const deteccion of detecciones) {
        const [x1, y1, x2, y2] = deteccion.caja;
        recolocadas.push({
            letra: deteccion.letra,
            confianza: deteccion.confianza,
            caja: [
                recuadro.x + x1 * escala,
                recuadro.y + y1 * escala,
                recuadro.x + x2 * escala,
                recuadro.y + y2 * escala,
            ],
        });
    }
    return recolocadas;
}

// Para la formación de palabras
let ultimaLetra = null;  // la letra que estoy viendo ahora
let repeticiones = 0;    // cuántos frames seguidos llevo viéndola
let sumaConfianza = 0;   // suma de sus confianzas (para sacar la media de esos frames)
let confianzaActual = null; // la confianza de la letra en el último frame (para el indicador)

// El texto que llevo formado y la confianza de cada letra (para la confianza media)
let texto = "";
let confianzas = [];

async function encenderCamara() {
    // navigator.mediaDevices solo existe en "contextos seguros": https o localhost
    if (!navigator.mediaDevices) {
        mostrarMensaje(mensajeWebcam, "La cámara solo funciona abriendo la web desde localhost o con https.", "error");
        return;
    }

    try {
        camara = await navigator.mediaDevices.getUserMedia({
            // facingMode así (sin "exact") es una preferencia: si no hay esa cámara, usa otra
            video: { facingMode: modoCamara, width: { ideal: 640 }, height: { ideal: 480 } },
            audio: false,
        });
    } catch (error) {
        mostrarMensaje(mensajeWebcam, "No se pudo abrir la cámara. Comprueba que le has dado permiso al navegador.", "error");
        return;
    }

    video.srcObject = camara;
    await video.play();

    mostrarMensaje(mensajeWebcam, "", "");
    avisoCamara.hidden = true;
    botonCamara.textContent = "Parar cámara";
    intervalo = setInterval(detectarFrame, INTERVALO_MS);
}

function apagarCamara() {
    clearInterval(intervalo);
    intervalo = null;
    if (camara) {
        // Paro cada pista del stream: así se apaga también la lucecita de la webcam
        camara.getTracks().forEach((pista) => pista.stop());
        camara = null;
    }
    video.srcObject = null;
    ctxCajas.clearRect(0, 0, lienzoCajas.width, lienzoCajas.height);
    avisoCamara.hidden = false;
    botonCamara.textContent = "Activar cámara";
    letraActual.textContent = "";
    estadoWebcam.textContent = "";
    reiniciarRacha();
}

async function detectarFrame() {
    // Si el servidor todavía no ha contestado al frame anterior, me salto este.
    // Así no se acumulan peticiones si el ordenador es lento.
    if (esperandoRespuesta) {
        return;
    }
    esperandoRespuesta = true;

    // El canvas de las cajas tiene que medir lo mismo que el vídeo para que cuadren.
    // Lo compruebo en cada frame porque la webcam a veces tarda en dar su tamaño real
    // (y al cambiar de cámara el tamaño puede ser otro).
    if (lienzoCajas.width !== video.videoWidth || lienzoCajas.height !== video.videoHeight) {
        lienzoCajas.width = video.videoWidth;
        lienzoCajas.height = video.videoHeight;
    }

    // Recorto SOLO el recuadro guía y lo estiro a 640x640 en el canvas oculto.
    // drawImage(origen, x, y, ancho, alto, destinoX, destinoY, destinoAncho, destinoAlto):
    // los 4 primeros números dicen qué trozo del vídeo cojo y los 4 últimos dónde lo pinto.
    const recuadro = calcularRecuadro();
    lienzoCaptura.width = LADO_ENVIO;
    lienzoCaptura.height = LADO_ENVIO;
    lienzoCaptura.getContext("2d").drawImage(
        video,
        recuadro.x, recuadro.y, recuadro.lado, recuadro.lado,
        0, 0, LADO_ENVIO, LADO_ENVIO
    );
    const jpeg = await new Promise((resolver) => lienzoCaptura.toBlob(resolver, "image/jpeg", 0.9));

    const formulario = new FormData();
    formulario.append("imagen", jpeg, "frame.jpg");

    const inicio = performance.now();
    try {
        const datos = await llamarApi("/detectar", "POST", formulario);
        // Si mientras esperaba han parado la cámara, no pinto nada
        if (camara === null) {
            return;
        }
        const total = Math.round(performance.now() - inicio);
        estadoWebcam.textContent = "Modelo: " + datos.tiempo_ms + " ms · Total (ida y vuelta): " + total + " ms";

        ctxCajas.clearRect(0, 0, lienzoCajas.width, lienzoCajas.height);
        dibujarRecuadro(ctxCajas, recuadro);
        dibujarCajas(ctxCajas, recolocarCajas(datos.detecciones, recuadro));
        // El servidor las devuelve ordenadas por confianza: la primera es la más probable
        procesarLetra(datos.detecciones[0]);
    } catch (error) {
        estadoWebcam.textContent = "Error: " + error.message;
    } finally {
        esperandoRespuesta = false;
    }
}

// ---------- Formación de palabras ----------
function reiniciarRacha() {
    ultimaLetra = null;
    repeticiones = 0;
    sumaConfianza = 0;
    confianzaActual = null;
    pintarIndicador();
}

// Pinto la letra en grande, su confianza en este frame y lleno la barra según
// los frames que llevo de esa letra
function pintarIndicador() {
    if (ultimaLetra === null) {
        indicadorLetra.textContent = "–";
        indicadorConfianza.textContent = "Confianza: –";
    } else {
        indicadorLetra.textContent = ultimaLetra;
        indicadorConfianza.textContent = "Confianza: " + porcentaje(confianzaActual);
    }
    // Math.min para que la barra no pase del 100 % si sigo haciendo la letra
    const progreso = Math.min(repeticiones, FRAMES_PARA_ACEPTAR) / FRAMES_PARA_ACEPTAR;
    barraRelleno.style.width = (progreso * 100) + "%";
    barraRelleno.classList.toggle("completa", repeticiones >= FRAMES_PARA_ACEPTAR);
}

function procesarLetra(deteccion) {
    // Si en este frame no hay ninguna letra, la cuenta vuelve a empezar
    if (!deteccion) {
        reiniciarRacha();
        letraActual.textContent = "No veo ninguna letra";
        return;
    }

    if (deteccion.letra === ultimaLetra) {
        repeticiones++;
        sumaConfianza += deteccion.confianza;
    } else {
        // Ha cambiado la letra: empiezo a contar desde 1
        ultimaLetra = deteccion.letra;
        repeticiones = 1;
        sumaConfianza = deteccion.confianza;
    }
    confianzaActual = deteccion.confianza;

    // Uso === y no >= para añadirla UNA sola vez aunque siga haciendo la misma letra.
    // Para repetir una letra (por ejemplo "LL") hay que quitar la mano un momento.
    if (repeticiones === FRAMES_PARA_ACEPTAR) {
        anadirLetra(ultimaLetra, sumaConfianza / FRAMES_PARA_ACEPTAR);
    }

    if (repeticiones >= FRAMES_PARA_ACEPTAR) {
        letraActual.textContent = "«" + ultimaLetra + "» añadida. Para repetirla, retira la mano un momento.";
    } else {
        letraActual.textContent = "Mantén la «" + ultimaLetra + "»: " + repeticiones + "/" + FRAMES_PARA_ACEPTAR;
    }
    pintarIndicador();
}

function anadirLetra(letra, confianza) {
    texto += letra;
    confianzas.push(confianza);
    pintarTexto();
}

function pintarTexto() {
    textoTraducido.textContent = texto;
    // Solo dejo pulsar los botones cuando tienen sentido
    botonBorrar.disabled = texto === "";
    botonLimpiar.disabled = texto === "";
    botonEspacio.disabled = texto === "" || texto.endsWith(" ");
    botonGuardar.disabled = confianzas.length === 0;
}

function calcularConfianzaMedia() {
    let suma = 0;
    for (const confianza of confianzas) {
        suma += confianza;
    }
    return Math.round((suma / confianzas.length) * 1000) / 1000;
}

botonCamara.addEventListener("click", () => {
    if (camara) {
        apagarCamara();
    } else {
        encenderCamara();
    }
});

// Cambiar entre la cámara frontal y la trasera.
// No se puede cambiar la cámara de un stream que ya está abierto: apago la actual
// y la vuelvo a encender pidiendo la otra.
botonCambiarCamara.addEventListener("click", async () => {
    if (modoCamara === "user") {
        modoCamara = "environment";
    } else {
        modoCamara = "user";
    }
    if (camara) {
        apagarCamara();
        await encenderCamara();
    }
});

botonEspacio.addEventListener("click", () => {
    texto += " ";
    pintarTexto();
});

botonBorrar.addEventListener("click", () => {
    // Si lo último es un espacio solo quito el espacio; si es una letra, quito también su confianza
    if (!texto.endsWith(" ")) {
        confianzas.pop();
    }
    texto = texto.slice(0, -1);
    pintarTexto();
});

botonLimpiar.addEventListener("click", () => {
    texto = "";
    confianzas = [];
    pintarTexto();
});

botonGuardar.addEventListener("click", async () => {
    try {
        // num_letras no lo mando: lo calcula el servidor a partir del texto
        await llamarApi("/traducciones", "POST", {
            texto: texto,
            origen: "webcam",
            confianza_media: calcularConfianzaMedia(),
        });
        mostrarMensaje(mensajeWebcam, "Traducción guardada. La tienes en Historial.", "exito");
        texto = "";
        confianzas = [];
        pintarTexto();
    } catch (error) {
        mostrarMensaje(mensajeWebcam, error.message, "error");
    }
});

// ======================================================================
// ---------- Pestaña "Subir imagen" ----------
// ======================================================================

const TIPOS_PERMITIDOS = ["image/jpeg", "image/png", "image/webp"];
const TAMANO_MAXIMO = 5 * 1024 * 1024;

const entradaImagen = document.getElementById("entrada-imagen");
const lienzoImagen = document.getElementById("lienzo-imagen");
const ctxImagen = lienzoImagen.getContext("2d");
const resultadoImagen = document.getElementById("resultado-imagen");
const botonGuardarImagen = document.getElementById("boton-guardar-imagen");
const mensajeImagen = document.getElementById("mensaje-imagen");

// La mejor detección de la última foto (es lo que guardo)
let deteccionImagen = null;

entradaImagen.addEventListener("change", async () => {
    const archivo = entradaImagen.files[0];
    deteccionImagen = null;
    botonGuardarImagen.disabled = true;
    resultadoImagen.textContent = "";
    mostrarMensaje(mensajeImagen, "", "");
    if (!archivo) {
        return;
    }

    // Compruebo lo mismo que el servidor, así aviso antes de enviar nada
    if (!TIPOS_PERMITIDOS.includes(archivo.type)) {
        mostrarMensaje(mensajeImagen, "Formato no permitido: elige una imagen JPG, PNG o WEBP", "error");
        lienzoImagen.hidden = true;
        return;
    }
    if (archivo.size > TAMANO_MAXIMO) {
        mostrarMensaje(mensajeImagen, "La imagen pesa más de 5 MB", "error");
        lienzoImagen.hidden = true;
        return;
    }

    try {
        // Dibujo la foto en el canvas a su tamaño real (el CSS la encoge para que quepa)
        const imagen = await createImageBitmap(archivo);
        lienzoImagen.width = imagen.width;
        lienzoImagen.height = imagen.height;
        ctxImagen.drawImage(imagen, 0, 0);
        lienzoImagen.hidden = false;

        resultadoImagen.textContent = "Analizando la imagen…";
        const formulario = new FormData();
        formulario.append("imagen", archivo);
        const datos = await llamarApi("/detectar", "POST", formulario);

        dibujarCajas(ctxImagen, datos.detecciones);

        if (datos.detecciones.length === 0) {
            resultadoImagen.textContent = "No he encontrado ninguna letra en la imagen (" + datos.tiempo_ms + " ms).";
            return;
        }
        deteccionImagen = datos.detecciones[0];
        resultadoImagen.textContent = "Letra detectada: «" + deteccionImagen.letra + "» con un " +
            porcentaje(deteccionImagen.confianza) + " de confianza (" + datos.tiempo_ms + " ms).";
        botonGuardarImagen.disabled = false;
    } catch (error) {
        resultadoImagen.textContent = "";
        mostrarMensaje(mensajeImagen, error.message, "error");
    }
});

botonGuardarImagen.addEventListener("click", async () => {
    try {
        await llamarApi("/traducciones", "POST", {
            texto: deteccionImagen.letra,
            origen: "imagen",
            confianza_media: deteccionImagen.confianza,
        });
        mostrarMensaje(mensajeImagen, "Traducción guardada. La tienes en Historial.", "exito");
        botonGuardarImagen.disabled = true;
    } catch (error) {
        mostrarMensaje(mensajeImagen, error.message, "error");
    }
});

// ---------- Pestañas ----------
const pestanaWebcam = document.getElementById("pestana-webcam");
const pestanaImagen = document.getElementById("pestana-imagen");

function elegirPestana(esWebcam) {
    pestanaWebcam.setAttribute("aria-selected", esWebcam);
    pestanaImagen.setAttribute("aria-selected", !esWebcam);
    document.getElementById("panel-webcam").hidden = !esWebcam;
    document.getElementById("panel-imagen").hidden = esWebcam;
    // Si me voy a la pestaña de imagen, apago la cámara para no seguir enviando frames
    if (!esWebcam && camara) {
        apagarCamara();
    }
}

pestanaWebcam.addEventListener("click", () => elegirPestana(true));
pestanaImagen.addEventListener("click", () => elegirPestana(false));

// ======================================================================
// ---------- Al cargar la página ----------
// ======================================================================

// Los botones de guardar solo se ven con sesión; si no, enseño un enlace a Cuenta
const conSesion = haySesion();
botonGuardar.hidden = !conSesion;
botonGuardarImagen.hidden = !conSesion;
document.getElementById("aviso-sesion-webcam").hidden = conSesion;
document.getElementById("aviso-sesion-imagen").hidden = conSesion;

pintarTexto();
