# Notas para la memoria

## Dataset
- Dataset: compvi/lenguaje-de-signos (Roboflow), v1, formato YOLOv8.
- Particiones: train 4593 · valid 285 · test 72 imágenes. 26 clases.
- Las clases venían como '0'...'25'; comprobé visualmente que 0=A ... 25=Z y las renombré a letras (figura: docs/capturas/ejemplos_clases.png).
- Es el alfabeto dactilológico americano (ASL), NO la LSE. Ponerlo en el alcance y en trabajos futuros (adaptar a LSE: Ñ, LL, CH, RR).
- J y Z llevan movimiento: el modelo solo detecta una posición fija.
- Las imágenes de train llevan aumento con mosaico (4 fotos en una).

## Entorno de entrenamiento
- Google Colab, GPU Tesla T4. Ultralytics 8.4.236 · PyTorch 2.14.1 · Semilla 42.

## Grid Search (YOLOv8n, 5 épocas, SGD, imgsz 640, semilla 42)
- Tiempos: exp_lr0.01_b16 = 5,2 min · exp_lr0.001_b16 = 5,0 min · exp_lr0.01_b32 = 4,7 min
- Velocidad medida por Ultralytics (validación): 0,6 ms preproceso · 2,5 ms inferencia · 1,1 ms postproceso por imagen
- Resultados guardados en Google Drive: TFG_signos/runs/
- Gráficas de pérdida: en train las 3 bajan parecido (~0,40 al final). En val, lr0.001_b16 es la única estable (~0,55); las de lr0.01 dan picos (b32 llega a 3,0 en la época 3) -> lr alto con pocas épocas = aprendizaje inestable y peor generalización.

### Resultados Grid Search (última época)
| Experimento | lr0 | batch | P | R | F1 | mAP50 | mAP50-95 | min |
|---|---|---|---|---|---|---|---|---|
| exp_lr0.01_b16 | 0,01 | 16 | 0,318 | 0,321 | 0,320 | 0,267 | 0,165 | 5,2 |
| exp_lr0.001_b16 | 0,001 | 16 | 0,377 | 0,157 | 0,221 | 0,192 | 0,158 | 5,0 |
| exp_lr0.01_b32 | 0,01 | 32 | 0,237 | 0,282 | 0,258 | 0,269 | 0,158 | 4,7 |
- Ganadora por F1: exp_lr0.01_b16 (también mejor mAP50-95). lr0.001 es estable pero lento (recall 0,157).
- Métricas bajas porque 5 épocas no bastan para 26 clases: el Grid Search sirve para comparar, no como modelo final.
- Decisión: reentrenar la ganadora con 50 épocas y patience=10 (early stopping) -> modelo_final.

## Evaluación test y rendimiento
- Latencia (GPU T4, 72 imágenes de test, con 5 de calentamiento): media 17,7 ms (mín 10,0 / máx 43,5) -> 56,3 FPS. Tiempo real de sobra (>25-30 FPS). En el servidor con CPU habrá que volver a medir.
- Matriz de confusión (test): diagonal casi entera a 1,00. Los errores son entre letras de puño cerrado (M y N como A, S como T), signos muy parecidos en ASL.
- L y E sin ejemplos en test. Test pequeño (72 imágenes, 2-4 por letra): un fallo ya pesa 0,25-0,33 -> ponerlo como limitación.
- TEST (72 imágenes): P 0,719 · R 0,791 · F1 0,753 · mAP50 0,903 · mAP50-95 0,783. Muy parecido a validación (F1 0,792 / mAP50 0,891) -> no hay sobreajuste, generaliza bien.

## Pruebas de usabilidad (13/12, móvil por túnel HTTPS de Cloudflare)
- La detección funciona de extremo a extremo (detectó una F), pero era difícil de usar.
- Problemas: vista de cámara frontal sin espejo (confunde al colocar la mano); no se veía qué letra detectaba el modelo en cada momento; 10 frames seguidos para aceptar una letra era demasiado.
- Cambios: modo espejo, botón para cambiar de cámara, indicador de letra actual con barra de progreso, y frames para aceptar de 10 a 6.
- Consejos de uso: mano derecha, a 30-40 cm, palma hacia la cámara, buena luz y fondo liso.
- Para probar la cámara en el móvil hace falta HTTPS: uso cloudflared tunnel --url http://localhost:8000
- Segundo ajuste: recuadro guía (70% del lado corto) y solo se envía ese recorte a 640x640, para que la mano llegue grande como en el dataset. Confianza mínima bajada de 0,5 a 0,25 (valor por defecto de YOLO). Espejo quitado a petición mía. La rotación EXIF de fotos de iPhone ya estaba resuelta (exif_transpose).

## Problema de generalización (13/12)
- Con el recuadro ya detecta letras en la webcam, pero se equivoca mucho con mi mano (ej.: sale 'YLYC' haciendo otras letras).
- Causa: las métricas de test son del mismo dataset (mismas manos, luz y fondos). El dataset parece salir del ASL Letters de David Lee (1728 imágenes originales, aumentadas a ~4950) -> poca variedad.
- Plan: 1) unir con un dataset ASL más grande y variado de Roboflow, 2) probar YOLOv8s, 3) crear un set de prueba propio (3 fotos por letra con mi mano) y medir el acierto antes/después.

## Fechas oficiales
- Propuesta: 17/11/2026 (entregada) · 1ª entrega parcial: 28/03/2027 · Depósito final: 16/05/2027. Defensa: pendiente de fecha.
- PREGUNTAR a la tutora si la propuesta cuenta como 1ª de las 2 entregas parciales que exige la guía.
- Objetivo propio: terminar a finales de enero 2027 (planificación inicial ~65 h).

## Reentrenamiento y set de prueba propio (14/12)
- Dataset adicional: 'ASL' en Roboflow Universe (american-sign-language-xgsyz/asl-ybz8z), 26 clases A-Z, ~7.060 imágenes, licencia CC BY 4.0 -> citar en bibliografía.
- Set de prueba propio: 52 fotos de mi mano en Drive TFG_signos/mis_fotos.
- Set propio (52 fotos de mi mano; primero 26 con pared lisa A-Z, luego 26 con fondo de casa A-Z). Recorte cuadrado central a 640, conf 0,25.
- ANTES (modelo_final, YOLOv8n, solo dataset compvi): acierto 26,9% (14/52) · pared lisa 34,6% · fondo casa 19,2% · sin detección 20/52. Contraste: mAP50 en test del dataset 0,90 -> el modelo no generaliza a manos y fondos nuevos.
- Dataset unido (ds1 compvi + ds2 ASL, clases reordenadas a A-Z; los polígonos se pasan a cajas): train 22.473 (4.593 + 17.880) · valid 986 (285 + 701) · test 74 (72 + 2).
- Reentreno YOLOv8n (no 's'): ~10 min/época con 's' no cabe en Colab gratis y el servidor va en CPU -> priorizo velocidad. 20 épocas, lr0 0,01, batch 16, SGD, patience 8 -> runs/modelo_unido.
- Incidencia: Colab gratis se desconectó por inactividad en la época 19/20 (completadas 18; mAP50 val 0,888 en la 18). Se reanudó desde last.pt en Drive con resume=True, rehaciendo antes el dataset unido. Plan de contingencia: guardar siempre los runs en Drive.

## Modelo unido (YOLOv8n, dataset unido, 20 épocas)
- Validación (986 imágenes, ds1+ds2): P 0,822 · R 0,881 · F1 0,851 · mAP50 0,920 · mAP50-95 0,811. Reanudación de las épocas 19-20: 10,2 min (~4,5 min/época).
- OJO: la validación no es comparable con la del primer modelo (conjunto distinto). La comparación justa es con el set propio de 52 fotos.
- Letras peores: J (mAP50 0,42), I (0,58), N (0,64), E (0,83). La J es la I con movimiento -> en imagen fija se confunden.
- best.pt en Drive: TFG_signos/runs/modelo_unido/weights/best.pt
- RESULTADO CLAVE (set propio, 52 fotos): acierto 26,9% -> 71,2% · pared lisa 34,6 -> 69,2% · fondo casa 19,2 -> 73,1% · sin detección 20 -> 1. El fondo real ya no penaliza: el problema de generalización se resolvió con datos más variados, no con un modelo más grande.
- Fallos que quedan: letras parecidas (A/N/T de puño cerrado; I/J/R; X/Z).
- Figuras en docs/capturas: mis_fotos_antes.png, mis_fotos_despues.png, comparativa_antes_despues.csv, unido_*.png, final_*.png, grid_*.

## Calidad, uso de IA y requisitos
- Requisitos provisionales añadidos: R06 Despliegue (R06F01 Dockerfile, R06F02 README/manual) · R07 Calidad (R07F01 tests automáticos).
- Uso de IA: Claude Code como asistente de programación (los commits llevan Co-Authored-By). Mencionarlo en Tecnología/Metodología: el diseño, la revisión, las pruebas y las decisiones son mías.
- Fase 4 hecha: 6 tests pytest (BD temporal vía RUTA_BD), Dockerfile 13 líneas con torch CPU (imagen ~600 MB comprimida / 2,7 GB en disco), README completo. Pendiente para el despliegue: la BD SQLite dentro del contenedor no persiste.
- Requisito provisional añadido: R08 Documentación (R08F01 diagramas y diseño). Diagramas en docs/diagramas (Mermaid + PNG). Borrador RFTP en docs/rftp_borrador.md, a revisar por mí.

## Despliegue (Fase 5, 15/12)
- Descartados: Hugging Face Spaces (desde 2026 los Spaces Docker exigen plan de pago), Render gratis (512 MB y 0,1 CPU, poco para torch), Cloud Run (pide cuenta de facturación y no tiene disco persistente).
- Elegido: Azure for Students (sin tarjeta, 100 $ de crédito). App Service B1 + Azure Container Registry, unos 15-20 $/mes cubiertos por el crédito. /home de App Service persistente -> la BD SQLite no se pierde.
- Incidencia: la suscripción de estudiante solo permite 5 regiones (polandcentral, belgiumcentral, germanywestcentral, switzerlandnorth, italynorth); ninguna de las previstas (spaincentral, westeurope...). Además, cuota 0 de B1 en germanywestcentral -> grupo y ACR en Alemania, plan B1 y web app en Italia (italynorth). App Service B1 ~0,018 $/h (~13 $/mes).
- az acr build no permitido -> se construye en local con Docker y se hace push (scripts/desplegar_azure.ps1).
- URL: https://tfg-signos-2612.azurewebsites.net · Coste: ~18 $/mes (B1 13,1 $ + ACR Basic 5,1 $) -> ~5 meses con los 100 $. Budget de 25 $/mes con aviso al 80 %.
- Persistencia comprobada: el usuario sigue existiendo tras reiniciar la web app.
- Rendimiento en producción (Azure B1, CPU, sin GPU): modelo ~527 ms por imagen, ida y vuelta ~659 ms desde el móvil (medido en 1 frame). En Colab con GPU T4: 17,7 ms. Aun así la app va fluida (~1,5 frames/s, unos 4 s por letra). Trabajo futuro: exportar a ONNX o un plan con más CPU.
- Capturas de interfaces en docs/capturas: movil_*.png (Y 62%, O 85%, palabra 'YO', historial, cuenta), pc_*.png y tablet_*.png (iPad emulado en Chrome DevTools).
- PENDIENTE Azure: el crédito (100 $ a ~18 $/mes) dura hasta mediados de mayo. Tras la presentación: borrar el grupo (az group delete -n rg-tfg-signos) y redesplegar en mayo con scripts\desplegar_azure.ps1 antes de la defensa.
- La memoria se edita ahora en Google Docs (Drive). Los índices de tablas e ilustraciones son texto fijo: revisarlos a mano al final.
- Correos tutora: 1º enviado el 16/12/2026 (dudas sobre entregas parciales y fecha de defensa). 2º a finales de enero/principios de febrero con web, repo y PDF de la memoria.
