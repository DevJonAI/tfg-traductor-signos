# Mapa de navegación

La web tiene 3 páginas. Las 3 llevan el mismo menú (Traducir · Historial · Cuenta), así que desde
cualquiera se puede ir a cualquiera. Lo que cambia según haya sesión o no es **lo que se ve dentro**
de cada página (no hay redirecciones automáticas por no tener sesión).

```mermaid
flowchart TB
    INICIO(("Entrar en la web<br/>/"))
    INICIO --> T

    subgraph T["index.html · Traducir"]
        direction TB
        T1["Pestañas Webcam / Subir imagen"]
        T2{"¿Hay sesión?"}
        T3["Botón «Guardar traducción» visible"]
        T4["Botón oculto + aviso<br/>«Inicia sesión para guardar»"]
        T1 --> T2
        T2 -->|"sí"| T3
        T2 -->|"no"| T4
    end

    subgraph H["historial.html · Historial"]
        direction TB
        H2{"¿Hay sesión?"}
        H3["Lista de traducciones<br/>con botón «Borrar»"]
        H4["Aviso + botón «Ir a Cuenta»<br/>(no se llama a la API)"]
        H2 -->|"sí"| H3
        H2 -->|"no"| H4
    end

    subgraph C["cuenta.html · Cuenta"]
        direction TB
        C2{"¿Hay sesión?"}
        C3["«Hola, nombre» + botón «Cerrar sesión»"]
        C4["Pestañas Iniciar sesión / Registro"]
        C2 -->|"sí"| C3
        C2 -->|"no"| C4
    end

    T <-->|"menú"| H
    H <-->|"menú"| C
    T <-->|"menú"| C

    T4 -->|"enlace «Inicia sesión»"| C
    H4 -->|"botón «Ir a Cuenta»"| C
    C4 -->|"login correcto<br/>o registro correcto (entra solo)"| T
    C3 -->|"cerrar sesión: borra localStorage<br/>y recarga la página"| C4
    H3 -->|"token caducado (401):<br/>cierra la sesión"| H4
```

## Qué pasa en cada página sin sesión

| Página | Sin sesión | Con sesión |
|---|---|---|
| `index.html` (Traducir) | Se puede traducir con webcam e imagen. Los botones de guardar están ocultos y sale el enlace "Inicia sesión para guardar tus traducciones" | Igual, pero con los botones "Guardar traducción" |
| `historial.html` | Sale el aviso `#aviso-sin-sesion` con el botón "Ir a Cuenta". No se hace ninguna petición | Se pide `GET /api/historial` y se pinta una tarjeta por traducción |
| `cuenta.html` | Pestañas "Iniciar sesión" y "Registro" | El nombre del usuario y el botón "Cerrar sesión" |
| Menú (las 3) | "Sin sesión iniciada" | "Hola, *nombre*" |

## Cómo se sabe si hay sesión

`haySesion()` en `comun.js` mira si hay un `token` en `localStorage`. Por eso la sesión se mantiene aunque
se cierre la pestaña. Si el servidor responde 401 a una petición que llevaba token (por ejemplo, porque se
inició sesión en otro dispositivo y el token cambió), `llamarApi()` borra la sesión del navegador.
