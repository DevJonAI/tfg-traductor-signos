# Diagrama de arquitectura

La aplicación tiene dos partes que no se tocan en tiempo de ejecución:

- **La app web** (abajo y en el centro): el navegador habla con un único servidor FastAPI, que sirve las páginas,
  hace la detección con YOLOv8 y guarda los datos en SQLite.
- **El entrenamiento** (arriba): se hace una sola vez en Google Colab y su único resultado es el
  archivo `best.pt`, que copio a `backend/modelo/` y subo al repositorio.

```mermaid
flowchart TB
    subgraph NAV["Navegador (móvil / tablet / PC)"]
        direction LR
        P1["index.html + traducir.js<br/>webcam y subir imagen"]
        P2["historial.html + historial.js"]
        P3["cuenta.html + cuenta.js<br/>login y registro"]
        COMUN["comun.js<br/>llamarApi() · sesión en localStorage"]
        P1 --> COMUN
        P2 --> COMUN
        P3 --> COMUN
    end

    subgraph SRV["Servidor: un solo proceso uvicorn (puerto 8000)"]
        direction LR
        MAIN["main.py · FastAPI<br/>rutas /api/... y StaticFiles(frontend/)"]
        DET["detector.py<br/>Pillow + Ultralytics YOLO"]
        DB["database.py<br/>sqlite3"]
        MODELO[("modelo/best.pt<br/>YOLOv8n · 26 clases A-Z")]
        BD[("signos.db<br/>usuarios · traducciones")]
        MAIN -->|"detectar(bytes)"| DET
        MAIN -->|"obtener_conexion()"| DB
        DET -->|"se carga 1 vez al arrancar"| MODELO
        DB --> BD
    end

    COMUN -->|"HTTP(S) · JSON<br/>multipart/form-data (imágenes)<br/>Authorization: Bearer token"| MAIN
    MAIN -->|"HTML, CSS y JS estáticos"| NAV

    subgraph ENT["Entrenamiento (una sola vez, fuera de la app)"]
        direction LR
        RF[("Roboflow Universe<br/>compvi/lenguaje-de-signos<br/>+ ASL (american-sign-language-xgsyz)")]
        COLAB["Google Colab · GPU T4<br/>notebooks/entrenamiento_signos.ipynb<br/>Ultralytics YOLOv8n"]
        DRIVE[("Google Drive<br/>TFG_signos/runs/modelo_unido/<br/>weights/best.pt")]
        RF -->|"descarga en formato YOLOv8"| COLAB
        COLAB -->|"guarda runs y pesos"| DRIVE
    end

    DRIVE -.->|"descargo best.pt y lo copio a<br/>backend/modelo/ (commit)"| MODELO
```

## Qué es cada caja

| Pieza | Archivo | Qué hace |
|---|---|---|
| Páginas | `frontend/*.html` | Las 3 pantallas: Traducir, Historial y Cuenta |
| Lógica de cada página | `frontend/js/traducir.js`, `historial.js`, `cuenta.js` | Cámara, formación de palabras, formularios, lista del historial |
| Código común | `frontend/js/comun.js` | `llamarApi()` (todas las peticiones pasan por aquí), sesión en `localStorage`, menú |
| API | `backend/main.py` | 8 rutas `/api/...` y servir el frontend como estáticos |
| Detección | `backend/detector.py` | Carga `best.pt` una vez, aplica el giro EXIF y llama a `modelo.predict()` con confianza mínima 0,25 |
| Base de datos | `backend/database.py` | Abre la conexión a SQLite (ruta en `RUTA_BD`) y crea las 2 tablas |
| Entrenamiento | `notebooks/entrenamiento_signos.ipynb` | Grid Search, modelo final y reentrenamiento con los dos datasets unidos |
