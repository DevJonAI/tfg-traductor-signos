# Diagrama de clases (módulos y funciones)

Mi código no usa clases propias salvo los 3 modelos de Pydantic: está organizado en **módulos**
(archivos) con funciones. Por eso en el diagrama cada módulo es una "clase" con el estereotipo
`<<módulo>>`: los atributos son sus constantes y variables globales, y los métodos son sus funciones.
Todo lo que aparece existe tal cual en el código.

```mermaid
classDiagram
    direction LR

    namespace Backend {
        class main["main.py"] {
            <<módulo>>
            +app : FastAPI
            +TIPOS_PERMITIDOS : list
            +TAMANO_MAXIMO : int = 5 MB
            +CARPETA_FRONTEND : str
            +hashear_password(password, salt=None) str
            +comprobar_password(password, password_guardado) bool
            +usuario_actual(authorization) Row
            +salud() GET /api/salud
            +clases() GET /api/clases
            +detectar(imagen) POST /api/detectar
            +registro(datos) POST /api/registro
            +login(datos) POST /api/login
            +guardar_traduccion(datos, usuario) POST /api/traducciones
            +historial(usuario) GET /api/historial
            +borrar_traduccion(id, usuario) DELETE /api/traducciones/id
        }
        class DatosRegistro {
            <<BaseModel>>
            +nombre : str
            +email : str
            +password : str
        }
        class DatosLogin {
            <<BaseModel>>
            +email : str
            +password : str
        }
        class DatosTraduccion {
            <<BaseModel>>
            +texto : str
            +origen : webcam | imagen
            +confianza_media : float
        }
        class database["database.py"] {
            <<módulo>>
            +CARPETA : str
            +RUTA_BD : str
            +obtener_conexion() Connection
            +crear_tablas() None
        }
        class detector["detector.py"] {
            <<módulo>>
            +CARPETA : str
            +RUTA_MODELO : str
            +CONFIANZA_MINIMA : float = 0.25
            +modelo : YOLO
            +CLASES : list
            +detectar(imagen_bytes) dict
        }
    }

    namespace Frontend {
        class comun["comun.js"] {
            <<módulo>>
            +obtenerToken() string
            +obtenerNombre() string
            +haySesion() bool
            +guardarSesion(token, nombre)
            +cerrarSesion()
            +llamarApi(ruta, metodo, cuerpo) Promise
            +textoDelError(datos) string
            +mostrarMensaje(elemento, texto, tipo)
            +prepararMenu()
        }
        class traducir["traducir.js"] {
            <<módulo>>
            +FRAMES_PARA_ACEPTAR = 6
            +INTERVALO_MS = 300
            +TAMANO_RECUADRO = 0.7
            +LADO_ENVIO = 640
            -camara
            -esperandoRespuesta
            -ultimaLetra
            -repeticiones
            -texto
            -confianzas
            +dibujarCajas(ctx, detecciones)
            +porcentaje(valor)
            +calcularRecuadro()
            +dibujarRecuadro(ctx, recuadro)
            +recolocarCajas(detecciones, recuadro)
            +encenderCamara()
            +apagarCamara()
            +detectarFrame()
            +reiniciarRacha()
            +pintarIndicador()
            +procesarLetra(deteccion)
            +anadirLetra(letra, confianza)
            +pintarTexto()
            +calcularConfianzaMedia()
            +elegirPestana(esWebcam)
        }
        class cuenta["cuenta.js"] {
            <<módulo>>
            +pintarPagina()
            +elegirPestana(esLogin)
            +entrar(email, password)
        }
        class historialjs["historial.js"] {
            <<módulo>>
            +formatearFecha(textoFecha)
            +crearTarjeta(traduccion)
            +borrar(id, tarjeta)
            +pintarContador()
            +cargarHistorial()
        }
    }

    main ..> DatosRegistro : recibe
    main ..> DatosLogin : recibe
    main ..> DatosTraduccion : recibe
    main --> database : usa
    main --> detector : usa
    traducir --> comun : usa
    cuenta --> comun : usa
    historialjs --> comun : usa
    comun ..> main : fetch /api/... (HTTP)
```

## Notas para explicarlo

- `+` son las funciones y constantes que se usan desde fuera o desde el HTML; en `traducir.js` marco
  con `-` algunas variables de estado internas (no están todas, solo las que explican la lógica).
- Las 8 funciones de ruta de `main.py` las llama FastAPI cuando llega la petición; el método HTTP y la
  ruta salen del decorador (`@app.get`, `@app.post`, `@app.delete`).
- `usuario_actual()` no es una ruta: es la dependencia que comprueba el token. Las 3 rutas privadas la
  reciben con `Depends(usuario_actual)`.
- `detector.modelo` se crea una sola vez al importar `detector.py` (al arrancar el servidor) y se
  "calienta" con una imagen negra de 640×640.
- Los 3 modelos de Pydantic heredan de `BaseModel`: FastAPI los usa para validar el JSON y devolver 422
  si falta un campo o el tipo no cuadra.
