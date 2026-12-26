"""Comprueba los paquetes de las demos CBX y muestra qué declara cada historia.

python3 qa/validar_demos.py
python3 qa/validar_demos.py qa/fixtures/neon-rain.cbx dist/luz-de-noche.cbx
"""

import argparse
import json
import sys
import textwrap
import zipfile
import zlib
from itertools import zip_longest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from catalogo import COMICS

DIST = ROOT / "dist"
DEMOS = tuple(entry[0] for entry in COMICS)

# Retirados de la colección. Cubren las variantes del formato que ya no usa ningún cómic publicado.
FIXTURES = Path(__file__).resolve().parent / "fixtures"
RETIRADOS = ("neon-rain", "estacion-cero", "tinta-y-llave", "orbita-de-papel", "pulso")

# Vocabulario CBX 1.0 de crates/cbx-core/src/models.rs y locale.rs.
FEATURES = {
    "Composición": "escenas páginas",
    "Vista inicial": "stage paged double scroll",
    "Dirección": "ltr rtl",
    "Plantillas": ("splash split-h split-v cinematic-3 grid-2x2 grid-2x3 "
                   "hero-top-3 hero-bottom-3 manga-4-diagonal custom"),
    "Marcos propios": "rect rounded polygon",
    "Revelado": "peek cut",
    "Arte": "sketch inks paralaje breakout",
    "Ajuste de imagen": "cover contain fill",
    "Idiomas": "bilingüe CBXL nota altAsset fontOverrides",
    "Texto": "fuente speech thought shout whisper caption sfx art_region",
    "Aparición": "immediate step hotspot",
    "Efectos de texto": "tremble pulse slam typewriter",
    "Zonas táctiles": "rect polygon layer",
    "Interacción": "slider flap flashlight widget decisiones",
    "Acciones": "set toggle add",
    "Condiciones": "all any eq neq gt gte lt lte",
    "Sonido": "ambient music fundido efectos",
    "Vídeo": "loop once pingpong scrub",
    "Transición": "fade slide zoom flash shake iris",
    "Cámara": "cámara",
    "Atmósfera": "luz vibración rain snow embers fog",
}
ASSET_KEYS = {"coverAsset", "image", "src", "sketch", "inks", "openSrc", "revealSrc",
              "poster", "entry", "altAsset", "sfx"}
TEXT_KEYS = {"titleKey", "labelKey", "promptKey", "textKey"}


def objects(value):
    """Recorre objetos de un manifiesto, incluidas condiciones anidadas."""
    if isinstance(value, dict):
        yield value
        for key, child in value.items():
            if key not in {"params", "initialState", "strings", "fontOverrides"}:
                yield from objects(child)
    elif isinstance(value, list):
        for child in value:
            yield from objects(child)


def read_package(path, language=False):
    """Comprueba el ZIP sin extraerlo. Devuelve manifiesto, idiomas y recursos."""
    with zipfile.ZipFile(path) as book:
        names = book.namelist()
        mime = b"application/vnd.cbxl+zip" if language else b"application/vnd.cbx+zip"
        if len(set(names)) != len(names):
            raise ValueError(f"{path.name} contiene entradas duplicadas")
        if (names[:1] != ["mimetype"] or
                book.getinfo("mimetype").compress_type != zipfile.ZIP_STORED or
                book.read("mimetype") != mime):
            raise ValueError(f"cabecera mimetype incorrecta en {path.name}")
        damaged = book.testzip()
        if damaged:
            raise ValueError(f"CRC incorrecto en {path.name}, recurso {damaged}")
        assets = {n for n in names if n.startswith(("assets/", "fonts/")) and book.getinfo(n).file_size}
        if language:
            return None, [json.loads(book.read("locale.json"))], assets
        locales = [json.loads(book.read(n)) for n in names
                   if n.startswith("locales/") and n.endswith(".json")]
        return json.loads(book.read("comic.json")), locales, assets


def require_all(expected, found, description):
    missing = set(expected) - set(found)
    if missing:
        raise ValueError(f"{description} — faltan {', '.join(sorted(missing))}")


def inspect(path):
    comic, locales, assets = read_package(path)
    reading = comic["reading"]
    if comic["cbxVersion"] != "1.0":
        raise ValueError("se esperaba CBX 1.0")
    require_all([reading["defaultLocale"], *reading["locales"]],
                {loc["locale"] for loc in locales}, "idiomas internos")
    nodes = list(objects(comic))
    refs = {value for obj in nodes for key, value in obj.items()
            if key in ASSET_KEYS and isinstance(value, str)}
    keys = {value for obj in nodes for key, value in obj.items() if key in TEXT_KEYS}
    require_all(refs, assets, "recursos del cómic ausentes o vacíos")

    features = {group: set() for group in FEATURES}

    def add(group, *values):
        features[group].update(v for v in values if v and v != "none")

    langs = []
    packs = [(loc, assets, False) for loc in locales]
    for sidecar in sorted(path.parent.glob(f"{path.stem}.*.cbxl")):
        _, translations, extra = read_package(sidecar, language=True)
        packs.extend((loc, extra, True) for loc in translations)
    for loc, resources, external in packs:
        code = loc["locale"]
        if loc.get("comicId", comic["id"]) != comic["id"]:
            raise ValueError(f"la traducción {code} pertenece a otra obra")
        if code in langs:
            raise ValueError(f"idioma duplicado en la demo — {code}")
        langs.append(code)
        strings = loc["strings"]
        translated = {key for key, value in strings.items()
                      if (value.get("text", "") if isinstance(value, dict) else value).strip()}
        require_all(keys, translated, f"textos en {code}")
        overrides = loc.get("fontOverrides", {})
        localized = set(overrides.values())
        if overrides:
            add("Idiomas", "fontOverrides")
        for entry in strings.values():
            if isinstance(entry, dict):
                if entry.get("altAsset"):
                    localized.add(entry["altAsset"])
                    add("Idiomas", "altAsset")
                if entry.get("note"):
                    add("Idiomas", "nota")
        require_all(localized, resources, f"recursos en {code} ausentes o vacíos")
        if external:
            add("Idiomas", "CBXL")
        else:
            refs.update(localized)
    if len(langs) > 1:
        add("Idiomas", "bilingüe")

    pages = comic.get("pages", [])
    scenes = comic.get("scenes", [])
    panels = [p for section in pages + scenes for p in section["panels"]]
    if not panels:
        raise ValueError("no hay viñetas")
    if pages:
        add("Composición", "páginas")
    if scenes:
        add("Composición", "escenas")
    add("Vista inicial", reading.get("defaultView", "stage"))
    add("Dirección", reading.get("direction", "ltr"))
    for page in pages:
        add("Plantillas", page.get("template", "custom"))
    for panel in panels:
        add("Revelado", panel.get("reveal", "peek"))
        add("Transición", panel.get("transition"))
        if panel.get("camera"):
            add("Cámara", "cámara")
        if panel.get("frame"):
            add("Marcos propios", panel["frame"].get("shape", "rect"))
        if panel.get("choices", {}).get("options"):
            add("Interacción", "decisiones")
        if panel.get("sfx"):
            add("Sonido", "efectos")
        for h in panel.get("hotspots", []):
            add("Zonas táctiles", h.get("shape", "rect"))
        for b in panel.get("balloons", []):
            add("Texto", b.get("kind", "speech"))
            add("Aparición", b.get("trigger", "immediate"))
            add("Efectos de texto", b.get("effect"))
            if b.get("fontId"):
                require_all([b["fontId"]], {f["id"] for f in comic.get("fonts", [])}, "fuentes")
                add("Texto", "fuente")
        for layer in panel.get("layers", []):
            kind = layer["type"]
            if kind in {"video", "widget"} and not layer.get("poster"):
                raise ValueError(f"falta el cartel estático de {layer['id']}")
            if kind == "video":
                add("Vídeo", layer.get("playback", "loop"))
            if kind in {"image", "video"}:
                add("Ajuste de imagen", layer.get("fit", "cover"))
            if kind == "interactive_popup":
                add("Interacción", layer["mechanic"])
            if kind == "widget":
                add("Interacción", "widget")

    for track in comic.get("audioTracks", []):
        add("Sonido", track.get("kind", "ambient"))
        if track.get("fadeInMs") or track.get("fadeOutMs"):
            add("Sonido", "fundido")
    for obj in nodes:
        if isinstance(obj.get("sfx"), str):
            add("Sonido", "efectos")
        if obj.get("altSrc"):
            add("Arte", *obj["altSrc"])
        if obj.get("parallaxDepth"):
            add("Arte", "paralaje")
        if obj.get("breakout"):
            add("Arte", "breakout")
        if "var" in obj:
            add("Acciones", obj.get("type"))
            add("Condiciones", obj.get("op"))
        add("Condiciones", *({"all", "any"} & obj.keys()))
        atmo = obj.get("atmosphere", {})
        add("Atmósfera", atmo.get("particles"))
        if atmo.get("ambilight"):
            add("Atmósfera", "luz")
        if atmo.get("haptics"):
            add("Atmósfera", "vibración")

    info = (f"{comic['metadata']['title']} · {len(panels)} viñetas · "
            f"{', '.join(langs)} · {len(refs)} recursos referenciados en el CBX")
    return comic["id"], info, features


def show_table(books):
    print("\nCobertura declarada en los archivos. La reproducción se comprueba en el lector.")
    rows = [["Función", *[str(i) for i in range(1, len(books) + 1)], "Sin ejemplo"]]
    gaps = 0
    for group, variants in FEATURES.items():
        values = variants.split()
        columns = [book[group] for book in books]
        missing = set(values).difference(*columns)
        gaps += len(missing)
        rows.append([group, *[", ".join(v for v in values if v in col) or "—"
                              for col in columns + [missing]]])
    widths = [min(20, max(map(len, col))) for col in zip(*rows)]
    for i, row in enumerate(rows):
        lines = [textwrap.wrap(cell, width=w, break_on_hyphens=False)
                 for cell, w in zip(row, widths)]
        for line in zip_longest(*lines, fillvalue=""):
            print(" | ".join(cell.ljust(w) for cell, w in zip(line, widths)).rstrip())
        if i == 0:
            print("-+-".join("-" * w for w in widths))
    print(f"Variantes sin ejemplo en esta selección — {gaps}")
    return gaps


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("obras", type=Path, nargs="*", help="Archivos .cbx. Por defecto, todas las demos de dist.")
    parser.add_argument("--exigir-cobertura", action="store_true",
                        help="Devuelve error si queda una variante sin ejemplo.")
    args = parser.parse_args()
    books, ids = [], set()
    errors = 0
    for path in args.obras or [DIST / f"{name}.cbx" for name in DEMOS] + [FIXTURES / f"{name}.cbx" for name in RETIRADOS]:
        try:
            if not path.is_file():
                raise ValueError(f"no se encontró el archivo {path}")
            comic_id, info, features = inspect(path)
            if comic_id in ids:
                raise ValueError(f"identificador de obra duplicado — {comic_id}")
        except (OSError, zipfile.BadZipFile, zlib.error, KeyError, ValueError, TypeError,
                RuntimeError, AttributeError) as exc:
            print(f"ERROR · {path.name} · {exc}", file=sys.stderr)
            errors += 1
            continue
        ids.add(comic_id)
        books.append(features)
        print(f"{len(books)}. {path.name} · {info}")
    gaps = show_table(books) if books else 0
    return int(bool(errors or (args.exigir_cobertura and gaps)))


if __name__ == "__main__":
    sys.exit(main())
