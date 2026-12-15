# Diagrama entidad-relación (conceptual)

Modelo conceptual: qué "cosas" guardo y cómo se relacionan, sin entrar en tipos de SQLite
(eso está en `bd.md`).

- **USUARIO**: una persona registrada en la app.
- **TRADUCCION**: un texto que un usuario ha traducido (con la webcam o subiendo una imagen) y ha decidido guardar.
- **Relación "guarda"** (1:N): un usuario puede guardar ninguna, una o muchas traducciones; cada
  traducción pertenece a un único usuario y no puede existir sin él.

```mermaid
erDiagram
    USUARIO ||--o{ TRADUCCION : "guarda"

    USUARIO {
        identificador id PK
        texto nombre
        texto email UK "único"
        texto password_hash "salt$hash"
        texto token "sesión actual"
        fecha fecha_alta
    }

    TRADUCCION {
        identificador id PK
        identificador usuario_id FK "dueño"
        texto texto "letras y espacios"
        texto origen "webcam o imagen"
        entero num_letras "sin contar espacios"
        decimal confianza_media "entre 0 y 1"
        fecha fecha
    }
```

## Cardinalidades

| Relación | Lado USUARIO | Lado TRADUCCION | Lectura |
|---|---|---|---|
| guarda | exactamente 1 (`\|\|`) | 0 o muchas (`o{`) | Un usuario guarda 0..N traducciones; una traducción es de 1 solo usuario |

Las detecciones de cada frame **no** son una entidad: no se guardan en la BD, solo viven en el
navegador mientras se forma el texto. Solo se guarda el resultado final cuando el usuario pulsa
"Guardar traducción".
