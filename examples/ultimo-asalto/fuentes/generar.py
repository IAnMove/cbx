"""El último asalto. Se ejecuta desde la raíz con python3 examples/ultimo-asalto/fuentes/generar.py."""
import sys
from pathlib import Path

AQUI = Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI.parents[2] / "scripts/taller"))
from arte import Comic, camara, img, suena, vineta  # noqa: E402

TINTA, PAPEL, ROJO = "#100d0b", "#fff4df", "#e33118"
c = Comic(AQUI.parent, "org.cbx.demo.ultimo-asalto", "El último asalto", "The Final Round",
          "Vera se despide del boxeo en su pueblo. Solo pide que alguien grabe hasta el último segundo.",
          ["boxeo", "drama", "deporte"], "stage", "2:3", portada="assets/images/portada.webp",
          fuentes=("ComicNeue-Bold", "Bangers"))


def voz(id_, es, en, quien, caja, cola, paso=None, tipo="speech"):
    return c.globo(id_, es, en, *caja, tipo, quien=quien, cola=cola, paso=paso,
                   tam=(11, 33), fondo=PAPEL, tinta=TINTA, borde=TINTA, grosor=2.5)


def texto(id_, es, en, caja, paso=None):
    return c.globo(id_, es, en, *caja, "caption", paso=paso, tam=(11, 27), alinear="left",
                   fondo=TINTA, tinta=PAPEL, borde=ROJO, grosor=1.6)


def ruido(id_, es, en, caja, giro=-9):
    return c.globo(id_, es, en, *caja, "sfx", fuente="bangers", tam=(15, 108),
                   giro=giro, tinta=ROJO, borde=PAPEL, fondo=TINTA, efecto="slam")


def plano(nombre, *globos, efecto=None, movimiento=None, tacto=None, entrada=None):
    opciones = {}
    if efecto:
        opciones["sfx"] = efecto
    if entrada:
        opciones["transition"] = entrada
    if movimiento:
        opciones["camera"] = movimiento
    if tacto:
        opciones["atmosphere"] = {"haptics": tacto}
    return vineta(nombre, [img(nombre + "_img", f"assets/images/{nombre}.webp")], globos, **opciones)


def pagina(id_, es, en, arriba, abajo):
    # Dos encuadres 4:3 completos por página 2:3, también al verlas en doble.
    for y, panel in [(1.3, arriba), (50.7, abajo)]:
        panel["frame"] = {"shape": "rect", "rect": {"x": 2, "y": y, "w": 96, "h": 48}}
    c.pagina(id_, es, en, arriba, abajo, plantilla="custom", fondo=PAPEL, ambiente={"ambilight": "#421b15"})


c.pagina("portada", "El último asalto", "The Final Round",
         vineta("cubierta", [img("cubierta_img", c.m["metadata"]["coverAsset"])],
                aspecto="2:3", transition="fade"), fondo=PAPEL)

pagina("velada", "La velada", "Fight night",
    plano("plaza",
        texto("pueblo", "Mi último combate fue en la plaza de Valdehonda.",
              "My last fight was in the town square back home in Valdehonda.", (3, 4, 64, 24)),
        movimiento=camara(61, 75, 1.65, 5400), entrada="fade"),
    plano("graba",
        voz("hasta", "Dani, graba hasta el final.", "Dani, keep filming till the end.",
            "Vera", (3, 49, 42, 23), (36, 41)),
        voz("caer", "¿Y si te tiran?", "Even if you go down?",
            "Dani", (59, 62, 38, 22), (73, 40), paso=1),
        voz("borras", "Eso lo borras.", "Delete that bit.",
            "Vera", (3, 76, 45, 21), (33, 54), paso=2),
        entrada="slide"))

pagina("esquina", "Mi esquina", "My corner",
    plano("silla",
        texto("primera", "En veintiséis combates, era la primera vez que mamá faltaba.",
              "Twenty-six fights. This was the first one Mum had missed.", (40, 60, 57, 35)),
        movimiento=camara(27, 38, 1.35, 5100), entrada="fade"),
    plano("guardia",
        voz("mano", "La izquierda, arriba.", "Keep your left up.",
            "Mamá", (3, 2, 55, 20), (38, 43)),
        voz("oreja", "Vera, que no te vea yo esa oreja.", "Vera, don’t let me see that ear.",
            "Mamá", (3, 60, 48, 34), (39, 48), paso=1),
        entrada="fade"))

pagina("toque", "El último asalto", "The final round",
    plano("campana",
        ruido("gong", "¡TAN!", "DING!", (5, 6, 37, 29)),
        entrada="flash", efecto=suena("campana", .78), tacto=[21]),
    plano("directo",
        texto("julia", "A Julia le bastaba un hueco.", "Julia only needed one opening.", (28, 73, 57, 23)),
        entrada="shake", efecto=suena("cuero", .58), tacto=[20]))

pagina("error", "El hueco", "The opening",
    plano("hueco",
        texto("aire", "A mí ya me pesaba hasta el aire.", "Even the air felt heavy by then.", (51, 4, 46, 26)),
        movimiento=camara(34, 39, 1.28, 3900), entrada="fade"),
    plano("golpe",
        ruido("pum", "¡POM!", "WHAM!", (59, 5, 37, 27), giro=-14),
        entrada="flash", efecto=suena("golpe", .98), tacto=[58, 45, 28]))

pagina("lona", "En la lona", "On the canvas",
    plano("cuenta",
        voz("cinco", "¡Cinco!", "Five!", "Árbitro", (2, 3, 35, 23), (0, 0), tipo="shout"),
        voz("seis", "¡Seis!", "Six!", "Árbitro", (3, 31, 34, 22), (0, 15), paso=1, tipo="shout"),
        efecto=suena("latido", .56), entrada="fade"),
    plano("dani",
        texto("respuesta", "Mi hermano seguía grabando.", "My brother was still filming.", (14, 73, 72, 23)),
        movimiento=camara(50, 55, 1.7, 4500), entrada="fade"))

pagina("decision", "La decisión", "The decision",
    plano("bloqueo",
        texto("segunda", "A la segunda, no.", "Not twice.", (3, 75, 54, 22)),
        efecto=suena("bloqueo", .75), tacto=[28], entrada="shake"),
    plano("puntos",
        texto("perdi", "Perdí por un punto.", "I lost by one point.", (4, 3, 50, 20)),
        efecto=suena("aplausos", .45), entrada="fade"))

pagina("domingo", "El domingo", "Sunday",
    plano("pasillo",
        texto("domingo_m", "El domingo llevamos la pelea al hospital.",
              "On Sunday we took the fight to the hospital.", (3, 3, 71, 20)),
        texto("silencio", "Desde el ictus, mamá llevaba once meses sin decir una palabra.",
              "Mum hadn’t said a word in the eleven months since her stroke.", (6, 76, 91, 21), paso=1),
        movimiento=camara(48, 42, 1.27, 5100), entrada="fade"),
    plano("video",
        texto("corte", "Dani aún no había borrado la caída.", "Dani hadn’t deleted the knockdown yet.", (3, 2, 59, 22)),
        texto("movil", "Mamá me quitó el móvil.", "Mum took the phone out of my hands.", (37, 80, 60, 17), paso=1),
        entrada="fade", efecto=suena("repeticion", .40, paso=1)))

# La corrección se oye sólo en la cabeza de quien lee. Sin música ni golpe final.
pagina("repetir", "Otra vez", "Again",
    plano("voz",
        voz("izquierda", "¡LA IZQUIERDA, COÑO!", "YOUR LEFT, DAMN IT!", "Mamá",
            (2, 15, 43, 47), (64, 59), tipo="shout")),
    plano("otra-vez",
        voz("borro", "¿La borro, Vera?", "Shall I delete it, Vera?", "Dani",
            (2, 78, 33, 20), None),
        voz("otra", "No. Ponla otra vez.", "No. Play it again.", "Vera",
            (36, 78, 42, 20), (40, 44), paso=1),
        entrada="fade"))

if __name__ == "__main__":
    c.guardar()
