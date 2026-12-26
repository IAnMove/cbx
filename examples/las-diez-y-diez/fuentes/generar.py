"""Las diez y diez: un crimen que resuelve quien lee.

python3 examples/las-diez-y-diez/fuentes/generar.py
"""
import sys
from pathlib import Path
from random import Random

AQUI = Path(__file__).resolve().parent
sys.path[:0] = [str(AQUI), str(AQUI.parents[2] / "scripts/taller")]
import reparto as r  # noqa: E402
from arte import (C, E, G, L, P, R, Comic, aguja, desenfoque, eq, esfera, estallido, fijar, img, lin,  # noqa: E402
                  camara, lluvia, poli, rad, rayas, recorte, suena, todas, vineta)
from reparto import AMBAR, AZUL, CREMA, GRANA, NOCHE, ORO, PETROLEO, TINTA  # noqa: E402

W, H = 1200, 900
MADERA, MADERA_L, MADERA_O = "#5b3524", "#8a5433", "#341d18"
c = Comic(AQUI.parent, "org.cbx.demo.las-diez-y-diez", "Las diez y diez", "Ten Past Ten",
          "Han matado al relojero Aurelio Vidal. Tres sospechosos, un reloj que miente y una hora que no cuadra. "
          "Registra la tienda, interroga y acusa.", ["misterio", "policíaco", "interactivo"], "stage", "4:3",
          portada="assets/images/portada.svg", fuentes=("ComicNeue-Bold", "Limelight"),
          estado={"agujas": False, "bolsillo": False, "foto": False, "caja": False, "copia": False,
                  "clara": False, "elsa": False, "bruno": False, "deduccion": False, "acusado": "nadie"})
rng = Random(1010)
GRANO = rayas("grano", "#000", 7, 1.2, 60)
VIN = rad("vin", (.55, "#05070d", 0), (1, "#05070d", .78), r=.75)
vin = R(0, 0, W, H, "url(#vin)")


def narrador(id_, es, en, x, y, w, h, **k):
    k = {"fondo": "#141b2e", "tinta": CREMA, "borde": ORO, "tam": (11, 27), "alinear": "left", **k}
    return c.globo(id_, es, en, x, y, w, h, "caption", **k)


def voz(id_, es, en, x, y, w, h, cola, quien, tipo="speech", **k):
    k = {"fondo": "#fdf4df", "tinta": "#1a1620", "borde": TINTA, "tam": (11, 27), **k}
    return c.globo(id_, es, en, x, y, w, h, tipo, cola=cola, quien=quien, **k)


# ---------- escenarios ----------
def fachadas(y=560, luz=.35):
    out, x = [], -30
    while x < W:
        w, h = rng.randrange(120, 210), rng.randrange(330, 540)
        out.append(R(x, y - h, w, h + 60, rng.choice(["#121a2c", "#17223a", "#0f1728"])))
        out.append(P(f"M{x-6} {y-h}h{w+12}l-14 -20h{-(w-16)}Z", "#0a0f1b"))
        for wx in range(x + 22, x + w - 30, 46):
            for wy in range(y - h + 34, y - 40, 74):
                on = rng.random() < luz
                out.append(R(wx, wy, 24, 40, "#f0b35c" if on else "#22304a"))
                out.append(L(f"M{wx+12} {wy}v40M{wx} {wy+18}h24", "#0d1322", 3))
        x += w
    return "".join(out)


def cielo(a="#0a1020", b="#2a4660"):
    return lin("cielo", (0, a), (1, b)), R(0, 0, W, H, "url(#cielo)")


def suelo_mojado(y, color="#0d1524"):
    out = [R(0, y, W, H - y, color)]
    for _ in range(80):
        x, yy = rng.randrange(-60, W), rng.randrange(y + 8, H)
        out.append(R(x, yy, rng.randrange(40, 190), 3, rng.choice(["#2c4a63", "#38658a", "#f0a84855", "#1c2d45"]), 2))
    return "".join(out)


def farol(x, y, alto=330, id_="f"):
    return (C(x, y - alto, 190, f"url(#halo)") + R(x - 7, y - alto + 20, 14, alto - 20, "#070a12") + R(x - 20, y - 24, 40, 24, "#070a12")
            + P(f"M{x-24} {y-alto+22}L{x-34} {y-alto-38}H{x+34}L{x+24} {y-alto+22}Z", "#ffd58a")
            + P(f"M{x-40} {y-alto-36}h80l-24 -30h-32Z", "#070a12") + L(f"M{x-24} {y-alto+22}L{x-34} {y-alto-38}M{x+24} {y-alto+22}L{x+34} {y-alto-38}M{x} {y-alto+22}v-60", "#070a12", 5))


HALO = rad("halo", (0, "#ffd58a", .75), (.35, "#f0a848", .28), (1, "#f0a848", 0))


def letrero(x, y, w):
    """Rótulo hecho con trazos: no depende de tipografías del sistema."""
    letras = {"V": "M0 0L14 40L28 0", "I": "M0 0V40", "D": "M0 0V40Q30 40 30 20Q30 0 0 0", "A": "M0 40L15 0L30 40M6 26H24", "L": "M0 0V40H22"}
    anchos = {"V": 40, "I": 14, "D": 42, "A": 42, "L": 30}
    total = sum(anchos[k] for k in "VIDAL")
    out, cur = [R(x, y, w, 76, "#0a0f1b", 6), R(x + 5, y + 5, w - 10, 66, "none", 4, stroke=ORO, stroke_width=3)], x + (w - total) / 2
    for k in "VIDAL":
        out.append(G(L(letras[k], AMBAR, 6), x=cur, y=y + 18))
        cur += anchos[k]
    return "".join(out)


def silueta_vera(x, y, s=1, paraguas=True):
    """Inspectora de cuerpo entero, de espaldas."""
    out = [P("M-20 -8L-26 96H-6L0 10L6 96H26L20 -8Z", "#0b0e18"),
           P("M-44 -150Q0 -176 44 -150L62 14Q0 34 -62 14Z", "#8c6a45"), P("M-44 -150Q-20 -166 -8 -166L-22 24Q-50 20 -62 14Z", "#c99c62"),
           R(-50, -78, 100, 13, "#4c3524"), L("M0 -64V22", "#4c3524", 3),
           P("M-30 -212Q-38 -164 -26 -150H26Q38 -164 30 -212Z", "#11131f"), P("M-32 -206C-34 -254 34 -254 32 -206Z", "#a3222c"),
           E(0, -204, 48, 10, "#7d1822"), P("M-32 -212H32V-204H-32Z", TINTA)]
    if paraguas:
        out = [L("M50 -130L64 -330", "#0b0e18", 6)] + out + [
            P("M-96 -290C-70 -390 190 -400 218 -300Q190 -318 166 -298Q134 -322 104 -298Q74 -320 44 -296Q14 -318 -16 -292Q-52 -314 -96 -290Z", "#0b0e18"),
            P("M-96 -290C-80 -350 -10 -374 60 -374C10 -350 -16 -320 -16 -292Q-52 -314 -96 -290Z", "#2b3a58"),
            P("M36 -140Q66 -128 58 -116L36 -108Z", "#c99c62")]
    return G(*out, x=x, y=y, s=s)


def pared_relojes(x0, x1, y0, y1, hora=(7, 5), n=13):
    puestos = []
    for _ in range(900):
        if len(puestos) >= n:
            break
        q = rng.choice([34, 42, 52, 64])
        x, y = rng.uniform(x0 + q, x1 - q), rng.uniform(y0 + q, y1 - q)
        if all((x - a) ** 2 + (y - b) ** 2 > (q + t + 26) ** 2 for a, b, t in puestos):
            puestos.append((x, y, q))
    return "".join(
        (P(f"M{x-q*.8:.0f} {y:.0f}L{x:.0f} {y-q*1.7:.0f}L{x+q*.8:.0f} {y:.0f}V{y+q*1.5:.0f}H{x-q*.8:.0f}Z", MADERA_O) if i % 3 == 0 else "")
        + esfera(x, y, q, *hora, cara=rng.choice([CREMA, "#e9d3a0", "#dfe3dc"]), borde=rng.choice([ORO, MADERA_L, "#6d7788"]))
        for i, (x, y, q) in enumerate(puestos))


def pie(x, y, alto=520, hora=(7, 5)):
    """Reloj de pie."""
    return (P(f"M{x-78} {y}V{y-alto+90}Q{x} {y-alto-30} {x+78} {y-alto+90}V{y}Z", MADERA_O) + P(f"M{x-66} {y-10}V{y-alto+96}Q{x} {y-alto-8} {x+66} {y-alto+96}V{y-10}Z", MADERA)
            + P(f"M{x-66} {y-10}V{y-alto+96}Q{x-40} {y-alto+40} {x-10} {y-alto+38}V{y-10}Z", MADERA_L)
            + esfera(x, y - alto + 118, 52, *hora) + R(x - 38, y - alto + 200, 76, alto - 260, "#1c1014", 6)
            + L(f"M{x} {y-alto+200}V{y-130}", ORO, 5) + C(x, y - 124, 24, ORO) + C(x - 6, y - 130, 9, "#ffe2a0"))


def interior(noche=False):
    pared, luz = ("#26223a", "#3b3355") if noche else ("#3d4d52", "#6b7a70")
    d = (lin("pared", (0, pared), (1, luz)) + rad("lamp", (0, "#ffdf9c", .85), (.4, "#f0a848", .3), (1, "#f0a848", 0))
         + rayas("papel", "#ffffff", 46, 3, 0))
    out = [R(0, 0, W, H, "url(#pared)"), R(0, 0, W, 640, "url(#papel)", opacity=.06),
           R(0, 560, W, 70, MADERA_O), R(0, 566, W, 8, MADERA_L), R(0, 630, W, 270, "#2d1a18")]
    for i in range(-6, 14):
        out.append(P(f"M{600+(i-3)*92} 630L{600+(i-3)*250} 900h6L{606+(i-3)*92} 630Z", "#4a2a22"))
    return d, "".join(out)


def mesa(x, y, w):
    return (R(x, y, w, 30, MADERA_L) + R(x, y + 30, w, 14, MADERA_O) + R(x + 22, y + 44, 34, 210, MADERA) + R(x + w - 56, y + 44, 34, 210, MADERA_O)
            + R(x + 80, y + 44, w - 160, 70, MADERA) + C(x + w / 2, y + 80, 8, ORO))


def lampara(x, y):
    return C(x, y + 20, 330, "url(#lamp)") + L(f"M{x} -10V{y-40}", TINTA, 5) + P(f"M{x-74} {y+6}Q{x-60} {y-50} {x} {y-52}Q{x+60} {y-50} {x+74} {y+6}Z", "#1f6b5c") + P(f"M{x-74} {y+6}Q{x-60} {y-50} {x-8} {y-52}Q{x-40} {y-30} {x-40} {y+6}Z", "#3aa088") + E(x, y + 6, 74, 9, "#fff0c2")


# ---------- láminas ----------
d, fondo = cielo("#080d1a", "#1f4a63")
A = {}
A["portada"] = c.dibujo("portada", W, H, fondo, fachadas(700, .22), C(430, 520, 470, "url(#halo)"),
    R(0, 700, W, 200, "#0b1220"), esfera(430, 520, 270, 10, 10), C(430, 520, 262, "url(#cristal)"),
    L("M430 520L560 430L548 398L640 300M560 430L618 452L650 520M548 398L500 350", "#ffffff", 4, opacity=.8),
    lluvia(W, H, 120, "#9cc4e0", rng), G(r.vera("seria", ceja=.5), x=930, y=430, s=1.55), lluvia(W, H, 50, "#d4ecff", rng, 110, op=.35), vin,
    defs=d + HALO + VIN + rad("cristal", (0, "#fff", 0), (1, "#0c0f1a", .35)))

d, fondo = cielo()
escaparate = "".join([R(620, 300, 420, 420, "#0a0f1b"), R(640, 380, 270, 270, "#ffc873"), R(640, 380, 270, 270, "url(#esc)"), R(930, 390, 90, 330, "#142a33"),
                      R(944, 410, 62, 130, "#f0b35c"), C(1000, 590, 6, ORO), letrero(640, 290, 380),
                      "".join(esfera(x, y, q, 10, 10) for x, y, q in [(700, 450, 38), (790, 440, 32), (868, 460, 40), (720, 560, 44), (840, 570, 50)]),
                      R(640, 640, 270, 14, MADERA_L), P("M608 372H930L956 420H586Z", GRANA), "".join(P(f"M{608+i*54} 372h27l-3 48h-29Z", "#e8d6b4") for i in range(6))])
A["calle"] = c.dibujo("calle", W, H, fondo, fachadas(620), R(0, 700, W, 200, "#0d1524"), escaparate, suelo_mojado(720),
    R(640, 730, 270, 160, "#f0a848", opacity=.18), farol(170, 740, 430), farol(1130, 760, 480), silueta_vera(430, 770, 1.25),
    E(430, 895, 110, 12, "#05070d", opacity=.6), lluvia(W, H, 190, "#a9cfe8", rng), vin,
    defs=d + HALO + VIN + lin("esc", (0, "#fff0c2", .7), (1, "#b9682a", .4)))

d, fondo = cielo()
A["puerta"] = c.dibujo("puerta", W, H, R(0, 0, W, H, "#16243a"), R(330, 0, 540, H, "#0d1524"), R(380, 40, 440, H, "#1f4a55"), R(420, 90, 360, 400, "#ffc873"),
    R(420, 90, 360, 400, "url(#esc)"), L("M600 90V490M420 290H780", "#143039", 14), esfera(520, 200, 60, 7, 0), esfera(690, 390, 52, 7, 0),
    R(0, 0, 330, H, "url(#lad)"), R(870, 0, 330, H, "url(#lad)"),
    G(r.vera("habla", mira=1), x=300, y=500, s=1.35), G(r.olmo("habla", mira=-1), x=905, y=470, s=1.35), lluvia(W, H, 70, "#cfe8fa", rng, op=.3), vin,
    defs=VIN + lin("esc", (0, "#fff0c2", .7), (1, "#b9682a", .5)) + '<pattern id="lad" width="110" height="52" patternUnits="userSpaceOnUse"><rect width="110" height="52" fill="#101a2c"/><rect x="3" y="3" width="104" height="20" fill="#1b2a44"/><rect x="-52" y="29" width="104" height="20" fill="#22344f"/><rect x="58" y="29" width="104" height="20" fill="#1b2a44"/></pattern>')


def sabana(x, y, s=1):
    return G(E(20, 74, 330, 26, "#000", opacity=.4),
             P("M-300 60C-290 10 -250 -20 -200 -14C-170 -60 -110 -58 -86 -20C10 -70 130 -50 190 -20C260 -30 320 20 330 70Q0 96 -300 60Z", "#cfd8dd"),
             P("M-300 60C-290 10 -250 -20 -200 -14C-170 -60 -110 -58 -86 -20C-120 0 -150 30 -160 70Q-240 70 -300 60Z", "#f2f4ee"),
             L("M-86 -20Q-40 20 -50 72M60 -46Q90 10 80 76M190 -20Q200 30 180 76", "#9aa9b3", 5),
             P("M250 40q40 -16 66 -2l34 -2q10 8 -4 12l12 4q4 10 -12 9l-60 8Z", "#e0ad8c"), P("M196 34L262 36L268 72L190 72Z", "#6f587a"), x=x, y=y, s=s)


def reloj_mesa(x, y, s=1, rot=0, hora=(10, 10), roto=True):
    return G(P("M-150 130V-20C-150 -170 150 -170 150 -20V130Z", MADERA_O), P("M-134 118V-20C-134 -150 134 -150 134 -20V118Z", MADERA),
             P("M-134 118V-20C-134 -130 -50 -146 -10 -144C-70 -110 -92 -60 -92 118Z", MADERA_L), R(-168, 118, 336, 34, MADERA_O, 6), R(-168, 118, 336, 9, MADERA_L, 4),
             esfera(0, -14, 98, *hora), L("M0 -14L44 -64L30 -84M44 -64L88 -58M0 -14L-34 30L-24 70M-34 30L-84 34", "#fff", 3.5, opacity=.9) if roto else "", x=x, y=y, s=s, rot=rot)


def caja_fuerte(x, y, s=1, abierta=False):
    return G(R(-130, -130, 260, 260, "#0d141f", 14), R(-118, -118, 236, 236, "#33475a", 10), P("M-118 -108Q-118 -118 -108 -118H60L-118 60Z", "#4f6c84"),
             R(-96, -96, 192, 192, "none", 8, stroke="#1b2836", stroke_width=6), C(0, 0, 54, "#0d141f"), C(0, 0, 46, CREMA),
             "".join(aguja(0, 0, 40, i * 30, TINTA, 1.5) if i % 3 == 0 else "" for i in range(0)), aguja(0, 0, 26, 0, TINTA, 6), aguja(0, 0, 36, 0, TINTA, 4), C(0, 0, 6, ORO),
             x=x, y=y, s=s)


def retrato(x, y, s=1):
    return G(R(-88, -108, 176, 216, ORO, 6), R(-78, -98, 156, 196, "#6b4524"), R(-66, -86, 132, 172, "#c9b48a"),
             f"<defs>{recorte('ret', R(-66, -86, 132, 172, '#fff'))}</defs>",
             G(G(r.aurelio("sonrisa"), x=-14, y=-14, s=.46), G(C(0, 0, 44, "#f3c6a0"), P("M-42 -8C-46 -54 46 -54 42 -8Q20 -30 -10 -28Q-30 -28 -42 -8Z", "#d2602c"),
               C(-15, 4, 5, TINTA), C(15, 4, 5, TINTA), L("M-12 20q12 10 24 0", TINTA, 4), P("M-40 90Q-44 36 0 38Q44 36 40 90Z", "#e9d3a0"), x=34, y=44, s=.62), clip_path="url(#ret)"), x=x, y=y, s=s)


d, fondo = interior()
A["tienda"] = c.dibujo("tienda", W, H, fondo, pared_relojes(250, 700, 70, 440), pie(110, 660, 560),
    R(960, 60, 200, 300, "#0a0f1b"), R(974, 74, 172, 272, "#4e7f9a"), L("M1060 74V346M974 210H1146", "#0a0f1b", 9), G(lluvia(172, 272, 26, "#d4ecff", rng, 40), x=974, y=74),
    retrato(845, 200, 1), caja_fuerte(860, 470, .82), mesa(560, 580, 560), lampara(470, 150),
    R(620, 560, 90, 20, "#7d1822", 3), R(630, 542, 80, 18, PETROLEO, 3), G(esfera(0, 0, 26, 7, 5, numeros=False), x=1050, y=553), P("M960 580q0 -40 24 -40t24 40Z", "#6d7788"),
    sabana(420, 770, 1.0), reloj_mesa(905, 795, .52, 74), "".join(P(f"M{x} {y}l{a} -{b}l{b} {a}Z", "#d4ecff", opacity=.8) for x, y, a, b in [(780, 850, 12, 20), (815, 868, 9, 14), (1010, 860, 14, 18), (740, 838, 7, 10)]), vin,
    defs=d + VIN)

# Primeros planos
d2 = VIN + rad("foco", (0, "#c98d55"), (1, "#24140f"), r=.72)
base_reloj = [R(0, 0, W, H, "url(#foco)"), "".join(R(0, y, W, 5, "#1a0e0b", opacity=.5) for y in range(110, 900, 128))]
cristales = "".join(P(f"M{x} {y}l{a} -{b}l{b} {a}Z", "#e8f4fa", opacity=.75) for x, y, a, b in
                    [(180, 700, 30, 52), (300, 800, 22, 34), (930, 760, 36, 48), (1010, 640, 20, 38), (840, 830, 16, 26), (120, 560, 18, 30)])
grande = lambda extra="": G(R(-430, -300, 860, 640, MADERA_O, 90), R(-404, -276, 808, 592, MADERA, 76), P("M-404 -200Q-404 -276 -328 -276H60Q-250 -160 -300 316H-328Q-404 316 -404 240Z", MADERA_L),
                            esfera(0, 12, 262, 10, 10), L("M0 12L120 -126L84 -190M120 -126L250 -104M0 12L-96 130L-60 236M-96 130L-236 140", "#fff", 6, opacity=.9), extra, x=600, y=450, rot=-8)
A["reloj"] = c.dibujo("reloj", W, H, *base_reloj, grande(), cristales, vin, defs=d2)
huella = lambda x, y, rot, s=1: G(*[E(0, 0, 7 + i * 7, 11 + i * 10, "none", stroke="#7dffe6", stroke_width=3.4, stroke_dasharray="38 7") for i in range(5)], x=x, y=y, rot=rot, s=s)
A["reloj_uv"] = c.dibujo("reloj_uv", W, H, R(0, 0, W, H, "#0d0a2c"), G(*base_reloj[1:], grande(), opacity=.42), R(0, 0, W, H, "#3a1fae", opacity=.42),
    huella(735, 318, 35, 1.15), huella(462, 330, -40, .95), L("M724 330Q690 470 600 452", "#7dffe6", 7, stroke_dasharray="3 16"),
    P("M596 700A262 262 0 0 1 356 560", "none", "#7dffe6", 6, stroke_dasharray="16 12"), P("M348 580l4 -34l24 24Z", "#7dffe6"),
    defs=d2)
A["reloj_oscuro"] = c.dibujo("reloj_oscuro", W, H, R(0, 0, W, H, "url(#foco)"), *base_reloj[1:], grande(), cristales, R(0, 0, W, H, "#080a18", opacity=.52), vin, defs=d2)

mano = G(P("M-520 60C-380 -30 -260 -40 -150 -60L-20 -96C60 -116 150 -96 196 -66C230 -44 206 -16 170 -22L70 -30C150 -20 236 -6 260 12C280 34 250 52 222 46L96 34C150 48 214 66 226 86C232 108 200 118 176 110L70 82C110 100 146 116 144 134C138 154 104 150 84 142C20 120 -60 124 -130 130L-520 260Z", "#e0ad8c"),
         P("M-520 160C-300 110 -120 120 -20 100C40 96 100 118 140 126C138 154 104 150 84 142C20 120 -60 124 -130 130L-520 260Z", "#b77b62"),
         L("M70 -30Q30 -34 6 -22M96 34Q50 22 16 30M70 82Q36 70 10 78", "#9a5f4c", 5), P("M-540 20L-250 -60L-210 160L-540 290Z", "#6f587a"), P("M-540 20L-250 -60L-244 -20L-540 80Z", "#8f77a0"), R(-262, -66, 30, 226, "#f7f4ec", 8, transform="rotate(-6)"))
A["cuerpo"] = c.dibujo("cuerpo", W, H, R(0, 0, W, H, "url(#foco)"), *base_reloj[1:], P("M0 0H1200V170Q900 330 620 250Q300 190 0 420Z", "#dfe5e4"), P("M0 0H700Q420 130 0 250Z", "#f7f8f3"),
    L("M240 60Q260 180 180 300M620 20Q640 150 700 250M940 30Q930 140 1000 220", "#a9b6bd", 7), G(mano, x=520, y=560, s=1.05), vin, defs=d2)
bolsillo_tapa = lambda *x: G(L("M0 -196C40 -300 170 -260 210 -330", ORO, 11, stroke_dasharray="4 15"), C(0, -188, 20, "none", stroke=ORO, stroke_width=9), R(-15, -178, 30, 34, "#8f6424", 6), *x, x=230, y=370)
A["tapa"] = c.dibujo("tapa", 460, 600, bolsillo_tapa(C(0, 0, 160, "#8f6424"), C(0, 0, 150, ORO), P("M-150 0A150 150 0 0 1 60 -137Q-90 -90 -106 106A150 150 0 0 1 -150 0Z", "#ffe2a0", opacity=.75),
    C(0, 0, 122, "none", stroke="#8f6424", stroke_width=5), L("M-52 -56L0 62L52 -56", "#8f6424", 11)))
A["tapa_abierta"] = c.dibujo("tapa_abierta", 460, 600, G(E(0, 0, 150, 60, "#8f6424"), E(0, 6, 138, 48, "#ffe2a0"), x=230, y=150),
    bolsillo_tapa(esfera(0, 0, 146, 8, 40), L("M0 0L70 -62L56 -104M70 -62L134 -48M0 0L-54 74L-40 126M-54 74L-120 66", "#fff", 5, opacity=.95)))

A["pared"] = c.dibujo("pared", W, H, R(0, 0, W, H, "#3f5657"), R(0, 0, W, H, "url(#papel)", opacity=.09), C(300, 120, 700, "url(#lamp)"), R(330, 60, 540, 780, "#22302f", opacity=.45), vin,
    defs=VIN + rayas("papel", "#fff", 60, 4, 0) + rad("lamp", (0, "#ffdf9c", .5), (1, "#f0a848", 0)))
bebe = G(P("M-60 40Q-80 170 0 180Q80 170 60 40Z", "#fbf6e6"), C(0, 0, 62, "#f3c6a0"), P("M-56 -18C-60 -80 60 -80 56 -18Q30 -46 0 -40Q-30 -46 -56 -18Z", "#d2602c"), L("M-34 6q12 10 24 0M10 6q12 10 24 0", TINTA, 5), L("M-14 28q14 12 28 0", TINTA, 5), C(-34, 24, 10, "#e2705c", opacity=.4), C(34, 24, 10, "#e2705c", opacity=.4))
marco = lambda *x: "".join([R(0, 0, 600, 720, "#8f6424", 10), R(10, 10, 580, 700, ORO, 8), R(44, 44, 512, 632, "#5a3a1c", 4), *x])
A["foto"] = c.dibujo("foto", 600, 720, marco(R(60, 60, 480, 600, "#d9c79c"), G(C(300, 300, 260, "#efe2bd"), G(r.aurelio("sonrisa", ceja=-.4), x=250, y=290, s=1.15), G(bebe, x=390, y=470, s=1.05), clip_path="url(#rf)")), defs=recorte("rf", R(60, 60, 480, 600, "#fff")))
A["foto_dorso"] = c.dibujo("foto_dorso", 600, 720, marco(R(60, 60, 480, 600, "#e9dcb8"), "".join(R(90, y, 420, 2, "#c2ae7d") for y in range(130, 640, 62)), P("M60 60h70l-70 70Z", "#b89a62"), P("M540 660h-70l70 -70Z", "#b89a62")))

A["caja_fondo"] = c.dibujo("caja_fondo", W, H, R(0, 0, W, H, "#2b3c40"), R(40, 24, 1120, 852, "#0d141f", 40), R(62, 46, 1076, 808, "#33475a", 30), P("M62 80Q62 46 96 46H800L62 700Z", "#48647b"),
    R(100, 84, 1000, 732, "none", 22, stroke="#1b2836", stroke_width=12), "".join(C(x, y, 15, "#1b2836") + C(x - 4, y - 4, 6, "#8fb0c6") for x in (100, 1100) for y in (84, 450, 816)), vin, defs=VIN)
A["caja_abierta"] = c.dibujo("caja_abierta", W, H, R(0, 0, W, H, "#2b3c40"), R(40, 24, 1120, 852, "#0d141f", 40), R(80, 64, 1040, 772, "#070a12", 20), C(600, 300, 620, "url(#lamp)"),
    R(80, 600, 1040, 20, "#33475a"), R(80, 620, 1040, 216, "#141d2a"),
    G(R(-300, -230, 600, 460, "#efe2bd"), P("M-300 -230H300L-300 130Z", "#fff8e4", opacity=.55), P("M300 230h-80l80 -80Z", "#c9b688"), C(236, 160, 34, GRANA), L("M222 146L236 174L250 146", "#e98a8f", 6), x=440, y=350, rot=-4),
    G(C(0, 0, 122, "#8f6424"), esfera(0, 0, 104, 10, 10), C(62, 70, 13, "#e8242f"), x=930, y=480), vin,
    defs=VIN + rad("lamp", (0, "#ffdf9c", .55), (1, "#f0a848", 0)))
A["caja_poster"] = c.dibujo("caja_poster", 1000, 700, R(0, 0, 1000, 700, "#141b2e", 30), esfera(500, 350, 260, 12, 0))


def comisaria(*fig, tono="#31433f"):
    return [R(0, 0, W, H, tono), "".join(R(0, y, W, 5, "#e9e0c4", opacity=.3) for y in range(120, 640, 86)), R(0, 660, W, 240, "#1c2624"), C(600, 60, 760, "url(#lamp)"), *fig]


LAMP = rad("lamp", (0, "#ffe7b0", .6), (1, "#f0a848", 0))
A["sospechosos"] = c.dibujo("sospechosos", W, H, *comisaria(G(r.clara("triste"), x=215, y=400, s=1.14), G(r.elsa("media"), x=600, y=410, s=1.14), G(r.bruno("seria"), x=985, y=400, s=1.14)), vin, defs=LAMP + VIN)


def cuarto(fig, tono, s=1.65, x=600, y=430):
    return [R(0, 0, W, H, tono), C(x, 80, 620, "url(#lamp)"), poli([(x - 60, 0), (x + 60, 0), (x + 520, H), (x - 520, H)], "#ffe7b0", opacity=.10), G(fig, x=x, y=y, s=s),
            R(0, 800, W, 100, "#17100f"), R(0, 800, W, 10, MADERA_L), vin]


A["clara1"] = c.dibujo("clara1", W, H, *cuarto(r.clara("habla", ceja=-.8), "#1f3a3c", x=820), defs=LAMP + VIN)
A["elsa1"] = c.dibujo("elsa1", W, H, *cuarto(r.elsa("habla"), "#3a2336", x=390), defs=LAMP + VIN)
A["bruno1"] = c.dibujo("bruno1", W, H, *cuarto(r.bruno("habla", mira=-1), "#3a3123", x=820), defs=LAMP + VIN)
tapete = lambda a, b: [R(0, 0, W, H, a), C(600, 420, 760, "url(#lamp)"), "".join(R(0, y, W, 6, b, opacity=.5) for y in range(60, 900, 140))]
butaca = P("M0 0q0 -50 40 -50t40 50v30h12v44h-14v18h-14v-18h-48v18h-14v-18h-14v-44h12Z", GRANA) + P("M12 4q0 -40 28 -40t28 40v26h-56Z", "#d8757a")
sello = lambda h, m: G(C(0, 0, 100, "none", stroke=GRANA, stroke_width=8), C(0, 0, 82, "none", stroke=GRANA, stroke_width=4), esfera(0, 0, 60, h, m, cara="#efe2bd", borde=GRANA, tinta=GRANA), rot=-12)
A["entrada"] = c.dibujo("entrada", W, H, *tapete("#24423c", "#16302b"), G(R(-392, -192, 800, 400, "#000", 14, opacity=.35), P("M-400 -200H400V-40a40 40 0 0 0 0 80V200H-400V40a40 40 0 0 0 0 -80Z", "#efd9a4"),
    P("M-370 -170H200V170H-370Z", "none", GRANA, 5), L("M240 -190V190", "#a88a4e", 5, stroke_dasharray="6 16"), P("M-300 90q70 -150 140 0q70 -150 140 0", "none", GRANA, 12), C(-258, -40, 48, TINTA), C(-90, -40, 48, GRANA),
    L("M-280 -50h.1M-236 -50h.1", "#efd9a4", 12), L("M-282 -22q24 24 48 0", "#efd9a4", 7), L("M-112 -50h.1M-68 -50h.1", "#efd9a4", 12), L("M-114 -14q24 -24 48 0", "#efd9a4", 7),
    G(sello(8, 25), x=90, y=0), G(butaca, x=278, y=-10), x=600, y=500, rot=-5, s=1.12), vin, defs=LAMP + VIN)
A["cuenta"] = c.dibujo("cuenta", W, H, *tapete("#4a1f33", "#341424"), G(R(-250, -300, 520, 640, "#000", opacity=.35), P("M-260 -310H260V300l-26 20l-26 -20l-26 20l-26 -20l-26 20l-26 -20l-26 20l-26 -20l-26 20l-26 -20l-26 20l-26 -20l-26 20l-26 -20l-26 20l-26 -20l-26 20l-26 -20l-26 20l-26 -20Z", "#f7f0dc"),
    P("M0 -280l14 26l30 4l-22 20l6 30l-28 -14l-28 14l6 -30l-22 -20l30 -4Z", ORO), "".join(R(-200, y, w, 13, "#8b8577", 4) + R(140, y, 60, 13, "#8b8577", 4) for y, w in [(-150, 220), (-104, 180), (-58, 250), (-12, 150)]), L("M-200 40H200", TINTA, 4),
    G(sello(8, 30), x=-104, y=160), G(sello(9, 50), x=112, y=160), x=640, y=470, rot=6, s=1.1), G(C(0, 0, 130, "#e8e4da"), C(0, 0, 96, "#fbfaf4"), C(0, 0, 60, "#5b2417"), E(-14, -14, 24, 12, "#8a4a2e"), x=190, y=690), vin, defs=LAMP + VIN)
manos = lambda flip: G(P("M-200 330L-150 60C-150 0 -120 -60 -100 -150C-94 -186 -58 -182 -58 -146L-62 -30L-46 -196C-42 -232 -4 -230 -6 -192L-10 -32L22 -190C30 -222 66 -212 60 -178L36 -20L82 -126C96 -156 128 -140 118 -110L84 24C120 -10 150 -30 172 -12C186 4 160 24 140 48C110 96 100 130 60 170L70 330Z", "#eab98d"),
    P("M60 170C100 130 110 96 140 48C160 24 186 4 172 -12C190 30 120 120 96 190L100 330H70Z", "#a66b4e"), L("M-110 70Q-40 40 60 80M-100 110Q-60 150 0 160", "#a66b4e", 6), P("M-210 330L-190 236H104L112 330Z", "#f3ead4"),
    "".join(E(x, y, a, b, "#141018", opacity=.85) for x, y, a, b in [(-80, -150, 17, 24), (-26, -196, 17, 24), (42, -184, 16, 22), (104, -118, 15, 20), (-40, 40, 30, 16), (30, 90, 22, 12)]), flip=flip)
A["manos"] = c.dibujo("manos", W, H, *tapete("#3f3222", "#2a2117"), G(manos(False), x=340, y=500, s=1.25), G(manos(True), x=860, y=500, s=1.25), vin, defs=LAMP + VIN)

chincheta = lambda x, y: C(x + 3, y + 5, 11, "#000", opacity=.4) + C(x, y, 11, GRANA) + C(x - 3, y - 4, 4, "#f0a0a0")
A["corcho"] = c.dibujo("corcho", W, H, R(0, 0, W, H, MADERA_O), R(26, 26, 1148, 848, "#a9743f"), "".join(C(rng.randrange(30, 1170), rng.randrange(30, 870), rng.choice([2, 3, 4]), rng.choice(["#8a5a2c", "#c48f58", "#6f4722"])) for _ in range(900)), vin, defs=VIN)
A["corcho_poster"] = c.dibujo("corcho_poster", 1000, 700, R(0, 0, 1000, 700, "#f3e7c8", 10), chincheta(500, 30), esfera(500, 350, 200, 10, 10))
foco = lambda x, f, k: poli([(x - 40, 0), (x + 40, 0), (x + 190, H), (x - 190, H)], "#ffe7b0", opacity=.16) + E(x, 850, 190, 30, "#ffe7b0", opacity=.18) + G(f, x=x, y=420, s=k)
A["acusar"] = c.dibujo("acusar", W, H, R(0, 0, W, H, "#0b0f1b"), foco(215, r.clara("triste", mira=1), 1.12), foco(600, r.elsa("seria", ceja=.6), 1.12), foco(985, r.bruno("seria", mira=-1, ceja=-.7), 1.12), vin, defs=VIN)

d, fondo = cielo("#0a1020", "#27506a")
rejas = "".join(R(x, 0, 24, H, "#0a0d16") + R(x + 3, 0, 6, H, "#4a5f7a") for x in range(60, 1200, 150))
A["mal_clara"] = c.dibujo("mal_clara", W, H, R(0, 0, W, H, "#22363c"), C(600, 60, 700, "url(#lamp)"), G(r.clara("triste", ceja=-1.1, abierto=.5), x=600, y=430, s=1.65), P("M544 480q-8 22 0 30q12 -8 0 -30Z", "#a9dcf0"), rejas, vin, defs=LAMP + VIN)
A["mal_elsa"] = c.dibujo("mal_elsa", W, H, R(0, 0, W, H, "#32202f"), C(600, 60, 700, "url(#lamp)"), G(r.elsa("seria", ceja=.9, abierto=.7), x=600, y=450, s=1.65), rejas, vin, defs=LAMP + VIN)
A["careo"] = c.dibujo("careo", W, H, R(0, 0, W, H, "#3a2a22"), C(600, 100, 760, "url(#lamp)"), poli([(0, 0), (520, 0), (680, H), (0, H)], "#22304d"), G(r.vera("seria", mira=1, ceja=.8), x=290, y=440, s=1.5), G(r.bruno("media", mira=-1, ceja=.1), x=910, y=440, s=1.5),
    L("M520 0L680 900", CREMA, 14), vin, defs=LAMP + VIN)
A["sonrie"] = c.dibujo("sonrie", W, H, *cuarto(r.bruno("sonrisa", ceja=.5, mira=-1), "#3a3123"), defs=LAMP + VIN)
A["confiesa"] = c.dibujo("confiesa", W, H, R(0, 0, W, H, "#4a1118"), "".join(poli([(600, 470), (600 + dx, -100 if dy < 0 else 1000), (600 + dx + 90, -100 if dy < 0 else 1000)], "#7a1d25") for dy in (-1, 1) for dx in range(-1100, 1100, 190)),
    G(r.bruno("grita", ceja=1.1, abierto=1.25), x=600, y=450, s=1.75), vin, defs=VIN)
d, fondo = interior(True)
sil = "#07080f"
A["recuerdo"] = c.dibujo("recuerdo", W, H, fondo, R(0, 0, W, H, "#5a1420", opacity=.42), lampara(600, 130), esfera(600, 330, 128, 8, 40),
    # maestro y aprendiz en sombra
    G(P("M-96 480V60Q-90 -10 -30 -20C-70 -60 -56 -150 0 -150C56 -150 70 -60 30 -20Q90 -10 96 60V480Z", sil), P("M-40 -70Q-46 40 0 60Q46 40 40 -70Z", sil), P("M60 40L190 -40L206 -16L90 120Z", sil), x=290, y=420),
    G(P("M-90 480V60Q-84 -10 -26 -20C-66 -60 -52 -150 0 -150C56 -150 70 -60 30 -20Q84 -10 90 60V480Z", sil), P("M-50 -110Q-66 -180 0 -176Q70 -180 54 -96Z", sil), P("M-60 40L-120 -150L-92 -168L-20 60Z", sil), G(reloj_mesa(0, 0, .5, -14, (8, 40), False), x=-118, y=-210), x=900, y=420), vin, defs=d + VIN)
d, fondo = cielo("#3a5f86", "#ffb56b")
A["amanecer"] = c.dibujo("amanecer", W, H, fondo, C(600, 560, 520, "url(#sol)"), C(600, 520, 120, "#fff0c2"), "".join(P(f"M{x} 700V{y}h{w}V700Z", col) + "".join(R(x + 16 + i * 34, y + 30 + j * 52, 14, 26, "#ffd58a", opacity=.8) for i in range(int((w - 24) // 34)) for j in range(int((660 - y) // 52)) if rng.random() < .3)
              for x, y, w, col in [(-10, 250, 170, "#1b2440"), (150, 360, 130, "#232d4c"), (272, 470, 110, "#2c3557"), (376, 570, 90, "#3a3f60"), (740, 580, 90, "#3a3f60"), (822, 480, 120, "#2c3557"), (934, 350, 130, "#232d4c"), (1056, 220, 160, "#1b2440")]), R(0, 690, W, 210, "#2b2a3c"), suelo_mojado(700, "#2b2a3c"),
    "".join(R(600 - w / 2 + rng.randrange(-20, 20), y, w, 6, "#ffd58a", 3, opacity=.7) for y, w in [(720, 260), (744, 200), (770, 230), (800, 150), (830, 180), (862, 110)]),
    G(silueta_vera(0, 0, 1.35, False), x=430, y=800), G(P("M-16 -8L-20 96H-2L0 10L4 96H22L16 -8Z", "#0b0e18"), P("M-38 -146Q0 -168 38 -146L30 -60L66 30Q0 50 -66 30L-30 -60Z", "#1c5a4c"), P("M38 -146L30 -60L66 30Q40 40 14 42L10 -158Z", "#2f8a6e"),
      P("M-30 -200C-48 -150 -44 -120 -36 -96H36C44 -120 48 -150 30 -200Z", "#8d2f1c"), P("M-32 -190C-34 -240 34 -240 32 -190Z", "#8d2f1c"), P("M32 -190C34 -230 14 -234 6 -228C24 -200 30 -150 34 -96H36C44 -120 48 -150 32 -190Z", "#d2602c"), x=760, y=800, s=1.32), vin,
    defs=d + VIN + rad("sol", (0, "#fff0c2", .95), (1, "#ff9d4d", 0)))
A["escaparate"] = c.dibujo("escaparate", W, H, R(0, 0, W, H, "#1c1410"), R(40, 40, 1120, 760, "#ffcf82"), R(40, 40, 1120, 760, "url(#esc)"), R(0, 780, W, 120, MADERA), R(0, 780, W, 16, MADERA_L),
    G(pared_relojes(60, 1140, 60, 560, (10, 10), 16)), G(reloj_mesa(0, 0, 1.15, 0, (10, 10), False), x=600, y=610), P("M40 40H420L40 640Z", "#fff", opacity=.16), P("M560 40H680L40 1040V860Z", "#fff", opacity=.10), vin,
    defs=VIN + lin("esc", (0, "#fff0c2", .5), (1, "#b9682a", .55)))

# ---------- guion ----------
noche = {"ambilight": "#1f3f5a", "particles": "rain"}
dentro = {"ambilight": "#6b4a24"}
c.pagina("portada", "Las diez y diez", "Ten Past Ten", vineta("cubierta", [img("cub", A["portada"])], [
    c.globo("tit", "Las diez y diez", "Ten past ten", 0, 1, 54, 22, "sfx", fuente="limelight", tinta=AMBAR, borde="#1a1206", tam=(14, 78)),
    narrador("sub", "Un crimen. Tres sospechosos. Una hora que no cuadra. El caso lo resuelves tú.", "One crime. Three suspects. One hour that doesn't add up. You solve the case.", 3, 82, 65, 15)], camera=camara(25, 60, 1.6, 7000), transition="fade"), ambiente=noche)
c.pagina("llegada", "Barrio del Reloj", "Clock Quarter", vineta("calle", [img("cal", A["calle"])], [narrador("n1", "Viernes, 5:15. A la inspectora Vera Luna la han sacado de la cama.", "Friday, 5:15 a.m. Inspector Vera Luna has been dragged out of bed.", 2, 2, 49, 20)], camera=camara(38, 45, 1.7, 7000), transition="fade"), ambiente=noche)
c.pagina("puerta_tienda", "Tres llaves", "Three keys", vineta("puerta", [img("pue", A["puerta"])], [
        voz("o1", "Aurelio Vidal, relojero. Un golpe en la cabeza. La puerta estaba cerrada con llave.", "Aurelio Vidal, watchmaker. A blow to the head. The door was locked.", 46, 2, 52, 21, (62, 42), "Olmo"),
        voz("v1", "¿Quién más tiene llave?", "Who else has a key?", 5, 3, 40, 15, (37, 32), "Vera", paso=1),
        voz("o2", "La sobrina, el aprendiz… y una clienta muy, muy rica.", "The niece, the apprentice… and a very, very rich client.", 46, 77, 51, 21, (65, 45), "Olmo", paso=2)], sfx=suena("campanilla", .5), transition="slide"), ambiente=noche)

def VOLVER(n):
    return [c.opcion(f"volver_{n}", "Volver a la tienda", "Back to the shop", "tienda")]


def puntos(datos):
    # La zona sigue abierta para consultar cada pista. La etiqueta también
    # distingue lo ya visto cuando el lector no muestra el color del halo.
    zonas = []
    for destino, variable, es, en, rect in datos:
        zonas.extend([
            c.zona("z_" + destino, es, en, *rect, ir=destino, si=eq(variable, False)),
            c.zona("revisar_" + destino, "✓ " + es, "✓ " + en,
                   *rect, ir=destino, si=eq(variable), visual="outline", color="#79d9c6")])
    return zonas


def agenda(prefijo, rect, pendientes, hecho):
    # Una sola nota visible, incluso cuando las pistas se recogen en otro orden.
    resueltos, notas = [], []
    for variable, es, en in pendientes:
        notas.append(narrador(prefijo + "_" + variable, es, en, *rect, si=todas(*resueltos, eq(variable, False))))
        resueltos.append(eq(variable))
    notas.append(narrador(prefijo + "_fin", *hecho, *rect, si=todas(*resueltos), fondo="#0f3b3a"))
    return notas


pistas = todas(eq("agujas"), eq("bolsillo"), eq("caja"))
testigos = todas(eq("clara"), eq("elsa"), eq("bruno"))
c.pagina("tienda", "La relojería", "The clock shop", vineta("tienda_v", [img("tie", A["tienda"])],
    agenda("n2", (3, 3, 54, 18), [
        ("agujas", "Cuatro pistas. ¿Por qué está ese reloj en el suelo?", "Four clues. Why is that clock on the floor?"),
        ("bolsillo", "Si el reloj miente, ¿qué llevaba Aurelio en el bolsillo?", "If the clock is lying, what was in Aurelio’s pocket?"),
        ("foto", "El retrato sobre la caja… ¿Qué esconde el marco?", "The portrait above the safe… What’s behind the frame?"),
        ("caja", "Una hora bajo llave… Prueba la caja de la pared.", "An hour under lock and key… Try the wall safe.")],
        ("Cuatro pistas anotadas. Toca contrastar las coartadas.", "Four clues in my notebook. Time to check the alibis.")),
    zonas=puntos([
        ("reloj", "agujas", "Reloj caído", "Fallen clock", (64, 72, 21, 21)),
        ("cuerpo", "bolsillo", "La víctima", "The victim", (2, 69, 57, 22)),
        ("foto", "foto", "Retrato", "Portrait", (63, 6, 17, 27)),
        ("caja", "caja", "Caja fuerte", "Safe", (64, 36, 16, 19))]),
    pregunta=c.t("rumbo", "¿Y ahora?", "Where next?"),
    opciones=[c.opcion("a_sospechosos", "Interrogar a los sospechosos", "Question the suspects", "sospechosos")], transition="fade"), ambiente=dentro)
c.pagina("reloj", "El reloj caído", "The fallen clock", vineta("reloj_v", [
    img("rel", A["reloj"], si=eq("agujas")),
    {"id": "uv", "type": "interactive_popup", "mechanic": "flashlight", "src": A["reloj_oscuro"], "revealSrc": A["reloj_uv"], "radius": 26, "condition": eq("agujas", False)}],
    [narrador("n3", "Marca las 10:10. Pasa la luz negra y toca las agujas.", "It reads 10:10. Sweep the UV light over the dial and tap the hands.", 3, 2, 63, 16, si=eq("agujas", False)),
     narrador("n4", "Aceite en las agujas, bajo el cristal roto. Alguien cambió la hora.", "Oil on the hands under the broken glass. Someone changed the time.", 3, 3, 72, 16, si=eq("agujas"), fondo="#0f3b3a")],
    zonas=[c.zona("z_agujas", "Agujas", "Hands", 34, 24, 38, 38, [fijar("agujas")], si=eq("agujas", False), visual="none", sfx="assets/audio/pista.mp3")],
    opciones=VOLVER("reloj")), ambiente={"ambilight": "#4a2ab0"})
c.pagina("cuerpo", "La víctima", "The victim", vineta("cuerpo_v", [img("cue", A["cuerpo"]),
    {"id": "bolsillo_tapa", "type": "interactive_popup", "mechanic": "flap", "src": A["tapa"], "openSrc": A["tapa_abierta"], "rect": {"x": 62, "y": 26, "w": 36, "h": 64}, "sfx": "assets/audio/clic.mp3", "onCompleteActions": [fijar("bolsillo")]}],
    [narrador("n5", "Bajo el cuerpo, un reloj que nadie pudo tocar. Abre la tapa.", "A watch under the body. No one could have reached it. Lift the lid.", 3, 4, 58, 18, si=eq("bolsillo", False)),
     narrador("n6", "El golpe atascó el mecanismo a las 8:40. Hora de la muerte.", "The impact jammed the gears at 8:40. Time of death.", 3, 4, 58, 18, si=eq("bolsillo"), fondo="#0f3b3a")],
    opciones=VOLVER("cuerpo")), ambiente=dentro)
c.pagina("foto", "El retrato", "The portrait", vineta("foto_v", [img("par", A["pared"]),
    {"id": "foto_solapa", "type": "interactive_popup", "mechanic": "flap", "src": A["foto"], "openSrc": A["foto_dorso"], "rect": {"x": 31, "y": 8, "w": 38, "h": 70}, "sfx": "assets/audio/papel.mp3", "onCompleteActions": [fijar("foto")]}],
    [narrador("n7", "Aurelio con su sobrina recién nacida. ¿Habrá algo detrás?", "Aurelio with his newborn niece. Is there something on the back?", 18, 82, 64, 14, si=eq("foto", False)),
     c.globo("n8", "«Clara nació a las 4:35. Es la hora que guardo bajo llave.»", "“Clara was born at 4:35. I keep that hour under lock and key.”", 18, 81, 64, 16, "caption", fondo="#efe2bd", tinta="#3a2417", borde=ORO, si=eq("foto"), tam=(11, 27))],
    opciones=VOLVER("foto")), ambiente=dentro)
c.pagina("caja", "La caja fuerte", "The safe", vineta("caja_v", [img("caj", A["caja_fondo"], si=eq("caja", False)), img("caj2", A["caja_abierta"], si=eq("caja")),
    {"id": "dial", "type": "widget", "entry": "assets/widgets/dial/index.html", "poster": A["caja_poster"], "rect": {"x": 10, "y": 12, "w": 80, "h": 76}, "allowedStateKeys": ["caja", "foto"], "params": {}, "condition": eq("caja", False)}],
    [c.globo("n9", "«Alguien vende mis relojes y deja réplicas en su lugar. He marcado una en rojo. Esta noche hablaré con el falsificador.» A. V.",
        "“Someone sells my clocks and leaves replicas in their place. I marked one in red. Tonight I’ll confront the forger.” A. V.",
        14, 21, 44, 49, "caption", fondo="#fff8e4", tinta="#3a2417", borde="#c9b688", giro=-4, si=eq("caja"), tam=(11, 28)),
     narrador("n10", "Ahí está la marca. Examina la réplica.", "There’s the mark. Inspect the replica.", 45, 76, 52, 19, si=todas(eq("caja"), eq("copia", False))),
     narrador("n10b", "Grabado a mano. Solo alguien del oficio podría copiarlo así.", "Engraved by hand. Only a trained watchmaker could copy it this well.", 36, 76, 61, 20, si=todas(eq("caja"), eq("copia")), fondo="#0f3b3a")],
    zonas=[c.zona("z_copia", "Punto rojo", "Red dot", 62, 33, 25, 39,
                  [fijar("copia")], si=todas(eq("caja"), eq("copia", False)), sfx="assets/audio/pista.mp3")],
    opciones=VOLVER("caja")), ambiente={"ambilight": "#33475a"})

c.pagina("sospechosos", "Los sospechosos", "The suspects", vineta("sosp_v", [img("sos", A["sospechosos"])],
    agenda("n11", (5, 1, 90, 15), [
        ("clara", "¿Dónde estaba Clara, la heredera? Toca su retrato.", "Where was Clara, the heir? Tap her portrait."),
        ("elsa", "Elsa tenía llave. ¿Por qué llamó a la puerta?", "Elsa had a key. Why did she ring the bell?"),
        ("bruno", "Bruno trabaja aquí. ¿A qué hora se fue?", "Bruno works here. When did he leave?"),
        ("agujas", "Tres versiones. Me falta examinar el reloj caído.", "Three stories. I still need to examine the fallen clock."),
        ("bolsillo", "Me falta la hora de la muerte. Revisaré el cuerpo.", "I need the time of death. I’ll check the body again."),
        ("caja", "Falta el móvil. ¿Qué guardaba Aurelio en la caja?", "I need a motive. What was in Aurelio’s safe?"),
        ("deduccion", "Tres coartadas. Dos horas. Reconstruye el crimen antes de acusar.", "Three alibis. Two times. Reconstruct the crime before accusing anyone.")],
        ("Todo encaja. Ya puedo señalar al culpable.", "It all fits. I can name the killer now.")),
    zonas=puntos([
        ("clara", "clara", "Clara", "Clara", (4, 20, 28, 72)),
        ("elsa", "elsa", "Elsa", "Elsa", (36, 20, 28, 72)),
        ("bruno", "bruno", "Bruno", "Bruno", (68, 20, 28, 72))]),
    pregunta=c.t("p_sospechosos", "El cuaderno de Vera", "Vera’s notebook"),
    opciones=[c.opcion("o_tienda", "Volver a la tienda", "Back to the shop", "tienda"),
              c.opcion("o_pruebas", "Reconstruir el crimen", "Reconstruct the crime", "pruebas", si=todas(pistas, testigos)),
              c.opcion("o_acusar", "Acusar a alguien", "Accuse someone", "acusar", si=testigos)], transition="fade"), ambiente=dentro)
OTRO = lambda n: [c.opcion(f"otro_{n}", "Volver con los sospechosos", "Back to the suspects", "sospechosos")]


def interroga(n, titulo, titulo_en, dibujo, prueba, globos, nota):
    # La acción va en la primera página: la vista de página solo garantiza la entrada por ella.
    c.pagina(n + "_p", titulo, titulo_en, vineta(n, [img(f"{n}_i", A[dibujo])], globos, onEnterActions=[fijar(n)], transition="slide"), ambiente=dentro)
    c.pagina(n + "_q", titulo + " · coartada", titulo_en + " · alibi",
             vineta(f"{n}_prueba", [img(f"{n}_i2", A[prueba])], [nota], opciones=OTRO(n), camera=camara(50, 60, 1.35, 4500), transition="zoom"), ambiente=dentro)


interroga("clara", "Clara Vidal", "Clara Vidal", "clara1", "entrada", [
    voz("c1", "Anoche estuve en el teatro. Mi tío me regaló la entrada.", "I was at the theatre last night. My uncle gave me the ticket.", 2, 6, 45, 21, (62, 38), "Clara"),
    voz("c2", "Heredo la tienda, sí. ¡Pero no sé ni darle cuerda a un reloj!", "Yes, I inherit the shop. But I can't even wind a clock!", 2, 60, 46, 21, (61, 43), "Clara", paso=1)],
    narrador("c3", "Entrada sellada a las 8:25. El acomodador se sentó a su lado hasta el descanso de las diez.", "Ticket stamped at 8:25. The usher sat beside her until the ten o’clock interval.", 5, 3, 90, 15))
interroga("elsa", "Elsa Montcada", "Elsa Montcada", "elsa1", "cuenta", [
    voz("e1", "Cada jueves llamo a las 10:10. Tengo llave, pero él prefiere abrirme.", "I ring at 10:10 every Thursday. I have a key, but he likes to let me in.", 53, 6, 45, 21, (54, 40), "Elsa"),
    voz("e2", "Anoche nadie respondió. ¿Y el reloj marca justo esa hora?", "Last night no one answered. And the clock shows that exact time?", 52, 60, 46, 21, (53, 45), "Elsa", paso=1)],
    narrador("e3", "Cuenta del casino. Entró a las 8:30 y pagó a las 9:50. A las 8:40 repartía cartas.", "Casino bill. In at 8:30, paid at 9:50. At 8:40 she was dealing cards.", 5, 3, 90, 15))
interroga("bruno", "Bruno Sanz", "Bruno Sanz", "bruno1", "manos", [
    voz("b1", "Di cuerda a todo y me fui a las nueve. El maestro me dijo «buenas noches».", "I wound everything and left at nine. The master told me “good night”.", 2, 5, 46, 23, (59, 47), "Bruno"),
    voz("b2", "De nueve y cuarto a doce estuve en la taberna. Pregunte, pregunte.", "From nine fifteen to midnight I was at the tavern. Go on, ask.", 2, 60, 46, 22, (59, 52), "Bruno", paso=1)],
    narrador("b3", "La taberna confirma las 9:15. Bruno monta y graba relojes. Ni el jabón le quita el aceite.", "The tavern confirms 9:15. Bruno makes and engraves watches. Even soap won’t shift that oil.", 5, 3, 90, 15))

c.pagina("pruebas", "Las pruebas", "The evidence", vineta("pruebas_v", [img("cor", A["corcho"]),
    {"id": "tablero", "type": "widget", "entry": "assets/widgets/tablero/index.html", "poster": A["corcho_poster"], "rect": {"x": 6, "y": 7, "w": 88, "h": 86}, "allowedStateKeys": ["deduccion"], "params": {}}],
    pregunta=c.t("p_pruebas", "El veredicto", "The verdict"),
    opciones=OTRO("pruebas") + [c.opcion("dictamen", "Acusar con pruebas", "Accuse with evidence", "acusar", si=todas(eq("deduccion"), testigos))]), ambiente=dentro)
c.pagina("acusar", "La acusación", "The accusation", vineta("acusar_v", [img("acu", A["acusar"])],
    [narrador("a1", "Mira bien esas tres caras. ¿Quién mató a Aurelio Vidal?", "Look at those three faces. Who killed Aurelio Vidal?", 7, 1, 86, 15)],
    pregunta=c.t("pregunta_final", "¿A quién acusas?", "Who do you accuse?"),
    opciones=[c.opcion("ac_clara", "A Clara, la sobrina", "Clara, the niece", "mal_clara", [fijar("acusado", "clara")]),
              c.opcion("ac_elsa", "A Elsa, la clienta", "Elsa, the client", "mal_elsa", [fijar("acusado", "elsa")]),
              c.opcion("ac_bruno", "A Bruno, el aprendiz", "Bruno, the apprentice", "careo", [fijar("acusado", "bruno")])], camera=camara(50, 30, 1.5, 6000), transition="fade"), ambiente={"ambilight": "#3a3320"})
OTRA = lambda n: [c.opcion(f"otra_{n}", "Reabrir el caso", "Reopen the case", "sospechosos", [fijar("acusado", "nadie")])]
c.pagina("mal_clara", "Caso mal cerrado", "Wrongly closed", vineta("mal_clara_v", [img("mcl", A["mal_clara"])],
    [narrador("m1", "El acomodador reconoció a Clara. A las 8:40 seguían juntos en el teatro. Para entonces, el asesino ya había huido.", "The usher identified Clara. They were together at 8:40. By the time he came forward, the killer had fled.", 5, 80, 90, 17)], opciones=OTRA("clara"), si=eq("acusado", "clara"), camera=camara(70, 35, 1.5, 5000), transition="fade"), ambiente=noche)
c.pagina("mal_elsa", "Justo lo que quería", "Just what they wanted", vineta("mal_elsa_v", [img("mel", A["mal_elsa"])],
    [narrador("m2", "A las diez y diez llamaba ella. Alguien lo sabía y puso esa hora en el reloj. Has caído en su trampa.", "She rang at ten past ten. Someone knew, and set the clock to that hour. You walked into the trap.", 5, 80, 90, 17)], opciones=OTRA("elsa"), si=eq("acusado", "elsa"), camera=camara(50, 35, 1.5, 5000), transition="fade"), ambiente=dentro)
esB = eq("acusado", "bruno")
c.pagina("careo", "Cara a cara", "Face to face", vineta("careo_v", [img("car", A["careo"])], [
    voz("k1", "¿Te fuiste a las nueve, Bruno? ¿Y él seguía vivo?", "You left at nine, Bruno? And he was still alive?", 10, 3, 46, 18, (46, 39), "Vera"),
    voz("k2", "Vivo y dando órdenes. Como siempre.", "Alive and giving orders. As always.", 56, 80, 41, 15, (66, 51), "Bruno", paso=1)], si=esB, camera=camara(50, 42, 1.4, 4000), transition="slide"), ambiente=dentro)
c.pagina("sin_pruebas", "Sin pruebas", "No proof", vineta("sin_v", [img("sin", A["sonrie"])], [
    voz("s1", "¿Y las pruebas, inspectora?", "And your proof, inspector?", 3, 6, 38, 17, (62, 26), "Bruno"),
    narrador("s2", "Tienes un nombre, pero no una historia. Reúne las pistas y reconstruye el crimen.", "You have a name, but not a story. Gather the clues and reconstruct the crime.", 5, 81, 90, 15, paso=1)],
    opciones=OTRA("sin"), si=todas(esB, eq("deduccion", False)), transition="fade"), ambiente=dentro)
siB = todas(esB, eq("deduccion"))
c.pagina("recuerdo", "Las ocho y cuarenta", "Eight forty", vineta("recuerdo_v", [img("rec", A["recuerdo"])], [
    voz("k3", "Su reloj de bolsillo se paró a las 8:40. Tú seguías en la tienda. Lo has dicho tú.", "His pocket watch stopped at 8:40. You were still in the shop. You said so yourself.", 3, 2, 94, 15, None, "Vera", "caption", fondo="#141b2e", tinta=CREMA, borde=GRANA),
    voz("k4", "Él descubrió tus copias. Lo golpeaste. Y luego moviste las agujas para culpar a Elsa.", "He found out about your copies. You struck him. Then you moved the hands to frame Elsa.", 3, 82, 94, 14, None, "Vera", "caption", fondo="#141b2e", tinta=CREMA, borde=GRANA, paso=1)], si=siB, sfx=suena("trueno", .9), camera=camara(70, 30, 1.6, 5000), transition="flash"), ambiente={"ambilight": "#5a1420"})
c.pagina("confiesa", "La confesión", "The confession", vineta("confiesa_v", [img("con", A["confiesa"])], [
    voz("k5", "¡Mis copias eran MEJORES que las suyas!", "My copies were BETTER than his!", 3, 3, 45, 30, (62, 36), "Bruno", "shout", efecto="slam", fondo="#ffe08a", tam=(12, 30)),
    voz("k6", "Una copia te delató, Bruno. Para culpar a Elsa elegiste su hora…", "A copy gave you away, Bruno. To frame Elsa, you chose her hour…", 38, 78, 60, 20, None, "Vera", "caption", fondo="#141b2e", tinta=CREMA, borde=ORO, paso=1)], si=siB, sfx=suena("mesa", 1), atmosphere={"haptics": "heavy_impact"}, transition="shake"), ambiente={"ambilight": "#8a1d25"})
c.pagina("escaparate", "Costumbre de oficio", "Force of habit", vineta("escaparate_v", [img("esp", A["escaparate"])], [
    voz("k7", "…y copiaste hasta el último detalle del escaparate. Las diez y diez.", "…and copied the window display down to the last detail. Ten past ten.", 13, 81, 74, 16, None, "Vera", "caption", fondo="#141b2e", tinta=CREMA, borde=ORO)], si=siB, camera=camara(50, 40, 2, 6000), transition="iris"), ambiente={"ambilight": "#b9682a"})
c.pagina("amanecer", "Caso cerrado", "Case closed", vineta("amanecer_v", [img("ama", A["amanecer"])], [
    voz("f1", "¿Y ahora qué hago yo con tantos relojes?", "What do I do now with all these clocks?", 54, 2, 44, 20, (58, 28), "Clara"),
    voz("f2", "Darles cuerda. Yo le enseño.", "Wind them. I'll teach you.", 3, 2, 36, 16, (40, 24), "Vera", paso=1),
    narrador("f3", "Caso cerrado. A las 10:10, Vera desayunó por fin.", "Case closed. At 10:10, Vera finally had breakfast.", 17, 81, 66, 16, paso=2)], si=siB, sfx=suena("campanadas", .6), camera=camara(50, 28, 1.6, 7000), transition="fade"), ambiente={"ambilight": "#c9783f"})

# Textos de los minijuegos
for k, es, en in [
    ("dial", "Gira las agujas o usa ±.", "Drag the hands or use ±."), ("hora", "Hora", "Hour"), ("minuto", "Minutos", "Minutes"), ("abrir", "Abrir", "Open"),
    ("no", "No cede. Mira detrás del retrato.", "Locked. Look behind the portrait."),
    ("pista", "Prueba la hora en que nació Clara.", "Try the time Clara was born."),
    ("memoria", "En el retrato pone 4:35.", "The portrait says 4:35."),
    ("cerradura", "Cerradura de reloj", "Clock lock"),
    ("menos_h", "Restar una hora", "Subtract one hour"), ("mas_h", "Sumar una hora", "Add one hour"),
    ("menos_m", "Restar cinco minutos", "Subtract five minutes"), ("mas_m", "Sumar cinco minutos", "Add five minutes"), ("si", "Clac. Abierta.", "Click. Open."),
    ("p1", "¿A qué hora murió Aurelio?", "When did Aurelio die?"), ("p1a", "A las 8:40", "At 8:40"), ("p1b", "A las 9:00", "At 9:00"), ("p1c", "A las 10:10", "At 10:10"),
    ("p2", "¿Por qué marca el reloj roto las 10:10?", "Why does the broken clock say 10:10?"), ("p2a", "Se paró al caer", "It stopped when it fell"), ("p2b", "Para culpar a otra persona", "To frame someone else"), ("p2c", "Iba atrasado", "It was running slow"),
    ("p3", "¿Qué quería ocultar el asesino?", "What was the killer hiding?"), ("p3a", "Una herencia", "An inheritance"), ("p3b", "Un romance", "A romance"), ("p3c", "Relojes falsificados", "Forged clocks"),
    ("pista1", "¿Qué reloj quedó bajo el cuerpo?", "Which watch was under the body?"),
    ("pista2", "¿Quién llamó a esa hora?", "Who rang the bell then?"),
    ("pista3", "Recuerda la marca roja.", "Remember the red dot."),
    ("hecho", "Todo encaja. Acusa con pruebas.", "It fits. Accuse with evidence."),
    ("resumen1", "8:40 · El golpe para el reloj de bolsillo.", "8:40 · The impact stops the pocket watch."),
    ("resumen2", "10:10 · Alguien imita la hora de visita de Elsa.", "10:10 · Someone fakes the time of Elsa’s visit."),
    ("resumen3", "Móvil · Esconder la venta de los originales.", "Motive · Hide the sale of the originals."),
    ("pregunta", "Pregunta", "Question"), ("reintenta", "Revisa la pista.", "Check the clue."),
    ("titulo", "Reconstrucción", "Reconstruction")]:
    c.t("widget." + k, es, en)

c.m["audioTracks"] = [
    {"id": "lluvia", "src": "assets/audio/lluvia.mp3", "kind": "ambient", "loop": True, "volume": .5, "fadeInMs": 900, "fadeOutMs": 1400, "range": {"from": "portada", "to": "puerta_tienda"}},
    {"id": "tictac", "src": "assets/audio/tictac.mp3", "kind": "ambient", "loop": True, "volume": .4, "fadeInMs": 900, "fadeOutMs": 900, "range": {"from": "tienda", "to": "caja"}},
    {"id": "tema", "src": "assets/audio/tema.mp3", "kind": "music", "loop": True, "volume": .38, "fadeInMs": 1200, "fadeOutMs": 1200, "range": {"from": "sospechosos", "to": "amanecer"}}]
if __name__ == "__main__":
    c.guardar()
