# database.py
# Aquí tengo todo lo de la base de datos: la conexión a SQLite y la creación de las tablas.
# Uso el módulo sqlite3 que ya viene con Python, así no necesito instalar nada ni usar un ORM.

import os
import sqlite3

# Guardo el archivo signos.db dentro de la carpeta backend/.
# Dejo que se pueda cambiar con una variable de entorno (me vendrá bien para los tests y Docker).
CARPETA = os.path.dirname(os.path.abspath(__file__))
RUTA_BD = os.environ.get("RUTA_BD", os.path.join(CARPETA, "signos.db"))

# En Azure la BD va en /home/data/signos.db y esa carpeta no existe la primera vez,
# así que la creo yo (si ya existe, exist_ok hace que no dé error)
os.makedirs(os.path.dirname(os.path.abspath(RUTA_BD)), exist_ok=True)


def obtener_conexion():
    # Abro una conexión nueva cada vez que la necesito y la cierro al terminar.
    # Es lo más sencillo y con SQLite va de sobra para este proyecto.
    conexion = sqlite3.connect(RUTA_BD)
    # row_factory hace que cada fila se pueda leer como un diccionario: fila["nombre"]
    conexion.row_factory = sqlite3.Row
    # SQLite no comprueba las claves foráneas si no se lo pido expresamente
    conexion.execute("PRAGMA foreign_keys = ON")
    return conexion


def crear_tablas():
    # Creo las 2 tablas solo si no existen, así puedo llamar a esta función cada vez que arranca el servidor.
    conexion = obtener_conexion()
    conexion.execute("""
        CREATE TABLE IF NOT EXISTS usuarios (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nombre TEXT NOT NULL,
            email TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            token TEXT,
            fecha_alta TEXT NOT NULL
        )
    """)
    # Un usuario tiene muchas traducciones (1:N). Si borro un usuario se borran sus traducciones.
    conexion.execute("""
        CREATE TABLE IF NOT EXISTS traducciones (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            usuario_id INTEGER NOT NULL,
            texto TEXT NOT NULL,
            origen TEXT NOT NULL CHECK (origen IN ('webcam', 'imagen')),
            num_letras INTEGER NOT NULL,
            confianza_media REAL NOT NULL,
            fecha TEXT NOT NULL,
            FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
        )
    """)
    conexion.commit()
    conexion.close()


# Si ejecuto este archivo directamente (python backend/database.py) se crea la base de datos
if __name__ == "__main__":
    crear_tablas()
    print("Base de datos creada en", RUTA_BD)
