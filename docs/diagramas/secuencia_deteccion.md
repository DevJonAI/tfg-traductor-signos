# Diagrama de secuencia: una detección por webcam

Lo que pasa desde que el usuario pulsa "Activar cámara" hasta que una letra se añade al texto,
con la app desplegada en Azure.

**Tiempos medidos** (los muestra la propia app debajo de los botones de la cámara):
en el móvil contra Azure, **Modelo: 527,3 ms · Total (ida y vuelta): 659 ms**
(captura `docs/capturas/movil_texto.png`). Es la medida de **un** frame; como referencia, la media de 10
peticiones desde mi PC con `curl` fue 734 ms de modelo (`docs/despliegue_azure.md`).
El "Total" incluye la red, el proxy de Azure, FastAPI y el modelo.

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuario
    participant T as traducir.js<br/>(navegador)
    participant C as comun.js<br/>llamarApi()
    participant AZ as Front-end Azure<br/>(HTTPS)
    participant M as main.py<br/>detectar()
    participant D as detector.py<br/>detectar()
    participant Y as YOLOv8n<br/>best.pt

    U->>T: Pulsa «Activar cámara»
    T->>T: encenderCamara(): getUserMedia(640×480)
    T->>T: setInterval(detectarFrame, 300 ms)

    loop Cada 300 ms mientras la cámara está encendida
        alt esperandoRespuesta == true
            T->>T: me salto este frame (no se acumulan peticiones)
        else el servidor ya contestó al anterior
            T->>T: calcularRecuadro() · recorto el 70 % central a 640×640
            T->>T: canvas.toBlob(JPEG, calidad 0,9) → FormData «imagen»
            T->>C: llamarApi("/detectar", "POST", formulario)
            Note over T,Y: Total (ida y vuelta) medido: 659 ms
            C->>AZ: POST /api/detectar (multipart/form-data)
            AZ->>M: HTTP al contenedor (puerto 8000)
            M->>M: compruebo tipo (jpeg/png/webp) y tamaño (≤ 5 MB)
            M->>D: detector.detectar(bytes)
            D->>D: Image.open + exif_transpose + convert("RGB")
            D->>Y: modelo.predict(imagen, conf=0.25)
            Note over D,Y: Modelo medido: 527,3 ms (CPU, plan B1)
            Y-->>D: cajas, clases y confianzas
            D->>D: ordeno por confianza (la 1ª es la ganadora)
            D-->>M: {detecciones, tiempo_ms}
            M-->>AZ: 200 JSON
            AZ-->>C: 200 JSON (HTTPS)
            C-->>T: datos
            T->>T: pinto «Modelo: X ms · Total: Y ms»
            T->>T: dibujarRecuadro() + recolocarCajas() + dibujarCajas()
            T->>T: procesarLetra(detecciones[0])
            alt no hay detección
                T->>T: reiniciarRacha() · «No veo ninguna letra»
            else misma letra que el frame anterior
                T->>T: repeticiones++ · barra de progreso n/6
                opt repeticiones == FRAMES_PARA_ACEPTAR (6)
                    T->>T: anadirLetra(letra, confianza media de los 6 frames)
                    T-->>U: la letra aparece en el texto
                end
            else letra distinta
                T->>T: ultimaLetra = nueva · repeticiones = 1
            end
        end
    end

    U->>T: Pulsa «Parar cámara»
    T->>T: apagarCamara(): clearInterval + parar las pistas de la cámara
```

## Lo que se deduce de los tiempos

- El frontend pide un frame cada 300 ms, pero como no manda uno nuevo hasta recibir la respuesta del
  anterior (`esperandoRespuesta`), en Azure el ritmo real lo marca el servidor: con ~659 ms por petición
  salen **~1,5 frames por segundo**.
- Aceptar una letra necesita 6 frames seguidos iguales: **unos 4 segundos** con la mano quieta
  (6 × ~659 ms), más si algún frame falla.
- Casi todo el tiempo es el modelo (527 de 659 ms, un 80 %): el plan B1 tiene 1 vCPU y no tiene GPU.
  La red y el resto de la petición son unos 130 ms. En la GPU T4 de Colab la inferencia media era 17,7 ms
  (`docs/notas_memoria.md`).
