# Fase 6 – Diagramas y documentación de diseño (explicación)

En esta fase no cambia nada del código: solo documento cómo está hecho, sacándolo del código real,
del `git log` y de `docs/registro_horas.md`.

## Qué hace cada archivo

| Archivo | Qué contiene |
|---|---|
| `docs/diagramas/arquitectura.md` | Las piezas de la app (navegador → FastAPI → detector YOLO / SQLite) y, aparte, el entrenamiento en Colab que produce `best.pt` |
| `docs/diagramas/casos_uso.md` | Diagrama con los actores "Usuario anónimo" y "Usuario registrado" y 8 casos de uso, cada uno con su tabla (descripción, actor, pre/postcondiciones, entrada, salida, tablas, funciones y página) |
| `docs/diagramas/clases.md` | Los módulos del backend y del JS con sus funciones y constantes reales, y quién usa a quién |
| `docs/diagramas/er.md` | Modelo entidad-relación conceptual: USUARIO 1:N TRADUCCION |
| `docs/diagramas/bd.md` | Las 2 tablas de SQLite con todos los campos, tipo, PK/FK, NULL y descripción |
| `docs/diagramas/navegacion.md` | Las 3 páginas, cómo se pasa de una a otra y qué se ve sin sesión |
| `docs/diagramas/red.md` | Dónde está cada cosa: móvil/PC, Azure (Italia y Alemania), GitHub, Colab, Drive y Roboflow |
| `docs/diagramas/secuencia_deteccion.md` | Una detección por webcam de principio a fin, con los tiempos medidos en el móvil |
| `docs/diagramas/gantt.md` | Las fases con las fechas reales de los commits y las horas del registro |
| `docs/diagramas/png/*.png` | Los 9 diagramas en imagen, para pegarlos en la memoria |
| `docs/rftp_borrador.md` | Borrador de la tabla RFTP (Requisito → Función → Tarea → Prueba) con commits y horas |

## Cómo se generan los PNG

Los diagramas están escritos en **Mermaid** (texto) dentro de cada `.md`, así GitHub los dibuja solo al abrir
el archivo. Para los PNG usé la herramienta oficial de línea de comandos (necesita Node.js):

```powershell
# copio el bloque ```mermaid de un .md a un archivo .mmd y lo convierto
npx -y @mermaid-js/mermaid-cli -i arquitectura.mmd -o docs\diagramas\png\arquitectura.png -b white -s 2
```

`-b white` pone el fondo blanco (para la memoria) y `-s 2` lo saca al doble de resolución.
Sin Node, se puede pegar el código en https://mermaid.live y descargar el PNG o el SVG; o en draw.io
con *Organizar → Insertar → Avanzado → Mermaid*.

## Recorrido de una petición de principio a fin (con los diagramas)

Es el mismo recorrido de siempre, pero ahora cada paso tiene su diagrama:

1. El usuario abre la web en el móvil (**red.md**): la petición va por HTTPS al front-end de Azure, que la
   pasa al contenedor por el puerto 8000.
2. FastAPI le devuelve `index.html` (**navegacion.md**). Como no hay token en `localStorage`, el botón de
   guardar está oculto (caso de uso CU01 de **casos_uso.md**).
3. Al activar la cámara, `traducir.js` manda un recorte de 640×640 cada vez que el servidor contesta
   (**secuencia_deteccion.md**). En el servidor, `main.detectar()` llama a `detector.detectar()`
   (**clases.md**), que usa el modelo `best.pt` entrenado en Colab (**arquitectura.md**).
4. Con 6 frames iguales se añade la letra. Si el usuario inicia sesión (CU04) y pulsa guardar (CU05), se
   inserta una fila en `traducciones` con su `usuario_id` (**er.md**, **bd.md**).

## Decisiones que tomé al hacer los diagramas

- **Casos de uso con flowchart**: Mermaid no tiene diagrama de casos de uso, así que uso un flowchart con
  óvalos y flechas punteadas para `«include»` y `«extend»`.
- **Clases = módulos**: mi código casi no tiene clases (solo los 3 modelos de Pydantic), así que dibujo
  cada archivo como una clase con el estereotipo `<<módulo>>`. No me invento clases que no existen.
- **Tiempos del diagrama de secuencia**: 527,3 ms de modelo y 659 ms en total, leídos de la propia app en
  el móvil (captura `movil_texto.png`). Es un frame; la media de 10 peticiones con `curl` (734 ms) está en
  `despliegue_azure.md`.
- **Gantt**: las barras salen de las horas de los commits, que dicen cuándo guardé el trabajo, no cuánto
  tardé. Por eso pongo debajo la tabla de horas reales del registro.
- **RFTP**: respeto los códigos que ya llevan los commits y marco como *(prop.)* los que propongo para los
  commits que no tenían tarea. Las horas por tarea son un reparto aproximado de las del registro.

## 5 preguntas típicas de tribunal

**1. ¿Por qué Mermaid y no un programa de dibujo?**
Porque los diagramas son texto dentro del repositorio: se versionan con git como el código, GitHub los
dibuja solo, y si cambio algo (por ejemplo, una ruta) solo edito una línea. Además saco los PNG con un
comando, así que no tengo que volver a dibujar nada a mano.

**2. ¿Cuál es la diferencia entre `er.md` y `bd.md`?**
El ER es el modelo **conceptual**: qué cosas guardo (usuarios y traducciones) y cómo se relacionan (1:N),
sin pensar en SQLite. El de `bd.md` es el **físico**: las tablas tal como las crea `crear_tablas()`, con
tipos de SQLite (INTEGER, TEXT, REAL), restricciones (NOT NULL, UNIQUE, CHECK) y la clave foránea con
ON DELETE CASCADE.

**3. ¿Qué diferencia hay entre el usuario anónimo y el registrado?**
El registrado hereda todo lo del anónimo (traducir con webcam o imagen) y además puede guardar, ver y
borrar sus traducciones. En el código la diferencia es solo si hay un token en `localStorage`: con token,
el frontend enseña los botones de guardar y manda la cabecera `Authorization: Bearer`, y el servidor
comprueba ese token con `usuario_actual()`.

**4. En el diagrama de secuencia, ¿dónde se va el tiempo?**
De los 659 ms de ida y vuelta, 527 ms son del modelo (un 80 %). El resto es red, el proxy de Azure y
FastAPI. El plan B1 solo tiene 1 CPU y no tiene GPU; en la GPU T4 de Colab el mismo modelo tardaba unos
18 ms. Por eso el frontend no manda un frame nuevo hasta que llega la respuesta: si no, se acumularían.

**5. ¿Cómo has calculado las horas de la tabla RFTP?**
Del registro de horas que he ido rellenando. Como lo apunté por días y fases, no por tareas, en la RFTP
hago un reparto aproximado y lo explico en una tabla al final, para que se vea de dónde sale cada número.
Las fechas, en cambio, son exactas porque salen de los commits.
