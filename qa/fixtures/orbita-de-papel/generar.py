"""Regenera las 27 ilustraciones y el guion bilingüe de Órbita de papel."""
import json
from math import cos, sin, pi
from pathlib import Path
from random import Random

ROOT = Path(__file__).resolve().parent
INK, PAPER, GOLD, RED = "#11243b", "#fff1d2", "#ffc457", "#ef3a2e"
BLUE, TEAL, NIGHT, PEACH = "#385577", "#188588", "#0c1830", "#ff9471"
rng = Random(145)
pages = []
texts = {"es": {}, "en": {}}


def put(name, data):
    (ROOT / name).write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def path(d, color, extra=""):
    art.append(f'<path d="{d}" fill="{color}" {extra}/>')


def stroke(d, color, weight=2, extra=""):
    path(d, "none", f'stroke="{color}" stroke-width="{weight}" {extra}')


def rect(x, y, w, h, color):
    art.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{color}"/>')


def circle(x, y, r, color, style=""):
    art.append(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{color}" {style}/>')


def star(x, y, r, color=PAPER):
    art.append(f'<path transform="translate({x} {y}) scale({r})" fill="{color}" d="M0 -1Q.08 -.08 .74 0Q.08 .08 0 1Q-.08 .08 -.74 0Q-.08 -.08 0 -1"/>')


def sky(top, bottom, stars=0):
    art.append(f'<defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="{top}"/>'
               f'<stop offset="1" stop-color="{bottom}"/></linearGradient></defs>')
    rect(0, 0, W, H, "url(#sky)")
    for i in range(stars):
        x, y = rng.randrange(W), rng.randrange(H)
        if i % 10 == 0:
            star(x, y, rng.randint(6, 14), GOLD if i % 30 == 0 else PAPER)
        else:
            circle(x, y, rng.randint(1, 3), PAPER, 'opacity=".68"')


def sun(x, y, r, face=False, awake=False):
    for a in range(0, 360, 10):
        theta = a * pi / 180
        u, v = r * cos(theta), r * sin(theta)
        size = 1.36 if a % 30 == 0 else 1.2
        stroke(f"M{x+u*1.07:.2f} {y+v*1.07:.2f}L{x+u*size:.2f} {y+v*size:.2f}", GOLD, max(2, r/65))
    circle(x, y, r, GOLD)
    circle(x, y, .94*r, "none", f'stroke="{PAPER}" stroke-width="2"')
    if face:
        art.append(f'<g transform="translate({x} {y}) scale({r/100})">')
        for side in (-1, 1):
            circle(side*51, 15, 13, PEACH)
            if awake:
                circle(side*33, -2, 6, INK)
            else:
                stroke(f"M{side*33-14} -6q14 15 28 0", INK, 4)
        stroke("M-12 15q12 10 24 0", INK, 3)
        art.append("</g>")


def bird(x, y, width, angle=0, trail=True):
    # La punta del pico siempre mira hacia el oeste.
    art.append(f'<g transform="translate({x} {y}) rotate({angle}) scale({width/300:.4f})">')
    if trail:
        stroke("M96 25C220 72 208 -54 299 -26S410 49 483 2S650 -27 944 76",
               PAPER, 1.8, 'stroke-dasharray="8 6"')
    for d, c in [
        ("M-152 -8L-105 -41L-65 -28L-100 -15Z", "#ff784b"),
        ("M-105 -41L-75 -6L-25 16L-65 -28Z", "#a51835"),
        ("M-74 -13L-132 -132L30 -4L18 60Z", "#cb2130"),
        ("M-74 -13L-132 -132L-37 -18Z", "#ff7042"),
        ("M-92 -18L-21 75L102 25Z", RED),
        ("M-21 75L70 40L153 -11L32 10Z", "#9d1933"),
        ("M-21 75L89 -102L14 0L-92 -18Z", "#ff543b"),
        ("M-21 75L89 -102L32 10Z", "#e02030"),
        ("M-21 75L53 79L32 10Z", "#b21c37"),
    ]:
        path(d, c)
    stroke("M-92 -18L-21 75L89 -102L14 0Z M-21 75L32 10L153 -11", "#ffb06a", 1.3)
    circle(-101, -30, 2.8, INK)
    art.append("</g>")


def hills(level, color, snowy=False):
    x = -int(W * .12)
    while x < W:
        half, rise = rng.randint(80, 175), rng.randint(107, 238)
        tip = level - rise
        path(f"M{x} {H}V{level}L{x+half} {tip}L{x+2*half} {level}V{H}Z", color)
        path(f"M{x+half} {tip}L{x+2*half} {level}V{H}H{x+half-10}Z", INK, 'opacity=".27"')
        if snowy:
            path(f"M{x+half} {tip}l{-half*.36:.1f} {rise*.36:.1f}l35 -18l14 18l10 -19l{half*.36:.1f} 20Z", PAPER)
        x += int(half*1.45)


def sea(level):
    rect(0, level, W, H-level, TEAL)
    for i in range(7):
        x = -rng.randrange(110)
        y = level+24+i*48
        stroke(f"M{x} {y}" + "q32 -24 64 0t64 0"*9, PAPER, 1.4)
    for i in range(47):
        x = int(W*.32) + rng.randrange(-65, 66)
        rect(x, rng.randint(level, H), rng.randint(22, 86), 3, GOLD)


def city(y):
    for offset, color in [(0, BLUE), (66, INK), (145, NIGHT)]:
        x = -12
        while x < W:
            width = rng.randrange(60, 110)
            roof = y + offset - rng.randint(0, 80)
            rect(x, roof, width+1, H, color)
            rect(x+11, roof-21, 12, 21, color)
            path(f"M{x-5} {roof}l{width//2+5} -30l{width//2+6} 30Z", color)
            for wy in range(roof+10, H, 36):
                for wx in range(x+10, x+width-12, 25):
                    if rng.random() < .38:
                        rect(wx, wy, 11, 18, GOLD if rng.random()<.6 else PEACH)
            x += width


def window():
    for x in (0, W-44):
        rect(x, 0, 44, H, INK)
    rect(0, H-90, W, 90, INK)
    rect(0, H-90, W, 7, GOLD)
    rect(W*.74, 0, 16, H-90, INK)
    rect(0, H*.30, W, 14, INK)


# Nueve páginas. Un movimiento del sol por cada doble página.
sizes = [(900,1200), (900,590), (440,530), (900,648), (900,386),
         (440,1200), (440,386), (440,590)]
frames = [
    dict(shape="polygon", points=[[2,2],[98,2],[98,28],[2,38]]),
    dict(shape="polygon", points=[[2,40],[98,30],[98,67],[2,67]]),
    dict(shape="rounded", rect=dict(x=2,y=69,w=96,h=29,radius=4)),
]
layout = [
    ("splash", [0], "Órbita de papel", "Paper Orbit"),
    ("split-h", [1,1], "La carta", "The letter"),
    ("hero-top-3", [3,2,2], "Al oeste", "Westward"),
    ("cinematic-3", [4,4,4], "El horizonte", "The horizon"),
    ("split-v", [5,5], "Nieve", "Snow"),
    ("grid-2x3", [6]*6, "El eclipse", "The eclipse"),
    ("custom", [(900,450),(900,462),(900,362)], "Un ronquido", "A snore"),
    ("grid-2x2", [7]*4, "La manta", "The blanket"),
    ("hero-bottom-3", [2,2,3], "Por la ventana", "Through the window"),
]


def translate(key, es, en, scale=1):
    for locale, value in [("es", es), ("en", en)]:
        texts[locale][key] = value if scale == 1 else dict(text=value, fontSizeScale=scale)


def say(es, en, effect="none", box=(5, 5, 90, 17), title=False, hotspot=None):
    key = f"{pid}.linea{len(panel['balloons'])+1}"
    translate(key, es, en, 2.2 if title else 1)
    # La respuesta va escrita a mano sobre el alféizar oscuro.
    sobre_fondo = title or hotspot is not None
    style = dict(bgColor=PAPER, textColor=PAPER if sobre_fondo else INK, borderWidth=0,
                 minFontSize=10, maxFontSize=76 if title else 26, align="center")
    balloon = dict(id=key.replace(".", "_"), textKey=key, style=style, fontId="patrickhand",
                   kind="art_region" if sobre_fondo else "caption", effect=effect,
                   rect=dict(zip("xywh", box)), trigger="immediate")
    if hotspot:
        balloon.update(trigger="hotspot", hotspotId=hotspot)
    panel["balloons"].append(balloon)


luces = (TEAL, "#b85847", BLUE, "#20596b", "#759cba", NIGHT, INK, "#7b3644", "#bc693b")
for n, (template, slots, es, en) in enumerate(layout, 1):
    tid = f"hoja{n}"
    translate(tid, es, en)
    page = dict(id=tid, titleKey=tid, template=template, margin=2, gutter=2,
                background=PAPER, panels=[], atmosphere=dict(ambilight=luces[n-1]))
    if n == 5:
        page["atmosphere"]["particles"] = "snow"
    pages.append(page)
    for j, slot in enumerate(slots):
        pid = f"p{n}_{j+1}"
        W,H = sizes[slot] if isinstance(slot,int) else slot
        name = f"assets/images/{pid}.svg"
        art = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" preserveAspectRatio="none">']
        panel = dict(id=pid, slot=j, aspectRatio=f"{W}:{H}", reveal="cut" if n in (1,7,9) else "peek",
                     layers=[dict(id=f"paisaje_{pid}",type="image",src=name,fit="fill")],balloons=[])
        if n == 1:
            sky(NIGHT, TEAL, 180)
            sun(450, 640, 275)
            for r in (290,335,385):
                circle(450,640,r,"none",f'stroke="{PAPER}" opacity=".5" stroke-width="1.5"')
            art.append('<ellipse cx="450" cy="640" rx="577" ry="178" transform="rotate(-27 450 640)" fill="none" stroke="#fff1d2" stroke-width="3"/>')
            hills(1070, BLUE, True)
            city(1080)
            bird(440,665,622,-9,False)
            star(208,333,28)
            star(754,801,22)
            for x in (303,597):
                stroke(f"M{x-85} 248h170", GOLD)
            star(450,248,20,GOLD)
            say("ÓRBITA DE PAPEL","PAPER ORBIT",box=(2,3,96,16),title=True)
        if n == 2:
            sky(PEACH if not j else INK, GOLD if not j else PEACH, j*42)
            city(383)
            window()
            if not j:
                path("M230 455L445 252L687 384L474 505Z",RED)
                stroke("M230 455L528 359L474 505M445 252L528 359L687 384","#ffb371",4)
                say("La abuela dobló mi pregunta.","Grandma folded my question.", "typewriter", (11,5,78,19))
            else:
                bird(430,385,490,7,False)
                say("Le hizo dos alas.","She gave it wings.",box=(18,4,64,17))
        if n == 3:
            sky(INK, PEACH, 40)
            if j == 0:
                sun(223,370,126)
                city(480)
                bird(627,341,303,18)
                say("¿Dónde duerme el sol?","Where does the sun sleep?",box=(10,6,80,17))
            elif j == 1:
                hills(530,TEAL)
                bird(269,279,247,30)
                say("Al oeste…","Westward…",box=(8,5,84,16))
            else:
                sun(103,316,132)
                sea(353)
                bird(245,174,175,-20)
        if n == 4:
            sky([PEACH, BLUE, INK][j], [GOLD, PEACH, BLUE][j], 19*j)
            sun(250-j*45,268+j*66,116)
            sea(275)
            bird(729-208*j,164-j*12,154-j*22,8)
            if j==2:
                say("El sol se hundió sin ruido.","The sun sank without a sound.",box=(31,62,66,29))
        if n == 5:
            sky([BLUE,NIGHT][j],["#a0cdd4",TEAL][j],80)
            circle(119+j*132,330,63,PAPER)
            circle(98+j*132,318,63,[BLUE,INK][j])
            for i in range(4):
                hills(799+188*i-j*129, ["#5793a6",BLUE,INK,NIGHT][i],True)
            for _ in range(163):
                circle(rng.randrange(W),rng.randrange(H),rng.randint(2,5),PAPER)
            bird(226,625-j*178,225,47)
            if j==0:
                say("La pajarita subió.","The paper bird flew higher.",box=(6,5,88,14))
            else:
                say("Y subió.","And higher.",box=(6,73,88,12))
        if n == 6:
            # Tres tiempos de dos viñetas para el eclipse en Escenario.
            # En la página se mantienen las seis fases de derecha a izquierda.
            panel.update(beatId=f"eclipse_{1+j//2}", beatLayout="row", reveal="cut")
            sky(NIGHT, INK, 22)
            sun(220,193,101)
            circle(440-j*44,193,104,NIGHT)
            circle(220,193,104,"none",f'stroke="{GOLD}" stroke-width="{2+j}"')
            angle = j*pi/5
            bird(220+161*cos(angle),193-138*sin(angle),90,45-18*j,False)
            if j==5:
                star(216,88,25)
                star(229,77,9)
        if n == 7:
            panel.pop("slot")
            panel["frame"]=frames[j]
            sky(INK if j!=1 else NIGHT,NIGHT if j!=1 else BLUE,58)
            if j==0:
                bird(648,209,211,-23)
                say("En la sombra del mundo…","In the shadow of the world…",box=(6,31,51,28))
            elif j==1:
                for i in range(6):
                    stroke(f"M{-90+i*46} 125q440 169 0 352",GOLD,3+i*1.1)
                bird(689,258,289,-15)
                say("…oyó un ronquido.","…it heard a snore.", "tremble", (4,43,48,31))
            else:
                sun(290,182,134,True)
                bird(710,231,134,-23)
                say("Zzz…","Zzz…","pulse",(49,13,26,30),True)
        if n == 8:
            sky(NIGHT, BLUE, 43)
            if j < 2:
                sun(220,449,95,True)
                if j == 0:
                    bird(228,253,269,-10)
                    say("El sol tiritaba.","The sun was shivering.",box=(6,4,88,18))
                else:
                    path("M47 281L195 190L408 262L230 323Z",RED)
                    stroke("M47 281L264 237L230 323M195 190L264 237L408 262","#ffac73",3)
                    say("La carta se abrió…","The letter unfolded…",box=(6,5,88,18))
            else:
                sun(220,276,147,True)
                path("M-5 376Q240 319 445 355V599H-5Z",RED)
                for k in range(9):
                    path(f"M{k*60-62} 416l50 -42l50 42l-50 67Z","#cc2334")
                    star(54*k,523,16,GOLD)
                if j==2:
                    say("…y lo arropó.","…and tucked it in.",box=(6,3,88,15))
                else:
                    star(53,92,28,GOLD)
                    star(92,54,9)
                    say("Hasta el alba.","Until dawn.",box=(9,68,82,17))
        if n == 9:
            sky([BLUE,PEACH,PEACH][j],GOLD,12)
            if j==0:
                sun(195,384,145,True,True)
                city(473)
                say("¿Y mi respuesta?","And my answer?",box=(6,5,88,20))
            elif j==1:
                sun(311,422,100)
                city(488)
                bird(218,242,282,15)
            else:
                sun(241,317,147,True,True)
                city(527)
                window()
                bird(539,470,349,-4,False)
                say("Llegó por la ventana. Aún estaba tibia.","It came through the window, still warm.",
                    box=(7,4,86,19))
                translate("abrir_carta", "Desdobla la respuesta del sol", "Unfold the sun’s reply")
                panel["hotspots"] = [
                    dict(id="carta", shape="rect", rect=dict(x=41, y=53, w=38, h=32),
                         cursor="inspect", labelKey="abrir_carta", visual="pulse", glowColor=PAPER,
                         condition=dict(var="leida", op="eq", value=False),
                         actions=[dict(type="set", var="leida", value=True)])
                ]
                say("«Donde tú me arropes».", "“Wherever you tuck me in.”",
                    "typewriter", (4,87,92,12), hotspot="carta")
        art.append("</svg>")
        (ROOT/name).write_text("\n".join(art), encoding="utf-8")
        page["panels"].append(panel)


comic_id = "org.cbx.demo.orbita-de-papel"
put("comic.json", dict(cbxVersion="1.0", id=comic_id,
    metadata=dict(title="Órbita de papel", genres=["poesía", "fantasía"],
                  coverAsset="assets/images/p1_1.svg",license="CC-BY-4.0",
                  summary="Una pajarita busca dónde duerme el sol. Sigue su vuelo de derecha a izquierda."),
    reading=dict(direction="rtl",defaultView="double",defaultLocale="es",locales=["es","en"],pageAspectRatio="3:4"),
    initialState=dict(leida=False),
    fonts=[dict(id="patrickhand", family="Patrick Hand", src="assets/fonts/PatrickHand.ttf",
                weight="400", style="normal")],
    pages=pages))
for code, label in [("es", "Español"), ("en", "English")]:
    put(f"locales/{code}.json", dict(cbxLocaleVersion="1.0", comicId=comic_id,
        locale=code, label=label, direction="ltr", metadata=dict(title=texts[code]["hoja1"]), strings=texts[code]))
