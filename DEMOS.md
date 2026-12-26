# Seis historias para probar CBX

[Abre la colección en el navegador](https://ianmove.github.io/cbx/) o elige uno de los seis paquetes de [dist](dist) desde el [lector web](https://ianmove.github.io/cbx/leer/). Puedes leer en el móvil, la tableta o el ordenador. Para conocer las posibilidades del formato, visita la [página técnica](https://ianmove.github.io/cbx/formato/).

## Cómo comprobar los efectos

**Capitana Cometa** y **¡Ramen relámpago!** empiezan en **Escenario** en la web, Android y el lector de escritorio. Los archivos `.cbx` incluyen esa preferencia. Si continúas una partida que guardaste en otra vista, pulsa **Más → Escenario**.

1. Abre [Capitana Cometa contra el Lunes](https://ianmove.github.io/cbx/leer/?abrir=comics/capitana-cometa.cbx). Pulsa **Siguiente** o **▶ Cine**. En pantallas pequeñas, abre **Más → ▶ Cine**. La cámara se aleja para mostrar Ciudad Siesta. Cuando aparece «¡RIIING!», suena el despertador y tiembla la viñeta. Más adelante, un destello acompaña al golpe «¡PAAAF!».
2. Abre [¡Ramen relámpago!](https://ianmove.github.io/cbx/leer/?abrir=comics/ramen-relampago.cbx). El choque de palillos suena al entrar en «¡CLAC!». Al llegar al escudo de narutomaki, toca el grito para leer la nota. Cierra la nota y avanza un diálogo para oír «¡BOING!».
3. En **Más → Página** puedes ver la composición completa de Capitana. Prueba **Más → Doble** en Ramen para leer las diagonales de derecha a izquierda. En estas vistas los efectos de sonido de cada página se reproducen en orden.

Si el audio tarda en arrancar en el navegador, toca **Siguiente** una vez. En **Sonido** revisa **Maestro**, **Efectos SFX** y **Silenciar todo**. En pantallas estrechas encontrarás **Sonido** dentro de **Más**. Para leer con menos animación y destellos, activa **Más → Reducir movimiento y efectos**.

## Historias interactivas

Para investigar un crimen, abre **Las diez y diez**. Pulsa **Siguiente** o **→** hasta llegar a la relojería. Investiga los cuatro objetos iluminados. En el reloj caído, mueve la luz negra sobre las agujas y toca las huellas. En el retrato y el reloj de bolsillo, toca el dibujo para descubrir la pista. Después puedes interrogar a los sospechosos, reconstruir el crimen y poner a prueba tu teoría.

Para una historia de una sola página, elige **Luz de noche**. Toca el faro donde pone **Atender** y después pulsa **Sintonizar** en la radio. Avanza a la tercera viñeta con **Siguiente viñeta**. Pulsa **Siguiente diálogo** y vuelve a avanzar. En la última viñeta toca **Responder** para encender la luz. **Ver página** reúne las cuatro viñetas y **Ver por viñetas** recupera el recorrido.

## Controles de lectura

- **Galería**. Busca por título o detalle, como «linterna», o abre el filtro **Empezados**. La portada retoma la lectura si el navegador conserva tu progreso. **Desde el inicio** abre una nueva partida.
- **Diálogos**. Toca un bocadillo o selecciónalo con Tab y pulsa Intro. Verás el texto ampliado y, si está activado, el segundo idioma con las notas de traducción. Pulsa Esc para cerrar. En **Más** puedes elegir el segundo idioma o desactivarlo.
- **Navegación**. En Escenario avanza con ↓ o Espacio. En Página y Doble, usa → para avanzar y ← para volver. En **¡Ramen relámpago!** se invierten las flechas horizontales en esas dos vistas. En el móvil también puedes deslizar el dedo.
- **Pistas**. Pulsa **Fijar la luz** para mantener la linterna centrada. Puedes ampliar los puzles y resolverlos con el teclado.
- **Modo cine**. Pulsa **▶ Cine** o la tecla C y la historia avanza sola, a tu ritmo de lectura. Se detiene cuando hay que decidir o tocar algo. Esc lo para.
- **Finales**. Vuelve a la decisión para elegir otra ruta. Usa **Biblioteca** u **Otras demos** para cambiar de historia.

| Cómic y paquete | Qué probar |
|---|---|
| [Las diez y diez](dist/las-diez-y-diez.cbx) | Un crimen para resolver. Registra la tienda, pasa la luz negra por el reloj, abre la caja fuerte, interroga a los tres sospechosos y acusa. Cuatro finales. |
| [Planta −7](dist/planta-menos-siete.cbx) | Baja en el ascensor y busca dos pistas antes de elegir. Prueba también a dejarlas pasar. |
| [¡Ramen relámpago!](dist/ramen-relampago.cbx) | Lee las diagonales de derecha a izquierda. Abre el grito del narutomaki para consultar su nota. |
| [Capitana Cometa contra el Lunes](dist/capitana-cometa.cbx) | Superhéroes con trama de imprenta y onomatopeyas. Compara **Página** con **Escenario**. |
| [Gato y Cactus](dist/gato-y-cactus.cbx) | Seis tiras de prensa de tres viñetas. Prueba las pausas de los chistes en Escenario. |
| [Luz de noche](dist/luz-de-noche.cbx) | Compara la respuesta de Inés con y sin sintonizar la radio. Escucha qué ocurre al responder. |

<details>
<summary>Soluciones de los minijuegos</summary>

En **Las diez y diez**, la caja fuerte se abre a las **4:35** (está en el dorso del retrato). Aurelio murió a las **8:40**, según su reloj de bolsillo. El reloj roto lo pusieron a las 10:10 después de caer. El culpable es **Bruno**, y solo se demuestra si reconstruyes el crimen antes de acusar.

</details>

## Galería sin conexión

Desde la raíz del repositorio, con Cargo y Python 3.10 o posterior, ejecuta en Linux el siguiente comando. Si falta `dist/demos.html`, el lanzador prepara las dependencias, genera la galería y la abre con Chromium o con la aplicación predeterminada. La primera compilación puede requerir conexión.

```bash
./abrir-demos.sh --web
```

Para generar la galería sin abrir el navegador, ejecuta estos comandos. Solo necesitas el primero para preparar la caché de Cargo. Repite el segundo cuando cambies el lector o un paquete.

```bash
cargo build --locked -p cbx-core --example demo_session
python3 scripts/crear_galeria.py
```

Puedes copiar `dist/demos.html` a otro equipo y abrirlo en Chromium. El archivo incluye el lector, las seis obras, sus traducciones y sus minijuegos. Cada navegador conserva su propio progreso.

## En la aplicación de escritorio

[Compila el lector](README.md#4-inicio-rápido) y ejecuta uno de estos comandos desde la raíz del repositorio.

```bash
# Abrir los seis paquetes en pestañas
./abrir-demos.sh --lector

# Abrir solo el misterio
./target/release/cbx-reader dist/las-diez-y-diez.cbx
```

En Linux, **Sonido básico** indica que el lector usa `paplay` para efectos cortos. La música y el ambiente necesitan la salida de audio de WebKitGTK. Si aparece un aviso sobre `autoaudiosink`, comprueba su disponibilidad con `gst-inspect-1.0 autoaudiosink`. Si falta, instala los complementos Good de GStreamer de tu distribución y reinicia el lector.

## En el móvil, la tableta y la web

El [lector web](https://ianmove.github.io/cbx/leer/) permite abrir cómics `.cbx` y `.cbz`, añadir traducciones `.cbxl` y guardar las obras en el dispositivo. Para leer sin conexión, abre primero las obras que quieras guardar. En iPhone y iPad puedes abrir el lector en Safari y usar **Compartir → Añadir a pantalla de inicio**.

### Generar el lector web

El repositorio incluye los seis cómics empaquetados. Con Python 3, `rsvg-convert` e ImageMagick 7 (`magick`), genera una copia local del lector con su catálogo y abre [localhost:8080](http://127.0.0.1:8080/).

```bash
python3 scripts/construir_web.py
python3 -m http.server 8080 --bind 127.0.0.1 --directory dist/web
```

La raíz de `dist/web` redirige a `leer/`. Para compartir esta copia, sirve el contenido de `dist/web` por HTTPS.

### Compilar la app Android

Necesitas el JDK 17, Android SDK con la plataforma 35, Bash y `rsync`. Si el SDK está fuera de `$HOME/Android/Sdk`, define `ANDROID_HOME`. El script utiliza el Gradle Wrapper incluido en el repositorio. Genera primero el lector web para que la app incorpore los mismos paquetes.

```bash
python3 scripts/construir_web.py
bash scripts/construir_android.sh
```

El resultado, `dist/cbx-reader.apk`, lleva una firma de pruebas. Para distribuir tu propia versión, configura la firma de publicación en [app/build.gradle](apps/cbx-android/app/build.gradle) y conserva la clave fuera del repositorio.

## Demos retiradas

Las cinco primeras (Lluvia de Neón, Tinta y llave, Estación Cero, Pulso y Órbita de papel) ya no están en la colección. Siguen en `qa/fixtures` porque las pruebas automáticas las usan para cubrir vídeo, lienzos, plantillas y traducciones externas.

## Edición ilustrada

Los cinco primeros cómics usan arte de ChatGPT Image. Cada carpeta `assets/images/` contiene las ilustraciones finales en WebP. El lector añade los textos y las zonas táctiles. Puedes consultar los prompts de [Las diez y diez](examples/las-diez-y-diez/fuentes/arte/PROMPTS.md), [Planta −7](examples/planta-menos-siete/fuentes/arte/PROMPTS.md), [¡Ramen relámpago!](examples/ramen-relampago/fuentes/arte/PROMPTS.md), [Capitana Cometa](examples/capitana-cometa/fuentes/arte/PROMPTS.md) y [Gato y Cactus](examples/gato-y-cactus/fuentes/arte/PROMPTS.md).

Cada `fuentes/generar.py` reutiliza las ilustraciones y reconstruye el manifiesto y los textos. Si falta un WebP, recupera el boceto SVG de esa viñeta. Conserva los WebP al copiar el proyecto. Para modificar las pistas del reloj, consulta [cómo se componen las capas](examples/las-diez-y-diez/fuentes/arte/LEEME.md).

Los efectos de sonido se sintetizan con `python3 scripts/taller/efectos.py` (numpy y ffmpeg).

## Reconstruir y validar los paquetes

Si cambiaste algún generador, ejecútalo primero. Para comprobar la edición en vivo, abre la carpeta de la obra en el lector de escritorio. Los siguientes comandos de Bash reemplazan los seis paquetes de `dist` por los que se generan desde las fuentes, actualizan el HTML de [Luz de noche](examples/luz-de-noche/README.md) y ejecutan las [pruebas de lectura](README.md#9-calidad-seguridad-y-baterías-de-pruebas).

```bash
set -e
cargo build --locked --release -p cbx-cli
cargo build --locked -p cbx-core --example demo_session
for fuente in examples/*/comic.{json,yaml}; do
  [[ -f "$fuente" ]] || continue
  carpeta=$(dirname "$fuente")
  ./target/release/cbx pack "$carpeta" -o "dist/$(basename "$carpeta").cbx"
done
node examples/luz-de-noche/fuentes/lectura.mjs
python3 qa/validar_demos.py --exigir-cobertura
node --test apps/cbx-reader/ui/tests/*.test.js qa/rutas_*.mjs
python3 scripts/crear_galeria.py
```

Para actualizar el catálogo web o la aplicación Android, repite sus [pasos de compilación](#en-el-móvil-la-tableta-y-la-web) después de empaquetar las obras. Comprueba la presentación, los gestos y la reproducción multimedia en cada dispositivo.
