<img align="right" width="154" src="apps/cbx-reader/ui/pliegue-entero.svg" alt="Pliegue, la mascota de CBX">

# CBX · Comic Book Extended

CBX es un formato abierto de cómic digital. Un archivo `.cbx` reúne ilustraciones, textos traducibles, sonido y decisiones que pueden cambiar el desenlace. Una traducción adicional se distribuye como archivo `.cbxl`.

Pliegue, el zorro de origami de [PDF Arena](https://cbx.iaen.es/leer/?abrir=comics/pdf-arena.cbx), es la mascota de CBX.

**[Leer los once cómics](https://cbx.iaen.es/)** · [Cómo funciona el formato](https://cbx.iaen.es/formato/) · [Especificación v1.0](SPEC_CBX_V1.md) · [Licencia](LICENSE)

## Demos interactivas

En [**PDF Arena · El lector más lento**](https://cbx.iaen.es/leer/?abrir=comics/pdf-arena.cbx), los lectores de PDF compiten en un circuito de papel. En mitad de la carrera, un zorro de origami se queda atrás. ¿Pasas página o te paras a tenderle un puente?

- **Para ver con sonido**, pulsa **▶ Cine** en [Una bala de agua](https://cbx.iaen.es/leer/?abrir=comics/una-bala-de-agua.cbx), un western sin diálogos con música original, o en [El último asalto](https://cbx.iaen.es/leer/?abrir=comics/ultimo-asalto.cbx), la despedida de una boxeadora. En el móvil encontrarás **Cine** dentro de **Más**.
- **Para decidir el final**, escucha la radio y busca con la linterna en [Frecuencia cero](https://cbx.iaen.es/leer/?abrir=comics/frecuencia-cero.cbx), investiga el crimen de [Las diez y diez](https://cbx.iaen.es/leer/?abrir=comics/las-diez-y-diez.cbx) o baja en el ascensor de [Planta −7](https://cbx.iaen.es/leer/?abrir=comics/planta-menos-siete.cbx).
- **Para leer en vertical**, desliza el dedo hacia arriba en [El mar de arriba](https://cbx.iaen.es/leer/?abrir=comics/el-mar-de-arriba.cbx). Los barcos pasan sobre los tejados y Nela acaba de pescar una ballena con el paraguas.
- **Para una lectura breve**, elige una tira de [Gato y Cactus](https://cbx.iaen.es/leer/?abrir=comics/gato-y-cactus.cbx) o atiende la llamada del faro en [Luz de noche](https://cbx.iaen.es/leer/?abrir=comics/luz-de-noche.cbx).

[**¡Ramen relámpago!**](https://cbx.iaen.es/leer/?abrir=comics/ramen-relampago.cbx) y [**Capitana Cometa contra el Lunes**](https://cbx.iaen.es/leer/?abrir=comics/capitana-cometa.cbx) empiezan en **Escenario** en la web, Android y el lector de escritorio. En **Más → Doble** puedes ver el manga de derecha a izquierda. En Capitana, fíjate en cómo tiembla la viñeta cuando suena el despertador y prueba **Más → Página** para ver la composición completa.

Si ya tienes el repositorio, ejecuta `./abrir-demos.sh --web` en Linux para crear y abrir la galería. La primera ejecución necesita Cargo y Python 3.10 o posterior. La [guía de demos](DEMOS.md) explica cómo usarla sin conexión, comprobar los efectos y generar el lector web y el APK.

---

## Tabla de Contenidos

1. [¿Qué es CBX y qué problema resuelve?](#1-qué-es-cbx-y-qué-problema-resuelve)
2. [Comparativa rápida (`.pdf` / `.cbz` vs `.cbx`)](#2-comparativa-rápida-pdf--cbz-vs-cbx)
3. [Capacidades principales de CBX v1.0](#3-capacidades-principales-de-cbx-v10)
4. [Inicio rápido](#4-inicio-rápido)
5. [Cómo abrir y usar `CBX Reader`](#5-cómo-abrir-y-usar-cbx-reader)
6. [Referencia de la CLI oficial (`cbx`)](#6-referencia-de-la-cli-oficial-cbx)
7. [Anatomía de un cómic `.cbx` y un paquete `.cbxl`](#7-anatomía-de-un-cómic-cbx-y-un-paquete-cbxl)
8. [Arquitectura del proyecto](#8-arquitectura-del-proyecto)
9. [Calidad, seguridad y baterías de pruebas](#9-calidad-seguridad-y-baterías-de-pruebas)
10. [Página web interactiva y documentación](#10-página-web-interactiva-y-documentación)

---

## 1. ¿Qué es CBX y qué problema resuelve?

En una página escaneada, traducir un bocadillo obliga a retocar la imagen. CBX guarda cada diálogo por separado, con una clave, un estilo y una posición dentro de la viñeta. Al elegir un idioma, los bocadillos se vuelven a rotular sobre el mismo dibujo. Tocar un bocadillo amplía el diálogo y muestra su nota en ese idioma, si la hay.

El autor elige cómo presentar cada escena. Por ejemplo, puede encadenar diálogos, hacer que una pista aparezca al mover una linterna y recordar si el lector la encontró. La misma obra se puede leer por viñetas o por páginas.

## 2. Comparativa rápida (`.pdf` / `.cbz` vs `.cbx`)

| Para qué lo necesitas | Formato |
| --- | --- |
| Compartir una copia estática en un idioma | El lector de escritorio exporta a PDF o CBZ. |
| Leer una colección de imágenes en orden | CBX Reader abre archivos CBZ. La CLI permite convertirlos a CBX. |
| Conservar las capas, los diálogos, el audio y las ramas de la historia | Publica el proyecto como CBX. |
| Añadir otro idioma a una obra existente | Comparte un CBXL con el identificador de la obra. |

## 3. Capacidades principales de CBX v1.0

- **Lectura.** Escenario, Página, Doble y Scroll admiten viñetas con marcos rectangulares, redondeados o poligonales. El modo cine avanza según el texto y la duración de la cámara. Espera al lector en las decisiones y en los juegos.
- **Rotulación.** Los bocadillos se adaptan al texto y a las fuentes de la obra. Se pueden añadir notas, imágenes alternativas y traducciones. El lector de escritorio descubre los archivos `.cbxl` junto al cómic, por ejemplo `mi-comic.fr.cbxl` junto a `mi-comic.cbx`.
- **Interacción.** Una zona táctil puede mostrar un diálogo, cambiar una variable o saltar a otra escena. Las solapas, los deslizadores y las linternas se definen en el manifiesto. Los minijuegos HTML se ejecutan en un marco aislado y usan `CBXBridge` para modificar las variables permitidas.
- **Imagen y sonido.** La cámara y las transiciones se definen por viñeta. El audio ambiente puede continuar entre escenas y los efectos pueden sonar al entrar en una viñeta o al aparecer una réplica. Los vídeos admiten bucle, reproducción única, ida y vuelta y exploración manual.
- **Autoría.** El lector de escritorio recarga los cambios de una carpeta de trabajo. Las herramientas de autor permiten inspeccionar coordenadas, probar variables y revisar los avisos de validación.
- **Contenedor.** Un CBX es un ZIP con una entrada inicial `mimetype`. Los recursos multimedia se guardan sin compresión ZIP para leer rangos de bytes sin extraer la obra entera.

## 4. Inicio rápido

Los once cómics de [dist](dist) ya están empaquetados. Puedes [abrir el lector web](https://cbx.iaen.es/leer/) y elegir uno de ellos desde tu dispositivo. Para trabajar desde el código fuente, ejecuta los comandos de esta guía en la raíz del repositorio.

### Previsualizar una obra en el navegador

Con Rust y Cargo puedes compilar solo la CLI. Abre [localhost:7700](http://127.0.0.1:7700/) mientras el servidor esté en marcha.

```bash
cargo build --locked --release -p cbx-cli
./target/release/cbx serve dist/las-diez-y-diez.cbx --port 7700
```

Para servir las once obras y abrir tus propios archivos, sigue las [instrucciones del lector web y Android](DEMOS.md#en-el-móvil-la-tableta-y-la-web).

### Lector de escritorio

En Linux, instala las bibliotecas de desarrollo de WebKitGTK 4.1 y GTK 3 para compilar Tauri v2. Abre una obra con su ruta o ejecuta el lector sin argumentos para entrar en la biblioteca.

```bash
cargo build --locked --release -p cbx-reader
./target/release/cbx-reader dist/las-diez-y-diez.cbx
```

En Linux, `./scripts/install_linux_desktop.sh` registra el lector compilado y las asociaciones de archivos para el usuario actual.

## 5. Cómo abrir y usar `CBX Reader`

Los once cómics incluyen español, inglés, francés, alemán, italiano, portugués de Brasil, japonés y chino simplificado. La web y el lector usan la primera lengua compatible del navegador. Si ninguna coincide, empiezan en español.

Elige **Idioma de lectura** en la biblioteca, en la barra del lector o en **Más**. La selección se guarda en el dispositivo y se aplica a todos los cómics abiertos y a los que abras después. Si una obra externa carece de esa traducción, verás su idioma original y conservarás tu preferencia para las demás. Los títulos dibujados en las portadas forman parte del arte original.

Los tres círculos de la biblioteca cambian el aspecto del lector entre **Grafito**, **Papel** y **Negro**. El botón de ajustes de la esquina inferior derecha abre **Más → Aspecto**. Ahí también puedes apagar la luz ambiental y dejar un fondo liso. Ambas preferencias se guardan en el dispositivo y se mantienen al pasar de un libro a otro.

Cuando tengas que decidir, toca una opción bajo la ilustración o interactúa con la propia viñeta si la historia lo permite. Las opciones con candado requieren una acción previa. La barra inferior permite avanzar, retroceder y consultar el progreso.

Abre **Más** para elegir la vista o las herramientas de autor. Al reanudar una lectura, el lector puede recuperar la vista que usabas. Elige **Más → Escenario** para volver a la lectura por viñetas.

| Acción | Control |
| --- | --- |
| Avanzar y volver en Escenario | → y ←, o ↓ y ↑. Espacio también avanza. |
| Pasar páginas | → avanza en obras de izquierda a derecha. En un manga de derecha a izquierda, ← avanza. |
| Ampliar un bocadillo y leer su nota | Tócalo o selecciónalo con Tab y pulsa Intro. Esc cierra la ventana. |
| Buscar diálogos | Ctrl/Cmd + F. Elige **Solo lo leído** o **Toda la obra**. |
| Añadir o quitar un marcador | Ctrl/Cmd + D |
| Cambiar el idioma de lectura | L |
| Iniciar o pausar el modo cine | C |
| Silenciar o activar el audio | M |
| Inspeccionar la obra | F12 o **Más → Herramientas de autor** |

## 6. Referencia de la CLI oficial (`cbx`)

```bash
# Crear la estructura inicial de un cómic nuevo (modo 'stage' o 'paged')
./target/release/cbx init mi-comic --mode stage --title "Crónicas de Neón"

# Validar carpeta en vivo, paquete .cbx o traducción .cbxl (añade --json para salida estructurada)
./target/release/cbx validate mi-comic
./target/release/cbx validate dist/las-diez-y-diez.cbx

# Empaquetar una carpeta validada en un contenedor .cbx (excluye borradores/notas automáticamente)
./target/release/cbx pack mi-comic -o dist/mi-comic.cbx

# Empaquetar y validar la traducción francesa de la obra de prueba Lluvia de Neón
./target/release/cbx pack-locale qa/fixtures/neon-rain-fr-pack -o dist/neon-rain.fr.cbxl
./target/release/cbx validate dist/neon-rain.fr.cbxl

# Inspeccionar topología, idiomas, pistas de audio y características interactivas
./target/release/cbx inspect dist/las-diez-y-diez.cbx

# Desempaquetar un .cbx a carpeta editable (protege archivos existentes salvo --force)
./target/release/cbx unpack dist/las-diez-y-diez.cbx -o /tmp/misterio-editable

# Convertir un .cbz tradicional a un .cbx v1.0 válido
./target/release/cbx convert-cbz clasico.cbz -o clasico.cbx

# Servidor HTTP local con soporte HTTP 206 Range para pruebas en navegador
./target/release/cbx serve examples/las-diez-y-diez --port 7700
```

---

## 7. Anatomía de un cómic `.cbx` y un paquete `.cbxl`

```text
mi-comic.cbx (Contenedor ZIP)
├── mimetype                       # 1.ª entrada sin comprimir: "application/vnd.cbx+zip"
├── comic.json                     # Manifiesto canónico (generado desde comic.yaml o comic.json)
├── locales/
│   ├── es.json                    # Textos, metadatos localizados, notas y escalas por idioma
│   └── en.json
├── assets/
│   ├── images/                    # Arte limpio + bocetos opcionales (STORE para lectura O(1))
│   ├── audio/                     # Ambiente y efectos SFX (.ogg / .opus / .mp3, STORE)
│   ├── video/                     # Cinemagraphs y vídeos scrubbable (.webm / .mp4, STORE)
│   ├── fonts/                     # Tipografías embebidas (.woff2 / .ttf)
│   └── widgets/keypad/index.html  # Mini-experiencias HTML/JS aisladas (CBXBridge v1.0)
└── thumbs/                        # Miniaturas opcionales
```

En este ejemplo de `comic.yaml`, al tocar al testigo se activa el diálogo secreto. Para usarlo, añade `assets/images/callejon.webp` y los textos de las tres claves en `locales/es.json` y `locales/en.json`. El comando `cbx init` genera un ejemplo completo.

```yaml
cbxVersion: "1.0"
id: "org.ejemplo.lluvia"
metadata:
  title: "Bajo la Lluvia"
reading:
  direction: ltr
  defaultView: stage
  defaultLocale: es
  locales: ["es", "en"]
initialState:
  pista_vista: false
scenes:
  - id: "escena_01"
    atmosphere:
      ambilight: "#0f2942"
      particles: rain
    panels:
      - id: "v01"
        aspectRatio: "16:9"
        image: "assets/images/callejon.webp"
        hotspots:
          - id: "hs_testigo"
            rect: { x: 62, y: 28, w: 22, h: 54 }
            visual: glow
            labelKey: "hs.hablar"
            actions:
              - { type: set, var: "pista_vista", value: true }
        balloons:
          - id: "b_intro"
            kind: caption
            textKey: "s01.intro"
            rect: { x: 5, y: 6, w: 46, h: 16 }
          - id: "b_secreto"
            kind: speech
            textKey: "s01.secreto"
            trigger: hotspot
            hotspotId: "hs_testigo"
            rect: { x: 48, y: 10, w: 44, h: 20 }
            tailTip: [68, 36]
```

---

## 8. Arquitectura del proyecto

| Carpeta | Contenido |
| --- | --- |
| [crates/cbx-core](crates/cbx-core) | Modelos, validación, lectura de archivos, secuencia narrativa y empaquetado. |
| [crates/cbx-cli](crates/cbx-cli) | Comandos de terminal y servidor de previsualización. |
| [apps/cbx-reader](apps/cbx-reader) | Interfaz compartida, aplicación de escritorio Tauri y lector web instalable. |
| [apps/cbx-android](apps/cbx-android) | Aplicación Android que incluye el lector y los cómics locales. |
| [examples](examples) | Fuentes editables de las once historias. Consulta también el [material de ilustración y sonido](DEMOS.md#edición-ilustrada). |
| [dist](dist) | Once paquetes CBX y las versiones HTML y PNG de *Luz de noche*. |
| [qa](qa) | Pruebas de la CLI, recorridos de lectura y obras de prueba en `fixtures`. |
| [scripts](scripts) | Herramientas de edición y construcción de la galería, el lector web y Android. |

## 9. Calidad, seguridad y baterías de pruebas

Usa Rust con los componentes `rustfmt` y `clippy`, las dependencias de escritorio, Python 3.10 o posterior y Node.js 22.7 o posterior. Ejecuta las pruebas de Rust primero para preparar las dependencias que la prueba de paridad con JavaScript usa sin conexión. Las pruebas utilizan los cómics del repositorio y no requieren levantar un servidor.

```bash
cargo fmt --all -- --check
cargo clippy --locked --workspace --all-targets -- -D warnings
cargo test --locked --workspace
cargo build --locked --release -p cbx-cli

node --test apps/cbx-reader/ui/tests/*.test.js qa/rutas_*.mjs
for f in apps/cbx-reader/ui/src/*.js; do node --check "$f" || exit 1; done

CBX_BIN="$PWD/target/release/cbx" python3 qa/validar_cli.py
CBX_BIN="$PWD/target/release/cbx" python3 qa/segunda_revision_cli.py
python3 qa/validar_demos.py --exigir-cobertura
```

Para comprobar la cámara, la rotulación y el audio en un dispositivo, sigue la [prueba de efectos](DEMOS.md#cómo-comprobar-los-efectos).

## 10. Página web interactiva y documentación

- [Colección de cómics](https://cbx.iaen.es/) y [presentación técnica del formato](https://cbx.iaen.es/formato/).
- [Especificación CBX v1.0](SPEC_CBX_V1.md) y esquemas de [cómics](schemas/cbx.schema.json) y [traducciones](schemas/cbxl.schema.json).
- [Plan de CBX Studio](STUDIO_PLAN.md), propuesta para un futuro editor visual.
- [Licencia](LICENSE). La especificación y los esquemas se publican bajo CC BY 4.0 y el software bajo MIT. Las fuentes tipográficas incluyen sus propias licencias.
