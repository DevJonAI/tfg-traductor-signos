// historial.js
// Pido mis traducciones a GET /api/historial y pinto una tarjeta por cada una,
// con un botón para borrarla (DELETE /api/traducciones/{id}).

const lista = document.getElementById("lista");
const estado = document.getElementById("estado");
const mensaje = document.getElementById("mensaje");

// La fecha viene como "2026-12-13T14:52:15": la paso a formato español
function formatearFecha(textoFecha) {
    return new Date(textoFecha).toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" });
}

// Creo la tarjeta de una traducción.
// Uso textContent y no innerHTML: así, si alguien guardara un texto con etiquetas HTML,
// se vería como texto normal y no se ejecutaría nada (evito ataques XSS).
function crearTarjeta(traduccion) {
    const tarjeta = document.createElement("li");
    tarjeta.className = "tarjeta";

    const texto = document.createElement("span");
    texto.className = "historial-texto";
    texto.textContent = traduccion.texto;

    const datos = document.createElement("span");
    datos.className = "historial-datos";
    const origen = traduccion.origen === "webcam" ? "Webcam" : "Imagen";
    datos.textContent = origen + " · " + formatearFecha(traduccion.fecha) +
        " · " + traduccion.num_letras + " letras · Confianza media " +
        Math.round(traduccion.confianza_media * 100) + " %";

    const botonBorrar = document.createElement("button");
    botonBorrar.type = "button";
    botonBorrar.className = "boton-peligro";
    botonBorrar.textContent = "Borrar";
    // aria-label para que un lector de pantalla diga qué se borra, no solo "Borrar"
    botonBorrar.setAttribute("aria-label", "Borrar la traducción " + traduccion.texto);
    botonBorrar.addEventListener("click", () => borrar(traduccion.id, tarjeta));

    tarjeta.append(texto, datos, botonBorrar);
    return tarjeta;
}

async function borrar(id, tarjeta) {
    if (!confirm("¿Seguro que quieres borrar esta traducción?")) {
        return;
    }
    try {
        await llamarApi("/traducciones/" + id, "DELETE");
        tarjeta.remove();
        mostrarMensaje(mensaje, "Traducción borrada.", "exito");
        pintarContador();
    } catch (error) {
        mostrarMensaje(mensaje, error.message, "error");
    }
}

// Escribo cuántas traducciones hay (cuento las tarjetas que hay en la lista)
function pintarContador() {
    const total = lista.children.length;
    if (total === 0) {
        estado.textContent = "Todavía no has guardado ninguna traducción.";
    } else if (total === 1) {
        estado.textContent = "Tienes 1 traducción guardada.";
    } else {
        estado.textContent = "Tienes " + total + " traducciones guardadas.";
    }
}

async function cargarHistorial() {
    // Sin sesión no tiene sentido pedir nada: enseño el aviso con el enlace a Cuenta
    if (!haySesion()) {
        document.getElementById("aviso-sin-sesion").hidden = false;
        return;
    }

    estado.textContent = "Cargando…";
    try {
        const traducciones = await llamarApi("/historial");
        lista.innerHTML = "";
        for (const traduccion of traducciones) {
            lista.append(crearTarjeta(traduccion));
        }
        pintarContador();
    } catch (error) {
        estado.textContent = "";
        mostrarMensaje(mensaje, error.message, "error");
        // Si el token ya no valía, llamarApi ha cerrado la sesión: enseño el aviso
        if (!haySesion()) {
            document.getElementById("aviso-sin-sesion").hidden = false;
        }
    }
}

cargarHistorial();
