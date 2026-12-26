"""Gato y Cactus: tiras de prensa de tres viñetas.

python3 examples/gato-y-cactus/fuentes/generar.py
"""
import math
import sys
from pathlib import Path
from random import Random

AQUI = Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI.parents[2] / "scripts/taller"))
from arte import C, E, G, L, P, R, Comic, img, suena, vineta  # noqa: E402

T, W, H = "#33272a", 640, 600
rng = Random(3)
c = Comic(AQUI.parent, "org.cbx.demo.gato-y-cactus", "Gato y Cactus", "Cat and Cactus",
          "Un gato que quiere mimos y un cactus que pincha. Seis tiras de tres viñetas, como las del periódico.",
          ["humor", "tiras", "para todos"], "paged", "16:5", "ltr", "assets/images/portada.svg", ("PatrickHand",))


def O(d, fill, w=7, **k):
    return P(d, fill, T, w, **k)


def gato(x, y, s=1, ojos="normal", boca="recta", flip=False, extra="", cola=True):
    o = []
    if cola:
        o.append(P("M120 210C220 220 230 110 180 70", "none", T, 46) + P("M120 210C220 220 230 110 180 70", "none", "#f0974a", 32))
    o += [O("M-130 260C-150 120 -90 60 0 60S150 120 130 260Q0 282 -130 260Z", "#f0974a"), P("M-60 262C-70 180 -40 140 0 140S70 180 60 262Z", "#ffe3bd"), L("M-126 170h38M-130 204h40M126 170h-38M130 204h-40", "#c96a2c", 12),
          O("M-124 -10L-116 -118L-54 -78Q0 -92 54 -78L116 -118L124 -10C130 70 70 104 0 104S-130 70 -124 -10Z", "#f0974a"), P("M-104 -92L-102 -48L-74 -70ZM104 -92L102 -48L74 -70Z", "#ffc2b0"), L("M-22 -82v34M0 -86v42M22 -82v34", "#c96a2c", 11), E(0, 54, 58, 36, "#ffe3bd")]
    o += [{"normal": E(-46, 4, 12, 17, T) + E(46, 4, 12, 17, T) + C(-42, -2, 4, "#fff") + C(50, -2, 4, "#fff"), "feliz": L("M-66 8q20 -24 40 0M26 8q20 -24 40 0", T, 8), "medio": E(-46, 6, 12, 13, T) + E(46, 6, 12, 13, T) + L("M-66 -8h40M26 -8h40", T, 8),
           "brillo": C(-46, 2, 26, T) + C(46, 2, 26, T) + C(-38, -8, 10, "#fff") + C(54, -8, 10, "#fff") + C(-54, 12, 5, "#fff") + C(38, 12, 5, "#fff"), "arriba": C(-46, 2, 20, "#fff", stroke=T, stroke_width=6) + C(46, 2, 20, "#fff", stroke=T, stroke_width=6) + C(-44, -9, 9, T) + C(48, -9, 9, T)}[ojos]]
    o += [P("M-11 32h22l-11 12Z", "#d6566b", T, 4), {"recta": L("M0 44v10M-18 62q9 8 18 -8q9 16 18 8", T, 6), "abre": P("M-22 54Q0 62 22 54Q18 90 0 90T-22 54Z", "#8e2c3c", T, 6), "sonrie": L("M-30 54Q0 86 30 54", T, 7)}[boca], L("M-72 44l-60 -8M-72 58l-58 10M72 44l60 -8M72 58l58 10", T, 4), extra]
    return G(*o, x=x, y=y, s=s, flip=flip)


def cactus(x, y, s=1, ojos="medio", boca="recta", flor=False, col="#5aa86b"):
    pin = "".join(L(f"M{a} {b}l{d} -9", T, 4) for a, b, d in [(-50, -90, -12), (-10, -130, 0), (40, -100, 12), (-56, 60, -12), (52, 70, 12), (-20, 90, -6), (24, 100, 6), (-122, -20, -10), (120, -60, 10), (-46, -40, -10), (50, -36, 10)])
    o = [O("M-60 40H-84C-140 40 -150 0 -146 -50Q-128 -76 -108 -50C-110 -10 -100 -2 -60 -2ZM60 10H88C142 10 150 -40 146 -90Q128 -114 108 -90C110 -44 100 -34 60 -34Z", col), O("M-72 170V-80C-72 -190 72 -190 72 -80V170Z", col), P("M30 -158C72 -140 72 -100 72 -80V170H36C50 60 50 -60 30 -158Z", "#3f8455"), pin,
         O("M-104 160H104L82 280H-82Z", "#d4714e"), O("M-116 150H116V192H-116Z", "#e88a63")]
    o += [{"medio": C(-26, -14, 10, T) + C(26, -14, 10, T) + L("M-44 -28h34M10 -28h34", T, 8), "normal": C(-26, -16, 10, T) + C(26, -16, 10, T), "lado": E(-26, -16, 17, 15, "#fff", stroke=T, stroke_width=5) + E(26, -16, 17, 15, "#fff", stroke=T, stroke_width=5) + C(-35, -15, 7, T) + C(17, -15, 7, T) + L("M-46 -30h38M8 -30h38", T, 7), "cerrado": L("M-42 -14q16 12 32 0M10 -14q16 12 32 0", T, 7)}[ojos],
          {"recta": L("M-14 20H14", T, 7), "sonrie": L("M-20 14Q0 34 20 14", T, 7), "abre": E(0, 24, 12, 14, "#234a30", stroke=T, stroke_width=5)}[boca]]
    if flor:
        o += [G(*[E(0, -26, 17, 28, "#ff7fa3", stroke=T, stroke_width=5, transform=f"rotate({k*60})") for k in range(6)], C(0, 0, 15, "#ffd75a", stroke=T, stroke_width=5), x=18, y=-172), C(-46, 8, 11, "#ff9fb0", opacity=.8), C(46, 8, 11, "#ff9fb0", opacity=.8)]
    return G(*o, x=x, y=y, s=s)


def cuarto(pared, suelo="#e8c79a", ventana=False, noche=False):
    o = [R(0, 0, W, H, pared), R(0, 470, W, 130, suelo), L("M0 470H640", T, 6)]
    if ventana:
        o += [R(210, 50, 220, 200, "#22315c" if noche else "#bfe6f5", stroke=T, stroke_width=8), L("M320 50V250M210 150H430", T, 6)]
        if noche:
            o += [C(x, y, 4, "#fff6c9") for x, y in [(240, 90), (290, 120), (350, 80), (400, 110), (260, 200), (370, 200)]]
    return "".join(o)


def lam(n, *x):
    return c.dibujo(n, W, H, *x)


def helecho(x, y, s=1, vivo=True):
    col = "#79b84a" if vivo else "#a58b57"
    hojas = "".join(G(P("M0 0C20 -60 10 -120 0 -190C-10 -120 -20 -60 0 0Z", col, T, 6), rot=a) for a in ((-70, -40, -12, 16, 44, 72) if vivo else (-125, -105, -88, 96, 110, 128)))
    cara_ = C(-24, 40, 9, T) + C(24, 40, 9, T) + P("M-24 60Q0 72 24 60Q14 92 0 92T-24 60Z", "#8e2c3c", T, 5) if vivo else L("M-34 32l20 20M-14 32l-20 20M14 32l20 20M34 32l-20 20M-16 78Q0 64 16 78", T, 6)
    return G(hojas, O("M-84 0H84L66 124H-66Z", "#7aa9d6"), O("M-94 -10H94V22H-94Z", "#96c2e8"), cara_, x=x, y=y, s=s)


pinchos = "".join(L(f"M{math.cos(a)*r:.0f} {math.sin(a)*r*.8+20:.0f}l{math.cos(a)*34:.0f} {math.sin(a)*30:.0f}", "#2f6b41", 6) for a, r in [(k / 17 * math.tau, 74 + (k * 37 % 50)) for k in range(17)])
regadera = lambda x, y, rot=0: G(O("M-60 -40H50V60H-60Z", "#7fb6d9"), O("M50 10L120 -44L138 -26L50 44Z", "#7fb6d9"), P("M-60 -20C-120 -30 -120 50 -60 40", "none", T, 10), x=x, y=y, rot=rot)
sillon = lambda x, y, s=1: G(O("M-150 -120Q0 -170 150 -120V120H-150Z", "#b6507a"), O("M-120 20H120V90H-120Z", "#d9759b"), O("M-190 -20Q-150 -60 -116 -20V130H-190ZM190 -20Q150 -60 116 -20V130H190Z", "#c8628a"), L("M-150 130v24M150 130v24", T, 14), x=x, y=y, s=s)
caja = lambda x, y, s=1: G(O("M-170 -20H170V150H-170Z", "#d8a869"), O("M-170 -20L-230 -70L-60 -70L-20 -20ZM170 -20L230 -70L60 -70L20 -20Z", "#e9c08a"), R(-26, -20, 52, 170, "#c18f52"), x=x, y=y, s=s)


def estrella(x, y, s, modo):
    pts = "L".join(f"{math.cos(k*math.tau/10-math.pi/2)*(60 if k%2==0 else 28):.0f} {math.sin(k*math.tau/10-math.pi/2)*(60 if k%2==0 else 28):.0f}" for k in range(10))
    ca = C(-10, -2, 5, T) + C(10, -2, 5, T) + L("M-7 12q7 6 14 0", T, 4) if modo else L("M-16 -4h12M4 -4h12M-6 14h12", T, 5)
    return G(P(f"M{pts}Z", "#ffe277", T, 6), ca, x=x, y=y, s=s)


A = {}
A["portada"] = c.dibujo("portada", 1600, 500, R(0, 0, 1600, 500, "#ffd76e"), "".join(C(x * 90 + (y % 2) * 45, y * 80, 9, "#ffe7a4") for x in range(19) for y in range(7)), gato(1010, 230, .95, "feliz", "sonrie"), cactus(1310, 225, .95, "lado"))
A["ab1"] = lam("ab1", cuarto("#cfe8e4"), gato(190, 330, .92, "brillo"), cactus(465, 320, .92))
A["ab2"] = lam("ab2", cuarto("#cfe8e4"), gato(330, 330, .92, "feliz", "sonrie", cola=False), cactus(460, 320, .92, "normal", "abre"), L("M540 170l40 -30M556 220l50 -10", T, 7))
A["ab3"] = lam("ab3", cuarto("#cfe8e4"), gato(190, 330, .92, "feliz", "sonrie", extra=pinchos), cactus(465, 320, .92, "lado"))
A["ri1"] = lam("ri1", cuarto("#fbe3c0", "#d7a877"), gato(190, 330, .92, "normal", "abre"), regadera(300, 420, 0), cactus(485, 320, .88))
A["ri2"] = lam("ri2", cuarto("#fbe3c0", "#d7a877"), cactus(330, 330, 1.25, "lado", "abre"))
A["ri3"] = lam("ri3", cuarto("#fbe3c0", "#d7a877"), gato(190, 330, .92, "medio"), regadera(290, 440, -14), cactus(485, 320, .88, "cerrado"))
A["he1"] = lam("he1", cuarto("#e2d6f2", "#b9a5cf"), gato(130, 350, .72), helecho(330, 360, 1), cactus(530, 345, .72))
A["he2"] = lam("he2", cuarto("#e2d6f2", "#b9a5cf"), gato(190, 330, .95, "medio"), cactus(465, 320, .95, "lado"))
A["he3"] = lam("he3", cuarto("#e2d6f2", "#b9a5cf"), gato(130, 350, .72, "medio"), helecho(330, 360, 1, False), cactus(530, 345, .72, "medio"))
A["ca1"] = lam("ca1", cuarto("#f8cdbf", "#c98f7d"), gato(180, 330, .9, "brillo", "abre"), caja(470, 380, .8))
A["ca2"] = lam("ca2", cuarto("#f8cdbf", "#c98f7d"), sillon(470, 330, .8), gato(200, 330, .74, "feliz", "sonrie", cola=False), caja(200, 420, .85))
A["ca3"] = lam("ca3", cuarto("#f8cdbf", "#c98f7d"), sillon(420, 350, 1.02), cactus(420, 250, .8, "cerrado", "sonrie"), gato(120, 440, .5, "normal", cola=False), caja(120, 490, .55))
A["no1"] = lam("no1", cuarto("#6d7fb5", "#485683", True, True), gato(170, 370, .8, "arriba", "abre"), cactus(500, 350, .8, "normal"))
A["no2"] = lam("no2", cuarto("#6d7fb5", "#485683", True, True), gato(170, 370, .8, "arriba"), cactus(500, 350, .8, "medio", "abre"))
A["no3"] = lam("no3", R(0, 0, W, H, "#22315c"), *[C(rng.randrange(W), rng.randrange(H), rng.choice([2, 3, 4]), "#fff6c9") for _ in range(40)], estrella(190, 330, 1.5, False), estrella(440, 350, 1.6, True), estrella(550, 150, .7, True), estrella(80, 520, .7, True), R(250, 500, 140, 100, "#f6cf6b", stroke=T, stroke_width=7), L("M320 500v100", T, 5))
A["fl1"] = lam("fl1", cuarto("#d6ecc4", "#a9c98a"), gato(180, 330, .92, "brillo", "abre"), cactus(465, 330, .92, "lado", flor=True))
A["fl2"] = lam("fl2", cuarto("#d6ecc4", "#a9c98a"), cactus(330, 350, 1.2, "lado", "abre", True))
A["fl3"] = lam("fl3", cuarto("#d6ecc4", "#a9c98a"), gato(190, 335, .92, "feliz", "sonrie", extra=G(*[E(0, -24, 15, 25, "#7fa8ff", stroke=T, stroke_width=5, transform=f"rotate({k*60})") for k in range(6)], C(0, 0, 14, "#ffd75a", stroke=T, stroke_width=5), x=30, y=-98)), cactus(465, 330, .92, "cerrado", "sonrie", True))


def di(id_, es, en, x, y, w, h, cola, quien, **k):
    k = {"fondo": "#fffdf6", "tinta": T, "borde": T, "tam": (11, 28), "grosor": 2.5, "fuente": "patrickhand", **k}
    return c.globo(id_, es, en, x, y, w, h, cola=cola, quien=quien, **k)


GA, CA = "Gato", "Cactus"


def tira(id_, es, en, *tres, luz="#a8855a", ruidos=None):
    # Una tira ocupa la página entera. En Escenario el corte oculta la
    # última viñeta hasta el avance, incluso cuando la del medio es muda.
    vs = []
    for i, (a, gl) in enumerate(tres):
        clave = f"{id_}_{i+1}"
        marco = {"shape": "rounded",
                 "rect": {"x": 1.4 + i * 32.7, "y": 4, "w": 31.8, "h": 92, "radius": 1},
                 "border": {"width": 3, "color": T, "style": "solid"}}
        vs.append(vineta(clave, [img(clave + "_i", A[a])], gl, "16:15", marco=marco, transition="slide" if i else "fade",
                         **({"sfx": ruidos[i + 1]} if ruidos and i + 1 in ruidos else {})))
    c.pagina(id_, es, en, *vs, plantilla="custom", fondo="#fffaf0", ambiente={"ambilight": luz})


c.pagina("portada", "Gato y Cactus", "Cat and Cactus",
    vineta("cub_v", [img("cub", A["portada"])], [
        c.globo("tit", "Gato y Cactus", "Cat and Cactus", 2, 10, 47, 48, "sfx",
                fuente="patrickhand", tinta="#8e2c22", borde="#fffaf0", fondo="#d9863b", tam=(14, 120)),
        di("sub", "Seis tiras y un café", "Six strips and a coffee", 4, 64, 40, 22,
           None, None, tipo="caption", giro=-2)], "16:5", transition="fade"),
    fondo="#fffaf0", ambiente={"ambilight": "#a8855a"})

tira("abrazo", "El abrazo", "The hug",
     ("ab1", [di("a1", "Necesito un abrazo.", "I need a hug.", 3, 3, 45, 22, (33, 35), GA),
              di("a2", "Yo no lo haría.", "I wouldn’t.", 52, 3, 45, 22, (79, 32), CA, paso=1)]),
     ("ab2", [di("a3", "¡Ay!", "Ouch!", 7, 5, 29, 17, (41, 34), GA, efecto="tremble")]),
     ("ab3", [di("a4", "Ha valido la pena.", "Worth it.", 6, 3, 61, 18, (34, 30), GA)]), ruidos={2: suena("ay")})

tira("riego", "El riego", "Watering day",
     ("ri1", [di("r1", "¡Hoy toca riego!", "Watering day!", 4, 3, 56, 19, (31, 33), GA)]),
     ("ri2", [di("r2", "Ya me regaste en marzo.", "You watered me in March.",
                 10, 3, 80, 19, (51, 26), CA)]),
     ("ri3", [di("r3", "Es octubre.", "It’s October.", 3, 3, 44, 20, (30, 34), GA),
              di("r4", "Me agobias.", "I need space.", 52, 3, 45, 20, (76, 33), CA, paso=1)]), ruidos={1: suena("gotas", .5)})

tira("helecho", "El nuevo", "The new guy",
     ("he1", [di("h1", "¡Hola! Necesito luz, humedad, mimos y un poco de Mozart.",
                 "Hi! I need light, mist, cuddles and a little Mozart.",
                 5, 2, 90, 24, (51, 62), "Helecho")]),
     ("he2", []),
     ("he3", [di("h2", "Récord de la casa.", "A new record.", 33, 3, 63, 19, (82, 33), CA,
                 paso=1)]),
     luz="#74577e", ruidos={3: suena("mustio", .35)})

tira("sillon", "El sillón", "The armchair",
     ("ca1", [di("s1", "¡Llegó mi sillón!", "My chair’s here!", 6, 3, 62, 18, (27, 35), GA)]),
     ("ca2", [di("s2", "Es perfecto.", "It’s perfect.", 6, 4, 52, 18, (30, 40), GA)]),
     ("ca3", [di("s3", "El mío también.", "So is mine.", 36, 3, 58, 18, (76, 30), CA)]),
     luz="#a45047", ruidos={3: suena("sillon")})

tira("estrellas", "Las estrellas", "The stars",
     ("no1", [di("e1", "¿Nos miran las estrellas?", "Do the stars watch us?",
                 3, 3, 68, 20, (32, 38), GA)]),
     ("no2", [di("e2", "Tendrán cosas mejores que hacer.", "They’ve got better things to do.",
                 23, 3, 74, 22, (78, 37), CA)]),
     ("no3", [di("e3", "Chis… Ahora viene lo de la caja.", "Shh… Here comes the bit with the box.",
                 9, 3, 82, 23, (66, 34), "Estrella", tipo="whisper", paso=1)]),
     luz="#34496c", ruidos={3: suena("estrellas", .5)})

tira("flor", "La flor", "The flower",
     ("fl1", [di("f1", "¡Te ha salido una flor!", "You grew a flower!", 3, 3, 62, 20, (33, 35), GA)]),
     ("fl2", [di("f2", "Ni una palabra.", "Not a word.", 4, 3, 46, 18, (37, 37), CA,
                 tipo="whisper")]),
     ("fl3", [di("f3", "Ahora vamos a juego.", "Now we match.", 5, 2, 68, 18, (33, 35), GA)]),
     luz="#79974e", ruidos={3: suena("flor", .5)})
c.guardar()
