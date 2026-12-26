#!/usr/bin/env bash
# Compone las capas de juego a partir de las ilustraciones. Requiere ImageMagick y librsvg.
set -euo pipefail
cd "$(dirname "$0")"
imagenes=../../assets/images

# La esfera se imprimió sin agujas para poder fijar la hora por separado.
rsvg-convert marcas.svg | magick esfera.webp png:- -composite -quality 94 "$imagenes/tapa_abierta.webp"

# La linterna usa el mismo encuadre que la vista normal, incluso en los bordes.
magick "$imagenes/reloj.webp" -fill '#070b21' -colorize 52 -quality 92 "$imagenes/reloj_oscuro.webp"
magick "$imagenes/reloj.webp" -colorspace Gray -colorspace sRGB \
    -fill '#281470' -colorize 66 -gravity center -background none \
    \( huella.webp -resize 180x -rotate 30 \) -geometry +186-160 -composite \
    \( huella.webp -flop -resize 141x -rotate -31 \) -geometry -122-139 -composite \
    -quality 94 "$imagenes/reloj_uv.webp"
