"""Empaqueta el lector y los cómics de ejemplo en un único HTML sin servidor."""
import base64
import json
import mimetypes
import re
import subprocess
import zipfile
from pathlib import Path

from catalogo import COMICS, traducciones

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"
UI = ROOT / "apps/cbx-reader/ui"
DESIGN = ROOT / "scripts/galeria"
BOOKS = [(slug, genero, encuadre, guia) for slug, genero, encuadre, guia, _ in COMICS]


def b64(data):
    return base64.b64encode(data).decode("ascii")


def safe_json(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":")).replace("<", r"\u003c")


def module_map():
    imports = {}
    for path in sorted((UI / "src").glob("*.js")):
        code = path.read_text().replace('from "./', 'from "cbx-reader/')
        imports["cbx-reader/" + path.name] = "data:text/javascript;base64," + b64(code.encode())
    for uri in imports.values():
        text = base64.b64decode(uri.split(",", 1)[1]).decode()
        for spec in re.findall(r'from "([^"]+\.js)"', text):
            if spec not in imports:
                raise ValueError(f"Falta el módulo {spec}")
    return {"imports": imports}


def package():
    paths = [DIST / (slug + ".cbx") for slug, *_ in BOOKS]
    command = ["cargo", "run", "--quiet", "--offline", "--locked", "-p", "cbx-core",
               "--example", "demo_session", "--", *paths]
    rows = subprocess.check_output(command, cwd=ROOT, text=True).splitlines()
    shared = {}

    def reference(match):
        key = match.group()
        return f"CBX_SHARED_{shared.setdefault(key, len(shared))}"

    result = []
    for path, row, (slug, mode, position, guide) in zip(paths, rows, BOOKS, strict=True):
        book = json.loads(row)
        assets = {}
        with zipfile.ZipFile(path) as archive:
            for name in archive.namelist():
                if not name.startswith(("assets/", "thumbs/", "fonts/")) or name.endswith("/"):
                    continue
                mime = mimetypes.guess_type(name)[0] or "application/octet-stream"
                data = archive.read(name)
                if mime == "image/svg+xml":
                    # Cuatro ventanas de una sola plancha comparten los bytes del PNG.
                    xml = re.sub(r"(?<=base64,)[A-Za-z0-9+/=]{10000,}", reference, data.decode())
                    assets[name] = dict(mime=mime, xml=xml)
                else:
                    assets[name] = dict(mime=mime, b64=b64(data))
        book.update(slug=slug, mode=mode, position=position, guide=guide,
                    textos=traducciones(slug), assets=assets)
        result.append(book)
    return result, list(shared)


def main():
    books, shared = package()
    html = (UI / "index.html").read_text()
    html = html.replace("<title>CBX Reader", f"<title>{len(books)} historias · CBX Reader")
    html = re.sub(r'<link rel="stylesheet" href="\./(styles/[^"]+)" />',
                  lambda m: "<style>" + (UI / m[1]).read_text() + "</style>", html)
    html = html.replace("</head>", "<style>" + (DESIGN / "portada.css").read_text() + "</style>"
                        + '<script type="importmap">' + safe_json(module_map()) + "</script></head>")
    html = html.replace('<div id="app">', (DESIGN / "portada.html").read_text() + '<div id="app" hidden>')
    html = html.replace('<script type="module" src="./src/app.js"></script>',
                        '<script type="application/json" id="coleccion">' + safe_json(books)
                        + '</script><script type="application/json" id="laminas">' + safe_json(shared)
                        + '</script><script type="module">' + (DESIGN / "portada.js").read_text() + '</script>')
    html = html.replace("./pliegue.svg", "data:image/svg+xml;base64," + b64((UI / "pliegue.svg").read_bytes()))
    out = DIST / "demos.html"
    out.write_text(html)
    print(f"{out} · {len(books)} historias · {out.stat().st_size/1048576:.1f} MiB")


if __name__ == "__main__":
    main()
