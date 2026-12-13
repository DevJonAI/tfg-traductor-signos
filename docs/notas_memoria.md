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
