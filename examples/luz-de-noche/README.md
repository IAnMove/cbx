# Luz de noche

Un cuento de una página que empieza viñeta a viñeta. Pulsa **Atender**, **Sintonizar**, **Siguiente viñeta**, **Siguiente diálogo** y **Siguiente viñeta**. Para contestar, toca el faro o selecciona **Responder** con el teclado. El haz de luz y la respuesta se ven también con el sonido silenciado. En la última viñeta, la señal de cuatro segundos da paso a la nana. Si avanzas sin sintonizar la radio, Inés oye otro fragmento y responde de otra forma.

- [Leer Luz de noche en el navegador](https://ianmove.github.io/cbx/leer/?abrir=comics/luz-de-noche.cbx). También puedes [generar la galería sin conexión](../../DEMOS.md#galería-sin-conexión) y elegir **Luz de noche**.
- [Descargar la versión de una hoja](../../dist/luz-de-noche.html) y abrirla en el navegador. Es un solo archivo en español con la llamada completa y la señal del faro. Puedes silenciarla antes de responder con «Sonido». Pulsa «Ocultar» o Escape para ocultar el diálogo adicional.
- [Ver la página rotulada en español](../../dist/luz-de-noche.png). Imagen fija sin el desenlace adicional.
- [Abrir el paquete CBX](../../dist/luz-de-noche.cbx). Pulsa **Ver página** para reunir las cuatro viñetas o **Ver por viñetas** para volver al recorrido. Los diálogos se pueden leer en español e inglés. El título ilustrado se mantiene en español.

## Probar y editar

Desde la raíz del repositorio, [compila el lector](../../README.md#4-inicio-rápido) y abre la carpeta para probar cambios en vivo.

```bash
./target/release/cbx-reader examples/luz-de-noche
```

[comic.yaml](comic.yaml) define los cuatro marcos, el orden, los bocadillos y las zonas interactivas. Las posiciones de cada marco se expresan como porcentajes de la página. Las de los textos se expresan como porcentajes de su viñeta. Edita [es.json](locales/es.json) y [en.json](locales/en.json) para cambiar los diálogos. Las cajas de tipo `art_region` colocan el texto dentro de los globos dibujados.

```bash
./target/release/cbx validate examples/luz-de-noche
./target/release/cbx pack examples/luz-de-noche -o dist/luz-de-noche.cbx
./target/release/cbx inspect dist/luz-de-noche.cbx
./target/release/cbx-reader dist/luz-de-noche.cbx
```

## Material de creación

- [Plancha con bocadillos vacíos](fuentes/plancha.png) y [prompts utilizados](fuentes/PROMPTS.md). Las dos versiones del dibujo se generaron con la herramienta integrada de generación de imágenes.
- `node examples/luz-de-noche/fuentes/viñetas.mjs` reconstruye las cuatro vistas SVG a partir de la plancha. Cada vista lleva la imagen completa para funcionar como recurso autónomo. La galería comparte una sola copia de la plancha entre las viñetas.
- `python3 examples/luz-de-noche/fuentes/ambiente.py` genera el mar, la sintonía de la radio y la nana.
- `python3 examples/luz-de-noche/fuentes/senal.py` sintetiza la señal de caja de música y oleaje en WAV, sin muestras externas.
- `node examples/luz-de-noche/fuentes/lectura.mjs` genera el HTML autónomo con la imagen rotulada, el resplandor, la estrella y la señal. La respuesta procede de `ines.respuesta` en [es.json](locales/es.json). El resto de los diálogos ya están dibujados en la imagen fija. Puedes indicar una ruta de salida como argumento para probar cambios sin reemplazar la copia publicada.

El directorio `fuentes` y este documento quedan fuera del paquete publicado.
