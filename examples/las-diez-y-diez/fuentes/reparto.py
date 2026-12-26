"""Reparto de «Las diez y diez»: personajes de medio cuerpo en estilo cartel art déco.

Origen en el centro de la cara. La cabeza mide unas 200 unidades de alto.
La luz cálida entra por la izquierda y la sombra cae a la derecha.
"""
from arte import C, E, G, L, P, R, recorte

TINTA, NOCHE, AZUL, PETROLEO = "#0c0f1a", "#141b2e", "#22304d", "#1f4a55"
AMBAR, CREMA, GRANA, ORO = "#f0a848", "#f6e3bb", "#b3262f", "#c98f3b"


def ojos(sep=36, y=-8, iris="#2b2320", abierto=1.0, mira=0, ceja=0, ceja_y=-34, color_ceja=TINTA,
         grosor=6, pestanas=False, parpado="#00000022"):
    out = []
    for lado in (-1, 1):
        x = lado * sep
        h = 11 * abierto
        if abierto < .15:
            out.append(L(f"M{x-19} {y}q19 11 38 0", TINTA, 5))
        else:
            out.append(P(f"M{x-20} {y+2}Q{x} {y-h*1.75:.1f} {x+20} {y+1}Q{x} {y+h*1.25:.1f} {x-20} {y+2}Z", "#fbf3e1"))
            out.append(C(x + mira * 7, y - 1, 8.2 * min(1, .6 + abierto * .45), iris))
            out.append(C(x + mira * 7 - 3, y - 4, 2.6, "#fff"))
            out.append(P(f"M{x-22} {y+3}Q{x} {y-h*1.75-3:.1f} {x+22} {y+1}Q{x} {y-h*1.4+3:.1f} {x-22} {y+3}Z", TINTA))
            if pestanas:
                out.append(L(f"M{x+lado*19} {y-1}l{lado*9} -7M{x+lado*14} {y-6}l{lado*7} -8", TINTA, 3))
        # ceja > 0: enfado; ceja < 0: pena
        dentro, fuera = x - lado * 20, x + lado * 23
        out.append(L(f"M{dentro} {y+ceja_y+ceja*9:.1f}Q{x} {y+ceja_y-7-ceja*2:.1f} {fuera} {y+ceja_y+3-ceja*6:.1f}",
                     color_ceja, grosor))
    return "".join(out)


BOCAS = {
    "seria": lambda c: L("M-21 56Q0 51 21 56", TINTA, 5) + L("M-9 67h18", c, 4),
    "sonrisa": lambda c: L("M-26 51Q0 70 26 50", TINTA, 5) + L("M27 46q5 3 3 9", TINTA, 4),
    "media": lambda c: L("M-20 57Q4 61 25 48", TINTA, 5),
    "triste": lambda c: L("M-21 62Q0 48 21 62", TINTA, 5),
    "habla": lambda c: P("M-20 51Q0 45 20 51Q15 74 0 75Q-15 74 -20 51Z", "#4a141b") + P("M-15 52Q0 48 15 52L12 58H-12Z", "#fff6e6"),
    "grita": lambda c: P("M-25 47Q0 38 25 47Q21 86 0 87Q-21 86 -25 47Z", "#3d0f17") + P("M-19 48Q0 42 19 48L16 56H-16Z", "#fff6e6") + E(0, 79, 12, 6, "#a53a3f"),
    "labios": lambda c: P("M-20 57Q-9 49 0 54Q9 49 20 57Q0 73 -20 57Z", c) + L("M-20 57Q0 60 20 57", TINTA, 2.5),
    "labios_habla": lambda c: P("M-21 54Q-9 45 0 50Q9 45 21 54Q12 77 0 77Q-12 77 -21 54Z", c) + P("M-14 55Q0 51 14 55Q8 69 0 69Q-8 69 -14 55Z", "#3d0f17") + P("M-11 55Q0 52 11 55L9 59H-9Z", "#fff6e6"),
}


def cara(id_, piel, sombra, ancho=1.0, largo=1.0, *detalles, orejas=True, nariz="recta"):
    a, l = ancho, largo
    forma = (f"M{-72*a:.0f} -40C{-76*a:.0f} -112 {76*a:.0f} -112 {72*a:.0f} -40"
             f"C{74*a:.0f} {20*l:.0f} {60*a:.0f} {66*l:.0f} {30*a:.0f} {92*l:.0f}Q0 {106*l:.0f} {-30*a:.0f} {92*l:.0f}"
             f"C{-60*a:.0f} {66*l:.0f} {-74*a:.0f} {20*l:.0f} {-72*a:.0f} -40Z")
    out = [f"<defs>{recorte('c'+id_, P(forma, '#fff'))}</defs>"]
    if orejas:
        out += [E(-74 * a, 0, 13, 22, piel), E(74 * a, 0, 13, 22, sombra), L(f"M{-78*a:.0f} -9q-6 9 1 18", sombra, 3.5)]
    out += [P(forma, piel),
            G(P(f"M{20*a:.0f} -120C50 -50 26 -10 36 24C44 56 22 84 6 120H140V-120Z", sombra), clip_path=f"url(#c{id_})")]
    narices = {
        "recta": P("M5 -14L17 28Q9 36 -7 31Q5 26 5 -14Z", sombra) + L("M-8 31Q3 37 15 30", TINTA, 3, opacity=.65),
        "chata": P("M4 0L13 25Q6 32 -7 28Q4 22 4 0Z", sombra) + L("M-8 28Q2 33 12 27", TINTA, 3, opacity=.65),
        "aguila": P("M4 -24Q22 4 19 30Q8 40 -9 33Q6 26 4 -24Z", sombra) + L("M-10 33Q4 41 18 31", TINTA, 3, opacity=.65),
    }
    out.append(narices[nariz])
    return "".join(out) + "".join(detalles)


def cuello(piel, sombra, ancho=30):
    return P(f"M{-ancho} 60V140Q0 168 {ancho} 140V60Z", sombra) + P(f"M{-ancho} 60V138L{-ancho*.1:.0f} 100V84Z", piel)


def hombros(color, luz, ancho=165, alto=330, y=118):
    return (P(f"M{-ancho} {y+alto}C{-ancho-4} {y+80} {-ancho+20} {y+48} {-58} {y+20}Q0 {y+4} 58 {y+20}"
              f"C{ancho-20} {y+48} {ancho+4} {y+80} {ancho} {y+alto}Z", color)
            + P(f"M{-ancho} {y+alto}C{-ancho-4} {y+80} {-ancho+20} {y+48} {-58} {y+20}L-34 {y+16}"
                f"C-104 {y+58} {-ancho+38} {y+110} {-ancho+44} {y+alto}Z", luz))


def vera(gesto="seria", mira=0, ceja=.15, sombrero=True, abierto=.8):
    """Inspectora Vera Luna: melena negra, sombrero grana y gabardina."""
    piel, som, pelo = "#e3a878", "#9d5f4c", "#11131f"
    out = [
        P("M-92 -50C-112 40 -104 84 -84 104L-36 86V-60ZM92 -50C112 40 104 84 84 104L36 86V-60Z", pelo),
        cuello(piel, som, 34), hombros("#8c6a45", "#c99c62"),
        # solapas y camisa
        P("M-37 128L0 226L37 128Q0 156 -37 128Z", "#efe3cf"), P("M-6 160H8L14 250L1 276L-12 250Z", GRANA),
        P("M-34 122L-92 158L-70 214L-96 226L-10 330L-2 236Z", "#d7ab6e"), P("M34 122L92 158L70 214L96 226L10 330L2 236Z", "#6f5238"),
        L("M-92 158L-70 214L-96 226L-10 330M92 158L70 214L96 226L10 330", TINTA, 4),
        cara("vera", piel, som, .93, .96,
             ojos(34, -4, "#3a2417", abierto, mira, ceja, pestanas=True, color_ceja=pelo),
             BOCAS[{"seria": "labios", "habla": "labios_habla"}.get(gesto, gesto)]("#b8323c"), orejas=False, nariz="chata"),
        P("M-74 -72C-88 0 -86 46 -72 70Q-60 54 -58 20Q-60 -20 -38 -62ZM74 -72C88 0 86 46 72 70Q60 54 60 20Q60 -20 40 -62Z", pelo),
        P("M-76 -58Q-20 -30 12 -62Q40 -40 76 -52V-90H-76Z", pelo),
        L("M-80 -10Q-84 30 -74 58", "#4b5a80", 4),
    ]
    if sombrero:
        out += [P("M-86 -72C-88 -166 88 -166 86 -72Q0 -98 -86 -72Z", "#a3222c"),
                P("M-86 -72C-88 -140 -40 -148 -14 -144C-52 -132 -58 -108 -56 -80Z", "#d8434a"),
                P("M-89 -92Q0 -122 89 -92L88 -72Q0 -100 -88 -72Z", TINTA),
                P("M-124 -52Q0 -124 124 -52Q90 -62 84 -68Q0 -96 -84 -68Q-90 -62 -124 -52Z", "#7d1822"),
                P("M-124 -52Q-70 -88 -20 -92L-20 -86Q-60 -80 -84 -68Q-90 -62 -124 -52Z", "#d8434a")]
    return "".join(out)


def olmo(gesto="habla", mira=0, ceja=0, abierto=.8):
    """Sargento Olmo: grandote, bigote y gorra."""
    piel, som = "#e8b48c", "#a86a55"
    return "".join([
        cuello(piel, som, 44), hombros("#22304d", "#3d5688", 200),
        P("M-52 126L0 170L52 126L46 112Q0 146 -46 112Z", "#1a243c"), L("M0 172V440", TINTA, 4),
        C(-14, 214, 7, ORO), C(-14, 270, 7, ORO), C(-14, 326, 7, ORO),
        P("M-120 214l22 -8l22 8q0 34 -22 44q-22 -10 -22 -44Z", ORO),
        cara("olmo", piel, som, 1.14, 1.04, ojos(34, -10, "#33301f", abierto, mira, ceja, color_ceja="#5a3a22", grosor=9),
             BOCAS[gesto]("#a5533f"), nariz="chata"),
        P("M0 34C-22 22 -52 36 -62 58C-44 52 -24 60 0 48C24 60 44 52 62 58C52 36 22 22 0 34Z", "#5a3a22"),
        L("M-50 50Q-26 40 -6 42", "#94643c", 4),
        P("M-88 -62C-104 -150 104 -150 88 -62Z", "#22304d"), P("M-88 -62C-104 -130 -44 -134 -20 -132Q-58 -110 -54 -62Z", "#3d5688"),
        P("M-90 -80H90V-56H-90Z", TINTA), P("M-94 -58Q0 -30 94 -58Q70 -28 0 -26Q-70 -28 -94 -58Z", "#0a0d16"),
        P("M-14 -100L0 -112L14 -100L9 -82H-9Z", ORO)])


def clara(gesto="triste", mira=0, ceja=-.6, abierto=.85):
    """Clara Vidal, la sobrina: ondas pelirrojas y vestido verde."""
    piel, som, pelo, luz = "#f3c6a0", "#bd7a63", "#8d2f1c", "#d2602c"
    return "".join([
        P("M-34 -104C-140 -96 -86 -10 -118 44C-140 92 -96 112 -100 146Q-60 160 -44 118V-40ZM34 -104C140 -96 86 -10 118 44C140 92 96 112 100 146Q60 160 44 118V-40Z", pelo),
        L("M-102 -22Q-88 14 -110 52Q-118 88 -88 120", luz, 9),
        cuello(piel, som, 33), hombros("#1c5a4c", "#2f8a6e", 146),
        P("M-54 132Q0 214 54 132L36 122Q0 158 -36 122Z", piel), P("M10 178Q36 160 54 132L36 122Q16 146 10 178Z", som),
        L("M-54 132Q0 216 54 132", "#e9c46a", 5), C(0, 184, 9, "#e9c46a"),
        cara("clara", piel, som, .9, .93, ojos(33, -4, "#2d6a54", abierto, mira, ceja, pestanas=True, color_ceja=pelo, grosor=5),
             BOCAS[{"triste": "labios", "habla": "labios_habla"}.get(gesto, gesto)]("#c2404a"), orejas=False, nariz="chata"),
        C(-40, 28, 11, "#e2705c", opacity=.35),
        P("M-80 -44C-74 -136 60 -146 82 -60C70 -84 30 -96 4 -86C-16 -50 -60 -56 -64 6C-90 0 -84 -24 -80 -44Z", pelo),
        P("M-76 -52C-66 -118 0 -126 28 -114C-14 -108 -42 -88 -52 -56Q-64 -40 -68 -14Q-78 -30 -76 -52Z", luz),
        P("M82 -60C92 -20 86 0 72 14Q66 -20 58 -60Z", pelo)])


def elsa(gesto="media", mira=0, ceja=.35, abierto=.6):
    """Elsa Montcada, la coleccionista: moño de plata, perlas y pieles."""
    piel, som = "#eec2a4", "#a9705f"
    pelo, luz = "#8f97ab", "#d9dfe9"
    piel_animal = "".join(P(f"M{x} {y}q-22 -26 -40 -2q-26 6 -14 30q-12 24 16 30q18 20 40 2q24 -10 12 -34q4 -22 -14 -26Z", c)
                          for x, y, c in [(-92, 150, "#4a3040"), (-128, 190, "#3a2634"), (-78, 206, "#5b3c4c"), (-140, 250, "#4a3040"),
                                          (120, 150, "#33202e"), (150, 190, "#2a1a26"), (104, 206, "#3a2634"), (166, 250, "#33202e")])
    return "".join([
        C(4, -124, 42, pelo), P("M-34 -140Q-10 -170 20 -160Q-14 -150 -22 -116Z", luz),
        cuello(piel, som, 32), hombros("#5d1f38", "#8e3555", 150),
        P("M-42 130Q0 236 42 130L30 118Q0 150 -30 118Z", piel), P("M8 196Q30 170 42 130L30 118Q12 140 8 196Z", som),
        piel_animal,
        "".join(C(x, y, 7.5, "#fdf5e6") for x, y in [(-36, 128), (-28, 144), (-15, 156), (0, 160), (15, 156), (28, 144), (36, 128),
                                                      (-34, 150), (-26, 170), (-13, 186), (0, 192), (13, 186), (26, 170), (34, 150)]),
        cara("elsa", piel, som, .88, 1.0, ojos(33, -8, "#54617d", abierto, mira, ceja, ceja_y=-36, pestanas=True, color_ceja="#3b3f4d", grosor=4.5),
             BOCAS[{"seria": "labios", "habla": "labios_habla"}.get(gesto, gesto)]("#8e1f3a"), orejas=True, nariz="aguila"),
        P("M-34 12q10 6 22 2M14 14q12 4 22 -2", stroke=som, w=3),
        C(28, 44, 3.6, TINTA),
        P("M-74 -28C-90 -132 90 -132 74 -28C66 -66 40 -86 0 -86C-40 -86 -66 -66 -74 -28Z", pelo),
        P("M-74 -28C-84 -108 -20 -120 6 -112C-30 -104 -50 -86 -56 -62Q-68 -48 -74 -28Z", luz),
        L("M-40 -96Q0 -80 46 -96", "#5e667b", 3),
        C(-75, 26, 6, "#e9c46a"), P("M-75 32l-8 18l8 12l8 -12Z", "#4fc0b5"), P("M75 32l-8 18l8 12l8 -12Z", "#2d7f86")])


def bruno(gesto="seria", mira=0, ceja=-.2, abierto=.9, lupa=True):
    """Bruno Sanz, el aprendiz: flequillo castaño, chaleco y lupa de relojero."""
    piel, som, pelo, luz = "#eab98d", "#a66b4e", "#3b2418", "#7c4a26"
    out = [
        cuello(piel, som, 38), hombros("#cfc4ac", "#f3ead4", 152),
        P("M-34 128L0 172L34 128L46 140L20 200L0 176L-20 200L-46 140Z", "#fff8e8"),
        P("M-88 156Q-60 140 -44 146L0 260L44 146Q60 140 88 156L96 450H-96Z", "#4d3a2c"),
        P("M-88 156Q-60 140 -44 146L-6 246L-40 450H-96Z", "#76583c"), L("M0 262V450", TINTA, 4),
        C(12, 290, 6, ORO), C(12, 334, 6, ORO), L("M-8 340Q-40 372 -72 340", ORO, 4),
        P("M-22 158L0 170L22 158L22 188L0 176L-22 188Z", "#22304d"),
        cara("bruno", piel, som, .94, .97, ojos(34, -6, "#3f3a1c", abierto, mira, ceja, color_ceja=pelo, grosor=7),
             BOCAS[gesto]("#a5533f"), nariz="recta"),
        L("M-46 20h.1M-36 26h.1M-50 30h.1M44 22h.1", som, 5),
        P("M-80 -30C-96 -132 -30 -146 6 -132C50 -148 98 -110 80 -28Q72 -52 62 -62Q44 -44 26 -66Q8 -36 -14 -62Q-30 -34 -52 -58Q-70 -50 -80 -30Z", pelo),
        P("M-78 -44C-84 -118 -30 -132 -2 -120C-34 -112 -46 -92 -44 -62Q-66 -58 -78 -44Z", luz),
    ]
    if lupa:
        out += [L("M-80 -58Q0 -96 80 -58", "#1b1410", 8), P("M22 -96h36l6 -26h-48Z", "#1b1410"), E(40, -124, 25, 9, "#6c7f92"), E(36, -126, 12, 4, "#d9f1f5")]
    return "".join(out)


def aurelio(gesto="seria", mira=0, ceja=.2, abierto=.7):
    """Aurelio Vidal, el maestro relojero."""
    piel, som = "#ecc0a0", "#ab7460"
    return "".join([
        cuello(piel, som, 28), hombros("#4b3b52", "#6f587a", 150),
        P("M-60 140L-40 450H40L60 140Q0 178 -60 140Z", "#7b5a37"),
        cara("aurelio", piel, som, .96, .98, ojos(34, -8, "#33475a", abierto, mira, ceja, color_ceja="#e9e5dc", grosor=9),
             nariz="aguila"),
        P("M-74 4C-84 90 -46 160 0 178C46 160 84 90 74 4Q62 40 34 38Q0 24 -34 38Q-62 40 -74 4Z", "#d5d2cc"),
        P("M-74 4C-84 90 -46 160 0 178C-30 130 -44 80 -34 38Q-62 40 -74 4Z", "#f7f4ec"),
        BOCAS[gesto]("#a5533f"),
        L("M-54 -8a20 20 0 1 0 40 0a20 20 0 1 0 -40 0M14 -8a20 20 0 1 0 40 0a20 20 0 1 0 -40 0M-14 -10Q0 -18 14 -10", ORO, 4.5),
        P("M-76 -20C-92 -60 -82 -90 -62 -92Q-66 -60 -70 -20ZM76 -20C92 -60 82 -90 62 -92Q66 -60 70 -20Z", "#e9e5dc")])
