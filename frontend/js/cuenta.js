// cuenta.js
// Página de cuenta: si hay sesión muestro el nombre y el botón de cerrar sesión;
// si no, muestro dos pestañas con los formularios de login y de registro.

const zonaSesion = document.getElementById("zona-sesion");
const zonaFormularios = document.getElementById("zona-formularios");
const mensaje = document.getElementById("mensaje");

const pestanaLogin = document.getElementById("pestana-login");
const pestanaRegistro = document.getElementById("pestana-registro");
const formLogin = document.getElementById("form-login");
const formRegistro = document.getElementById("form-registro");

// Enseño una zona u otra según haya sesión o no
function pintarPagina() {
    if (haySesion()) {
        document.getElementById("nombre-usuario").textContent = obtenerNombre();
        zonaSesion.hidden = false;
        zonaFormularios.hidden = true;
    } else {
        zonaSesion.hidden = true;
        zonaFormularios.hidden = false;
    }
}

// Cambio de pestaña: muestro un formulario y escondo el otro
function elegirPestana(esLogin) {
    pestanaLogin.setAttribute("aria-selected", esLogin);
    pestanaRegistro.setAttribute("aria-selected", !esLogin);
    formLogin.hidden = !esLogin;
    formRegistro.hidden = esLogin;
    mostrarMensaje(mensaje, "", "");
}

pestanaLogin.addEventListener("click", () => elegirPestana(true));
pestanaRegistro.addEventListener("click", () => elegirPestana(false));

// Hago el login y, si va bien, guardo el token y me voy a la página de traducir
async function entrar(email, password) {
    const datos = await llamarApi("/login", "POST", { email: email, password: password });
    guardarSesion(datos.token, datos.nombre);
    location.href = "index.html";
}

formLogin.addEventListener("submit", async (evento) => {
    // Evito que el formulario recargue la página (lo envío yo con fetch)
    evento.preventDefault();
    try {
        await entrar(
            document.getElementById("login-email").value,
            document.getElementById("login-password").value
        );
    } catch (error) {
        mostrarMensaje(mensaje, error.message, "error");
    }
});

formRegistro.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    const email = document.getElementById("registro-email").value;
    const password = document.getElementById("registro-password").value;
    try {
        await llamarApi("/registro", "POST", {
            nombre: document.getElementById("registro-nombre").value,
            email: email,
            password: password,
        });
        // Si el registro va bien, entro directamente con los mismos datos
        await entrar(email, password);
    } catch (error) {
        mostrarMensaje(mensaje, error.message, "error");
    }
});

// Cerrar sesión: borro el token del navegador y vuelvo a pintar la página
document.getElementById("boton-cerrar").addEventListener("click", () => {
    cerrarSesion();
    location.reload();
});

pintarPagina();
