# Datia · Analítica de la atención del cliente

Prototipo académico de **Datia**, una startup que convierte las cámaras de seguridad que un minimarket ya tiene en información comercial. Estima hacia dónde miran los clientes, arma un **mapa de calor de atención** sobre los estantes y muestra al dueño qué productos se miran y no se compran, con recomendaciones simples.

Proyecto del curso Customer Development, Universidad Privada Antenor Orrego (UPAO), Trujillo, 2026. Equipo 3.

## Probarlo en línea

- **App Datia:** https://said-al-alf.github.io/datia/
- **Laboratorio de video:** https://said-al-alf.github.io/datia/laboratorio/

Funciona en Chrome, Edge o Safari, en computadora o tablet. No necesita instalar nada.

## Qué se puede hacer

- Recorrer el **gemelo digital 3D** del minimarket, con sus cámaras y compradores simulados.
- Ver el **mapa de calor** por hora, día, semana o mes (tecla `H`).
- Revisar el **panel comercial**, con indicadores, productos que se miran pero no se venden, acciones de la semana y la vista previa del resumen por WhatsApp.
- **Probar con mi cámara**, donde la IA detecta el esqueleto de una o varias personas reales y su giro de cabeza mueve la mirada dentro del modelo.
- **Modo demo** (tecla `D`), que recorre solo la app en unos 90 segundos.
- **Laboratorio**, que analiza un video grabado. Detecta y sigue personas, pixela los rostros y mide el tiempo de cada una en el pasillo.

## Correrlo en tu computadora

1. Descarga el repositorio (botón **Code** y luego **Download ZIP**) y descomprímelo.
2. En Mac, haz doble clic en `Abrir Datia.command`. En otro sistema, abre una terminal en la carpeta y ejecuta `python3 servidor.py 8123`.
3. Entra a `http://localhost:8123`.

No abras `index.html` con doble clic. El navegador bloquea la IA y la cámara si la página no se sirve desde un servidor.

## Privacidad

El video se procesa en el navegador y no se envía a ningún servidor. La app no guarda imágenes ni identifica rostros. En el laboratorio los rostros se pixelan.

## Datos simulados

Los compradores, las ventas y el historial del panel son **simulados**. Lo real es la detección de personas y la orientación de la cabeza del modo cámara y del laboratorio.

## Estructura

```
index.html              interfaz de la app
css/styles.css          estilos
js/                     escena 3D, cámaras, compradores, panel y pose con cámara
vendor/                 librerías locales (three.js, MediaPipe y fuentes), para funcionar sin internet
img/                    logo e íconos
laboratorio/            análisis de un video grabado
servidor.py             servidor local sin caché
```

## Créditos

- [three.js](https://threejs.org), licencia MIT.
- [MediaPipe Pose Landmarker](https://developers.google.com/mediapipe), licencia Apache 2.0.
- Fuentes Inter e IBM Plex Mono, licencia SIL Open Font.
- El video de prueba del laboratorio proviene de un banco de videos de uso libre.
