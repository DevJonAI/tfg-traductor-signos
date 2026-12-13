# main.py
# Aquí está la aplicación FastAPI con todas las rutas de la API.
# Además sirvo la carpeta frontend/ como archivos estáticos, así todo funciona con un solo servidor.
# Lo arranco desde la raíz del proyecto con:  uvicorn backend.main:app --reload

import hashlib
import os
import secrets
from datetime import datetime
from typing import Literal

from fastapi import Depends, FastAPI, File, Header, HTTPException, UploadFile
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from backend import database, detector

app = FastAPI(title="Traductor de lenguaje de signos")

# Creo las tablas al arrancar (si ya existen no hace nada)
database.crear_tablas()

# Tipos de imagen que acepto y tamaño máximo (5 MB)
TIPOS_PERMITIDOS = ["image/jpeg", "image/png", "image/webp"]
TAMANO_MAXIMO = 5 * 1024 * 1024


# ---------- Rutas públicas ----------

@app.get("/api/salud")
def salud():
    # Me sirve para comprobar rápido que el servidor está vivo y el modelo cargado
    return {"estado": "ok", "modelo_cargado": detector.modelo is not None}


@app.get("/api/clases")
def clases():
    return {"clases": detector.CLASES}


@app.post("/api/detectar")
def detectar(imagen: UploadFile = File(...)):
    # 1) Compruebo el tipo de archivo
    if imagen.content_type not in TIPOS_PERMITIDOS:
        raise HTTPException(status_code=400, detail="Formato no permitido: sube una imagen JPG, PNG o WEBP")

    # 2) Leo el archivo y compruebo el tamaño
    contenido = imagen.file.read()
    if len(contenido) == 0:
        raise HTTPException(status_code=400, detail="La imagen está vacía")
    if len(contenido) > TAMANO_MAXIMO:
        raise HTTPException(status_code=400, detail="La imagen pesa más de 5 MB")

    # 3) Se la paso al modelo. Si los bytes no son una imagen real, detector lanza ValueError
    try:
        return detector.detectar(contenido)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))


# ---------- Frontend ----------
# Lo monto al final para que las rutas /api/... tengan prioridad.
# html=True hace que al entrar en "/" se sirva index.html automáticamente.
CARPETA_FRONTEND = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "frontend")
app.mount("/", StaticFiles(directory=CARPETA_FRONTEND, html=True), name="frontend")
