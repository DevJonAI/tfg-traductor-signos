# Diagrama de Gantt (fechas reales)

Sacado del historial de git (`git log`) y de `docs/registro_horas.md`.

**Cómo leerlo:** cada barra va desde el **primer hasta el último commit** de ese bloque de trabajo, y los
rombos son commits sueltos. Ojo: la hora de un commit es cuándo lo guardé, no cuánto trabajé (por ejemplo,
el backend son 10 commits hechos en el mismo minuto, 14:53, al final de la fase). Las **horas reales
dedicadas** están en la tabla de abajo.

```mermaid
gantt
    title TFG Traductor de signos · trabajo real según los commits
    dateFormat YYYY-MM-DD HH:mm
    axisFormat %d/%m %H:%M
    tickInterval 6hour
    todayMarker off

    section Fase 0 · Estructura (R00)
    Repo, estructura, CLAUDE.md                 :milestone, f0, 2026-12-13 12:56, 0m

    section Fase 1 · Modelo IA (R01)
    Dataset, Grid Search y modelo final         :f1a, 2026-12-13 13:08, 2026-12-13 14:43
    Notebook de entrenamiento subido            :milestone, f1b, 2026-12-13 17:11, 0m
    Notas del problema de generalización        :milestone, f1c, 2026-12-13 17:55, 0m
    Notas de generalización y fechas            :milestone, f1d, 2026-12-14 08:51, 0m
    Reentrenamiento compvi + ASL (R01F01)       :f1e, 2026-12-14 13:28, 2026-12-14 14:12

    section Fase 2 · Backend (R02-R04)
    API, BD, detector y EXIF                    :f2, 2026-12-13 14:53, 2026-12-13 15:02

    section Fase 3 · Frontend (R05)
    Páginas, estilos y JS                       :f3a, 2026-12-13 15:02, 2026-12-13 15:03
    Ajustes de usabilidad (móvil)               :f3b, 2026-12-13 17:30, 2026-12-13 17:36
    Capturas en móvil, tablet y PC              :milestone, f3c, 2026-12-15 10:19, 0m

    section Fase 4 · Tests, Docker y README (R06F01-02, R07)
    Tests, Dockerfile y README                  :f4, 2026-12-14 09:35, 2026-12-14 13:27

    section Fase 5 · Despliegue Azure (R06F03)
    Despliegue en Azure y notas                 :f5, 2026-12-15 09:14, 2026-12-15 09:36

    section Fase 6 · Documentación (R08F01)
    Diagramas y RFTP                            :milestone, f6, 2026-12-15 10:28, 0m
```

## Horas reales (de `docs/registro_horas.md`)

| Fecha | Fase | Qué hice | Horas |
|---|---|---|---|
| 13/12/2026 | 0 | Entorno, repo y CLAUDE.md | 1,5 |
| 13/12/2026 | 1 | Colab: dependencias, dataset, revisión de clases y Grid Search | 1,5 |
| 13/12/2026 | 2-3 | Revisión backend y frontend, prueba en PC y móvil por túnel, ajustes de usabilidad | 1 |
| 13/12/2026 | 3 | Pruebas en móvil, recuadro guía, diagnóstico de generalización | 1 (aparece 2 veces en el registro) |
| 14/12/2026 | 1-4 | Fotos de prueba propias, medición "antes", unión de datasets, reentrenamiento y revisión de la fase 4 | 2 |
| 15/12/2026 | 5 | Elección de plataforma, alta en Azure for Students, despliegue y revisión | 1 |
| 15/12/2026 | 5 | Pruebas en producción y capturas de interfaces | 0,5 |
| | | **Total registrado** | **9,5 h** (8,5 h si la fila repetida es un duplicado) |

Las horas de la fase 6 todavía no están en el registro.

## Fechas oficiales (de `docs/notas_memoria.md`)

| Hito | Fecha |
|---|---|
| Propuesta (entregada) | 17/11/2026 |
| 1ª entrega parcial | 28/03/2027 |
| Depósito final | 16/05/2027 |
| Objetivo propio para terminar | finales de enero de 2027 |
| Defensa | pendiente de fecha |

No las meto en el Gantt porque harían la escala de meses y los 3 días de trabajo real no se verían.
