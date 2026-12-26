"""Planta −7: terror en vertical. El ascensor baja a medida que bajas tú.

python3 examples/planta-menos-siete/fuentes/generar.py
"""
import sys
from pathlib import Path
from random import Random

AQUI = Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI.parents[2] / "scripts/taller"))
from arte import C, E, G, L, P, R, Comic, camara, desenfoque, eq, fijar, img, lin, poli, rad, recorte, suena, todas, vineta  # noqa: E402

W, H = 900, 1600
TINTA, LUZ, ROJO, VERDE = "#0a1214", "#e8e2a0", "#ff3b30", "#5f8f86"
rng = Random(7)
c = Comic(AQUI.parent, "org.cbx.demo.planta-menos-siete", "Planta −7", "Floor −7",
          "Último turno en un edificio con tres sótanos. El ascensor marca el séptimo. Terror en vertical, con linterna y dos finales.",
          ["terror", "webtoon", "interactivo"], "scroll", "9:16", "ltr", "assets/images/portada.svg", ("ComicNeue-Bold", "Creepster"),
          estado={"sola": False, "juntas": False, "pulso": False, "doble": False})
DEFS = (desenfoque("b", 26) + desenfoque("b2", 9) + lin("met", (0, "#3c5355"), (.5, "#56706f"), (1, "#22383b"), x2=1, y2=0)
        + lin("bajo", (0, "#0a1214", 0), (1, "#05090a")) + rad("halo", (0, "#fff7c0", .85), (.5, LUZ, .25), (1, LUZ, 0)))


def cara(x, y, s=1, modo="normal", doble=False, cuerpo=True):
    """Vera, o la otra."""
    piel, sombra, pelo, ropa = ("#a9b8a8", "#7f9187", "#0d1516", "#36514d") if doble else ("#d9a47c", "#b57d5d", "#2b1b1e", "#4f9488")
    o = []
    if cuerpo:
        o += [P("M-54 90L-60 190H60L54 90Z", sombra), P("M-190 560C-196 300 -170 216 -62 176L0 236L62 176C170 216 196 300 190 560Z", ropa, TINTA, 8),
              P("M62 176C170 216 196 300 190 560H80C130 400 110 260 62 176Z", TINTA, opacity=.28), P("M-62 176L0 236L62 176L84 198L10 276H-10L-84 198Z", "#dfe8d8" if not doble else "#8fa39a", TINTA, 7),
              R(46, 330, 84, 52, "#f1ead0", 6, stroke=TINTA, stroke_width=6), L("M58 348h60M58 364h38", TINTA, 5)]
    o += [P("M-104 0C-130 -150 -60 -186 0 -186S130 -150 104 0L92 60H-92Z", pelo), C(0, -196, 52, pelo, stroke=TINTA, stroke_width=6),
          P("M-92 -40C-96 60 -52 128 0 134C52 128 96 60 92 -40C84 -130 -84 -130 -92 -40Z", piel, TINTA, 7), P("M28 -112C92 -90 98 40 0 134C44 60 60 -40 28 -112Z", sombra),
          P("M-98 -20C-104 -140 -40 -160 6 -156C80 -156 108 -100 98 -20C78 -66 44 -92 4 -98C-40 -90 -80 -66 -98 -20Z", pelo)]
    if doble:
        o += [E(-38, 4, 24, 30, "#050808"), E(38, 4, 24, 30, "#050808"), C(-34, 6, 4, "#f4f7e0"), C(42, 6, 4, "#f4f7e0")]
        o += [P("M-62 62Q0 96 62 62Q48 116 0 120Q-48 116 -62 62Z", "#050808", TINTA, 5), L("M-48 74V92M-32 80V106M-16 83V112M0 84V114M16 83V112M32 80V106M48 74V92", "#dfe6c8", 6)] if modo == "sonrie" else [L("M-24 84H24", TINTA, 7)]
    else:
        gr = 17 if modo == "miedo" else 12
        for q in (-1, 1):
            o += [E(q * 38, 4, 23, gr, "#fbf6e8", stroke=TINTA, stroke_width=5), C(q * 38 + (0 if modo == "miedo" else 4), 5, 6 if modo == "miedo" else 10, TINTA),
                  L(f"M{q*18} {-34 if modo == 'miedo' else -24}L{q*60} {-26 if modo == 'miedo' else -30}", TINTA, 9)]
        o += [{"miedo": E(0, 86, 17, 22, "#2c1012", stroke=TINTA, stroke_width=5), "sonrie": P("M-34 74Q0 104 34 74Q20 100 0 100T-34 74Z", "#f4eeda", TINTA, 6)}.get(modo, L("M-20 84Q0 78 20 86", TINTA, 7))]
    o += [L("M-4 20l-8 34h14", TINTA, 5)]
    return G(*o, x=x, y=y, s=s)


def puertas(abre, fondo, x=130, y=300, w=640, h=1130, num="−7", color=ROJO):
    """Ascensor de frente; «abre» de 0 (cerrado) a 1 (abierto)."""
    k = w / 2 * (1 - abre)
    return "".join([R(x - 60, y - 70, w + 120, h + 90, "#1b2c2f", stroke=TINTA, stroke_width=10), R(x, y, w, h, "#05090a"), G(fondo, clip_path="url(#hueco)"),
                    R(x, y, k, h, "url(#met)", stroke=TINTA, stroke_width=8), R(x + w - k, y, k, h, "url(#met)", stroke=TINTA, stroke_width=8),
                    R(W / 2 - 100, y - 200, 200, 100, "#070b0c", 14, stroke="#4b6464", stroke_width=8), numero(num, W / 2, y - 123, 70, color)])


def numero(n, x, y, t, color=ROJO):
    return f'<text x="{x}" y="{y}" font-family="DejaVu Sans Mono,monospace" font-weight="700" font-size="{t}" text-anchor="middle" fill="{color}">{n}</text>'


HUECO = recorte("hueco", R(130, 300, 640, 1130, "#000"))


def lam(n, *x, defs=""):
    return c.dibujo(n, W, H, R(0, 0, W, H, TINTA), *x, defs=DEFS + HUECO + defs)


def pasillo(luz="#24403f", suelo="#16292b"):
    """Pasillo en fuga."""
    o = [R(0, 0, W, H, luz), poli([(0, 0), (W, 0), (570, 560), (330, 560)], "#1a3032"), poli([(0, H), (W, H), (570, 900), (330, 900)], suelo), R(330, 560, 240, 340, "#071011"),
         L("M0 0L330 560V900L0 1600M900 0L570 560V900L900 1600M330 560H570M330 900H570", TINTA, 9)]
    for k in (0.12, .42, .68):
        xi, yt, yb = 330 * k, 560 * k + 170 * (1 - k), 1600 - 700 * k
        xf = xi + 120 * (1 - k)
        for m in (False, True):
            f = (lambda v: W - v) if m else (lambda v: v)
            o.append(poli([(f(xi), yt), (f(xf), yt + 110 * (1 - k)), (f(xf), yb - 170 * (1 - k)), (f(xi), yb)], "#0e1d1f", stroke=TINTA, w=7))
    return "".join(o)


def cubo(y, n, dentro, color="#2a4647"):
    """Una planta vista desde el hueco."""
    return "".join([R(150, y, 600, 210, color, stroke=TINTA, stroke_width=9), dentro, R(0, y - 26, W, 26, "#0c1719"), numero(n, 82, y + 125, 62, "#d8cf83" if n != "−6" else ROJO)])


def ventana(x, y, w, h, dentro):
    """Recorta lo que se dibuja dentro."""
    return f'<svg x="{x}" y="{y}" width="{w}" height="{h}" overflow="hidden">{dentro}</svg>'


def cabina(x, y, s=1, luz=True):
    return G(L("M-20 -900V-150M20 -900V-150", "#6b7f7d", 6), C(0, 0, 330, "url(#halo)") if luz else "", R(-130, -150, 260, 300, "#31494b", 8, stroke=TINTA, stroke_width=10), R(-100, -116, 200, 230, LUZ),
             ventana(-100, -116, 200, 230, cara(100, 128, .4)), R(-130, -172, 260, 24, "#1d2f31", stroke=TINTA, stroke_width=7), x=x, y=y, s=s)


A = {}
vigas = "".join(R(0, y, W, 14, "#1c3033") + R(110, y - 60, 40, 74, "#16282a") + R(750, y - 60, 40, 74, "#16282a") for y in range(150, 1600, 220))
A["portada"] = lam("portada", R(0, 0, W, H, "#122225"), R(150, 0, 600, H, "#0a1517"), vigas, cabina(450, 640, 1.05), R(0, 800, W, 800, "url(#bajo)"), G(E(-95, 0, 46, 60, "#dfe6c8"), E(95, 0, 46, 60, "#dfe6c8"), C(-95, 4, 15, TINTA), C(95, 4, 15, TINTA), x=450, y=1310), P("M210 1420Q450 1530 690 1420Q640 1560 450 1566Q260 1560 210 1420Z", "#050808", "#dfe6c8", 5))
A["turno"] = lam("turno", R(0, 0, W, H, "#2a4a4a"), R(0, 1240, W, 360, "#1b3234"), L("M0 1240H900", TINTA, 9), R(300, 60, 300, 40, "#fffbd6", 10), C(450, 90, 420, "url(#halo)"),
    G(puertas(0, "", num="0", color="#9be28a"), x=390, y=400, s=.56), cara(270, 860, 1.12), R(0, 1200, 330, 260, "#d5c468", 16, stroke=TINTA, stroke_width=9), L("M60 1200L20 700M20 700l-46 -50M20 700l40 -56", "#8a6a48", 18), R(20, 1240, 290, 34, "#8d7f38"), C(70, 1470, 34, TINTA), C(270, 1470, 34, TINTA), L("M700 990H900", TINTA, 5))


def boton(x, y, t, on=False):
    return C(x, y, 78, "#22383b", stroke=TINTA, stroke_width=9) + C(x, y, 60, "#ffd9d2" if on else "#c9cdb0", stroke=ROJO if on else "#6f7d6c", stroke_width=10) + numero(t, x, y + 19, 52, ROJO if on else TINTA)


A["boton"] = lam("boton", R(0, 0, W, H, "url(#met)"), R(150, 110, 600, 1390, "#8ea19a", 34, stroke=TINTA, stroke_width=11), C(180, 140, 9, TINTA), C(720, 140, 9, TINTA), C(180, 1470, 9, TINTA), C(720, 1470, 9, TINTA),
    *[boton(x, y, t) for x, y, t in [(330, 260, "2"), (570, 260, "1"), (330, 460, "0"), (570, 460, "−1"), (330, 660, "−2"), (570, 660, "−3")]], C(450, 1050, 330, ROJO, opacity=.22, filter="url(#b)"), boton(450, 1050, "−7", True),
    L("M450 960l-60 -90l30 -36l-34 -70M530 1050l110 30l20 60l60 20M400 1120l-70 90l-60 10", TINTA, 7), P("M760 1600L640 1330C610 1270 560 1200 540 1160C530 1130 570 1116 594 1146L690 1270L900 1420V1600Z", "#d9a47c", TINTA, 9), L("M556 1150q10 22 26 12", TINTA, 5))
cocina = R(230, 0, 160, 110, "#d8a657", stroke=TINTA, stroke_width=6) + C(310, 50, 32, "#fff1b0") + R(430, 90, 230, 16, "#7a4a33") + C(560, 74, 22, "#b84a3e", stroke=TINTA, stroke_width=5)
charco = L("M200 10l-14 60M280 0l-16 70M360 20l-14 60M440 0l-16 70M520 14l-14 60M600 0l-16 70M680 20l-14 60", "#8ed0e0", 5) + E(450, 180, 230, 18, "#3f7f90")
fregona = ventana(155, 5, 590, 200, cara(300, 92, .5) + L("M395 10L450 190", "#8a6a48", 9))
A["bajada"] = lam("bajada", R(0, 0, W, H, "#0c181a"), R(150, 0, 600, H, "#13262a"), cabina(450, 1390, .8), cubo(120, "−2", R(250, 180, 90, 150, "#1b2f31") + R(560, 180, 90, 150, "#1b2f31")), cubo(400, "−4", G(charco, y=410), "#1f4750"),
    cubo(680, "−5", G(cocina, y=700), "#6b4a36"), cubo(960, "−6", G(fregona, y=960), "#34423a"), R(0, 0, W, 160, "url(#bajo)", transform=f"rotate(180 {W/2} 80)"))
A["oscuro"] = lam("oscuro", G(pasillo("#0c1819", "#081112")), R(0, 0, W, H, "#020505", opacity=.62))
marca = lambda x, y, r, s=1: G(P("M-30 40C-44 0 -40 -20 -34 -28L-44 -84Q-34 -96 -26 -84L-16 -36L-14 -104Q-4 -116 6 -104L6 -38L22 -98Q34 -106 40 -92L26 -26L52 -56Q66 -58 62 -42L34 20Q20 60 -30 40Z", "#7d1a18"), x=x, y=y, rot=r, s=s)
A["alumbrado"] = lam("alumbrado", pasillo("#8fae9c", "#5d7c74"), marca(110, 560, -14, 1.3), marca(800, 720, 20, 1.1), marca(70, 900, 6), marca(790, 1040, -10, 1.3), L("M120 1500Q340 1200 430 940M780 1540Q560 1200 470 940", "#7d1a18", 16, opacity=.7),
    # Siete grupos de rayas: siete años contados en la pared.
    "".join(L("".join(f"M{225+k*66+m*11} {rng.randrange(236,246)}v{rng.randrange(74,88)}" for m in range(4)) + f"M{218+k*66} {rng.randrange(296,308)}l50 -46", "#7d1a18", 6) for k in range(7)), G(cara(0, 0, 1, "sonrie", True), x=450, y=720, s=.62), L("M590 640L560 1080", "#6f5a42", 12))
A["puertas"] = lam("puertas", R(0, 0, W, H, "#101f22"), puertas(.86, G(pasillo("#1d3335", "#122224")) + cara(450, 740, 1.55, "normal", True) + R(130, 1100, 640, 330, "url(#bajo)")))
A["sube"] = lam("sube", R(0, 0, W, H, "#31494b"), R(110, 90, 680, 1160, "#b9ccba", stroke=TINTA, stroke_width=12), R(150, 130, 600, 1080, "#7fa096"), P("M150 700L620 130H750V260L150 960Z", "#fff", opacity=.13), G(cara(480, 560, 1.25, "sonrie", True), clip_path="url(#esp)"),
    cara(290, 1120, 1.3, "miedo"), R(0, 0, W, 60, "#fffbd6"), defs=recorte("esp", R(150, 130, 600, 1080, "#000")))
A["cambio"] = lam("cambio", pasillo("#1d3335", "#122224"), G(puertas(.34, R(130, 300, 640, 1130, LUZ) + cara(450, 760, 1.3, "sonrie")), x=255, y=290, s=.44), C(450, 640, 330, "url(#halo)", opacity=.6), cara(450, 1290, 1.25, "miedo", False), L("M690 1600L740 960M740 960l-50 -40M740 960l52 -36", "#8a6a48", 20), R(0, 1420, W, 180, "url(#bajo)"))
A["fin"] = lam("fin", R(0, 0, W, H, "#101f22"), puertas(1, R(130, 300, 640, 1130, "#5c7b74") + R(180, 350, 540, 700, "#94b0a4", stroke=TINTA, stroke_width=8) + R(130, 1240, 640, 190, "#2c4543") + C(450, 330, 380, "url(#halo)") + "".join(boton(690, y, t, t == "−7") .replace('r="78"', 'r="44"').replace('r="60"', 'r="34"').replace('font-size="52"', 'font-size="27"') for y, t in ((620, "0"), (730, "−3"), (840, "−7"))), num="0", color="#9be28a"), L("M450 1430V1600", LUZ, 3, opacity=.3), P("M130 1430L20 1600H880L770 1430Z", LUZ, opacity=.16))


def nar(id_, es, en, x, y, w, h, **k):
    k = {"fondo": "#071011", "tinta": "#ecf2d8", "borde": VERDE, "tam": (12, 24), "alinear": "left", **k}
    return c.globo(id_, es, en, x, y, w, h, "caption", **k)


def dice(id_, es, en, x, y, w, h, cola, quien="Vera", **k):
    k = {"fondo": "#f6f3dc", "tinta": TINTA, "borde": TINTA, "tam": (12, 26), "grosor": 3, **k}
    return c.globo(id_, es, en, x, y, w, h, "speech", cola=cola, quien=quien, **k)


OTRA = dict(quien="La otra", fondo="#10191a", tinta="#dfe6c8", borde="#dfe6c8")
frio = {"ambilight": "#1c4a48", "particles": "fog"}


def pag(id_, es, en, arte, globos, **k):
    c.pagina(id_, es, en, vineta(id_ + "_v", k.pop("capas", None) or [img(id_ + "_i", A[arte])], globos, "9:16", **k), fondo=TINTA, ambiente=frio)


pag("portada", "Planta −7", "Floor −7", "portada", [c.globo("tit", "Planta −7", "Floor −7", 5, 3, 90, 13, "sfx", fuente="creepster", tinta="#ff4b3e", borde="#1a0606", tam=(40, 120)), nar("sub", "Baja despacio.", "Go down slowly.", 28, 62, 44, 6, alinear="center")], camera=camara(50, 36, 1.6, 8000), transition="fade")
pag("turno", "Último turno", "Last shift", "turno", [
    nar("n1", "3:07. Ficho la salida. Soy la última del turno de limpieza.", "3:07 a.m. I clock out. Last one on the cleaning crew.", 6, 5, 68, 10),
    dice("d1", "El cubo al sótano y a casa.", "Bucket downstairs, then home.", 5, 19, 52, 10, (21, 39))], transition="fade")
pag("boton", "El botón", "The button", "boton", [
    nar("n2", "Aquí solo hay tres sótanos.", "There are only three basements.", 8, 1.5, 84, 7, alinear="center"),
    nar("n3", "Ayer ese botón no estaba.", "That button wasn’t here yesterday.", 6, 80, 63, 8, si=eq("pulso", False)),
    nar("n3b", "Al otro lado del botón, un dedo aprieta el mío.", "On the other side of the button, a finger presses back.", 6, 79, 74, 10, si=eq("pulso"), borde=ROJO)],
    zonas=[c.zona("z_pulso", "Pulsar −7", "Press −7", 33, 50, 34, 24, [fijar("pulso")], si=eq("pulso", False), visual="pulse", color=ROJO)])
pag("bajada", "Bajando", "Going down", "bajada", [
    nar("n4", "−4. Llueve dentro.", "−4. It’s raining indoors.", 45, 22, 51, 7),
    nar("n5", "−5. Huele a la cocina de mi abuela.", "−5. It smells like Grandma’s kitchen.", 43, 35, 53, 9),
    nar("n6", "−6. Alguien friega el pasillo. Soy yo.", "−6. Someone’s mopping the hall. It’s me.", 45, 53, 51, 10, borde=ROJO)], sfx=suena("boton", .6), camera=camara(50, 8, 1.8, 9000), transition="fade")
pag("linterna", "Planta −7", "Floor −7", "oscuro", [
    nar("n7", "Sin luz. Mueve la linterna y toca el fondo del pasillo.", "No lights. Sweep the beam and tap the far end of the hall.", 6, 4, 82, 10, si=eq("doble", False)),
    nar("n8", "En las paredes hay manos rojas. Todas a la altura de las mías.", "Red handprints on the walls. All level with mine.", 8, 78, 82, 11, si=eq("doble", False)),
    nar("n7b", "Mi uniforme. Mi placa. Mi cara.", "My uniform. My badge. My face.", 7, 5, 75, 8, si=eq("doble"), borde=ROJO),
    nar("n8b", "Levanto la mano. Ella ya la tenía levantada.", "I raise my hand. Hers was already up.", 9, 79, 79, 9, si=todas(eq("doble"), eq("pulso", False))),
    nar("n8c", "Se frota el dedo. A mí también me duele.", "She rubs her finger. Mine hurts too.", 9, 79, 79, 9, si=todas(eq("doble"), eq("pulso")))],
    capas=[{"id": "luz", "type": "interactive_popup", "mechanic": "flashlight", "src": A["oscuro"],
            "revealSrc": A["alumbrado"], "radius": 24, "condition": eq("doble", False)},
           img("revelada", A["alumbrado"], si=eq("doble"))],
    zonas=[c.zona("z_doble", "Acercarse", "Look closer", 35, 38, 31, 35,
                  [fijar("doble")], si=eq("doble", False), visual="none", color=VERDE)])
pag("puertas", "Las puertas", "The doors", "puertas", [
    dice("d2", "Déjame subir.", "Let me go up.", 4, 12, 47, 9, (38, 37), **OTRA),
    dice("d3", "Llevo siete años haciendo tu turno.", "I’ve been working your shift for seven years.", 47, 63, 49, 12, (56, 49), **OTRA)], sfx=suena("puertas", .8), camera=camara(48, 35, 1.8, 3500), transition="iris",
    opciones=[c.opcion("o_cerrar", "Cerrar las puertas", "Close the doors", "sola", [fijar("sola"), fijar("juntas", False)]),
              c.opcion("o_entrar", "Dejarla entrar", "Let her in", "juntas", [fijar("juntas"), fijar("sola", False)])],
    pregunta=c.t("p_puertas", "¿Qué haces?", "What do you do?"))


def otra_vez(k):
    return [c.opcion("o_otra_" + k, "Volver a las puertas", "Back to the doors", "puertas", [fijar("juntas", False), fijar("sola", False)]),
            c.opcion("o_fin_" + k, "Ver la planta baja", "See the ground floor", "fin")]


pag("sola", "Subes sola", "Alone", "sube", [
    nar("n9", "Subo sola. Eso creo.", "I ride up alone. I think.", 6, 3, 60, 8),
    nar("n10", "Cierro la boca. Mi reflejo sigue sonriendo.", "I close my mouth. My reflection keeps smiling.", 20, 81, 76, 11, borde=ROJO)],
    sfx=suena("susto", .7), camera=camara(50, 30, 1.5, 6000), transition="fade",
    si=eq("sola"), opciones=otra_vez("a"), pregunta=c.t("p_sola", "El espejo", "The mirror"))
pag("juntas", "Cambio de turno", "Shift change", "cambio", [
    dice("d4", "Gracias. Solo cabía una.", "Thanks. There was only room for one.", 9, 10, 64, 10, (51, 40), **OTRA),
    nar("n11", "Se cierran las puertas. Me quedo con su fregona.", "The doors close. I’m left holding her mop.", 24, 80, 72, 10, borde=ROJO)],
    sfx=suena("susto", .7), camera=camara(50, 35, 1.5, 5000), transition="flash",
    si=eq("juntas"), opciones=otra_vez("b"), pregunta=c.t("p_juntas", "El relevo", "The handover"))
pag("fin", "Planta baja", "Ground floor", "fin", [
    nar("n12", "3:07. En el espejo ya no queda nadie.", "3:07 a.m. There’s nobody in the mirror now.", 7, 20, 76, 10, si=eq("sola")),
    nar("n12b", "3:07. Alguien ficha la salida con mi nombre.", "3:07 a.m. Someone clocks out under my name.", 7, 20, 78, 10, si=eq("juntas")),
    nar("n13", "El ascensor pregunta con mi voz. «¿A qué planta va usted?»", "The lift speaks in my voice. “Which floor?”", 10, 77, 80, 12, alinear="center", si=eq("sola")),
    nar("n13b", "Desde abajo pulso el botón. Otro dedo aprieta el mío.", "I press the button from below. Another finger presses back.", 10, 77, 80, 12, alinear="center", si=eq("juntas"))], sfx=suena("llegada", .6), camera=camara(50, 14, 1.6, 6000), transition="fade")
c.m["audioTracks"] = [
    {"id": "zumbido", "src": "assets/audio/zumbido.mp3", "kind": "ambient", "loop": True, "volume": .55, "fadeInMs": 1500, "fadeOutMs": 1500, "range": {"from": "portada", "to": "fin"}},
    {"id": "latido", "src": "assets/audio/latido.mp3", "kind": "ambient", "loop": True, "volume": .6, "fadeInMs": 2000, "fadeOutMs": 1500, "range": {"from": "linterna", "to": "juntas"}}]
c.guardar()
