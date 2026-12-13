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
// Si espejo es true (vídeo de la cámara frontal volteado con CSS), volteo solo la x de
// cada caja. No volteo el canvas entero porque entonces el texto saldría al revés.
function dibujarCajas(ctx, detecciones, espejo = false) {
    // El grosor y la letra dependen del tamaño de la imagen, para que se vean igual en todas
    const grosor = Math.max(2, Math.round(ctx.canvas.width / 200));
    const tamanoLetra = Math.max(16, Math.round(ctx.canvas.width / 25));
    ctx.lineWidth = grosor;
    ctx.font = "bold " + tamanoLetra + "px sans-serif";

    for (const deteccion of detecciones) {
        let [x1, y1, x2, y2] = deteccion.caja;
        if (espejo) {
            // En un espejo, lo que está a 100 px del borde izquierdo pasa a estar a 100 px
            // del borde derecho: x nueva = ancho - x. Al voltear, la izquierda de la caja
            // pasa a ser la antigua derecha, por eso el nuevo x1 sale de x2 y al revés.
            const ancho = ctx.canvas.width;
            const nuevoX1 = ancho - x2;
            const nuevoX2 = ancho - x1;
            x1 = nuevoX1;
            x2 = nuevoX2;
        }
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

// La vista va en espejo solo con la cámara frontal, como cuando te miras en un espejo
function hayEspejo() {
    return modoCamara === "user";
}

// Para la formación de palabras
let ultimaLetra = null;  // la letra que estoy viendo ahora
let repeticiones = 0;    // cuántos frames seguidos llevo viéndola
let sumaConfianza = 0;   // suma de sus confianzas (para sacar la media de esos frames)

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
    // La clase "espejo" voltea el vídeo con CSS (transform: scaleX(-1))
    video.classList.toggle("espejo", hayEspejo());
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

    // Los dos canvas tienen que medir lo mismo que el vídeo para que las cajas cuadren.
    // Lo compruebo en cada frame porque la webcam a veces tarda en dar su tamaño real.
    if (lienzoCaptura.width !== video.videoWidth || lienzoCaptura.height !== video.videoHeight) {
        lienzoCajas.width = video.videoWidth;
        lienzoCajas.height = video.videoHeight;
        lienzoCaptura.width = video.videoWidth;
        lienzoCaptura.height = video.videoHeight;
    }

    // Copio el frame actual del vídeo al canvas oculto y lo convierto en un JPEG
    lienzoCaptura.getContext("2d").drawImage(video, 0, 0, lienzoCaptura.width, lienzoCaptura.height);
    const jpeg = await new Promise((resolver) => lienzoCaptura.toBlob(resolver, "image/jpeg", 0.8));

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
        // El frame que he enviado NO va en espejo (sale del vídeo original), así que las cajas
        // vienen en coordenadas normales y las volteo al dibujarlas si la vista va en espejo
        dibujarCajas(ctxCajas, datos.detecciones, hayEspejo());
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
    pintarIndicador();
}

// Pinto la letra en grande y lleno la barra según los frames que llevo de esa letra
function pintarIndicador() {
    if (ultimaLetra === null) {
        indicadorLetra.textContent = "–";
    } else {
        indicadorLetra.textContent = ultimaLetra;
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
