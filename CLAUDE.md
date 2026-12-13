# TFG DAW – Traductor de lenguaje de signos con IA

Proyecto de Fin de Grado de Desarrollo de Aplicaciones Web (UAX FP).
Autor: Jonathan Roncero Prieto. Tutora: Luz María Álvarez Moreno.

## Qué es
Aplicación web que detecta letras del alfabeto dactilológico con la webcam
(o una imagen subida) usando un modelo YOLOv8 entrenado por mí (best.pt),
y va formando palabras en tiempo real. Los usuarios registrados pueden
guardar su historial de traducciones.

## Stack (no añadir nada fuera de esto sin preguntar)
- Backend: Python 3.11, FastAPI, Uvicorn, Ultralytics (YOLOv8), SQLite con el módulo sqlite3 estándar
- Frontend: HTML5, CSS3 y JavaScript vanilla (sin frameworks, sin build)
- El backend sirve también el frontend como archivos estáticos (un solo servicio)
- Tests: pytest + TestClient de FastAPI. Máximo 5-6 tests, uno por endpoint importante.
- Docker: un Dockerfile mínimo (unas 10 líneas), sin docker-compose.
- Sistema operativo de desarrollo: Windows con PowerShell (dame los comandos en PowerShell).

## Estructura
- backend/main.py        → app FastAPI y rutas
- backend/database.py    → conexión SQLite y creación de tablas
- backend/detector.py    → carga de best.pt e inferencia
- backend/modelo/best.pt → modelo entrenado (lo pongo yo)
- frontend/              → index.html (traducir), historial.html, cuenta.html (login+registro), css/, js/
- tests/                 → tests de la API
- docs/diagramas/        → diagramas Mermaid (.md)

## Base de datos (SQLite) – solo 2 tablas, no añadir más
- usuarios(id PK, nombre, email UNIQUE, password_hash, token, fecha_alta)
- traducciones(id PK, usuario_id FK, texto, origen ['webcam'|'imagen'], num_letras, confianza_media, fecha)
- Relación: un usuario tiene muchas traducciones (1:N).

## Reglas de código
- Código SIMPLE y legible, nivel estudiante de DAW. Nada de arquitecturas complicadas,
  ni ORMs, ni capas de servicios/repositorios innecesarias.
- Comentarios en español, en primera persona y naturales, como notas mías
  (ej: "# aquí redimensiono la imagen porque el modelo espera 640px").
- Contraseñas con hashlib.pbkdf2_hmac + salt (librería estándar). Token con secrets.token_hex.
- Nunca subir claves: usar variables de entorno / .env.
- Frontend responsive (móvil, tablet, escritorio) con CSS propio, mobile-first.
- Formación de palabras: si la misma letra se detecta 6 frames seguidos, se añade al texto
  (constante FRAMES_PARA_ACEPTAR al principio de frontend/js/traducir.js).
- Cada vez que termines una tarea, dime qué archivos has tocado y cómo probarlo.
- PRIORIDAD: que yo pueda entender y explicar todo ante un tribunal. Si hay dos formas
  de hacer algo, elige la más fácil de explicar aunque sea menos elegante.
- Al terminar cada fase, crea docs/explicacion_faseX.md con: qué hace cada archivo en
  lenguaje sencillo, el recorrido de una petición de principio a fin, y 5 preguntas
  típicas de tribunal con su respuesta.

## Commits
Haz commits pequeños con este formato, usando el código RFTP de la tarea:
`R02F01T01: endpoint POST /api/detectar`
(los códigos me los dará el documento de requisitos; si no lo tienes, pregúntame).
