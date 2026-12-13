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


# ---------- Modelos de datos que llegan en el body (JSON) ----------
# Pydantic comprueba solo que vengan todos los campos y con el tipo correcto.
# Si falta algo, FastAPI devuelve un error 422 automáticamente.

class DatosRegistro(BaseModel):
    nombre: str
    email: str
    password: str


class DatosLogin(BaseModel):
    email: str
    password: str


class DatosTraduccion(BaseModel):
    texto: str
    origen: Literal["webcam", "imagen"]  # solo acepto estos dos valores
    confianza_media: float


# ---------- Funciones de ayuda para contraseñas y tokens ----------

def hashear_password(password, salt=None):
    # Si no me pasan salt, genero uno aleatorio (pasa al registrarse).
    # El salt hace que dos usuarios con la misma contraseña tengan hashes distintos.
    if salt is None:
        salt = secrets.token_hex(16)
    # pbkdf2 aplica SHA-256 100.000 veces: así es muy lento probar contraseñas a lo bruto
    hash_bytes = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), 100_000)
    # Guardo el salt y el hash juntos separados por "$" para poder comprobarlo en el login
    return salt + "$" + hash_bytes.hex()


def comprobar_password(password, password_guardado):
    # Saco el salt que guardé, vuelvo a calcular el hash con él y comparo
    salt = password_guardado.split("$")[0]
    return secrets.compare_digest(hashear_password(password, salt), password_guardado)


def usuario_actual(authorization: str = Header(None)):
    # Esta función la uso con Depends() en las rutas privadas.
    # Lee la cabecera "Authorization: Bearer <token>" y busca al usuario que tiene ese token.
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Falta la cabecera Authorization: Bearer <token>")
    token = authorization[len("Bearer "):]

    conexion = database.obtener_conexion()
    usuario = conexion.execute("SELECT id, nombre, email FROM usuarios WHERE token = ?", (token,)).fetchone()
    conexion.close()

    if usuario is None:
        raise HTTPException(status_code=401, detail="Token no válido, vuelve a iniciar sesión")
    return usuario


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


@app.post("/api/registro", status_code=201)
def registro(datos: DatosRegistro):
    nombre = datos.nombre.strip()
    email = datos.email.strip().lower()

    # Validaciones sencillas hechas a mano
    if nombre == "":
        raise HTTPException(status_code=400, detail="El nombre es obligatorio")
    if "@" not in email or "." not in email:
        raise HTTPException(status_code=400, detail="El email no es válido")
    if len(datos.password) < 6:
        raise HTTPException(status_code=400, detail="La contraseña debe tener al menos 6 caracteres")

    conexion = database.obtener_conexion()
    existe = conexion.execute("SELECT id FROM usuarios WHERE email = ?", (email,)).fetchone()
    if existe:
        conexion.close()
        raise HTTPException(status_code=400, detail="Ya existe un usuario con ese email")

    cursor = conexion.execute(
        "INSERT INTO usuarios (nombre, email, password_hash, fecha_alta) VALUES (?, ?, ?, ?)",
        (nombre, email, hashear_password(datos.password), datetime.now().isoformat(timespec="seconds")),
    )
    conexion.commit()
    nuevo_id = cursor.lastrowid
    conexion.close()

    return {"id": nuevo_id, "nombre": nombre, "email": email}


@app.post("/api/login")
def login(datos: DatosLogin):
    email = datos.email.strip().lower()

    conexion = database.obtener_conexion()
    usuario = conexion.execute("SELECT * FROM usuarios WHERE email = ?", (email,)).fetchone()

    # Doy el mismo mensaje si el email no existe o si la contraseña está mal,
    # así no le digo a nadie qué emails están registrados
    if usuario is None or not comprobar_password(datos.password, usuario["password_hash"]):
        conexion.close()
        raise HTTPException(status_code=401, detail="Email o contraseña incorrectos")

    # Genero un token aleatorio nuevo y lo guardo en el usuario
    token = secrets.token_hex(32)
    conexion.execute("UPDATE usuarios SET token = ? WHERE id = ?", (token, usuario["id"]))
    conexion.commit()
    conexion.close()

    return {"token": token, "nombre": usuario["nombre"]}


# ---------- Rutas privadas (necesitan token) ----------

@app.post("/api/traducciones", status_code=201)
def guardar_traduccion(datos: DatosTraduccion, usuario=Depends(usuario_actual)):
    texto = datos.texto.strip()
    if texto == "":
        raise HTTPException(status_code=400, detail="El texto no puede estar vacío")
    if datos.confianza_media < 0 or datos.confianza_media > 1:
        raise HTTPException(status_code=400, detail="La confianza media debe estar entre 0 y 1")

    # El número de letras lo calculo yo aquí (sin contar los espacios) para no fiarme del cliente
    num_letras = len(texto.replace(" ", ""))
    fecha = datetime.now().isoformat(timespec="seconds")

    conexion = database.obtener_conexion()
    cursor = conexion.execute(
        "INSERT INTO traducciones (usuario_id, texto, origen, num_letras, confianza_media, fecha) "
        "VALUES (?, ?, ?, ?, ?, ?)",
        (usuario["id"], texto, datos.origen, num_letras, datos.confianza_media, fecha),
    )
    conexion.commit()
    nuevo_id = cursor.lastrowid
    conexion.close()

    return {
        "id": nuevo_id,
        "texto": texto,
        "origen": datos.origen,
        "num_letras": num_letras,
        "confianza_media": datos.confianza_media,
        "fecha": fecha,
    }


@app.get("/api/historial")
def historial(usuario=Depends(usuario_actual)):
    # Solo saco las traducciones del usuario del token, de la más nueva a la más antigua
    conexion = database.obtener_conexion()
    filas = conexion.execute(
        "SELECT id, texto, origen, num_letras, confianza_media, fecha FROM traducciones "
        "WHERE usuario_id = ? ORDER BY fecha DESC, id DESC",
        (usuario["id"],),
    ).fetchall()
    conexion.close()

    # Convierto cada fila en un diccionario para que FastAPI lo devuelva como JSON
    return [dict(fila) for fila in filas]


@app.delete("/api/traducciones/{id}")
def borrar_traduccion(id: int, usuario=Depends(usuario_actual)):
    conexion = database.obtener_conexion()
    # Pongo también usuario_id en el WHERE: así nadie puede borrar traducciones de otro usuario
    cursor = conexion.execute(
        "DELETE FROM traducciones WHERE id = ? AND usuario_id = ?", (id, usuario["id"])
    )
    conexion.commit()
    borradas = cursor.rowcount
    conexion.close()

    if borradas == 0:
        raise HTTPException(status_code=404, detail="Esa traducción no existe o no es tuya")
    return {"mensaje": "Traducción borrada"}


# ---------- Frontend ----------
# Lo monto al final para que las rutas /api/... tengan prioridad.
# html=True hace que al entrar en "/" se sirva index.html automáticamente.
CARPETA_FRONTEND = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "frontend")
app.mount("/", StaticFiles(directory=CARPETA_FRONTEND, html=True), name="frontend")
