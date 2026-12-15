# Diseño físico de la base de datos (SQLite)

Sacado de `crear_tablas()` en `backend/database.py`. Solo hay 2 tablas.
El archivo es `signos.db`: en local en `backend/`, en Docker/Azure donde diga la variable `RUTA_BD`
(en Azure, `/home/data/signos.db`).

```mermaid
erDiagram
    usuarios ||--o{ traducciones : "usuario_id (ON DELETE CASCADE)"

    usuarios {
        INTEGER id PK "AUTOINCREMENT"
        TEXT nombre "NOT NULL"
        TEXT email UK "NOT NULL UNIQUE"
        TEXT password_hash "NOT NULL"
        TEXT token "NULL hasta el primer login"
        TEXT fecha_alta "NOT NULL, ISO 8601"
    }

    traducciones {
        INTEGER id PK "AUTOINCREMENT"
        INTEGER usuario_id FK "NOT NULL"
        TEXT texto "NOT NULL"
        TEXT origen "NOT NULL, CHECK webcam o imagen"
        INTEGER num_letras "NOT NULL"
        REAL confianza_media "NOT NULL"
        TEXT fecha "NOT NULL, ISO 8601"
    }
```

## Tabla `usuarios`

| Campo | Tipo | PK / FK | NULL | Descripción |
|---|---|---|---|---|
| `id` | INTEGER | **PK** (AUTOINCREMENT) | No | Identificador del usuario |
| `nombre` | TEXT | | No | Nombre que se muestra en el menú ("Hola, …"). Se guarda sin espacios al principio ni al final |
| `email` | TEXT | **UNIQUE** | No | Email de acceso, guardado en minúsculas. No puede repetirse |
| `password_hash` | TEXT | | No | `salt$hash`: salt aleatorio de 32 caracteres hex + hash pbkdf2-SHA256 (100.000 iteraciones). Nunca se guarda la contraseña |
| `token` | TEXT | | **Sí** | Token de sesión (64 caracteres hex, `secrets.token_hex(32)`). Vale NULL hasta el primer login y cambia en cada login |
| `fecha_alta` | TEXT | | No | Fecha y hora del registro en ISO 8601 (`2026-12-15T08:24:37`) |

## Tabla `traducciones`

| Campo | Tipo | PK / FK | NULL | Descripción |
|---|---|---|---|---|
| `id` | INTEGER | **PK** (AUTOINCREMENT) | No | Identificador de la traducción |
| `usuario_id` | INTEGER | **FK** → `usuarios(id)` ON DELETE CASCADE | No | Dueño de la traducción |
| `texto` | TEXT | | No | Texto traducido (letras A-Z y espacios). No puede estar vacío (lo comprueba `main.py`) |
| `origen` | TEXT | | No | `'webcam'` o `'imagen'`. Lo controla un `CHECK` en la tabla y `Literal` en Pydantic |
| `num_letras` | INTEGER | | No | Número de letras sin contar espacios. Lo calcula el servidor, no se fía del cliente |
| `confianza_media` | REAL | | No | Media de las confianzas de las letras (entre 0 y 1, lo valida `main.py`) |
| `fecha` | TEXT | | No | Fecha y hora en que se guardó, en ISO 8601. Se usa para ordenar el historial |

## Detalles que conviene saber explicar

- **Claves foráneas**: SQLite no las comprueba si no se activan. Lo hago en cada conexión con
  `PRAGMA foreign_keys = ON` (en `obtener_conexion()`).
- **ON DELETE CASCADE**: si se borrara un usuario, se borrarían sus traducciones. Ahora mismo la app no
  tiene ninguna opción para borrar usuarios, así que es una protección para el futuro.
- **Fechas como TEXT**: SQLite no tiene tipo fecha. Guardo el formato ISO 8601, que además se ordena bien
  alfabéticamente (`ORDER BY fecha DESC`).
- **Índices**: no he creado ninguno a mano. SQLite crea uno automático para `email` por ser `UNIQUE`.
- **Consultas parametrizadas**: todas las consultas usan `?`, así no hay inyección SQL.
