# Borrador de la tabla RFTP (a revisar por mí)

Formato: **R** = requisito (en lenguaje de usuario) → **F** = función técnica → **T** = tarea →
**P** = prueba planificada. Ejemplo de código completo: `R01F01T01P01`.

**De dónde sale cada dato:**

- **Commits:** del `git log` real. Uso el hash corto (`git show <hash>` para verlo).
- **Horas:** de `docs/registro_horas.md`. El registro va por días y fases, no por tareas, así que **el reparto
  por tarea es aproximado** (ver la tabla de reparto al final). Son mis horas de trabajo: revisión, pruebas,
  entrenamiento y decisiones. El código lo escribí con Claude Code como asistente (está en `notas_memoria.md`).
- **Pruebas:** las automáticas son los 6 tests de `tests/test_api.py`; el resto son pruebas manuales que
  ya hice y dejé apuntadas en `docs/notas_memoria.md` o `docs/despliegue_azure.md`.

> ⚠️ Cosas a decidir al revisarlo: (1) algunos commits se hicieron con un código que no encaja del todo
> (p. ej. la BD salió como `R02F01T03` pero es de R03/R04) y aquí lo dejo como se hizo; (2) varios commits
> solo llevan `R01`, `R05`, `R06` o `R05F01` sin tarea: les propongo un código de tarea marcado con *(prop.)*;
> (3) R00 y R08 no estaban en la lista R01-R07, pero existen en los commits y en las notas.

---

## R01 · Modelo IA

| Código | Descripción | Commits | Horas aprox. |
|---|---|---|---|
| **R01** | *"Quiero que el ordenador reconozca las letras que hago con la mano."* | | **3,5** |
| R01F01 | Entrenar un detector YOLOv8n de 26 clases (A-Z) en Google Colab y obtener `best.pt` | | |
| R01F01T01 | Preparar el dataset compvi (Roboflow): revisar que las clases '0'…'25' son A…Z y renombrarlas | `58ae05f` | 0,25 |
| R01F01T01P01 | Comprobación visual de las 26 clases → figura `ejemplos_clases.png` ✅ | `58ae05f`, `9f6d959` | |
| R01F01T02 | Grid Search: 3 combinaciones de lr0 y batch, 5 épocas, semilla 42 | `0d53d59` | 0,75 |
| R01F01T02P01 | Comparar P, R, F1 y mAP de las 3 → gana `lr0.01_b16` (F1 0,320) ✅ | `0d53d59` | |
| R01F01T03 | Modelo final: 50 épocas con early stopping, evaluación en test y latencia; notebook | `a0c3030`, `3cf2d1c`, `121e010` | 0,5 |
| R01F01T03P01 | Test (72 imágenes): mAP50 0,903 · F1 0,753 ✅ | `a0c3030` | |
| R01F01T03P02 | Latencia en GPU T4: media 17,7 ms (56,3 FPS) ✅ | `a0c3030` | |
| R01F01T04 *(prop.)* | Diagnosticar el problema de generalización y crear un set propio de 52 fotos de mi mano | `7f41a52`, `8310d3b`, `fca1d09` | 1,0 |
| R01F01T04P01 | Set propio con el primer modelo: acierto 26,9 % (14/52) ❌ → justifica el reentrenamiento | `8310d3b` | |
| R01F01T05 | Reentrenar uniendo compvi + ASL (Roboflow), 26 clases A-Z | `afca78f`, `f91fa8a` | 1,0 |
| R01F01T05P01 | Set propio con el modelo nuevo: acierto 71,2 % (37/52) ✅ | `f91fa8a`, `0c1823d` | |
| R01F01T05P02 | Validación (986 imágenes): mAP50 0,920 · F1 0,851 ✅ | `afca78f` | |

## R02 · Detección

| Código | Descripción | Commits | Horas aprox. |
|---|---|---|---|
| **R02** | *"Quiero que la web me diga qué letra estoy haciendo."* | | **0,25** |
| R02F01 | API de detección con FastAPI que carga `best.pt` una vez y devuelve letras, confianzas y cajas | | |
| R02F01T01 | `requirements.txt` con las dependencias del backend | `c3f1a70` | |
| R02F01T02 | Añadir el modelo entrenado `best.pt` al repositorio | `121e010` | |
| R02F01T03 | Base de datos SQLite con las tablas `usuarios` y `traducciones` *(por contenido sería de R03/R04)* | `53ef4b3` | |
| R02F01T04 | `detector.py`: carga del modelo, calentamiento e inferencia | `8be21a7` | |
| R02F01T05 | Endpoints `GET /api/salud`, `GET /api/clases` y `POST /api/detectar` | `f5faa67` | |
| R02F01T06 | Explicación de la fase 2 (backend) | `3c16422` | |
| R02F01T07 | Aplicar la rotación EXIF de las fotos del móvil antes de detectar | `65dcc43` | |
| R02F01T08 *(prop.)* | Confianza mínima 0,25 en una constante (`CONFIANZA_MINIMA`) | `3d86b06` | |
| R02F01P01 | `test_salud`: 200 y `modelo_cargado: true` ✅ | `7a56547` | |
| R02F01P02 | `test_clases_son_26_letras` ✅ | `7a56547` | |
| R02F01P03 | `test_detectar_archivo_que_no_es_imagen`: un `.txt` da 400 ✅ | `7a56547` | |
| R02F01P04 | `test_detectar_imagen_valida`: imagen de 640×640 da 200 con lista de detecciones ✅ | `7a56547` | |
| R02F01P05 | Manual: foto vertical de iPhone con las cajas bien colocadas (EXIF). En notas: "ya estaba resuelta" — **repetir y apuntar el resultado** | `65dcc43` | |

*Las horas de R02 a R04 son solo de revisión (0,25 h de la fila "Revisión backend y frontend" del 13/12) porque
los 10 commits del backend se hicieron seguidos a las 14:53.*

## R03 · Usuarios

| Código | Descripción | Commits | Horas aprox. |
|---|---|---|---|
| **R03** | *"Quiero crearme una cuenta y entrar con mi email y contraseña."* | | **0,15** |
| R03F01 | Registro con contraseña hasheada (pbkdf2-SHA256 + salt) | | |
| R03F01T01 | Endpoint `POST /api/registro` con validaciones y hash pbkdf2 | `0027448` | |
| R03F01T01P01 | `test_registro_login_y_historial_sin_token` (parte de registro) ✅ | `7a56547` | |
| R03F01T01P02 | Manual en Azure: registro desde la URL pública → 201 ✅ | `80e2ff1` | |
| R03F02 | Inicio de sesión con token aleatorio | | |
| R03F02T01 | Endpoint `POST /api/login` que genera un token con `secrets.token_hex` | `4b8d0f8` | |
| R03F02T01P01 | `test_registro_login_y_historial_sin_token`: el login devuelve token y sin token da 401 ✅ | `7a56547` | |
| R03F02T01P02 | Manual en Azure: login tras reiniciar la web app (persistencia) ✅ | `80e2ff1` | |

## R04 · Historial

| Código | Descripción | Commits | Horas aprox. |
|---|---|---|---|
| **R04** | *"Quiero guardar mis traducciones y verlas o borrarlas después."* | | **0,1** |
| R04F01 | Guardar traducciones ligadas al usuario del token | | |
| R04F01T01 | Endpoint `POST /api/traducciones` con autenticación por token | `4471871` | |
| R04F02 | Listar las traducciones del usuario | | |
| R04F02T01 | Endpoint `GET /api/historial` | `b7f430b` | |
| R04F03 | Borrar una traducción propia | | |
| R04F03T01 | Endpoint `DELETE /api/traducciones/{id}` | `2a5cd53` | |
| R04P01 | `test_guardar_ver_y_borrar_traduccion`: guardar "HOLA", verla en el historial, borrarla y comprobar que ya no está ✅ | `7a56547` | |
| R04P02 | Manual en Azure: guardar "HOLA" y verla tras `restart` y tras `stop`+`start` ✅ | `80e2ff1` | |

*R03 + R04 comparten los 0,25 h de revisión; el reparto 0,15 / 0,1 es una estimación.*

## R05 · Frontend

| Código | Descripción | Commits | Horas aprox. |
|---|---|---|---|
| **R05** | *"Quiero usarlo cómodamente desde el móvil, la tablet o el ordenador."* | | **1,25** |
| R05F01 | Traducción por webcam con formación de palabras (6 frames seguidos = letra) | | |
| R05F01T01 | Página de traducción por webcam | `c7e8e66` | |
| R05F01T02 *(prop.)* | Usabilidad: cambiar cámara, indicador de letra con barra y 6 frames (antes 10) | `735ae28` | 0,5 |
| R05F01T03 *(prop.)* | Recuadro guía, recorte a 640×640, sin espejo y confianza en el indicador | `641d0e8` | 0,5 |
| R05F01P01 | Manual en móvil por túnel HTTPS: detecta letras de extremo a extremo ✅ | `9f6d959` | |
| R05F01P02 | Manual en Azure desde el móvil: forma "YO" (captura `movil_texto.png`) ✅ | `e0ad140` | |
| R05F02 | Traducción subiendo una imagen | | |
| R05F02T01 | Pestaña "Subir imagen" | `d829449` | |
| R05F03 | Página de historial | | |
| R05F03T01 | Página de historial con borrado | `a691631` | |
| R05F04 | Página de cuenta | | |
| R05F04T01 | Página de cuenta con login y registro | `80d1fa7` | |
| R05F05 | Diseño común responsive y código compartido | | |
| R05F05T01 | Hoja de estilos mobile-first y `comun.js` (menú, sesión y API) | `da2a661` | |
| R05F05T02 | Explicación de la fase 3 (frontend) | `cef84f0` | |
| R05F05T03 *(prop.)* | Capturas de las interfaces en móvil, tablet y PC | `e0ad140` | 0,25 |
| R05F05P01 | Manual: las 3 páginas en móvil, tablet y PC (capturas en `docs/capturas/`) ✅ | `e0ad140`, `9f6d959` | |

## R06 · Despliegue

| Código | Descripción | Commits | Horas aprox. |
|---|---|---|---|
| **R06** | *"Quiero que cualquiera pueda usar la web desde internet."* | | **1,5** |
| R06F01 | Imagen Docker de la aplicación | | |
| R06F01T01 *(prop.)* | Dockerfile con torch CPU y `.dockerignore` | `90eabd0` | 0,15 |
| R06F01T01P01 | Manual: `docker build` + `docker run` en local y abrir `localhost:8000`. Hecha según las notas (imagen ~600 MB comprimida / 2,7 GB); la misma imagen corre en Azure ✅ | `0f26d9b`, `f850192` | |
| R06F02 | Documentación de instalación y uso | | |
| R06F02T01 *(prop.)* | README con instalación, tests, Docker y cloudflared | `0f26d9b` | 0,1 |
| R06F02T02 *(prop.)* | Resultados del modelo reentrenado en el README | `0c1823d` | |
| R06F03 | Despliegue en Azure App Service (contenedor) con BD persistente | | |
| R06F03T01 *(prop.)* | Crear la carpeta de la BD si no existe (`/home/data`) | `630a275` | |
| R06F03T02 *(prop.)* | Script `scripts/desplegar_azure.ps1` (ACR + plan B1 + web app + presupuesto) | `f850192` | 1,0 |
| R06F03T03 *(prop.)* | Manual de despliegue, README y explicación de la fase 5 | `80e2ff1`, `fa288b4`, `1504468`, `47d98a1` | |
| R06F03P01 | `/api/salud`, `/api/clases`, páginas y http→https contra la URL pública ✅ | `80e2ff1` | 0,25 |
| R06F03P02 | Persistencia: el usuario sigue tras `restart` y tras `stop`+`start` ✅ | `80e2ff1` | |
| R06F03P03 | Rendimiento de `/api/detectar` en Azure: 734 ms de media en el servidor (10 peticiones) y 527 ms / 659 ms en un frame desde el móvil ✅ | `80e2ff1`, `e0ad140` | |

## R07 · Calidad

| Código | Descripción | Commits | Horas aprox. |
|---|---|---|---|
| **R07** | *"Quiero estar seguro de que lo que funciona no se rompe al cambiar cosas."* | | **0,25** |
| R07F01 | Tests automáticos de la API con pytest y `TestClient` | | |
| R07F01T01 *(prop.)* | 6 tests con una BD temporal (variable `RUTA_BD`) | `7a56547` | 0,25 |
| R07F01T02 *(prop.)* | Explicación de la fase 4 (tests, Docker y README) | `7cbe175` | |
| R07F01P01 | `python -m pytest`: 6 de 6 pasan ✅ (también tras el cambio de `database.py` de la fase 5) | `7a56547`, `630a275` | |

## Fuera de la lista R01-R07

| Código | Descripción | Commits | Horas aprox. |
|---|---|---|---|
| **R00** | Estructura inicial del proyecto, `CLAUDE.md` y registro de horas | `863d2e6`, `2dd81c3` | 1,5 |
| **R08** *(provisional en notas)* | *"Quiero poder explicar cómo está hecho."* Documentación de diseño | | — |
| R08F01 | Diagramas Mermaid + PNG, borrador RFTP y explicación de la fase 6 | commits `R08F01` de esta fase | (sin registrar aún) |

---

## Reparto de las horas del registro

| Fila de `registro_horas.md` | Horas | Reparto que he hecho |
|---|---|---|
| 13/12 · Fase 0 · Entorno, repo y CLAUDE.md | 1,5 | R00: 1,5 |
| 13/12 · Fase 1 · Colab, dataset, clases y Grid Search | 1,5 | R01F01T01: 0,25 · T02: 0,75 · T03: 0,5 |
| 13/12 · Fase 2-3 · Revisión backend y frontend, pruebas, usabilidad | 1 | R02: 0,25 · R03: 0,15 · R04: 0,1 · R05F01T02: 0,5 |
| 13/12 · Fase 3 · Móvil, recuadro guía, generalización | 1 | R05F01T03: 0,5 · R01F01T04: 0,5 |
| 13/12 · Fase 3 · (fila repetida) | 1 | Sin asignar: parece un duplicado de la anterior |
| 14/12 · Fase 1-4 · Fotos propias, unión, reentrenamiento, revisión fase 4 | 2 | R01F01T04: 0,5 · R01F01T05: 1,0 · R06F01: 0,15 · R06F02: 0,1 · R07: 0,25 |
| 15/12 · Fase 5 · Plataforma, alta en Azure, despliegue | 1 | R06F03T02: 1,0 |
| 15/12 · Fase 5 · Pruebas en producción y capturas | 0,5 | R06F03P01-P03: 0,25 · R05F05T03: 0,25 |
| **Total** | **9,5** | **8,5 asignadas** + 1 de la fila repetida |

| Requisito | R00 | R01 | R02 | R03 | R04 | R05 | R06 | R07 | Total |
|---|---|---|---|---|---|---|---|---|---|
| Horas | 1,5 | 3,5 | 0,25 | 0,15 | 0,1 | 1,25 | 1,5 | 0,25 | **8,5** |
