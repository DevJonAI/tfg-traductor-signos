// comun.js
// Código que comparten las 3 páginas: la sesión (token en localStorage),
// la función para llamar a la API y el menú de navegación.
// Lo cargo en cada página ANTES de su JS propio, así todas pueden usar estas funciones.

// ---------- Sesión ----------
// Guardo el token y el nombre en localStorage: así siguen ahí aunque cierre la pestaña.

function obtenerToken() {
    return localStorage.getItem("token");
}

function obtenerNombre() {
    return localStorage.getItem("nombre");
}

function haySesion() {
    return obtenerToken() !== null;
}

function guardarSesion(token, nombre) {
    localStorage.setItem("token", token);
    localStorage.setItem("nombre", nombre);
}

function cerrarSesion() {
    localStorage.removeItem("token");
    localStorage.removeItem("nombre");
}

// ---------- Llamadas a la API ----------
// Una sola función para todas las peticiones. Se encarga de:
//  - poner la cabecera Authorization si hay sesión
//  - mandar el cuerpo como JSON, o como FormData si es una imagen
//  - lanzar un error con el mensaje del servidor si algo va mal
async function llamarApi(ruta, metodo = "GET", cuerpo = null) {
    const opciones = { method: metodo, headers: {} };

    const token = obtenerToken();
    if (token) {
        opciones.headers["Authorization"] = "Bearer " + token;
    }

    if (cuerpo instanceof FormData) {
        // Con FormData no pongo Content-Type: el navegador lo pone solo (multipart/form-data)
        opciones.body = cuerpo;
    } else if (cuerpo !== null) {
        opciones.headers["Content-Type"] = "application/json";
        opciones.body = JSON.stringify(cuerpo);
    }

    const respuesta = await fetch("/api" + ruta, opciones);

    // Intento leer el JSON de la respuesta (si no trae JSON, se queda en null)
    let datos = null;
    try {
        datos = await respuesta.json();
    } catch (e) {
        datos = null;
    }

    if (!respuesta.ok) {
        // Si el servidor dice 401 teniendo token, es que el token ya no vale: cierro la sesión
        if (respuesta.status === 401 && token) {
            cerrarSesion();
        }
        throw new Error(textoDelError(datos));
    }
    return datos;
}

// FastAPI manda el error en "detail". Puede ser un texto (mis errores 400/401/404)
// o una lista (los errores 422 que genera él solo cuando falta un campo).
function textoDelError(datos) {
    if (datos && typeof datos.detail === "string") {
        return datos.detail;
    }
    if (datos && Array.isArray(datos.detail)) {
        return "Los datos enviados no son válidos";
    }
    return "No se pudo conectar con el servidor";
}

// ---------- Mensajes en pantalla ----------
// tipo es "error" o "exito". Si el texto está vacío, escondo el mensaje.
function mostrarMensaje(elemento, texto, tipo) {
    elemento.textContent = texto;
    elemento.className = "mensaje " + tipo;
    elemento.hidden = texto === "";
}

// ---------- Menú ----------
// El HTML del menú está en cada página. Aquí solo marco el enlace de la página
// actual y muestro el nombre del usuario si ha iniciado sesión.
function prepararMenu() {
    // location.pathname es, por ejemplo, "/historial.html". En la portada es "/".
    let pagina = location.pathname.split("/").pop();
    if (pagina === "") {
        pagina = "index.html";
    }

    const enlaces = document.querySelectorAll(".menu-enlaces a");
    for (const enlace of enlaces) {
        if (enlace.getAttribute("href") === pagina) {
            enlace.classList.add("activo");
            enlace.setAttribute("aria-current", "page");
        }
    }

    const zonaUsuario = document.getElementById("menu-usuario");
    if (haySesion()) {
        zonaUsuario.textContent = "Hola, " + obtenerNombre();
    } else {
        zonaUsuario.textContent = "Sin sesión iniciada";
    }
}

prepararMenu();
