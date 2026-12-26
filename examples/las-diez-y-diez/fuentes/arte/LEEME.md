# Arte de Las diez y diez

Las 34 imágenes publicadas en [assets/images](../../assets/images) incluyen dos carteles para las vistas estáticas de los minijuegos. La [lámina de reparto](reparto.png) y su [prompt](reparto.txt) fijan las caras y el vestuario de los seis personajes. Los [prompts de las escenas](PROMPTS.md) indican cómo se repartieron las viñetas en cada lámina.

## Reconstruir las pistas

El reloj caído, la cubierta oscura y la imagen ultravioleta parten de la misma ilustración de 1448 × 1086 píxeles. La huella se coloca sobre cada aguja. Al sustituir el reloj, comprueba los dos desplazamientos de [pistas.sh](pistas.sh) y la zona `z_agujas` de [generar.py](../generar.py).

La esfera abierta del reloj de bolsillo procede de [esfera.webp](esfera.webp). Las marcas, las agujas y las grietas se componen sobre el esmalte con [marcas.svg](marcas.svg). A las 8:40 la aguja corta gira 260° y la larga 240° respecto de las doce.

Para regenerar estas tres capas, ejecuta desde la raíz del proyecto con ImageMagick y librsvg instalados

```bash
bash examples/las-diez-y-diez/fuentes/arte/pistas.sh
python3 examples/las-diez-y-diez/fuentes/generar.py
./target/release/cbx pack examples/las-diez-y-diez -o dist/las-diez-y-diez.cbx
```

El paquete incluye las imágenes referenciadas por el manifiesto. El reparto, las fuentes de las capas y los prompts se quedan en la carpeta de trabajo.
