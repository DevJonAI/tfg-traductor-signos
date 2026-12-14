# Imagen pequeña de Python 3.12
FROM python:3.12-slim
WORKDIR /app
# OpenCV (lo usa Ultralytics por dentro) necesita estas dos librerías del sistema
RUN apt-get update && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 && rm -rf /var/lib/apt/lists/*
# Instalo antes torch en versión CPU: la normal trae CUDA y la imagen pesaría varios GB más
RUN pip install --no-cache-dir torch torchvision --index-url https://download.pytorch.org/whl/cpu
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/ backend/
COPY frontend/ frontend/
# El puerto sale de la variable PORT (si no la pongo, 8000)
CMD uvicorn backend.main:app --host 0.0.0.0 --port ${PORT:-8000}
