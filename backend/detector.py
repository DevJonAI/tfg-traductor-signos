# detector.py
# Aquí cargo mi modelo YOLOv8 (best.pt) y hago la detección de letras sobre una imagen.

import io
import os
import time

from PIL import Image, ImageOps
from ultralytics import YOLO

CARPETA = os.path.dirname(os.path.abspath(__file__))
RUTA_MODELO = os.path.join(CARPETA, "modelo", "best.pt")

# Por debajo de esta confianza no me fío de la detección y la descarto.
# Antes estaba en 0.5, pero con la webcam del móvil el modelo da confianzas más bajas que
# con las fotos del dataset y casi no salía nada. Con 0.25 (el valor por defecto de YOLO)
# salen más letras, y los errores sueltos los filtra la regla de los frames seguidos.
CONFIANZA_MINIMA = 0.25

# Cargo el modelo UNA sola vez, cuando se importa este archivo al arrancar el servidor.
# Si lo cargara en cada petición, cada detección tardaría muchísimo más.
modelo = YOLO(RUTA_MODELO)

# modelo.names es un diccionario {número de clase: letra}. En el modelo reentrenado van en orden
# (0=A, 1=B... 25=Z), pero en el primero no (0=A, 1=B, 2=K...). Por eso nunca doy por hecho el
# orden y siempre saco la letra con modelo.names[numero]: así funciona con cualquier best.pt.
# Para mostrarlas, guardo la lista de letras ordenada de la A a la Z.
CLASES = sorted(modelo.names.values())

# "Caliento" el modelo con una imagen negra: la primera predicción siempre tarda unos segundos
# (PyTorch prepara cosas internas) y así no le toca esperar al primer usuario.
modelo.predict(Image.new("RGB", (640, 640)), verbose=False)


def detectar(imagen_bytes):
    # Paso los bytes que llegan en la petición a una imagen de Pillow.
    # Si los bytes no son una imagen de verdad, Pillow lanza un error y aviso con ValueError.
    try:
        imagen = Image.open(io.BytesIO(imagen_bytes))
        # Las fotos del móvil guardan el giro en los datos EXIF: lo aplico para que el modelo
        # vea la foto igual que se ve en el navegador (si no, las cajas saldrían descolocadas)
        imagen = ImageOps.exif_transpose(imagen)
        imagen = imagen.convert("RGB")  # por si viene en PNG con transparencia o en escala de grises
    except Exception:
        raise ValueError("El archivo no es una imagen válida")

    # Mido cuánto tarda solo la inferencia del modelo
    inicio = time.perf_counter()
    resultados = modelo.predict(imagen, conf=CONFIANZA_MINIMA, verbose=False)
    tiempo_ms = (time.perf_counter() - inicio) * 1000

    # Le paso una sola imagen, así que solo hay un resultado
    cajas = resultados[0].boxes

    detecciones = []
    for i in range(len(cajas)):
        clase = int(cajas.cls[i])
        confianza = float(cajas.conf[i])
        x1, y1, x2, y2 = cajas.xyxy[i].tolist()
        detecciones.append({
            "letra": modelo.names[clase],
            "confianza": round(confianza, 3),
            "caja": [round(x1), round(y1), round(x2), round(y2)],
        })

    # Ordeno de más a menos confianza, así la primera es la letra "ganadora"
    detecciones.sort(key=lambda d: d["confianza"], reverse=True)

    return {"detecciones": detecciones, "tiempo_ms": round(tiempo_ms, 1)}
