# test_api.py
# Tests de la API con el TestClient de FastAPI: hace peticiones a la app sin arrancar el servidor.
# Los lanzo desde la raíz del proyecto con:  python -m pytest

import io
import os
import tempfile

# IMPORTANTE: cambio la ruta de la base de datos ANTES de importar la app.
# database.py lee la variable RUTA_BD al importarse, así los tests usan una BD temporal
# y no tocan mi signos.db de verdad.
CARPETA_TEMPORAL = tempfile.mkdtemp()
os.environ["RUTA_BD"] = os.path.join(CARPETA_TEMPORAL, "test.db")

from fastapi.testclient import TestClient  # noqa: E402
from PIL import Image  # noqa: E402

from backend.main import app  # noqa: E402

cliente = TestClient(app)


def registrar_y_entrar():
    # Función de ayuda: creo un usuario, hago login y devuelvo la cabecera con el token
    cliente.post("/api/registro", json={"nombre": "Ana", "email": "ana@test.com", "password": "123456"})
    respuesta = cliente.post("/api/login", json={"email": "ana@test.com", "password": "123456"})
    return {"Authorization": "Bearer " + respuesta.json()["token"]}


def test_salud():
    respuesta = cliente.get("/api/salud")
    assert respuesta.status_code == 200
    assert respuesta.json() == {"estado": "ok", "modelo_cargado": True}


def test_clases_son_26_letras():
    respuesta = cliente.get("/api/clases")
    assert respuesta.status_code == 200
    assert len(respuesta.json()["clases"]) == 26


def test_detectar_archivo_que_no_es_imagen():
    # Mando un .txt: tiene que devolver 400 y no llegar al modelo
    archivo = {"imagen": ("hola.txt", b"esto no es una imagen", "text/plain")}
    respuesta = cliente.post("/api/detectar", files=archivo)
    assert respuesta.status_code == 400


def test_detectar_imagen_valida():
    # Genero una imagen gris de 640x640 con Pillow y la guardo en memoria como JPEG
    imagen = Image.new("RGB", (640, 640), color=(128, 128, 128))
    bufer = io.BytesIO()
    imagen.save(bufer, format="JPEG")

    archivo = {"imagen": ("prueba.jpg", bufer.getvalue(), "image/jpeg")}
    respuesta = cliente.post("/api/detectar", files=archivo)
    assert respuesta.status_code == 200
    # En una imagen gris lo normal es que no detecte nada, pero tiene que ser una lista
    assert isinstance(respuesta.json()["detecciones"], list)


def test_registro_login_y_historial_sin_token():
    cabecera = registrar_y_entrar()
    assert len(cabecera["Authorization"]) > len("Bearer ")

    # Sin token no me deja ver el historial
    respuesta = cliente.get("/api/historial")
    assert respuesta.status_code == 401


def test_guardar_ver_y_borrar_traduccion():
    cabecera = registrar_y_entrar()

    # 1) Guardo una traducción
    datos = {"texto": "HOLA", "origen": "webcam", "confianza_media": 0.8}
    respuesta = cliente.post("/api/traducciones", json=datos, headers=cabecera)
    assert respuesta.status_code == 201
    id_traduccion = respuesta.json()["id"]

    # 2) Tiene que salir en mi historial
    historial = cliente.get("/api/historial", headers=cabecera).json()
    assert any(t["id"] == id_traduccion and t["texto"] == "HOLA" for t in historial)

    # 3) La borro y compruebo que ya no está
    respuesta = cliente.delete(f"/api/traducciones/{id_traduccion}", headers=cabecera)
    assert respuesta.status_code == 200
    historial = cliente.get("/api/historial", headers=cabecera).json()
    assert all(t["id"] != id_traduccion for t in historial)
