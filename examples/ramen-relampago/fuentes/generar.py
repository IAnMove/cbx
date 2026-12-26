"""¡Ramen relámpago!: manga de acción en blanco y negro, de derecha a izquierda.

python3 examples/ramen-relampago/fuentes/generar.py
"""
import math
import sys
from pathlib import Path
from random import Random

AQUI = Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI.parents[2] / "scripts/taller"))
from arte import (C, E, G, L, P, R, Comic, camara, estallido, img, lin, poli, rayas, recorte, suena, trama, velocidad, vineta)  # noqa: E402

N, B, ROJO = "#131217", "#ffffff", "#e5262e"
rng = Random(33)
c = Comic(AQUI.parent, "org.cbx.demo.ramen-relampago", "¡Ramen relámpago!", "Lightning Ramen!",
          "Queda un solo bol de ramen y dos maestros de los palillos. Manga de acción, honor y hambre. Se lee de derecha a izquierda.",
          ["manga", "acción", "humor"], "stage", "2:3", "rtl", "assets/images/portada.svg", ("ComicNeue-Bold", "Bangers"))
DEFS = trama("t1", N, 9, 1.7) + trama("t2", N, 9, 2.7) + trama("t3", N, 9, 3.7) + rayas("ra", N, 9, 2.4, 45) + trama("tr", ROJO, 9, 2.8)


def O(d, fill=B, w=7, **k):
    """Forma entintada."""
    return P(d, fill, N, w, **k)


def ojo(x, y, lado, tipo):
    if tipo == "cerrado":
        return L(f"M{x-26} {y}q26 20 52 0", N, 8)
    if tipo == "susto":
        return C(x, y, 29, B, stroke=N, stroke_width=7) + C(x, y, 6, N)
    if tipo == "llanto":
        return L(f"M{x-28} {y-4}q28 -18 56 0", N, 9) + P(f"M{x-20} {y}q20 -9 40 0l5 150q-25 12 -50 0Z", B, N, 4) + L(f"M{x-6} {y+14}v110M{x+9} {y+20}v100", N, 3)
    h = {"fiero": 25, "normal": 31, "frio": 15}[tipo]
    s = lado
    return (P(f"M{x-28*s} {y+h*.5}Q{x-22*s} {y-h} {x+8*s} {y-h}L{x+31*s} {y-h*.45}Q{x+30*s} {y+h*.8} {x} {y+h}Q{x-20*s} {y+h} {x-28*s} {y+h*.5}Z", B)
            + E(x + 1 * s, y + 1, 15, h * .92, N) + E(x + 1 * s, y + h * .4, 10, h * .36, "#777") + C(x - 5, y - h * .42, 6, B) + C(x + 7, y + h * .35, 3, B)
            + L(f"M{x-31*s} {y+h*.35}Q{x-22*s} {y-h*1.15} {x+8*s} {y-h*1.05}L{x+36*s} {y-h*.6}", N, 10) + L(f"M{x-14*s} {y+h}Q{x+4*s} {y+h+3} {x+20*s} {y+h*.8}", N, 4))


def cejas(k, grosor=11):
    return "".join(L(f"M{s*16} {-38+k*14:.0f}L{s*64} {-60-k*8:.0f}", N, grosor) for s in (-1, 1))


BOCA = {"grito": P("M-30 62Q0 48 30 62Q28 114 0 116Q-28 114 -30 62Z", N) + P("M-23 65Q0 56 23 65L20 75H-20Z", B) + E(0, 104, 15, 8, "#888"), "firme": L("M-17 82Q2 76 20 80", N, 6),
        "mueca": P("M-26 78Q0 92 32 68Q28 96 2 98Q-18 96 -26 78Z", B, N, 5) + L("M-8 86l2 10M10 83l3 11", N, 3), "triste": L("M-18 90Q0 76 18 90", N, 6), "o": E(0, 88, 13, 18, N)}


def nori(ojos="fiero", boca="firme", ceja=1, cuerpo=True):
    """Nori: coleta en punta, cinta roja y chaquetilla."""
    out = [O("M30 -110L120 -196L104 -140L190 -190L150 -120L226 -120L156 -78L206 -40L112 -54L52 -76Z", N, 4)]
    if cuerpo:
        out += [O("M-30 90V160H30V90Z", B), O("M-150 420Q-160 200 -60 158L0 220L60 158Q160 200 150 420Z", B, 8), P("M-60 158L0 220L-22 420H-150Q-160 200 -60 158Z", "url(#t1)"),
                L("M-60 158L0 220L60 158M0 220L-24 420", N, 8), P("M-60 158L0 220L6 236L-14 244L-82 170Z", ROJO, N, 6), P("M60 158L0 220L-6 236L14 244L82 170Z", ROJO, N, 6)]
    out += [O("M-88 -30C-90 40 -52 104 -4 124C46 104 88 40 88 -30C88 -110 -88 -110 -88 -30Z", "#fff"), P("M34 -90C88 -84 96 -20 78 30C66 70 34 104 -4 124C34 76 52 20 34 -90Z", "url(#t1)"),
            O("M-88 -20q-20 4 -14 28q8 24 24 22", B, 6), ojo(-41, 0, -1, ojos), ojo(41, 0, 1, ojos), cejas(ceja), L("M4 40l8 14h-12", N, 5), BOCA[boca],
            P("M-96 -26C-110 -150 -30 -176 14 -166C96 -160 116 -90 94 -18L82 -56L70 -22L54 -72L36 -36L16 -84L-6 -40L-26 -84L-44 -34L-60 -70L-76 -18Z", N, N, 4),
            P("M-70 -118Q-30 -150 20 -140L4 -124Q-40 -130 -66 -104Z", B, opacity=.9), P("M-98 -76Q0 -124 98 -72L96 -46Q0 -98 -97 -50Z", ROJO, N, 6), O("M92 -70l58 14l-14 14l22 18l-64 -14Z", ROJO, 6)]
    return "".join(out)


def kuro(ojos="frio", boca="firme", ceja=.6, cuerpo=True):
    """Kuro: melena negra, cicatriz y capa."""
    out = [P("M-100 -60C-170 60 -120 200 -190 330L-110 300L-96 380L-50 280V-60ZM100 -60C170 60 120 200 190 330L110 300L96 380L50 280V-60Z", N, N, 4), L("M-112 40Q-104 150 -140 270M118 20Q110 150 146 280", B, 3, opacity=.8)]
    if cuerpo:
        out += [O("M-32 90V170H32V90Z", B), P("M-190 430Q-190 210 -70 164L0 250L70 164Q190 210 190 430Z", N, N, 8), P("M-70 164L0 250L70 164L44 150L0 206L-44 150Z", B, N, 6), P("M-190 430Q-190 230 -84 176L-104 430Z", "#55525e")]
    out += [O("M-84 -40C-86 40 -56 108 0 140C56 108 86 40 84 -40C84 -112 -84 -112 -84 -40Z", B), P("M26 -96C84 -84 90 -10 76 34C62 84 34 116 0 140C30 76 44 20 26 -96Z", "url(#t2)"),
            ojo(-39, 2, -1, ojos), ojo(39, 2, 1, ojos), cejas(ceja, 9), L("M2 30l10 26l-14 2", N, 5), BOCA[boca], L("M-62 -44L-26 62M-62 -8l22 -8M-52 22l22 -8", N, 5),
            P("M-104 20C-124 -160 -20 -180 6 -160C40 -184 128 -150 106 24C92 -30 74 -70 34 -106C20 -60 -10 -30 -42 -22C-30 -50 -24 -74 -24 -94C-60 -66 -86 -30 -104 20Z", N, N, 4),
            P("M-78 -90Q-56 -140 -6 -142L-14 -126Q-52 -116 -70 -76Z", B, opacity=.85)]
    return "".join(out)


def gato(modo="mira"):
    """Don Miso, el gato del restaurante."""
    cara_ = {"mira": L("M-52 -6h40M12 -6h40", N, 8) + C(-30, 2, 8, N) + C(34, 2, 8, N), "feliz": L("M-56 4q22 -26 44 0M12 4q22 -26 44 0", N, 8), "sorbe": L("M-56 -2q22 22 44 0M12 -2q22 22 44 0", N, 8)}[modo]
    return "".join([O("M-200 330C-220 160 -140 90 0 90C140 90 220 160 200 330Z", B, 9), P("M60 96C160 110 214 180 200 330H110Q140 190 60 96Z", "url(#t2)"),
                    O("M-124 -30L-132 -146L-60 -96Q0 -116 60 -96L132 -146L124 -30C150 60 90 124 0 124C-90 124 -150 60 -124 -30Z", B, 9),
                    P("M-60 -96L-36 -40L-14 -102ZM-6 -106L4 -46L22 -104ZM36 -100L42 -48L62 -94Z", N), P("M-116 -122L-112 -70L-82 -94ZM116 -122L112 -70L82 -94Z", "url(#t3)"), cara_,
                    P("M-10 26h20l-10 12Z", ROJO, N, 4), L("M0 38v10q-16 20 -34 6M0 48q16 20 34 6" if modo != "sorbe" else "M0 38v8", N, 6), L("M-78 26l-70 -14M-78 42l-72 8M78 26l70 -14M78 42l72 8", N, 4),
                    C(-72, 40, 14, "url(#tr)"), C(72, 40, 14, "url(#tr)"), P("M-96 108Q0 150 96 108L92 134Q0 172 -92 134Z", ROJO, N, 7), C(0, 158, 19, "#fff", stroke=N, stroke_width=7), C(0, 162, 5, N)])


def bol(vapor=True, sorpresa=False):
    ondas = L("M-70 -110q-34 -44 0 -88t0 -88M0 -124q-34 -48 0 -96t0 -96M70 -110q-34 -44 0 -88t0 -88", N, 6, opacity=.55) if vapor else ""
    return ondas + "".join([O("M-170 -20C-160 110 -90 150 -60 152H60C90 150 160 110 170 -20Z", N, 8), P("M-146 20C-130 100 -84 130 -58 134H-30C-80 110 -108 70 -114 20Z", B, opacity=.85), P("M-166 0C-150 60 150 60 166 0L160 38C130 84 -130 84 -160 38Z", ROJO, N, 6),
        E(0, -20, 172, 46, B, stroke=N, stroke_width=9), E(0, -20, 150, 34, "url(#t1)"), L("M-120 -26q30 -22 60 0t60 0t60 0M-104 -10q30 -20 60 0t60 0t50 0", N, 6),
        C(66, -36, 34, B, stroke=N, stroke_width=6), C(66, -36, 15, "url(#t3)"), C(66, -36, 15, "none", stroke=N, stroke_width=4),
        C(-60, -40, 32, B, stroke=N, stroke_width=6), L("M-60 -40q8 -12 14 0t-14 14t-20 -12t18 -20", ROJO, 6), P("M4 -40L28 -128L74 -114L44 -34Z", N, N, 5)])


def palillos(x, y, rot, s=1):
    return G(P("M-9 -260L9 -260L5 220H-5Z", ROJO, N, 6), P("M-7 -60H7V-30H-7Z", B, N, 4), x=x, y=y, rot=rot, s=s)


def mano(x, y, rot=0, s=1, flip=False, manga="#fff"):
    return G(O("M-60 300L-56 90C-80 60 -84 10 -64 -20L-40 -50C-20 -70 40 -76 62 -50C84 -20 84 50 56 92L60 300Z", B, 8), L("M-52 -10Q0 -34 66 -14M-56 22Q0 -2 72 20M-48 54Q0 34 64 54", N, 6), P("M-84 170H84L96 340H-96Z", manga, N, 8), x=x, y=y, rot=rot, s=s, flip=flip)


def fideo(x, y, s=1, rot=0):
    """Dragón de fideos."""
    d = "M-420 330C-300 90 -120 420 0 210S150 -60 300 60"
    return G(L(d, N, 104), L(d, B, 88), *[L(d, N, 4, transform=f"translate({k} {k*.9})", opacity=.9) for k in (-26, -13, 0, 13, 26)],
             O("M250 -40C300 -120 430 -110 500 -40L560 -16L500 14L556 44C500 80 420 130 330 110C260 96 226 20 250 -40Z", B, 9), P("M330 -96L300 -190L372 -118ZM402 -104L420 -200L452 -78Z", ROJO, N, 7),
             P("M480 14L560 -14L536 40Z", N), P("M478 12l16 18l12 -20l14 14l10 -20Z", B, N, 4), P("M356 -40L420 -14L370 6Z", ROJO, N, 6), L("M250 10l-70 -40M256 46l-84 6M280 84l-60 44", N, 9), L("M500 -40q60 -60 40 -120M506 40q80 20 100 90", N, 7), x=x, y=y, s=s, rot=rot)


def naruto(x, y, r):
    pts = []
    for i in range(48):
        a = i / 48 * math.tau
        k = r * (1 + .07 * math.cos(a * 12))
        pts.append((x + math.cos(a) * k, y + math.sin(a) * k))
    esp = "M" + "L".join(f"{x+math.cos(t/3.1)*t*r/66:.0f} {y+math.sin(t/3.1)*t*r/66:.0f}" for t in range(4, 44))
    return poli(pts, B, stroke=N, stroke_width=10) + L(esp, ROJO, r * .09)


def lam(n, w, h, *x, defs=""):
    return c.dibujo(n, w, h, R(0, 0, w, h, B), *x, defs=DEFS + defs)


A = {}
A["portada"] = lam("portada", 1000, 1500, R(0, 0, 1000, 1500, "url(#t1)"), velocidad(500, 760, 330, 1300, 90, N, rng, .03), estallido(500, 820, 480, 520, 22, B, rng, .84, stroke=N, stroke_width=10),
    palillos(270, 830, 38, 1.9), palillos(730, 830, -38, 1.9), G(nori("fiero", "grito", 1.2), x=500, y=720, s=1.75), G(bol(), x=500, y=1300, s=1.55))
A["mostrador"] = lam("mostrador", 1000, 640, R(0, 0, 1000, 640, "url(#t2)"), "".join(P(f"M{x} 0h116v230q-58 34 -116 0Z", B, N, 8) + C(x + 58, 180, 26, ROJO if i % 2 else N) for i, x in enumerate(range(30, 960, 134))),
    R(0, 452, 1000, 190, B, stroke=N, stroke_width=9), "".join(L(f"M0 {y}H1000", N, 3) for y in (500, 548, 600)), poli([(500, 170), (330, 480), (670, 480)], B, opacity=.9), G(bol(), x=500, y=410, s=.78),
    "".join(G(R(-26, -46, 52, 92, B, 8, stroke=N, stroke_width=6), R(-26, -14, 52, 34, ROJO), x=x, y=405, s=.9) for x in (140, 205, 850)))
A["choque"] = lam("choque", 700, 700, velocidad(350, 330, 130, 720, 64, N, rng, .035), estallido(350, 310, 210, 200, 13, B, rng, .6, stroke=N, stroke_width=9), palillos(350, 330, 52, 1.25), palillos(350, 330, -52, 1.25), mano(158, 520, 42, .8), mano(542, 520, -42, .8, manga=N))
A["kuro_ojos"] = lam("kuro_ojos", 900, 420, R(0, 0, 900, 420, "url(#t3)"), "".join(R(0, y, 900, rng.randrange(3, 12), N) for y in range(8, 420, 26)), G(kuro("frio", "firme", .9, False), x=450, y=210, s=2.7))
A["nori_grita"] = lam("nori_grita", 700, 700, velocidad(350, 340, 300, 720, 70, N, rng, .03), G(nori("fiero", "grito", 1.1), x=340, y=330, s=1.5))
A["dragon"] = lam("dragon", 1000, 860, velocidad(720, 260, 180, 1300, 100, N, rng, .026), fideo(455, 330, .84, -4), G(nori("fiero", "grito", 1.3), x=215, y=560, s=1.2), mano(420, 700, 34, .8), palillos(480, 590, 40, .9))
A["escudo"] = lam("escudo", 1000, 740, R(0, 0, 1000, 740, N), velocidad(420, 370, 280, 1100, 80, B, rng, .02), G(kuro("frio", "mueca", 1), x=735, y=330, s=1.35), naruto(330, 390, 265))
negro = lambda k: k.replace(B, N)
A["rayo"] = lam("rayo", 1000, 1500, R(0, 0, 1000, 1500, N), velocidad(500, 640, 210, 1500, 130, B, rng, .028), estallido(500, 640, 340, 360, 17, B, rng, .62), P("M610 -20L390 400L520 410L330 800L460 800L300 1240L700 690L560 690L760 330L620 330L790 -20Z", ROJO, N, 12),
    G(P("M-60 300L-20 60L-150 -30L-128 -66L10 -6L34 -70A58 58 0 1 1 92 -36L70 60L180 250L140 280L36 130L-10 320Z", N, B, 7), P("M60 -120l120 -70l-40 60l90 -10l-110 50Z", N, B, 6), palillos(-190, -70, -58, .75), x=235, y=1080, s=1.3),
    G(P("M60 300L20 60L150 -30L128 -66L-10 -6L-34 -70A58 58 0 1 0 -92 -36L-70 60L-180 250L-140 280L-36 130L10 320Z", N, B, 7), P("M-100 -110q-120 90 -90 260l60 -80Z", N, B, 6), palillos(190, -70, 58, .75), x=765, y=1080, s=1.3), G(bol(False), x=500, y=620, s=.92, rot=-24))
A["cae"] = lam("cae", 620, 760, "".join(L(f"M{x} {rng.randrange(0,200)}V{rng.randrange(420,760)}", N, rng.choice([2, 4, 7])) for x in range(14, 620, 22)), E(310, 430, 250, 220, B), G(bol(False), x=310, y=440, s=1.15, rot=28), O("M470 230q60 20 90 -30M130 250q-60 0 -80 -50", "none", 9))
A["nooo"] = lam("nooo", 900, 620, R(0, 0, 900, 620, "url(#t1)"), "".join(L(f"M{x} 0V{rng.randrange(60,230)}", N, 5) for x in range(8, 900, 18)), G(kuro("susto", "grito", -.6), x=655, y=290, s=1.15), G(nori("susto", "grito", -.8), x=245, y=310, s=1.2))
A["zarpa"] = lam("zarpa", 1200, 620, velocidad(600, 260, 230, 1000, 80, N, rng, .03), G(G(bol(False), x=350, y=200, s=.95), O("M230 640V430C210 380 220 330 270 330C300 300 400 300 430 330C480 330 490 380 470 430V640Z", B, 10), L("M300 336v46M350 324v54M400 336v46", N, 7), P("M410 336C480 330 490 380 470 430V640H420Z", "url(#t2)"), x=250, y=40))
A["sorbo"] = lam("sorbo", 1420, 760, R(0, 0, 1420, 760, "url(#t1)"), estallido(710, 390, 700, 400, 26, B, None, .9), G(G(gato("sorbe"), x=500, y=300, s=1.45), G(bol(True), x=500, y=640, s=1.05), L("M482 370C460 450 500 520 470 600M500 370C486 460 520 520 500 600M520 370C520 450 540 520 530 600", N, 8), L("M491 372C474 450 512 520 486 600M511 372C504 460 532 520 516 600", B, 5), x=210, y=35, s=1))
A["critica"] = lam("critica", 1000, 700, C(500, 330, 330, "url(#tr)"), G(gato("feliz"), x=500, y=330, s=1.4), G(O("M-150 -20C-140 60 -90 90 -60 92H60C90 90 140 60 150 -20Z", N, 7), E(0, -20, 150, 38, B, stroke=N, stroke_width=8), E(0, -16, 116, 22, "url(#t1)"), x=840, y=600, s=.9))
A["pizza"] = lam("pizza", 1000, 780, R(0, 0, 1000, 500, "url(#t3)"), C(780, 150, 90, B), "".join(R(x, 500 - h, w, h, N) for x, w, h in [(0, 150, 210), (150, 90, 130), (240, 140, 260), (560, 110, 170), (670, 170, 230), (840, 160, 140)]), R(0, 500, 1000, 280, B), L("M0 500H1000", N, 9),
    G(kuro("llanto", "triste", -.7), x=690, y=430, s=1.02), G(nori("llanto", "triste", -.8), x=300, y=440, s=1.02))


def marco(*pts):
    return {"shape": "polygon", "points": [list(p) for p in pts], "border": {"width": 4, "color": N, "style": "solid"}}


def v(id_, a, asp, pts, globos, **k):
    return vineta(id_, [img(id_ + "_i", A[a])], globos, asp, marco=marco(*pts), **k)


def di(id_, es, en, x, y, w, h, cola, quien, tipo="speech", **k):
    k = {"fondo": "#fff", "tinta": N, "borde": N, "tam": (10, 27), "grosor": 3, **k}
    return c.globo(id_, es, en, x, y, w, h, tipo, cola=cola, quien=quien, **k)


def onoma(id_, es, en, x, y, w, h, giro=-8, color="#fff", efecto="slam", **k):
    # Letra roja con filo blanco, o blanca con filo negro: se lee sobre cualquier trama.
    k = {"borde": "#fff" if color == ROJO else N, "fondo": N if color == ROJO else ROJO, **k}
    return c.globo(id_, es, en, x, y, w, h, "sfx", fuente="bangers", tinta=color, giro=giro,
                   tam=(14, 120), efecto=efecto, **k)


# Los marcos recortan las esquinas en la doble página. Las puntas de los
# estallidos y los efectos girados también necesitan margen dentro del corte.
amb = {"ambilight": "#3a3a44"}
c.pagina("portada", "¡Ramen relámpago!", "Lightning Ramen!",
    vineta("cubierta", [img("cub", A["portada"])], [
        onoma("tit", "¡Ramen relámpago!", "Lightning Ramen!", 3, 2, 94, 20, -4, ROJO, efecto=None),
        di("sub", "Un bol. Dos rivales. Cero modales.", "One bowl. Two rivals. Zero manners.",
           10, 91, 80, 7, None, None, "caption")], "2:3", camera=camara(50, 38, 1.5), transition="fade"),
    fondo="#fff", ambiente=amb)

c.pagina("ultimo", "El último bol", "The last bowl",
    v("mostrador", "mostrador", "95:42", [(2.5, 2), (97.5, 2), (97.5, 26), (2.5, 31)], [
        di("n1", "23:59. Queda un bol en Don Miso.", "11:59 p.m. One bowl left at Don Miso’s.",
           40, 4, 57, 30, None, None, "caption")],
        camera=camara(50, 70, 1.7, 5000), transition="fade"),
    v("choque", "choque", "47:44", [(52, 30.3), (97.5, 28), (97.5, 62), (48, 60)], [
        onoma("clac", "¡CLAC!", "CLACK!", 22, 6, 60, 27, -6, ROJO)],
        atmosphere={"haptics": [22]}, sfx=suena("clac"), transition="shake"),
    v("nori_grita", "nori_grita", "49:46", [(2.5, 33), (50, 30.6), (46, 60), (2.5, 58)], [
        di("d2", "¡Lo vi primero!", "I saw it first!", 4, 57, 57, 32, (60, 33), "Nori", "shout")], transition="slide"),
    v("kuro_ojos", "kuro_ojos", "95:55", [(2.5, 60), (97.5, 64.5), (97.5, 98), (2.5, 98)], [
        di("d1", "Ese caldo lleva mi nombre.", "That broth has my name on it.",
           25, 72, 50, 24, None, "Kuro")], camera=camara(50, 32, 1.45, 4500), transition="fade"),
    plantilla="custom", fondo="#fff", ambiente=amb)

c.pagina("tecnica", "Técnicas prohibidas", "Forbidden techniques",
    v("dragon", "dragon", "95:84", [(2.5, 2), (97.5, 2), (97.5, 48), (2.5, 56)], [
        di("d3", "¡Técnica secreta! ¡FIDEO DRAGÓN!", "Secret technique! DRAGON NOODLE!",
           46, 54, 51, 29, (34, 73), "Nori", "shout")],
        sfx=suena("dragon"), camera=camara(80, 25, 1.5, 3500), transition="flash"),
    v("escudo", "escudo", "95:74", [(2.5, 58), (97.5, 50), (97.5, 98), (2.5, 98)], [
        di("d4", {"text": "¡Escudo de NARUTOMAKI!",
                  "note": "La espiral del escudo es una rodaja de pasta de pescado del propio ramen."},
                 {"text": "NARUTOMAKI shield!",
                  "note": "Kuro’s spiral shield is a slice of the fish cake in the ramen."},
           4, 70, 59, 26, (70, 66), "Kuro", "shout"),
        onoma("boing", "¡BOING!", "BOING!", 5, 14, 50, 26, 8, efecto="pulse", paso=1)],
        sfx=suena("boing", paso=1), transition="slide"),
    plantilla="custom", fondo="#fff", ambiente=amb)

c.pagina("rayo_p", "El choque", "The clash",
    vineta("rayo", [img("ray", A["rayo"])], [
        onoma("boom", "¡KRAKA-BUM!", "KRAKA-BOOM!", 5, 5, 90, 20, -6)],
        "2:3", atmosphere={"haptics": [60, 40, 120]}, sfx=suena("trueno", 1), camera=camara(50, 5, 1.7, 2600), transition="flash"),
    fondo="#fff", ambiente={"ambilight": "#8a1d25"})

c.pagina("caida", "La caída", "The fall",
    v("cae", "cae", "42:52", [(55, 2), (97.5, 2), (97.5, 36), (51, 33)], [
        di("d5", "El bol.", "The bowl.", 47, 5, 47, 18, None, None, "caption")],
        sfx=suena("caida", .4), camera=camara(50, 10, 1.6, 3500), transition="slide"),
    v("nooo", "nooo", "52:50", [(2.5, 2), (53, 2), (49, 32.8), (2.5, 30)], [
        onoma("no", "¡NOOOO!", "NOOOO!", 6, 66, 86, 28, -5, ROJO, efecto="tremble")], transition="shake"),
    v("zarpa", "zarpa", "95:48", [(2.5, 32), (97.5, 38), (97.5, 62), (2.5, 66)], [
        di("d6", "Miau.", "Meow.", 72, 46, 22, 24, (61, 75), "Don Miso")], sfx=suena("miau", .55), transition="zoom"),
    v("sorbo", "sorbo", "95:50", [(2.5, 68), (97.5, 64), (97.5, 98), (2.5, 98)], [
        onoma("sluuurp", "¡SLUUURP!", "SLUUURP!", 2, 14, 38, 34, -12, ROJO, efecto=None)], sfx=suena("sorbo", .7), transition="fade"),
    plantilla="custom", fondo="#fff", ambiente=amb)

# En Escenario hay un silencio antes del veredicto. En papel los dos
# bocadillos se leen de derecha a izquierda con el remate junto al FIN.
c.pagina("final", "Crítica gastronómica", "Food critic",
    v("critica", "critica", "95:70", [(2.5, 2), (97.5, 2), (97.5, 46), (2.5, 50)], [
        di("d7", "Le falta sal.", "Needs salt.", 3, 5, 34, 19, (36, 42), "Don Miso", paso=1)], camera=camara(47, 42, 1.4, 3000), transition="iris"),
    v("pizza", "pizza", "95:74", [(2.5, 52), (97.5, 48), (97.5, 98), (2.5, 98)], [
        di("d8", "…¿Pizza?", "…Pizza?", 70, 6, 26, 16, (70, 29), "Kuro"),
        di("d9", "A medias.", "We split it.", 4, 13, 30, 15, (27, 31), "Nori", paso=1),
        di("fin", "FIN", "THE END", 36, 84, 28, 12, None, None, "caption", tam=(11, 30), paso=1)],
        sfx=suena("grillos", .4), camera=camara(50, 18, 1.6, 6000), transition="fade"),
    plantilla="custom", fondo="#fff", ambiente=amb)
c.guardar()
