"""Herramientas comunes para montar los cómics ilustrados y sus bocetos SVG.

Cada cómic tiene su propio `fuentes/generar.py`, que importa este módulo,
elige las viñetas WebP disponibles y escribe el manifiesto y los idiomas.
"""
import json
import math
import shutil
from pathlib import Path
from random import Random

TALLER = Path(__file__).resolve().parent
RAIZ = TALLER.parents[1]


# ---------- piezas SVG: todas devuelven texto ----------
def attrs(**kw):
    return "".join(f' {k.rstrip("_").replace("_", "-")}="{v}"' for k, v in kw.items() if v is not None)


def P(d, fill="none", stroke=None, w=None, stroke_width=None, **kw):
    w = w if w is not None else stroke_width
    if stroke:
        kw.setdefault("stroke_linecap", "round")
        kw.setdefault("stroke_linejoin", "round")
    return f'<path d="{d}"{attrs(fill=fill, stroke=stroke, stroke_width=w, **kw)}/>'


def L(d, stroke, w=4, **kw):
    return P(d, "none", stroke, w, **kw)


def R(x, y, w, h, fill, rx=None, **kw):
    return f'<rect{attrs(x=x, y=y, width=w, height=h, fill=fill, rx=rx, **kw)}/>'


def C(x, y, r, fill="none", **kw):
    return f'<circle{attrs(cx=x, cy=y, r=r, fill=fill, **kw)}/>'


def E(x, y, rx, ry, fill="none", **kw):
    return f'<ellipse{attrs(cx=x, cy=y, rx=rx, ry=ry, fill=fill, **kw)}/>'


def G(*hijos, x=0, y=0, s=1, rot=0, flip=False, **kw):
    t = f"translate({x} {y})"
    if rot:
        t += f" rotate({rot})"
    if s != 1 or flip:
        t += f" scale({-s if flip else s} {s})"
    return f'<g{attrs(transform=t, **kw)}>{"".join(hijos)}</g>'


def poli(pts, fill="none", **kw):
    return P("M" + "L".join(f"{x:.1f} {y:.1f}" for x, y in pts) + "Z", fill, **kw)


def lin(id_, *paradas, x1=0, y1=0, x2=0, y2=1, units=None):
    st = "".join(f'<stop offset="{o}" stop-color="{c}" stop-opacity="{a}"/>'
                 for o, c, a in [(p + (1,))[:3] for p in paradas])
    return f'<linearGradient{attrs(id=id_, x1=x1, y1=y1, x2=x2, y2=y2, gradientUnits=units)}>{st}</linearGradient>'


def rad(id_, *paradas, cx=.5, cy=.5, r=.5):
    st = "".join(f'<stop offset="{o}" stop-color="{c}" stop-opacity="{a}"/>'
                 for o, c, a in [(p + (1,))[:3] for p in paradas])
    return f'<radialGradient{attrs(id=id_, cx=cx, cy=cy, r=r)}>{st}</radialGradient>'


def trama(id_, color, paso=12, r=3, ang=45):
    """Trama de puntos de imprenta."""
    return (f'<pattern id="{id_}" width="{paso}" height="{paso}" patternUnits="userSpaceOnUse" '
            f'patternTransform="rotate({ang})">{C(paso/2, paso/2, r, color)}</pattern>')


def rayas(id_, color, paso=10, grosor=3, ang=45):
    return (f'<pattern id="{id_}" width="{paso}" height="{paso}" patternUnits="userSpaceOnUse" '
            f'patternTransform="rotate({ang})">{R(0, 0, grosor, paso, color)}</pattern>')


def desenfoque(id_, d):
    return f'<filter id="{id_}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="{d}"/></filter>'


def recorte(id_, *formas):
    return f'<clipPath id="{id_}">{"".join(formas)}</clipPath>'


def velocidad(cx, cy, r0, r1, n, color, rng, ancho=.018, op=1):
    """Líneas de velocidad radiales de manga."""
    out = []
    for i in range(n):
        a = (i + rng.random() * .8) / n * math.tau
        w = ancho * (.35 + rng.random())
        r = r0 * (.82 + rng.random() * .5)
        out.append(f"M{cx+math.cos(a)*r:.0f} {cy+math.sin(a)*r:.0f}"
                   f"L{cx+math.cos(a-w)*r1:.0f} {cy+math.sin(a-w)*r1:.0f}"
                   f"L{cx+math.cos(a+w)*r1:.0f} {cy+math.sin(a+w)*r1:.0f}Z")
    return P("".join(out), color, opacity=op)


def estallido(cx, cy, rx, ry, n, fill, rng=None, fondo=.68, **kw):
    pts = []
    for i in range(n * 2):
        a = i / (n * 2) * math.tau
        k = 1 if i % 2 == 0 else fondo
        if rng:
            k *= .88 + rng.random() * .24
        pts.append((cx + math.cos(a) * rx * k, cy + math.sin(a) * ry * k))
    return poli(pts, fill, **kw)


def lluvia(w, h, n, color, rng, largo=70, ang=.22, op=.45, grosor=2):
    d = "".join(f"M{x:.0f} {y:.0f}l{-largo_i*ang:.0f} {largo_i:.0f}"
                for x, y, largo_i in ((rng.uniform(0, w * 1.1), rng.uniform(-60, h), largo * rng.uniform(.5, 1.3))
                                      for _ in range(n)))
    return L(d, color, grosor, opacity=op)


def aguja(cx, cy, r, ang, color, w):
    """Aguja de reloj: 0 grados apunta a las doce."""
    a = math.radians(ang - 90)
    return L(f"M{cx - math.cos(a)*r*.16:.1f} {cy - math.sin(a)*r*.16:.1f}"
             f"L{cx + math.cos(a)*r:.1f} {cy + math.sin(a)*r:.1f}", color, w)


def esfera(cx, cy, r, hora, minuto, cara="#f4e4c1", borde="#b98338", tinta="#1a1620", numeros=True, w=None):
    """Reloj dibujado con la hora exacta que pide el guion."""
    w = w or r * .05
    out = [C(cx, cy, r * 1.12, borde), C(cx, cy, r * 1.03, tinta), C(cx, cy, r, cara)]
    for i in range(60 if r > 90 else 12):
        paso = 6 if r > 90 else 30
        a = math.radians(i * paso)
        grande = r <= 90 or i % 5 == 0
        r0 = r * (.82 if grande else .9)
        out.append(L(f"M{cx+math.sin(a)*r0:.1f} {cy-math.cos(a)*r0:.1f}"
                     f"L{cx+math.sin(a)*r*.95:.1f} {cy-math.cos(a)*r*.95:.1f}",
                     tinta, w * (1 if grande else .4)))
    if numeros and r > 60:
        for i in range(1, 13):
            a = math.radians(i * 30)
            out.append(f'<text{attrs(x=round(cx+math.sin(a)*r*.68, 1), y=round(cy-math.cos(a)*r*.68+r*.075, 1), text_anchor="middle", font_family="Georgia,Liberation Serif,serif", font_weight="bold", font_size=round(r*.2, 1), fill=tinta)}>{i}</text>')
    out += [aguja(cx, cy, r * .5, (hora % 12 + minuto / 60) * 30, tinta, w * 1.9),
            aguja(cx, cy, r * .78, minuto * 6, tinta, w * 1.2), C(cx, cy, w * 1.7, borde)]
    return "".join(out)


# ---------- proyecto CBX ----------
class Comic:
    """Reúne viñetas y guion bilingüe, conservando las traducciones del taller."""

    def __init__(self, carpeta, id_, titulo, titulo_en, resumen, generos, vista, proporcion,
                 direccion="ltr", portada=None, fuentes=("ComicNeue-Bold",), estado=None, semilla=7):
        self.dir = Path(carpeta)
        self.rng = Random(semilla)
        self.id = id_
        for sub in ("assets/images", "assets/fonts", "locales"):
            (self.dir / sub).mkdir(parents=True, exist_ok=True)
        self.textos = {"es": {}, "en": {}}
        self.titulos = {"es": titulo, "en": titulo_en}
        self.m = {
            "$schema": "../../schemas/cbx.schema.json", "cbxVersion": "1.0", "id": id_,
            "metadata": {"title": titulo, "summary": resumen, "genres": generos,
                         "coverAsset": portada, "license": "CC-BY-4.0"},
            "reading": {"direction": direccion, "defaultView": vista, "defaultLocale": "es",
                        "locales": ["es", "en"], "pageAspectRatio": proporcion},
            "fonts": [], "initialState": estado or {}, "audioTracks": [], "pages": [],
        }
        familias = {"ComicNeue-Bold": "Comic Neue", "PatrickHand": "Patrick Hand"}
        licencias = {"ComicNeue-Bold": "comicneue"}
        for f in fuentes:
            shutil.copy(TALLER / "fuentes" / f"{f}.ttf", self.dir / "assets/fonts" / f"{f}.ttf")
            lic = f"OFL-{licencias.get(f, f.lower())}.txt"
            shutil.copy(TALLER / "fuentes" / lic, self.dir / "assets/fonts" / lic)
            self.m["fonts"].append({"id": f.lower().split("-")[0], "family": familias.get(f, f),
                                    "src": f"assets/fonts/{f}.ttf", "weight": "400", "style": "normal"})

    def dibujo(self, nombre, w, h, *piezas, defs=""):
        ruta = f"assets/images/{nombre}.svg"
        # La edición ilustrada comparte el guion y las capas con el boceto.
        ilustracion = f"assets/images/{nombre}.webp"
        if (self.dir / ilustracion).is_file():
            if self.m["metadata"]["coverAsset"] == ruta:
                self.m["metadata"]["coverAsset"] = ilustracion
            return ilustracion
        (self.dir / ruta).write_text(
            f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}">'
            f'<defs>{defs}</defs>{"".join(piezas)}</svg>\n', encoding="utf-8")
        return ruta

    def t(self, clave, es, en):
        if clave in self.textos["es"]:
            raise ValueError(f"texto repetido: {clave}")
        self.textos["es"][clave], self.textos["en"][clave] = es, en
        return clave

    def globo(self, id_, es, en, x, y, w, h, tipo="speech", cola=None, fuente="comicneue", quien=None,
              paso=None, zona=None, si=None, efecto=None, tam=(11, 26), fondo=None, tinta=None, borde=None,
              giro=None, alinear="center", grosor=None):
        b = {"id": id_, "textKey": self.t(id_, es, en), "kind": tipo,
             "rect": {"x": x, "y": y, "w": w, "h": h}, "fontId": fuente,
             "style": {"minFontSize": tam[0], "maxFontSize": tam[1], "align": alinear}}
        for k, v in (("bgColor", fondo), ("textColor", tinta), ("borderColor", borde),
                     ("rotation", giro), ("borderWidth", grosor)):
            if v is not None:
                b["style"][k] = v
        if quien:
            b["speaker"] = quien
        if cola:
            b["tailTip"] = list(cola)
        if paso:
            b.update(trigger="step", stepIndex=paso)
        if zona:
            b.update(trigger="hotspot", hotspotId=zona)
        if si:
            b["condition"] = si
        if efecto:
            b["effect"] = efecto
        return b

    def zona(self, id_, es, en, x, y, w, h, acciones=None, ir=None, si=None, visual="glow",
             color="#ffcf7a", sfx=None):
        z = {"id": id_, "shape": "rect", "rect": {"x": x, "y": y, "w": w, "h": h}, "visual": visual,
             "glowColor": color, "labelKey": self.t(id_, es, en), "actions": acciones or []}
        if ir:
            z["goto"] = ir
        if si:
            z["condition"] = si
        if sfx:
            z["sfx"] = sfx
        return z

    def opcion(self, id_, es, en, ir, acciones=None, si=None):
        o = {"id": id_, "labelKey": self.t(id_, es, en), "actions": acciones or [], "goto": ir}
        if si:
            o["condition"] = si
        return o

    def pagina(self, id_, es, en, *vinetas, plantilla="splash", fondo="#000", margen=0, calle=0, ambiente=None):
        self.m["pages"].append({
            "id": id_, "titleKey": self.t("titulo." + id_, es, en), "template": plantilla,
            "margin": margen, "gutter": calle, "background": fondo,
            "atmosphere": ambiente or {}, "panels": list(vinetas)})

    def guardar(self):
        for k in ("initialState", "audioTracks", "fonts"):
            if not self.m[k]:
                del self.m[k]
        escribir = lambda ruta, d: (self.dir / ruta).write_text(
            json.dumps(d, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
        # No borrar el trabajo de traducción al regenerar la edición ilustrada.
        metadatos = {}
        disponibles = self.m["reading"]["locales"]
        for ruta in sorted((self.dir / "locales").glob("*.json")):
            pack = json.loads(ruta.read_text(encoding="utf-8"))
            if pack.get("comicId", self.id) != self.id:
                continue
            codigo = pack["locale"]
            if codigo in self.textos:
                metadatos[codigo] = pack.get("metadata", {})
                for k, valor in pack["strings"].items():
                    if k.startswith("speaker."):
                        self.textos[codigo].setdefault(k, valor)
            elif codigo not in disponibles:
                disponibles.append(codigo)
        escribir("comic.json", self.m)
        for cod, nombre in (("es", "Español"), ("en", "English")):
            escribir(f"locales/{cod}.json", {
                "$schema": "../../../schemas/cbxl.schema.json", "cbxLocaleVersion": "1.0",
                "comicId": self.id, "locale": cod, "label": nombre,
                "metadata": {**metadatos.get(cod, {}), "title": self.titulos[cod]}, "strings": self.textos[cod]})
        n = sum(len(p["panels"]) for p in self.m["pages"])
        print(f"{self.titulos['es']}: {len(self.m['pages'])} páginas, {n} viñetas")


def img(id_, src, rect=None, si=None, **kw):
    c = {"id": id_, "type": "image", "src": src, **kw}
    if rect:
        c["rect"] = dict(zip("xywh", rect))
    if si:
        c["condition"] = si
    return c


def vineta(id_, capas, globos=(), aspecto="4:3", zonas=(), opciones=None, pregunta=None, marco=None,
           hueco=None, si=None, **kw):
    v = {"id": id_, "aspectRatio": aspecto, "reveal": "cut", "layers": capas, "balloons": list(globos), **kw}
    if zonas:
        v["hotspots"] = list(zonas)
    if opciones:
        v["choices"] = {"options": opciones}
        if pregunta:
            v["choices"]["promptKey"] = pregunta
    if marco:
        v["frame"] = marco
    if hueco is not None:
        v["slot"] = hueco
    if si:
        v["condition"] = si
    return v


def camara(x, y, zoom, ms=6000):
    """Empieza en un detalle y se abre hasta la viñeta completa, donde encajan los rabillos."""
    return {"from": {"x": x, "y": y, "zoom": zoom}, "durationMs": ms}


def suena(nombre, volumen=.8, paso=None):
    s = {"id": "s_" + nombre, "src": f"assets/audio/{nombre}.mp3", "volume": volumen}
    if paso:
        s.update(trigger="step", stepIndex=paso)
    return [s]


def eq(var, valor=True):
    return {"var": var, "op": "eq", "value": valor}


def todas(*c):
    return {"all": list(c)}


def fijar(var, valor=True):
    return {"type": "set", "var": var, "value": valor}
