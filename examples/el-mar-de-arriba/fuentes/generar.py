"""El mar de arriba. Volver a montar con python3 examples/el-mar-de-arriba/fuentes/generar.py.

Con --audio se vuelven a sintetizar también los efectos (NumPy y FFmpeg).
Las ilustraciones finales ya están en assets/images.
"""
from pathlib import Path
import sys

LIBRO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(LIBRO.parents[1] / "scripts" / "taller"))
from arte import Comic, camara, img, suena, vineta

if "--audio" in sys.argv:
    from sonidos import sintetizar
    sintetizar(LIBRO / "assets" / "audio")

TITULO = "El mar de arriba"
EN = "The Sea Overhead"
TINTA, PAPEL = "#102f58", "#fff8df"
PUERTO, OLAS, SOL, AULA = "#1e8091", "#214d80", "#c57a53", "#a0573e"
VERTICAL, HORIZONTAL = "8:11", "3:2"
c = Comic(LIBRO, "el-mar-de-arriba", TITULO, EN,
          "En Puerto Hondo los barcos pasan sobre los tejados. Camino del cole, "
          "Nela pesca una ballena con el paraguas. ¿Cómo la devolverá al mar?",
          ["fantasía", "aventura", "humor"], "scroll", VERTICAL,
          portada="assets/images/portada.webp", fuentes=("PatrickHand", "ComicNeue-Bold"))


def nota(id_, es, en, rect, paso=None):
    return c.globo(id_, es, en, *rect, "caption", fuente="patrickhand", quien="Nela",
                   fondo=PAPEL, tinta=TINTA, borde=TINTA, grosor=1.6, tam=(11, 31), paso=paso)


def dice(id_, es, en, rect, cola, quien="Nela", paso=None, grito=False):
    return c.globo(id_, es, en, *rect, "shout" if grito else "speech", cola=cola,
                   quien=quien, fondo="#fff6b8" if grito else "#ffffff", tinta=TINTA,
                   borde=TINTA, grosor=2.2, tam=(11, 30), paso=paso)


def cuadro(id_, *globos, fila=None, transicion=None, sonido=None, volumen=.75,
           cam=None, pulso=None):
    """Una vertical a sangre o una de las dos panorámicas de una página."""
    ruta = f"assets/images/{id_}.webp"
    if not (LIBRO / ruta).is_file():
        raise FileNotFoundError(ruta)
    extras = {}
    if transicion:
        extras["transition"] = transicion
    if sonido:
        extras["sfx"] = suena(sonido, volumen)
    if cam:
        extras["camera"] = camara(*cam)
    if pulso:
        extras["atmosphere"] = {"haptics": pulso}
    if fila is not None:
        # Dos paños de 3:2 con una franja intermedia de papel.
        h = round(100 * 8 / 11 * 2 / 3, 3)
        extras["marco"] = {"shape": "rect",
                           "rect": {"x": 0, "y": fila * (100 - h), "w": 100, "h": h}}
    return vineta("v_" + id_, [img("i_" + id_, ruta)], globos,
                  VERTICAL if fila is None else HORIZONTAL, **extras)


def hoja(id_, es, en, luz, *cuadros):
    c.pagina(id_, es, en, *cuadros, plantilla="splash" if len(cuadros) == 1 else "custom",
             fondo=PAPEL, ambiente={"ambilight": luz})


# El título forma parte de la pintura. El resto de la letra es localizable.
hoja("portada", TITULO, EN, PUERTO, cuadro("portada", transicion="fade"))
hoja("puerto", "Puerto Hondo", "Deep Harbour", PUERTO,
     cuadro("puerto",
            nota("n1", "En Puerto Hondo, para ver el mar hay que levantar la barbilla.",
                 "In Deep Harbour you have to tip your chin up to see the sea.", (3, 3, 46, 22)),
            cam=(53, 65, 1.18, 3700), transicion="fade"))
hoja("sardinas", "De camino al cole", "On the Way to School", PUERTO,
     cuadro("sardinas",
            nota("n2", "Y para ir al cole hay que llevar paraguas.",
                 "And you have to take an umbrella to school.", (3, 3, 40, 21)),
            sonido="cuchara"))
hoja("vuelco", "El martes", "On Tuesday", PUERTO,
     cuadro("vuelco",
            nota("n3", "El martes, el mío se dio la vuelta…",
                 "On Tuesday, mine turned inside out…", (3, 3, 56, 14)),
            sonido="chapuzon", pulso=[24], transicion="shake"))
hoja("nariz", "Una pesca inesperada", "An Unexpected Catch", PUERTO,
     cuadro("nariz",
            nota("n4", "…y pesqué una ballena.", "…and I caught a whale.", (3, 3, 41, 12)),
            nota("n5", "Sabía decir «mamá» en mojado.",
                 "She could say ‘Mama’ in splashes.", (49, 84, 48, 13), paso=1),
            sonido="cria", transicion="fade"))

# La primera panorámica abre la escala de la madre, la segunda la lleva a la calle.
hoja("marea", "Cuando el mar se agacha", "When the Sea Bends Down", OLAS,
     cuadro("madre",
            nota("n6", "Su madre contestó.", "Her mother answered.", (3, 73, 42, 23)),
            fila=0, sonido="llamada", cam=(57, 34, 1.25, 3500), transicion="fade"),
     cuadro("riada",
            nota("n7", "Se agachó a recogerla. Y el mar se agachó con ella.",
                 "She bent down to pick her up. The sea bent down too.", (3, 4, 49, 38)),
            fila=1, sonido="cascada", pulso=[24, 50, 40]))
hoja("soplo", "Al revés", "Backwards", OLAS,
     cuadro("grito",
            dice("d1", "¡No bajes más!", "Don’t come any closer!", (3, 3, 43, 36), (61, 43)),
            dice("d2", "¡Sopla al revés!", "Blow backwards!", (1, 41, 45, 50), (63, 48),
                 paso=1, grito=True),
            fila=0),
     cuadro("aliento",
            nota("n8", "Primero subió una camiseta.",
                 "First a shirt went up.", (3, 3, 39, 26)),
            fila=1, sonido="inspiracion", transicion="slide"))
hoja("vuelo", "Otra pasajera", "One More Passenger", OLAS,
     cuadro("vuelo",
            nota("n9", "Luego, la ballena.", "Then the whale.", (3, 3, 39, 10)),
            dice("d3", "¡Y yo!", "And ME!", (57, 47, 39, 22), (45, 46), paso=1, grito=True),
            sonido="subida", pulso=[15, 25, 40]))
hoja("botas", "Un terrón de azúcar", "A Sugar Cube", SOL,
     cuadro("botas",
            nota("n10", "Desde allí, mi cole era un terrón de azúcar.",
                 "From up there my school was a sugar cube.", (3, 3, 48, 17)),
            cam=(53, 81, 1.32, 3900), transicion="fade"))
hoja("beso", "Dos caracolas", "Two Seashells", PUERTO,
     cuadro("beso",
            nota("n11", "Su beso sonó a dos caracolas.",
                 "Their kiss sounded like two seashells.", (3, 3, 43, 16)),
            sonido="caracolas", cam=(46, 49, 1.26, 4200), transicion="fade"))
hoja("bajada", "A la puerta", "At the Door", SOL,
     cuadro("bajada",
            nota("n12", "Me dejaron a la puerta del cole.", "They dropped me at the school gates.",
                 (3, 3, 54, 13)),
            nota("n13", "Con una hora de retraso.", "An hour late.", (3, 86, 47, 11), paso=1),
            sonido="campana", volumen=.53, transicion="fade"))

hoja("escuela", "Una hora tarde", "An Hour Late", AULA,
     cuadro("escuela",
            dice("d4", "Perdone, señorita. Es que he pescado una ballena.",
                 "Sorry, Miss. I caught a whale on the way here.", (3, 2, 59, 33), (78, 37)),
            fila=0, sonido="charco"),
     cuadro("maestra",
            dice("d5", "¿Una ballena, Nela? Mañana quiero hablar con tu madre.",
                 "A whale, Nela? I want to speak to your mother tomorrow.",
                 (3, 13, 46, 57), (69, 42), quien="Maestra"),
            fila=1))
hoja("visita", "La reunión", "The Meeting", AULA,
     cuadro("idea",
            dice("d6", "¿Le vale la suya?", "Would her mother do?", (3, 5, 37, 37), (72, 49)),
            fila=0),
     cuadro("visita",
            nota("n14", "La mía trabajaba.", "Mine was at work.", (2, 2, 37, 19)),
            fila=1, sonido="visita", transicion="fade", pulso=[25, 45, 25]))


def ambiente(nombre, desde, hasta, volumen):
    return {"id": nombre, "src": f"assets/audio/{nombre}.mp3", "kind": "ambient",
            "loop": True, "volume": volumen, "fadeInMs": 1100, "fadeOutMs": 1300,
            "range": {"from": desde, "to": hasta}}


c.m["audioTracks"] = [
    ambiente("oleaje", "portada", "soplo", .40),
    ambiente("corriente", "marea", "bajada", .32),
]
c.guardar()
