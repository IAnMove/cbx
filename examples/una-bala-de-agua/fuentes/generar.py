"""Una bala de agua. Guion mudo en dieciséis planos y una cubierta.
Usa --audio para recrear los efectos, conservando la grabación original de Polvareda.
"""
from pathlib import Path
import sys
LIBRO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(LIBRO.parents[1] / 'scripts/taller'))
from arte import Comic, camara, img, suena, vineta

if "--audio" in sys.argv:
    from sonidos import producir
    producir(LIBRO / "assets/audio")

c = Comic(LIBRO, "org.cbx.una-bala-de-agua", "Una bala de agua", "A Bullet of Water",
          "Un pistolero de hueso, un martín pescador muerto de sed y la última nube del desierto. Western sin palabras.",
          ["western", "fábula", "sin diálogos"], "stage", "3:4", portada="assets/images/portada.webp", fuentes=())

def marco(x, y, w, h):
    return {"shape":"rect", "rect":dict(x=x, y=y, w=w, h=h)}

papel = "#241913"
c.pagina("portada","Una bala de agua","A Bullet of Water",
    vineta("cubierta", [img("afiche", c.m["metadata"]["coverAsset"], fit="contain")],
           aspecto="2:3", marco=marco(5.55,0,88.9,100), transition="fade"),
    plantilla="custom", fondo=papel, ambiente={"ambilight":"#9d5328"})

# Encuadre de origen, duración, transición, sonido puntual, intensidad, pulso.
planos = [
    ("sal", (47,57,1.9,5400), "fade", "pasos", .46, []),
    ("sombra", (67,69,1.35,3800), "slide", "aleteo", .42, []),
    ("cantimplora", (75,43,1.6,4200), "fade", "vacia", .65, []),
    ("reflejo", (44,44,2.1,5400), "iris", None, 0, []),
    ("molino", (43,39,1.85,5500), "fade", "cadena", .6, []),
    ("cartucho", (47,48,1.55,3700), "slide", "tambor", .75, [14,65,21]),
    ("mira", (50,31,1.35,4250), "zoom", "martillo", .62, [16]),
    ("nido", (54,54,1.38,4500), "fade", "aviso", .69, []),
    ("duda", (38,36,1.48,4500), "fade", None, 0, []),
    ("blanco", (15,39,2.65,4550), "iris", "gota", .55, []),
    ("tiro", None, "flash", "estampido", .87, [65,40,20]),
    ("agua", (49,51,1.5,3400), "zoom", "oleada", .68, [22]),
    ("diluvio", (45,62,1.5,4350), "fade", None, 0, []),
    ("beber", (63,71,1.65,3850), "fade", "sorbitos", .65, []),
    ("primavera", (46,34,2,5500), "fade", "pasos", .37, []),
    ("amapolas", (50,12,2.4,4350), "fade", "canto", .73, []),
]
capitulos = [("Sal", "Salt"), ("La sed", "Thirst"), ("Un cartucho", "One round"),
             ("A pulso", "Steady"), ("Otro blanco", "Another target"), ("La bala","The bullet"),
             ("Dos tragos", "Two sips"), ("Primavera", "Spring")]
for i,(es,en) in enumerate(capitulos):
    pareja = []
    for pos in range(2):
        j = i*2+pos
        nombre, cam, corte, sonido, vol, tacto = planos[j]
        extra = {}
        if cam:
            extra["camera"] = camara(*cam)
        if sonido:
            extra["sfx"] = suena(sonido, vol)
            extra["sfx"][0]["id"] = "fx_" + nombre
        if tacto:
            extra["atmosphere"] = {"haptics": tacto}
        ruta = f"assets/images/{j+1:02}.webp"
        pareja.append(vineta(nombre, [img("tinta_"+nombre, ruta)], aspecto="3:2",
                              marco=marco(2, 1.33 + pos*49.34, 96,48), transition=corte, **extra))
    tinta = ["#9a4f20","#b95317","#924511","#633519","#773818","#11695c","#11565a","#ac4a20"][i]
    amb = {"ambilight": tinta}
    if i == 6:
        amb["particles"] = "rain"
    c.pagina("hoja_"+str(i+1),es,en,*pareja,plantilla="custom",fondo=papel,ambiente=amb)

def pista(id_, inicio, fin, vol, entrada, salida, tipo="ambient"):
    return {"id":"banda_"+id_, "src":"assets/audio/"+id_+".mp3", "kind":tipo, "loop":tipo=="ambient",
            "volume":vol, "fadeInMs":entrada,"fadeOutMs":salida, "range":{"from":inicio, "to":fin}}

c.m["audioTracks"] = [
    pista("polvareda","sal","mira",.75,650,550,"music"),
    pista("viento","sal","cartucho",.18,1400,850),
    pista("lluvia","agua","beber",.43,1200,1550),
    pista("brisa","primavera","amapolas",.2,850,900)]
c.guardar()
