"""Capitana Cometa contra el Lunes: tebeo de superhéroes con trama de imprenta de los 60.

python3 examples/capitana-cometa/fuentes/generar.py
"""
import sys
from pathlib import Path
from random import Random

AQUI = Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI.parents[2] / "scripts/taller"))
from arte import C, E, G, L, P, R, Comic, camara, estallido, img, poli, suena, trama, velocidad, vineta  # noqa: E402

T, AM, RO, AZ, CR = "#17131f", "#ffd21f", "#e8322f", "#1f6fd1", "#fff6df"
rng = Random(5)
c = Comic(AQUI.parent, "org.cbx.demo.capitana-cometa", "Capitana Cometa contra el Lunes", "Captain Comet vs. Monday",
          "Las siete de la mañana. El Doctor Lunes despierta a Ciudad Siesta y a Capitana Cometa se le enfría el café. Una aventura con sabor a tebeo de los sesenta.",
          ["superhéroes", "humor", "retro"], "stage", "2:3", "ltr", "assets/images/portada.svg", ("ComicNeue-Bold", "Bangers"))
DEFS = (trama("pr", RO, 13, 3.6) + trama("pa", AZ, 13, 3.8) + trama("py", "#f39a12", 13, 3.6) + trama("pn", T, 13, 3) + trama("pc", "#7ec4f2", 13, 4.2) + trama("pp", "#a4582f", 9, 2.6))


def O(d, fill, w=9, **k):
    return P(d, fill, T, w, **k)


def cometa(modo="feroz", cuerpo=True, antifaz=True):
    """Capitana Cometa: rizos, antifaz y cometa en el pecho."""
    o = []
    if cuerpo:
        o += [O("M-170 170C-300 260 -330 420 -350 640H350C330 420 300 260 170 170Z", RO), P("M170 170C300 260 330 420 350 640H230C250 440 220 280 120 190Z", "url(#pn)"),
              O("M-46 90V190H46V90Z", "#a5653f"), O("M-170 640C-190 400 -200 250 -150 200C-110 176 -70 172 -46 166Q0 210 46 166C70 172 110 176 150 200C200 250 190 400 170 640Z", AM), P("M60 172C200 200 200 300 170 640H70C130 480 120 300 60 172Z", "url(#py)"),
              G(estallido(0, 0, 62, 62, 5, CR, None, .45, stroke=T, w=7), P("M-40 20Q-130 60 -150 130Q-90 90 -20 56Z", RO, T, 6), x=20, y=320)]
    o += [O("M0 -190C60 -230 130 -200 140 -150C200 -140 210 -70 170 -40C190 20 150 70 104 60H-104C-150 70 -190 20 -170 -40C-210 -70 -200 -140 -140 -150C-130 -200 -60 -230 0 -190Z", "#3a1f2b"),
          L("M-120 -130q30 -40 70 -20M40 -170q40 -10 60 26M130 -90q30 10 20 50M-150 -60q-20 30 6 60", "#7a4a63", 8),
          O("M-88 -50C-92 50 -50 112 0 124C50 112 92 50 88 -50C80 -120 -80 -120 -88 -50Z", "#b9734a"), P("M34 -98C96 -70 96 40 0 124C52 50 60 -30 34 -98Z", "url(#pp)")]
    if antifaz:
        o += [O("M-98 -30Q-50 -56 0 -28Q50 -56 98 -30Q100 30 54 34Q20 34 0 8Q-20 34 -54 34Q-100 30 -98 -30Z", RO, 7)]
    if modo == "dormida":
        o += [L("M-62 4q22 16 44 0M18 4q22 16 44 0", T, 8), E(0, 82, 12, 9, T)]
    else:
        for q in (-1, 1):
            o += [E(q * 42, 0, 24, 17, "#fff", stroke=T, stroke_width=6), C(q * 42 + 5, 0, 9, T)]
        ce = {"feroz": "M-76 -40L-18 -20M76 -40L18 -20", "feliz": "M-70 -36q26 -20 50 -4M70 -36q-26 -20 -50 -4", "piensa": "M-70 -30L-20 -34M70 -56L20 -40"}[modo]
        o += [L(ce, T, 11), {"feroz": P("M-36 66Q0 54 36 62Q30 104 0 104Q-30 104 -36 66Z", "#fff", T, 7) + L("M-34 82H33", T, 4), "feliz": P("M-40 62Q0 78 40 62Q30 106 0 106Q-30 106 -40 62Z", "#fff", T, 7), "piensa": L("M-22 84Q4 70 26 80", T, 8)}[modo]]
    o += [L("M4 24l10 22h-14", T, 6)]
    return "".join(o)


def lunes(modo="malo", cuerpo=True):
    """Doctor Lunes: cabeza de despertador y traje gris."""
    o = []
    if cuerpo:
        o += [O("M-280 660C-280 380 -250 270 -90 220H90C250 270 280 380 280 660Z", "#8d93a8"), P("M90 220C250 270 280 380 280 660H150C190 480 170 330 90 220Z", "url(#pn)"), O("M-90 220L0 330L90 220L50 200H-50Z", CR), O("M-26 250H26L44 520L0 570L-44 520Z", RO), P("M-30 330H32M-36 400H38M-40 470H42", "none", T, 6)]
    o += [L("M-90 130l-50 80M90 130l50 80", T, 26), O("M-150 -110A80 80 0 0 1 -50 -190ZM150 -110A80 80 0 0 0 50 -190Z", AM), L("M0 -190V-226M-26 -230H26", T, 18), C(0, 0, 172, "#c8332f", stroke=T, stroke_width=11), C(0, 0, 138, CR, stroke=T, stroke_width=8)]
    for i in range(12):
        o.append(R(-5, -130, 10, 22, T, transform=f"rotate({i*30})"))
    if modo == "malo":
        o += [P("M-76 -44L-14 -14Q-30 24 -62 8Q-80 -10 -76 -44ZM76 -44L14 -14Q30 24 62 8Q80 -10 76 -44Z", "#fff", T, 7), C(-42, -6, 8, T), C(42, -6, 8, T), O("M-80 46Q0 74 80 46Q60 112 0 112Q-60 112 -80 46Z", T, 6), P("M-68 54Q0 78 68 54L58 76Q0 92 -58 76Z", "#fff")]
    elif modo == "llora":
        o += [C(-42, -10, 26, "#fff", stroke=T, stroke_width=7), C(42, -10, 26, "#fff", stroke=T, stroke_width=7), C(-40, -4, 12, T), C(44, -4, 12, T), L("M-72 -52L-22 -40M72 -52L22 -40", T, 10), L("M-34 78Q0 48 34 78", T, 9), O("M-62 20q-26 40 0 50q26 -10 0 -50ZM64 24q-26 40 0 50q26 -10 0 -50Z", "#7ec4f2", 6)]
    else:
        o += [L("M-66 -6q24 -28 48 0M18 -6q24 -28 48 0", T, 10), O("M-56 36Q0 56 56 36Q42 96 0 96Q-42 96 -56 36Z", RO, 7), C(-88, 30, 18, "url(#pr)"), C(88, 30, 18, "url(#pr)")]
    return "".join(o)


def ciudad(y, h, col, n=9, w=1000, tr="url(#pn)"):
    o = []
    for i in range(n):
        x, a = i * w / n, h * rng.uniform(.5, 1)
        o += [R(x, y - a, w / n + 4, a + 20, col, stroke=T, stroke_width=8), R(x + w / n * .62, y - a, w / n * .38, a, tr)]
        o += [R(x + 16 + k * 30, y - a + 24 + j * 44, 14, 22, AM if rng.random() < .5 else CR) for j in range(int(a // 48)) for k in range(2)]
    return "".join(o)


def papeles(n, w, h, y0=0):
    return "".join(G(R(-26, -34, 52, 68, CR, stroke=T, stroke_width=5), L("M-14 -16h28M-14 -2h28M-14 12h18", T, 4), x=rng.randrange(20, w), y=y0 + rng.randrange(0, h), rot=rng.randrange(-60, 60), s=rng.uniform(.7, 1.3)) for _ in range(n))


taza = lambda x, y, s=1: G(L("M-20 -80q-20 -26 0 -50t0 -44M24 -80q-20 -26 0 -50t0 -44", CR, 9), O("M-66 -60H66L54 60H-54Z", CR), O("M62 -34q54 0 40 44q-10 26 -46 22", "none", 11), G(estallido(0, 0, 30, 30, 5, RO, None, .45)), x=x, y=y, s=s)


def lam(n, w, h, *x):
    return c.dibujo(n, w, h, R(0, 0, w, h, CR), *x, defs=DEFS)


def volando(x, y, s, rot=0):
    """Vuelo en diagonal con el puño delante."""
    return G(P("M-120 60C-300 120 -480 300 -620 560C-460 500 -420 560 -300 470C-240 520 -120 420 -20 260Z", RO, T, 10), P("M-120 90C-300 200 -430 340 -560 500C-430 440 -330 400 -200 250Z", "url(#pn)"), O("M-90 170C-160 300 -300 420 -420 640L-340 670C-200 520 -40 400 60 250Z", AM), O("M-420 640L-340 670L-380 760L-470 720Z", RO),
             G(cometa(), x=0, y=0, s=.82, rot=12), O("M90 210C200 150 280 20 320 -90L390 -60C360 90 280 240 150 320Z", AM), O("M300 -80C280 -150 320 -190 370 -190C430 -190 450 -140 430 -90L392 -50Z", RO), L("M330 -186l-6 50M364 -190v50M398 -184l2 46", T, 6), x=x, y=y, s=s, rot=rot)


A = {}
A["portada"] = lam("portada", 1000, 1500, R(0, 0, 1000, 1500, AM), velocidad(560, 720, 200, 1400, 36, "#ff9d1e", rng, .06), G(lunes(), x=690, y=560, s=1.05), papeles(16, 1000, 700, 260), ciudad(1500, 330, "#3b5fb0"), estallido(400, 960, 430, 400, 15, CR, rng, .72, stroke=T, w=11), volando(420, 960, .92))
A["cielo"] = lam("cielo", 1000, 620, R(0, 0, 1000, 620, "#9fd4f6"), R(0, 0, 1000, 620, "url(#pc)"), estallido(500, 260, 420, 330, 18, AM, rng, .75, stroke=T, w=9), ciudad(620, 230, "#5d6fb8", 11), G(lunes("malo", False), x=500, y=250, s=1.12), papeles(14, 1000, 520))
A["zombis"] = lam("zombis", 700, 640, R(0, 0, 700, 640, "#c9b7e8"), R(0, 0, 700, 640, "url(#pa)", opacity=.35), *[G(O("M-90 330C-96 180 -60 130 0 130S96 180 90 330Z", f), O("M-60 0C-66 80 -30 116 0 116S66 80 60 0C56 -80 -56 -80 -60 0Z", "#b9cf9a"), O("M-66 -10C-70 -90 70 -90 66 -10Q0 -60 -66 -10Z", p), C(-24, 14, 17, CR, stroke=T, stroke_width=6), C(24, 14, 17, CR, stroke=T, stroke_width=6), L("M-40 10H-8M8 10H40", T, 7), C(-24, 20, 4, T), C(24, 20, 4, T), L("M-20 66q10 -12 20 0t20 0", T, 7), L("M-30 40q8 8 16 0M14 40q8 8 16 0", T, 4), x=x, y=y, s=s) for x, y, s, f, p in [(130, 260, 1.15, AZ, "#5a3a2a"), (565, 250, 1.15, "#4d8d5a", "#e0862c"), (350, 320, 1.35, RO, T)]], taza(490, 560, .7), taza(210, 580, .7))
A["cama"] = lam("cama", 700, 640, R(0, 0, 700, 640, "#4b52a3"), R(0, 0, 700, 640, "url(#pn)", opacity=.35), R(470, 60, 170, 200, "#9fd4f6", stroke=T, stroke_width=9), L("M555 60V260M470 160H640", T, 7), O("M60 330C60 240 180 220 330 230S600 260 590 350L560 440H90Z", CR), G(cometa("dormida", False, False), x=320, y=310, s=1, rot=-14), O("M-10 430C160 380 260 440 400 410S640 400 710 430V650H-10Z", RO), P("M-10 560C200 500 500 560 710 520V650H-10Z", "url(#pn)"), O("M560 420q60 -30 90 0l-20 60q-40 10 -60 -20Z", AM, 7))
A["vuela"] = lam("vuela", 1000, 720, R(0, 0, 1000, 720, "#9fd4f6"), velocidad(860, 90, 60, 1500, 40, CR, rng, .05), R(0, 0, 1000, 720, "url(#pc)", opacity=.7), ciudad(720, 150, "#5d6fb8", 12), volando(560, 330, .74, 6))
A["paf"] = lam("paf", 700, 700, R(0, 0, 700, 700, RO), velocidad(340, 330, 120, 800, 30, AM, rng, .07), estallido(330, 330, 300, 280, 14, CR, rng, .62, stroke=T, w=10), G(lunes("malo", False), x=470, y=300, s=1, rot=14), O("M-20 560C80 540 130 470 180 400L270 480C200 590 100 680 -20 720Z", AM), O("M170 400C160 320 210 280 270 290C350 300 370 370 340 430C310 490 250 500 210 470Z", RO), L("M226 296l-4 60M266 290l2 62M308 304l-6 58", T, 7), G(estallido(0, 0, 60, 60, 6, AM, None, .4, stroke=T, w=7), x=350, y=270))
A["rie"] = lam("rie", 700, 700, R(0, 0, 700, 700, "#6d4aa8"), R(0, 0, 700, 700, "url(#pn)", opacity=.5), G(lunes(), x=350, y=370, s=1.05), papeles(9, 700, 220))
A["idea"] = lam("idea", 700, 620, R(0, 0, 700, 620, AM), R(0, 0, 700, 620, "url(#py)"), G(cometa("piensa"), x=430, y=330, s=1.2))
A["desayuno"] = lam("desayuno", 1000, 660, R(0, 0, 1000, 660, "#ffb7a0"), R(0, 0, 1000, 660, "url(#pr)", opacity=.4), G(cometa("feliz"), x=250, y=310, s=1), G(lunes("llora"), x=750, y=320, s=.98), R(0, 560, 1000, 110, CR, stroke=T, stroke_width=9), taza(420, 510, .8), taza(585, 510, .8), G(O("M-80 20C-90 -50 -40 -70 0 -70S90 -50 80 20Q40 -10 0 -6Q-40 -10 -80 20Z", "#e39a3b"), L("M-40 -58l-10 46M0 -68V-8M40 -58l10 46", T, 6), x=505, y=570, s=.8))
A["fiesta"] = lam("fiesta", 1000, 640, R(0, 0, 1000, 640, "#9fd4f6"), estallido(500, 210, 230, 210, 20, AM, None, .78, stroke=T, w=9), ciudad(520, 200, "#ef8d5a", 10, tr="url(#pr)"), R(0, 510, 1000, 140, "#7cc77a", stroke=T, stroke_width=9), G(lunes("feliz"), x=700, y=360, s=.78), G(cometa("feliz"), x=330, y=370, s=.8), *[G(estallido(0, 0, 14, 14, 5, f, None, .5), x=rng.randrange(1000), y=rng.randrange(330)) for f in [RO, AZ, CR, RO, AZ, CR] * 5])
A["domingo"] = lam("domingo", 1000, 560, R(0, 0, 1000, 560, "#2b1d49"), C(500, 420, 300, "#f0702c", stroke=T, stroke_width=9), C(500, 420, 300, "url(#pn)", opacity=.6), ciudad(560, 110, "#140e26", 12, tr="none"), G(P("M-260 420C-250 150 -160 60 -110 40L-150 -120L-60 -60Q0 -86 60 -60L150 -120L110 40C160 60 250 150 260 420Z", T), P("M-70 -6L-14 14L-60 30ZM70 -6L14 14L60 30Z", AM), P("M-44 60Q0 84 44 60Q24 100 0 100T-44 60Z", AM), x=500, y=190, s=.95))


def rect(x, y, w, h):
    return {"shape": "rect", "rect": {"x": x, "y": y, "w": w, "h": h}, "border": {"width": 4, "color": T, "style": "solid"}}


def v(id_, a, asp, caja, globos, **k):
    return vineta(id_, [img(id_ + "_i", A[a])], globos, asp, marco=rect(*caja), **k)


def di(id_, es, en, x, y, w, h, cola, quien, tipo="speech", **k):
    k = {"fondo": "#ffffff", "tinta": T, "borde": T, "tam": (10, 25), "grosor": 3, **k}
    return c.globo(id_, es, en, x, y, w, h, tipo, cola=cola, quien=quien, **k)


def nar(id_, es, en, x, y, w, h, **k):
    return di(id_, es, en, x, y, w, h, None, None, "caption", fondo=AM, **k)


def ono(id_, es, en, x, y, w, h, giro=-8, color=RO, efecto="slam", **k):
    k = {"borde": "#fff" if color == RO else T, "fondo": T if color == RO else RO, **k}
    return c.globo(id_, es, en, x, y, w, h, "sfx", fuente="bangers", tinta=color, giro=giro,
                   tam=(14, 110), efecto=efecto, **k)


amb = {"ambilight": "#b5762a"}
c.pagina("portada", "Capitana Cometa contra el Lunes", "Captain Comet vs. Monday",
    vineta("cub_v", [img("cub", A["portada"])], [
        ono("tit", "¡Capitana Cometa!", "Captain Comet!", 2, 1.5, 96, 13, -3),
        nar("sub", "contra… ¡EL LUNES!", "versus… MONDAY!", 5, 15, 42, 6),
        nar("num", "N.º 1 · ¡Desayuno incluido!", "No. 1 · Breakfast included!", 45, 92, 51, 6)],
        "2:3", transition="zoom"),
    fondo=CR, ambiente=amb)

c.pagina("ataque", "El despertar", "Rise and shine",
    v("cielo", "cielo", "94:58", (3, 2, 94, 39), [
        nar("n1", "Ciudad Siesta, 7:00", "Nap City, 7 a.m.", 2, 3, 34, 20),
        di("d1", "¡ARRIBA! ¡ES LUNES!", "RISE AND SHINE! IT’S MONDAY!",
           58, 61, 40, 35, (55, 29), "Doctor Lunes", "shout")],
        camera=camara(52, 22, 1.7, 4500), transition="fade"),
    v("zombis", "zombis", "46:43", (3, 42.5, 46, 27), [
        di("d2", "Café… café…", "Coffee… coffee…", 13, 2, 74, 21, (50, 36), "Ciudadanos")], transition="slide"),
    v("cama", "cama", "46:43", (51, 42.5, 46, 27), [
        ono("rin", "¡RIIING!", "RIIING!", 3, 4, 58, 24, color=AM, efecto="tremble"),
        di("d3", "Cinco minutos más…", "Five more minutes…", 32, 69, 64, 27,
           (45, 58), "Capitana Cometa", "whisper", paso=1)],
        atmosphere={"haptics": [22, 65, 22]}, sfx=suena("timbre", .5), transition="shake"),
    v("vuela", "vuela", "94:41", (3, 71, 94, 27), [
        ono("zum", "¡ZUUUM!", "ZOOOM!", 2, 4, 36, 40, -10, AM, efecto=None),
        di("d4", "¡Y yo sin café!", "I haven’t had coffee yet!", 60, 65, 37, 31,
           (68, 51), "Capitana Cometa")], sfx=suena("zum"), transition="slide"),
    plantilla="custom", fondo=CR, ambiente={"ambilight": "#365985"})

c.pagina("combate", "Capitana contra despertador", "Captain vs. clock",
    v("paf", "paf", "94:64", (3, 2, 94, 45), [
        ono("pafo", "¡PAAAF!", "KAPOW!", 3, 5, 43, 30, -10, AM)],
        atmosphere={"haptics": [65]}, sfx=suena("paf", 1), transition="flash"),
    v("rie", "rie", "46:74", (3, 48.5, 46, 49.5), [
        di("d5", "¡Ja! ¡Vuelvo CADA semana!", "Ha! I’m back EVERY week!",
           4, 2, 92, 21, (44, 50), "Doctor Lunes", "shout")], transition="slide"),
    v("idea", "idea", "46:74", (51, 48.5, 46, 49.5), [
        di("d6", "A golpes no se arregla un lunes…", "You can’t punch a Monday away…",
           5, 2, 90, 19, (56, 28), "Capitana Cometa", "thought")], transition="fade"),
    plantilla="custom", fondo=CR, ambiente={"ambilight": "#9d342a"})

# La réplica queda bajo el reloj para que se vea el cambio de expresión.
# La bandeja y el cruasán quedan entre los dos bocadillos.
c.pagina("desayuno", "El plan B", "Plan B",
    v("mesa", "desayuno", "94:52", (3, 2, 94, 35), [
        di("d7", "¿Desayunamos?", "Breakfast?",
           2, 2, 40, 19, (30, 30), "Capitana Cometa"),
        di("d8", "¿Conmigo? Nadie me espera con ganas.", "Me? Nobody looks forward to seeing me.",
           53, 69, 45, 28, (71, 59), "Doctor Lunes", paso=1)], transition="iris"),
    v("fiesta", "fiesta", "94:51", (3, 38.5, 94, 34), [
        nar("n2", "Ahora hacen cola para verlo.", "Now they line up to see him.", 2, 72, 43, 25),
        di("d9", "¿Otro cruasán?", "Another croissant?", 34, 3, 34, 24, (67, 35), "Doctor Lunes")], sfx=suena("fanfarria", .6), transition="zoom"),
    v("domingo", "domingo", "94:36", (3, 74, 94, 24), [
        nar("n3", "Y en la sombra…", "In the shadows…", 2, 5, 32, 33),
        ono("dom", "¡DOMINGO POR LA TARDE!", "SUNDAY AFTERNOON!", 4, 60, 92, 35,
            -2, AM, paso=1)],
        atmosphere={"ambilight": "#56296b"}, sfx=suena("domingo", 1, paso=1),
        camera=camara(50, 38, 2.2, 5000), transition="fade"),
    plantilla="custom", fondo=CR, ambiente=amb)
c.guardar()
