# Especificación Abierta CBX v1.0 (Comic Book Extended)

- **Versión del estándar**: `1.0.0`
- **Extensiones oficiales**:
  - `.cbx` — Contenedor principal de cómic interactivo/multimedia
  - `.cbxl` — Paquete externo de localización/traducción (*CBX Locale Pack*)
- **MIME Types**:
  - `application/vnd.cbx+zip` (para `.cbx`)
  - `application/vnd.cbxl+zip` (para `.cbxl`)
- **Estado**: Especificación de Referencia v1.0
- **Licencia de la especificación**: Abierta / Dominio Público (CC0 / MIT) — libre para implementar por cualquier creador, editorial o desarrollador sin royalties.

---

## 1. Filosofía y Objetivos de Diseño

El formato **CBX (Comic Book Extended)** nace para superar las limitaciones físicas heredadas del papel en los formatos tradicionales (`.pdf`, `.cbz`, `.cbr`), manteniendo la **simplicidad radical de autoría** que hizo universal a `.cbz` ("una carpeta comprimida en ZIP").

### Principios Fundamentales
1. **Carpeta primero, ZIP al distribuir (*Folder-First*)**: Un proyecto `.cbx` durante su creación es simplemente una carpeta normal con archivos multimedia estándar y un manifiesto legible (`comic.json` o `comic.yaml`). Cualquier lector compatible puede abrir tanto el archivo `.cbx` empaquetado como la carpeta en vivo (*Live Folder*).
2. **Separación estricta entre Arte y Texto**: El texto nunca necesita quemarse en los píxeles del dibujo. Los bocadillos, cartelas y onomatopeyas viven en capas estructuradas vinculadas a archivos de idioma (`locales/*.json`) o paquetes externos `.cbxl`.
3. **Más allá de la página de papel (*Dual Layout: Stage Flow & Paged*)**: Un cómic `.cbx` puede crearse como **flujo puro de viñetas/escenas a pantalla completa (*Stage Flow*)** —con desenfoque periférico anti-spoiler entre la viñeta en foco y las contiguas— o como **páginas clásicas** (con plantillas predefinidas o polígonos libres) que también pueden leerse en *Stage Flow*.
4. **Multimedia al ritmo del lector**: El audio ambiente se define por **rangos narrativos** con *crossfade* continuo (sin cortarse al pasar de viñeta o página), y los vídeos dentro de viñetas soportan bucles tipo *cinemagraph*, reproducción única o **tiempo controlado por el dedo (*scrubbable video*)**.
5. **Degradación elegante (*Graceful Fallback*)**: Todo vídeo y todo minijuego/widget interactivo define obligatoriamente una imagen estática `poster`. Esto garantiza exportación limpia a PDF/CBZ estático, miniaturas instantáneas, ahorro de batería y compatibilidad con pantallas de tinta electrónica.
6. **Seguridad por diseño (*Zero-Trust Sandbox*)**: Ningún archivo `.cbx` puede acceder a internet, al sistema de archivos del usuario ni a APIs nativas del sistema operativo. Las mini-experiencias en JavaScript se ejecutan en un *sandbox* hermético sin red comunicándose únicamente mediante el protocolo declarativo `CBXBridge`.

---

## 2. Contenedor Físico y Estructura de Archivos

### 2.1 Empaquetado ZIP y Cabecera Mágica (`mimetype`)
Un archivo `.cbx` es un archivo **ZIP estándar (ISO/IEC 21320-1)** con compresión `STORE` (método `0`, sin recomprimir activos ya comprimidos como WebP/WebM/Opus) o `DEFLATE` (método `8`, ideal para `comic.json`, `locales/*.json` y `.svg`).

Para permitir la detección instantánea por *magic bytes* en gestores de archivos de Linux (`xdg-mime`), Android, macOS y Windows (igual que EPUB y OpenDocument):
- **La primera entrada del ZIP DEBE llamarse `mimetype`**.
- DEBE almacenarse **sin comprimir (`STORE`, método `0`)** y sin campos extra en la cabecera local ZIP.
- Su contenido exacto en ASCII (23 bytes, sin salto de línea final) DEBE ser:
  ```text
  application/vnd.cbx+zip
  ```
  *(De este modo, los bytes en el offset `30..38` son `mimetype` y en `38..61` son `application/vnd.cbx+zip`)*.
- **Tolerancia en lectores**: Aunque todo empaquetador oficial (`cbx pack`) DEBE generar la entrada `mimetype` conforme a esta regla, los lectores DEBEN abrir igualmente archivos `.cbx` creados con herramientas ZIP genéricas donde `mimetype` falte o no sea la primera entrada, siempre que exista `comic.json` en la raíz.

### 2.2 Estructura de Directorios Estándar

```text
mi-comic.cbx (o carpeta mi-comic/ durante creación)
├── mimetype                       # Obligatorio al empaquetar ("application/vnd.cbx+zip")
├── comic.json                     # Manifiesto canónico (en carpeta también se admite comic.yaml)
├── locales/                       # Pistas de idioma integradas (códigos BCP-47)
│   ├── es.json
│   ├── en.json
│   └── ja.json
├── assets/
│   ├── images/                    # Formatos soportados: .webp (recomendado), .avif, .png, .jpg, .svg
│   ├── video/                     # Formatos soportados: .webm (VP9/AV1, recomendado), .mp4 (H.264)
│   ├── audio/                     # Formatos soportados: .opus, .ogg (recomendados), .mp3, .wav
│   ├── fonts/                     # Tipografías embebidas: .woff2 (recomendado), .ttf, .otf
│   └── widgets/                   # Mini-experiencias interactivas HTML/JS en sandbox
│       └── cerradura/
│           ├── index.html
│           └── game.js
└── thumbs/                        # Opcional: portada y miniaturas pre-renderizadas
    └── cover.webp
```

### 2.3 Reglas de Seguridad de Rutas
- Todas las rutas dentro de `comic.json` y `locales/*.json` DEBEN ser rutas relativas POSIX con separador `/` (ej. `"assets/images/p01_v01.webp"`).
- **PROHIBIDO**: rutas absolutas (`/etc/...`, `C:\...`), segmentos `..` (*path traversal*), enlaces simbólicos dentro del ZIP o URLs remotas (`http://`, `https://`, `ws://`). Todo lector o validador DEBE rechazar inmediatamente cualquier entrada que infrinja esta regla.

### 2.4 Autoría en YAML (`comic.yaml`)
Para facilitar la escritura manual por guionistas y dibujantes:
- En modo **Carpeta en Vivo**, un proyecto puede usar `comic.yaml` (o `comic.yml`) en lugar de `comic.json` con exactamente la misma estructura semántica.
- Al empaquetar con `cbx pack`, el archivo YAML se valida y se compila automáticamente a **`comic.json` canónico UTF-8**, de modo que los lectores de `.cbx` solo necesitan un parser JSON estándar.

---

## 3. Sistema de Coordenadas y Unidades

Para garantizar independencia total de resolución (desde un móvil Android de 6" hasta un monitor 4K o una remasterización de arte):

- **Coordenadas porcentuales normalizadas (`0.0` a `100.0`)**:
  - Todo rectángulo `{ "x": number, "y": number, "w": number, "h": number }` y todo punto `[x, y]` se expresa en **porcentaje (`0` a `100`) respecto a su contenedor padre**:
    - En una `Page` con geometría personalizada, el contenedor padre es el lienzo de la página (`pageAspectRatio`).
    - Dentro de un `Panel` (capas, bocadillos, hotspots, lengüetas pop-up), el contenedor padre es el rectángulo delimitador (*bounding box*) de esa viñeta.
  - `(0, 0)` es la esquina superior izquierda; `(50, 50)` es el centro exacto; `(100, 100)` es la esquina inferior derecha.
  - *Excepción controlada*: las capas con `"breakout": true` (personajes u onomatopeyas que rompen el marco de la viñeta) pueden usar valores ligeramente fuera de `0..100` (ej. `-10` a `110`).

---

## 4. Modelo Narrativo Dual: *Stage Flow* ("Sin Páginas") y *Paged* (Páginas Clásicas)

CBX soporta de forma nativa dos paradigmas de creación que convergen en un mismo motor de reproducción:

```mermaid
flowchart LR
    A["Cómic Stage-Native (scenes[])"] --> C["Timeline Unificado de Beats y Viñetas"]
    B["Cómic Paged Clásico (pages[])"] --> C
    C --> D["Modo Escenario (Stage Flow + Peek Blur)"]
    C --> E["Modo Página / Doble Página / Scroll"]
```

### 4.1 Paradigma A: `scenes[]` (Nativo Digital / Sin Páginas de Papel)
Ideal para cómics creados directamente para pantallas. No existe la página A4: el cómic se compone de **Escenas (`Scene`)** que agrupan una secuencia de **Viñetas (`Panel`)**.
- Cada viñeta define su proporción en `aspectRatio`. Se admite `"auto"` o una relación de ancho y alto positivos, por ejemplo `"16:9"`, `"2:3"` o `"1.5:1"`.
- **Modo Escenario (*Stage Flow*)**: La viñeta activa ocupa el área máxima óptima de la pantalla a total nitidez, mientras que la viñeta anterior y la siguiente asoman ligeramente arriba/abajo (o izquierda/derecha) con **desenfoque gaussiano (`peek blur`) y atenuación**, eliminando spoilers periféricos y permitiendo transición táctil fluida (*swipe & snap*).
- **Agrupación en *Beats* (`beatId`)**: Si el autor desea que dos o tres viñetas pequeñas se vean simultáneamente en pantalla (ej. una conversación telefónica partida o un ritmo rápido *tic-tac*), les asigna el mismo `beatId` y `beatLayout` (`"row"` o `"column"`).
- **Corte dramático (`reveal: "cut"`)**: Si una viñeta contiene una sorpresa o *jump-scare*, `reveal: "cut"` impide que asome desenfocada antes de llegar a ella.

- **Transición (`transition`)**: entrada de la viñeta en Escenario. `"fade"` (fundido), `"slide"` (llega desde el lado de lectura), `"zoom"` (acercamiento), `"flash"` (un único destello), `"shake"` (sacudida) o `"iris"` (apertura circular). Sin el campo, el lector usa su entrada habitual.
- **Cámara (`camera`)**: mueve la ilustración dentro de la viñeta en Escenario, de `from` a `to`, en `durationMs`. Cada encuadre indica un punto (`x`, `y`, de 0 a 100) y un aumento (`zoom`, de 1 a 4). El encuadre que falta equivale a la viñeta completa. Bocadillos y rótulos no se mueven, así que conviene terminar en la viñeta completa si hay rabillos.
  ```json
  { "transition": "flash", "camera": { "from": { "x": 70, "y": 40, "zoom": 1.6 }, "durationMs": 5000 } }
  ```
  El lector deja quieta la cámara si la viñeta tiene zonas táctiles, juegos o mecánicas, y omite cámara y transición con «Reducir movimiento». Ambos campos son opcionales y se añadieron después de la primera publicación de 1.0: un lector estricto anterior puede rechazar los cómics que los usen.

### 4.2 Paradigma B: `pages[]` (Páginas con Plantillas o Polígonos Libres)
Ideal para cómic europeo (BD), cómic americano, manga o adaptación de obras pensadas también para impresión.
- Cada página puede usar una **Plantilla Predefinida (`template`)** o **Geometría Personalizada (`custom`)**.
- Como cada viñeta dentro de la página tiene un orden de lectura determinista, **cualquier cómic `pages[]` puede leerse tanto en Vista Página / Doble Página como en Modo Escenario (*Stage Flow*) con un solo clic**.

### 4.3 Catálogo Oficial de Plantillas de Página (`template`)
Todo lector CBX v1.0 DEBE implementar las siguientes plantillas estándar (con margen exterior `margin` y calle entre viñetas `gutter` configurables, por defecto `margin: 3`, `gutter: 2`):

| ID de `template` | Viñetas (`slots`) | Descripción geométrica |
| :--- | :---: | :--- |
| `"splash"` | 1 | Viñeta única a página completa (`0..100` menos margen; `margin: 0` para *full-bleed*). |
| `"split-h"` | 2 | Dos viñetas apiladas horizontalmente (arriba / abajo, 50% cada una). |
| `"split-v"` | 2 | Dos viñetas verticales lado a lado (izquierda / derecha, respeta `reading.direction` `ltr`/`rtl`). |
| `"cinematic-3"` | 3 | Tres franjas panorámicas apiladas verticalmente (1/3 de altura cada una). |
| `"grid-2x2"` | 4 | Cuadrícula clásica de 2 columnas × 2 filas (orden según `ltr` o `rtl`). |
| `"grid-2x3"` | 6 | Rejilla clásica de cómic de 2 columnas × 3 filas (6 viñetas). |
| `"hero-top-3"` | 3 | Gran viñeta panorámica superior (55% alto) + 2 viñetas inferiores lado a lado (45% alto). |
| `"hero-bottom-3"` | 3 | 2 viñetas superiores lado a lado (45% alto) + gran viñeta inferior (55% alto). |
| `"manga-4-diagonal"` | 4 | Composición dinámica con cortes oblicuos trapezoidales (4 polígonos con calle inclinada). |
| `"custom"` | N | Cada viñeta define su propio `frame` (`rect`, `rounded` o `polygon` libre). |

---

## 5. Anatomía Completa del Manifiesto (`comic.json`)

### 5.1 Raíz del Manifiesto
| Campo | Tipo | Obligatorio | Descripción |
| :--- | :--- | :---: | :--- |
| `$schema` | `string` | No | Ruta o URI al esquema JSON (`schemas/cbx.schema.json`) para autocompletado en editores. |
| `cbxVersion` | `"1.0"` | **Sí** | Versión de la especificación CBX. |
| `id` | `string` | **Sí** | Identificador único global del cómic (UUID o reverse-DNS, ej. `"org.cbx.demo.lluvia-neon"`). |
| `metadata` | `Metadata` | **Sí** | Metadatos bibliográficos (título, autores, serie, número, portada, licencia). |
| `reading` | `ReadingConfig` | **Sí** | Dirección (`"ltr"` \| `"rtl"`), vista sugerida (`"stage"` \| `"paged"` \| `"double"` \| `"scroll"`), idioma base y lista de idiomas incluidos. |
| `fonts` | `FontDef[]` | No | Registro de tipografías embebidas en `assets/fonts/`. |
| `initialState` | `Record<string, boolean\|number\|string>` | No | Diccionario de variables de estado narrativo inicial (memoria viva del cómic). |
| `audioTracks` | `AudioTrack[]` | No | Pistas de sonido ambiente y música por rangos de páginas/escenas/viñetas con *crossfade*. |
| `pages` | `Page[]` | Condicional | Lista de páginas (obligatorio si no se define `scenes`; pueden coexistir o usarse uno de los dos). |
| `scenes` | `Scene[]` | Condicional | Lista de escenas nativas *Stage Flow* sin página de papel (obligatorio si no se define `pages`). |

---

## 6. Especificación de Capas y Capacidades de Viñeta (`Panel`)

Una viñeta (`Panel`) es una unidad escénica rica. Para mantener la curva de aprendizaje mínima:
- **Atajo simple**: Si una viñeta solo tiene una imagen estática, basta escribir `"image": "assets/images/v01.webp"`.
- **Pila avanzada (`layers[]`)**: Para combinar múltiples planos, paralaje, vídeos, bocetos *Director's Cut*, mecánicas *Pop-up* o minijuegos JS, se define `layers[]` (renderizadas en orden de índice, de fondo a frente).

### 6.1 Tipos de Capa (`Layer`)

#### A. Capa de Imagen + Paralaje + *Director's Cut* (`"type": "image"`)
```json
{
  "id": "bg_alley",
  "type": "image",
  "src": "assets/images/p01_alley_color.webp",
  "altSrc": {
    "sketch": "assets/images/p01_alley_sketch.webp",
    "inks": "assets/images/p01_alley_inks.webp"
  },
  "rect": { "x": -5, "y": -5, "w": 110, "h": 110 },
  "fit": "cover",
  "parallaxDepth": -0.35,
  "breakout": false,
  "condition": { "var": "saved_dog", "op": "eq", "value": true }
}
```
- `parallaxDepth` (`-1.0` a `1.0`): Desplaza suavemente la capa en respuesta al ratón, scroll o giroscopio en móvil creando efecto **2.5D**.
- `altSrc`: Permite al lector alternar o deslizar una cortina de rayos X entre el arte final y el **boceto (`sketch`)** o **entintado (`inks`)** del artista.
- `condition`: Hace que la capa solo aparezca si se cumple una condición en la memoria `state` del cómic.

#### B. Capa de Vídeo / *Living Panel* / *Scrubbable Video* (`"type": "video"`)
```json
{
  "id": "neon_rain_vid",
  "type": "video",
  "src": "assets/video/neon_flicker.webm",
  "poster": "assets/images/neon_flicker_poster.webp",
  "playback": "loop",
  "muted": true
}
```
- **`poster` (OBLIGATORIO)**: Imagen estática equivalente. Se usa instantáneamente mientras carga el stream, en modo ahorro de batería y al exportar a PDF/CBZ.
- **`playback`**:
  - `"loop"`: Bucle continuo mientras la viñeta está visible (ideal para *cinemagraphs*: lluvia, fuego, neones).
  - `"once"`: Se reproduce una sola vez al entrar la viñeta en foco y congela su último fotograma.
  - `"pingpong"`: Reproduce hacia adelante y hacia atrás suavemente.
  - **`"scrub"`**: **Tiempo controlado por el lector**. El progreso del vídeo (`0%` a `100%` de su duración) queda vinculado al arrastre táctil/ratón o rueda sobre `scrubAxis` (`"x"` o `"y"`), mostrando un indicador sutil de deslizamiento.

#### C. Mecánicas Táctiles Tipo Libro Infantil *Pop-Up* (`"type": "interactive_popup"`)
Permite interactividad física sin escribir ni una línea de JavaScript:
1. **`"mechanic": "slider"` (Lengüeta deslizable)**:
   - El usuario arrastra en `axis` (`"x"` o `"y"`). El valor `0.0 -> 1.0` interpola posición, rotación, escala y opacidad entre `fromTransform` y `toTransform` sobre la imagen `src`.
   - Al superar `completeThreshold` (ej. `0.9`), puede disparar `sfx` y mutar variables de `state` (`onCompleteActions`).
2. **`"mechanic": "flap"` (Solapa abrible)**:
   - Al clicar/tocar, alterna entre `src` (cerrado, ej. sobre o puerta) y `openSrc` (abierto, revelando lo que hay detrás), disparando `sfx` y `onOpenActions`.
3. **`"mechanic": "flashlight"` (Linterna / Rayos X)**:
   - Cubre la viñeta con `src` (ej. habitación a oscuras) y recorta un círculo suave de radio `radius` centrado en el dedo o cursor que deja ver `revealSrc` (pistas ocultas en la capa inferior).

#### D. Cartucho Interactivo HTML/JS en Sandbox (`"type": "widget"`)
Para minijuegos, puzzles, teclados de seguridad o simulaciones físicas:
```json
{
  "id": "keypad_puzzle",
  "type": "widget",
  "entry": "assets/widgets/keypad/index.html",
  "poster": "assets/images/keypad_poster.webp",
  "rect": { "x": 15, "y": 10, "w": 70, "h": 80 },
  "allowedStateKeys": ["door_unlocked", "alarm_triggered"],
  "params": { "targetCode": "2049", "maxAttempts": 3 }
}
```

---

## 7. Protocolo Seguro `CBXBridge` para Widgets HTML/JS

Todo `widget` DEBE ejecutarse dentro de un `<iframe sandbox="allow-scripts">` con Content-Security-Policy estricta:
```http
Content-Security-Policy: default-src 'none'; script-src 'self' 'unsafe-inline' cbx:; style-src 'self' 'unsafe-inline' cbx:; img-src 'self' data: blob: cbx:; media-src 'self' blob: cbx:; font-src 'self' cbx:; connect-src 'none';
```
- **Sin `allow-same-origin`**, sin acceso a `window.__TAURI__`, sin acceso a red (`connect-src 'none'`), sin cookies ni `localStorage`.
- Todos los recursos relativos del widget se sirven desde el contenedor `.cbx` mediante el esquema de solo lectura `cbx://`.

### Mensajes `postMessage` del Lector al Widget (`Reader -> Widget`)
Al cargar el iframe, y cada vez que cambia el idioma activo, el lector envía:
```json
{
  "cbxBridge": "1.0",
  "type": "cbx:init",
  "payload": {
    "locale": "es",
    "theme": "dark",
    "params": { "targetCode": "2049", "maxAttempts": 3 },
    "state": { "door_unlocked": false, "alarm_triggered": false },
    "strings": { "widget.keypad.prompt": "INTRODUCE EL CÓDIGO" }
  }
}
```

### Mensajes `postMessage` del Widget al Lector (`Widget -> Reader`)
El lector valida el esquema del mensaje y verifica que cualquier clave de estado esté en `allowedStateKeys`:
- **`cbx:set_state`**: `{ "cbxBridge": "1.0", "type": "cbx:set_state", "payload": { "key": "door_unlocked", "value": true } }`
- **`cbx:play_sfx`**: `{ "cbxBridge": "1.0", "type": "cbx:play_sfx", "payload": { "src": "assets/audio/beep.wav", "volume": 0.8 } }`
- **`cbx:haptic`**: `{ "cbxBridge": "1.0", "type": "cbx:haptic", "payload": { "pattern": "light_tap" } }`
- **`cbx:complete`**: `{ "cbxBridge": "1.0", "type": "cbx:complete", "payload": { "advance": true, "goto": "scene_interior" } }`

---

## 8. Hotspots, Personajes Brillantes y Bocadillos Traducibles

### 8.1 Hotspots y Personajes Interactivos con Brillo (`hotspots[]`)
Permite mostrar una viñeta con **el arte 100% limpio de texto** donde uno o varios personajes/objetos emiten un aura o pulso sutil, desplegando su diálogo al clicarlos:

```json
{
  "id": "hs_detective",
  "shape": "polygon",
  "points": [[22, 25], [46, 25], [50, 92], [18, 92]],
  "visual": "glow",
  "glowColor": "#38bdf8",
  "labelKey": "hotspot.detective",
  "sfx": "assets/audio/coat_rustle.ogg",
  "actions": [{ "type": "set", "var": "talked_to_detective", "value": true }]
}
```
- `visual`: `"glow"` (halo luminoso animado), `"pulse"` (anillo pulsante discreto), `"outline"` (contorno de tinta brillante), `"none"` (secreto/easter-egg).
- Si se indica `layerId` en lugar de `points`/`rect`, el brillo `drop-shadow` se aplica directamente a la silueta PNG/WebP transparente de esa capa del personaje.

### 8.2 Sistema Unificado de Bocadillos (`balloons[]`)
Cada bocadillo separa su geometría/estilo (en `comic.json`) de su contenido textual (en `locales/<lang>.json` mediante `textKey`):

```json
{
  "id": "b01",
  "textKey": "s01.p02.b01",
  "speaker": "Inspectora Vega",
  "kind": "speech",
  "rect": { "x": 48, "y": 8, "w": 46, "h": 24 },
  "tailTip": [38, 36],
  "trigger": "hotspot",
  "hotspotId": "hs_detective",
  "effect": "none",
  "fontId": "dialogue"
}
```

#### Tipos de Bocadillo (`kind`)
- `"speech"`: Globo vectorial elíptico/redondeado con rabillo apuntando a `tailTip: [x, y]`.
- `"thought"`: Globo de pensamiento (nube suave + burbujas hacia `tailTip`).
- `"shout"`: Globo vectorial estrellado de grito/impacto.
- `"whisper"`: Globo con borde discontinuo y tipografía ligeramente reducida.
- `"caption"`: Cartela rectangular de narrador (sin rabillo).
- `"sfx"`: Onomatopeya flotante estilizada con trazo exterior, rotación e inclinación.
- `"art_region"`: **Caja invisible sobre bocadillo dibujado por el artista** en el arte limpio (el motor solo auto-ajusta y centra el texto traducido dentro de `rect`).

#### Medida del globo y de la letra
- `rect` es el espacio máximo. El lector elige un cuerpo de letra común para toda la lámina, ciñe el globo al texto y lo mantiene arrimado al lado donde lo colocó el autor.
- `tailTip` señala a quien habla. El rabillo forma parte del contorno y se detiene antes de llegar, para no tapar la cara. También lo admiten `"shout"` y `"thought"`.
- En `"sfx"` la letra llena `rect`. `style.borderColor` es el contorno y `style.bgColor` el relieve. Si faltan, el lector elige los que contrastan con `textColor`.

#### Disparadores Unificados (`trigger`)
- `"immediate"` *(por defecto)*: Visible desde que se muestra la viñeta.
- `"step"`: Diálogo secuencial dentro de la misma viñeta (`stepIndex`: `1, 2, 3...`). Al avanzar (clic/espacio/swipe), van apareciendo las réplicas en orden sin cambiar de dibujo.
- `"hotspot"`: Oculto inicialmente para disfrutar del arte limpio; se despliega encima al clicar el `hotspotId` asociado (si varios bocadillos comparten `hotspotId`, ciclan o se apilan por `stepIndex`).
  - *Regla de accesibilidad*: Todo lector DEBE ofrecer un interruptor rápido **"Mostrar todos los diálogos"** que fuerce la visibilidad de los bocadillos `hotspot` y `step` para lectura rápida o accesibilidad.

#### Micro-efectos Expresivos (`effect`)
- `"none"`, `"tremble"` (vibración sutil de miedo o frío), `"pulse"` (latido/énfasis), `"slam"` (entrada con impacto), `"typewriter"` (aparición letra a letra).

---

## 9. Localización Integrada y Paquetes Externos (`.cbxl`)

### 9.1 Estructura de `locales/<idioma>.json`
```json
{
  "$schema": "../schemas/cbxl.schema.json",
  "cbxLocaleVersion": "1.0",
  "comicId": "org.cbx.demo.lluvia-neon",
  "locale": "es",
  "label": "Español",
  "direction": "ltr",
  "translator": "Equipo Demo CBX",
  "metadata": {
    "title": "Lluvia de Neón",
    "subtitle": "Episodio 1: La Puerta Azul",
    "summary": "Una noche de lluvia interminable, una cerradura electrónica y un testigo que solo habla si te acercas."
  },
  "fontOverrides": {
    "dialogue": "assets/fonts/DialogueFont.woff2"
  },
  "strings": {
    "s01.p01.b01": "Tres noches seguidas diluviando sobre el sector 7...",
    "s01.p02.b01": "No toques esa cerradura todavía. Mira las marcas en el suelo.",
    "s01.p02.sfx_thunder": {
      "text": "¡BRUUUM!",
      "fontSizeScale": 1.15
    },
    "choice.enter_alley": "Entrar por el callejón trasero",
    "choice.force_door": "Intentar abrir la puerta blindada"
  }
}
```

### 9.2 Paquetes de Traducción Comunitaria (`.cbxl`)
Para permitir traducciones de fans o editoriales sin modificar ni redistribuir el archivo `.cbx` original:
- Un archivo `nombre.fr.cbxl` es un contenedor ZIP con:
  - `mimetype` sin comprimir con valor `application/vnd.cbxl+zip` (recomendado).
  - `locale.json` en la raíz con el mismo esquema que `locales/<idioma>.json`.
  - Carpetas opcionales `fonts/` (ej. para añadir soporte cirílico, árabe o CJK no incluido en el `.cbx` original) y `assets/` (para `altAsset` de onomatopeyas dibujadas).
- Durante desarrollo, el lector también permite importar directamente un archivo suelto `*.locale.json`.
- **Auto-descubrimiento**: Al abrir `/ruta/comic.cbx`, el lector busca automáticamente archivos `comic.*.cbxl` en la misma carpeta del sistema operativo y los añade al selector de idiomas.

---

## 10. Motor de Audio, Atmósfera y Háptica

### 10.1 Pistas de Ambiente por Rango (`audioTracks[]`)
El problema clásico del audio en cómics es que cada persona lee a distinta velocidad. En CBX, las pistas de ambiente (`kind: "ambient"` o `"music"`) declaran un rango `[from, to]` usando **IDs de página, escena o viñeta**:

```json
{
  "id": "heavy_rain",
  "src": "assets/audio/rain_loop.ogg",
  "kind": "ambient",
  "loop": true,
  "volume": 0.65,
  "fadeInMs": 1800,
  "fadeOutMs": 1800,
  "range": {
    "from": "s01_p01",
    "to": "s01_p04"
  }
}
```
- **Regla de Continuidad**: Mientras la posición activa del lector permanezca dentro del intervalo inclusivo `[indexOf(from) .. indexOf(to)]` en la línea temporal resuelta, la pista **NO se reinicia** al pasar de viñeta o página.
- **Crossfade**: Al saltar de una viñeta en `[s01_p01..s01_p04]` (lluvia exterior) a `s02_p01` que inicia otra pista `rain_muffled_bar.ogg`, el motor atenúa linealmente o con curva *equal-power* la primera durante `fadeOutMs` mientras sube la segunda durante `fadeInMs`.

### 10.2 Efectos de Sonido Puntuales (`Panel.sfx[]`)
Efectos de disparo único (`loop: false`) asociados a una viñeta:
- `trigger: "enter"`: Suena al entrar la viñeta en foco.
- `trigger: "step"`: Suena cuando se revela el paso `stepIndex` del diálogo secuencial.
- `trigger: "hotspot"`: Suena al interactuar con `hotspotId`.

### 10.3 Atmósfera Exterior y Háptica (`atmosphere`)
Definible a nivel de `Scene`, `Page` o `Panel` (el nivel más específico hereda y sobrescribe al superior):
- `ambilight`: `boolean | string` — En *Modo Escenario*, ilumina suavemente el fondo alrededor de la viñeta con un color extraído de la imagen o el color hexadecimal indicado.
- `particles`: `"none" | "rain" | "snow" | "embers" | "fog"` — Renderiza una capa ligera de partículas ambientales en el espacio escénico.
- `haptics`: `"none" | "light_tap" | "heavy_impact" | "heartbeat" | "rumble" | number[]` — Dispara vibración táctil en dispositivos compatibles (Android / mandos).

---

## 11. Estado Narrativo (`state`), Condiciones y Ramas (`choices[]`)

### 11.1 Expresiones Condicionales (`ConditionExpr`)
Permiten viñetas, capas, bocadillos u opciones de diálogo reactivas:
```json
{ "var": "door_unlocked", "op": "eq", "value": true }
```
Operadores soportados (`op`):
- `"eq"` (`==`), `"neq"` (`!=`), `"gt"` (`>`), `"gte"` (`>=`), `"lt"` (`<`), `"lte"` (`<=`).
- Composición lógica opcional: `{ "all": [Cond1, Cond2] }` (AND) o `{ "any": [Cond1, Cond2] }` (OR).

### 11.2 Acciones de Mutación de Estado (`StateAction`)
Ejecutables al entrar en una viñeta (`onEnterActions`), al clicar un hotspot, al completar un pop-up o al elegir una opción:
- `{ "type": "set", "var": "has_key", "value": true }`
- `{ "type": "toggle", "var": "lantern_on" }`
- `{ "type": "add", "var": "trust", "value": 1 }`

### 11.3 Decisiones / Ramas Narrativas (`Panel.choices`)
```json
{
  "promptKey": "s01.p04.choice_prompt",
  "options": [
    {
      "id": "opt_open_door",
      "labelKey": "choice.open_unlocked_door",
      "condition": { "var": "door_unlocked", "op": "eq", "value": true },
      "actions": [{ "type": "add", "var": "stealth_score", "value": 1 }],
      "goto": "s02_p01"
    },
    {
      "id": "opt_alley",
      "labelKey": "choice.enter_alley",
      "goto": "s03_p01"
    }
  ]
}
```
Cuando una viñeta tiene `choices`, al llegar al último paso de diálogo de la viñeta el avance lineal estándar se detiene mostrando las opciones disponibles; al elegir una, se aplican sus `actions` y el lector navega al destino `goto` (ID de viñeta, página o escena).

---

## 12. Exportación Estática (PDF / CBZ) y Retrocompatibilidad `.cbz`

1. **Regla de Renderizado Estático (Exportar a PDF / CBZ)**:
   - Cada página (o cada *Beat* en cómics `scenes[]`) se compone usando el **idioma activo seleccionado por el usuario**.
   - Toda capa `video` o `widget` se sustituye por su imagen obligatoria `poster`.
   - Toda capa `interactive_popup` se renderiza en su estado inicial (o estado actual si se exporta la partida en curso).
   - Todos los bocadillos visibles cuya condición `condition` se cumpla (incluyendo `step` y `hotspot` para no perder diálogos en papel) se renderizan sobre la viñeta.
2. **Retrocompatibilidad de Lectura `.cbz`**:
   - Todo lector de referencia CBX DEBE abrir archivos `.cbz` clásicos ordenando sus entradas de imagen natural/alfanuméricamente (`001.jpg`, `002.jpg`, ..., `010.jpg`) y envolviendo cada imagen en memoria como una página `template: "splash"` sintética.

---

## 13. Ejemplo Completo Mínimo y Avanzado (`comic.json`)

```json
{
  "$schema": "./schemas/cbx.schema.json",
  "cbxVersion": "1.0",
  "id": "org.cbx.examples.neon-rain",
  "metadata": {
    "title": "Lluvia de Neón",
    "creators": [
      { "name": "Estudio CBX", "role": "writer" },
      { "name": "Estudio CBX", "role": "artist" }
    ],
    "releaseDate": "2026-12-19",
    "genres": ["sci-fi", "noir"],
    "coverAsset": "assets/images/cover.webp",
    "license": "CC-BY-4.0"
  },
  "reading": {
    "direction": "ltr",
    "defaultView": "stage",
    "defaultLocale": "es",
    "locales": ["es", "en"]
  },
  "initialState": {
    "door_unlocked": false,
    "talked_to_witness": false
  },
  "audioTracks": [
    {
      "id": "rain_exterior",
      "src": "assets/audio/rain_loop.wav",
      "kind": "ambient",
      "loop": true,
      "volume": 0.6,
      "fadeInMs": 1500,
      "fadeOutMs": 1500,
      "range": { "from": "s01_p01", "to": "s01_p03" }
    }
  ],
  "scenes": [
    {
      "id": "s01_exterior",
      "titleKey": "scene.01.title",
      "atmosphere": {
        "ambilight": "#0f172a",
        "particles": "rain"
      },
      "panels": [
        {
          "id": "s01_p01",
          "aspectRatio": "16:9",
          "layers": [
            {
              "id": "alley_bg",
              "type": "image",
              "src": "assets/images/s01_p01_bg.svg",
              "altSrc": { "sketch": "assets/images/s01_p01_sketch.svg" },
              "parallaxDepth": -0.2
            },
            {
              "id": "neon_sign",
              "type": "video",
              "src": "assets/video/neon_sign.webm",
              "poster": "assets/images/neon_sign_poster.svg",
              "rect": { "x": 62, "y": 12, "w": 28, "h": 22 },
              "playback": "loop"
            }
          ],
          "hotspots": [
            {
              "id": "hs_witness",
              "shape": "rect",
              "rect": { "x": 18, "y": 32, "w": 24, "h": 60 },
              "visual": "glow",
              "glowColor": "#38bdf8",
              "actions": [{ "type": "set", "var": "talked_to_witness", "value": true }]
            }
          ],
          "balloons": [
            {
              "id": "b_intro",
              "textKey": "s01.p01.caption",
              "kind": "caption",
              "rect": { "x": 5, "y": 5, "w": 48, "h": 14 },
              "trigger": "immediate"
            },
            {
              "id": "b_witness",
              "textKey": "s01.p01.witness_secret",
              "speaker": "Testigo",
              "kind": "whisper",
              "rect": { "x": 25, "y": 14, "w": 42, "h": 18 },
              "tailTip": [30, 38],
              "trigger": "hotspot",
              "hotspotId": "hs_witness"
            }
          ]
        }
      ]
    }
  ]
}
```
