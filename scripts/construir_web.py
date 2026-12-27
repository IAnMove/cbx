"""Construye dist/web: una carpeta estática con la página, el lector instalable y los cómics.

python3 scripts/construir_web.py
Se puede subir tal cual a cualquier alojamiento con HTTPS. Requiere rsvg-convert para los iconos.
"""
import base64
import hashlib
import json
import re
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from catalogo import COMICS, traducciones as textos_catalogo  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
UI, WEB, DIST = ROOT / "apps/cbx-reader/ui", ROOT / "apps/cbx-reader/web", ROOT / "dist"


def lector(destino):
    """Copia el lector y su catálogo. Android empaqueta esta misma carpeta."""
    for sub in ("src", "styles"):
        shutil.copytree(UI / sub, destino / sub)
    for f in ("index.html", "app.webmanifest", "updates.js"):
        shutil.copy(WEB / f, destino / f)
    for f in ("pliegue.svg", "pliegue-entero.svg"):
        shutil.copy(UI / f, destino / f)
    (destino / "iconos").mkdir()
    icono = (WEB / "icono.svg").read_text().replace("<!-- PLIEGUE -->", (UI / "pliegue.svg").read_text())
    for n in (180, 192, 512):
        subprocess.run(["rsvg-convert", "-w", str(n), "-o", destino / f"iconos/{n}.png"], input=icono.encode(), check=True)
    libros = destino / "comics"
    libros.mkdir()
    catalogo = []
    for slug, genero, encuadre, guia, resumen in COMICS:
        archivo = DIST / f"{slug}.cbx"
        shutil.copy(archivo, libros / archivo.name)
        with zipfile.ZipFile(archivo) as z:
            m = json.loads(z.read("comic.json"))
            titulos = {}
            for nombre in z.namelist():
                if nombre.startswith("locales/") and nombre.endswith(".json"):
                    pack = json.loads(z.read(nombre))
                    titulos[pack["locale"]] = pack.get("metadata", {}).get("title") or m["metadata"]["title"]
            portada = m["metadata"].get("coverAsset") or m["pages"][0]["panels"][0]["layers"][0]["src"]
            original = z.read(portada)
        # Miniatura ligera: algunas portadas pesan varios megas.
        if portada.lower().endswith(".svg"):
            original = subprocess.run(["rsvg-convert", "-w", "720", "--unlimited"],
                                      input=original, stdout=subprocess.PIPE, check=True).stdout
        subprocess.run(["magick", "-", "-resize", "720x>", "-strip", "-quality", "84", libros / f"{slug}.jpg"],
                       input=original, check=True)
        traducciones = []
        idiomas = list(m["reading"]["locales"])
        for t in sorted(DIST.glob(f"{slug}.*.cbxl")):
            with zipfile.ZipFile(t) as z:
                traduccion = json.loads(z.read("locale.json"))
            if traduccion.get("comicId", m["id"]) != m["id"]:
                raise ValueError(f"{t.name} pertenece a otra obra")
            traducciones.append(t.name)
            if traduccion["locale"] not in idiomas:
                idiomas.append(traduccion["locale"])
            shutil.copy(t, libros / t.name)
        version = hashlib.sha256(archivo.read_bytes()).hexdigest()[:20]
        catalogo.append(dict(archivo=archivo.name, version=version, portada=f"{slug}.jpg", titulo=m["metadata"]["title"], genero=genero,
                             encuadre=encuadre, resumen=resumen, guia=guia, vista=m["reading"].get("defaultView", "stage"),
                             textos=textos_catalogo(slug), titulos=titulos,
                             idiomas=idiomas, traducciones=traducciones, paginas=len(m.get("pages", []) or m["scenes"])))
    (libros / "catalogo.json").write_text(json.dumps(catalogo, ensure_ascii=False, indent=1), encoding="utf-8")
    return catalogo


def servicio(destino):
    """Una revisión reproducible. El HTML y el trabajador deben anunciar la misma."""
    servicio_js = (WEB / "sw.js").read_text(encoding="utf-8")
    indice = destino / "index.html"
    html = re.sub(r'(<meta name="cbx-version" content=")[^"]+', r'\g<1>__VERSION__',
                  indice.read_text(encoding="utf-8"))
    recursos = {}
    for fichero in sorted(destino.rglob("*")):
        if (fichero.is_file() and fichero not in (indice, destino / "sw.js")
                and fichero.suffix not in {".cbx", ".cbxl"}):
            recursos["./" + fichero.relative_to(destino).as_posix()] = fichero.read_bytes()
    huella = hashlib.sha256(servicio_js.encode("utf-8"))
    huella.update(html.encode("utf-8"))
    for nombre, contenido in recursos.items():
        huella.update(nombre.encode("utf-8"))
        huella.update(hashlib.sha256(contenido).digest())
    version = huella.hexdigest()[:16]
    html = html.replace("__VERSION__", version)
    indice.write_text(html, encoding="utf-8")
    archivos = {nombre: "sha256-" + base64.b64encode(hashlib.sha256(contenido).digest()).decode("ascii")
                for nombre, contenido in recursos.items()}
    script = servicio_js.replace("__FILES__", json.dumps(archivos)).replace("__VERSION__", version)
    (destino / "sw.js").write_text(script.replace("__INDEX__", json.dumps(html)), encoding="utf-8")


def main():
    salida = DIST / "web"
    if salida.exists():
        if not (salida / ".cbx-web").exists():
            sys.exit(f"{salida} existe y no la creó este script. Muévela antes de continuar.")
        shutil.rmtree(salida)
    salida.mkdir(parents=True)
    (salida / ".cbx-web").write_text("Carpeta generada por scripts/construir_web.py\n")
    leer = salida / "leer"
    leer.mkdir()
    catalogo = lector(leer)
    servicio(leer)
    sitio = ROOT / "site/construir.py"
    if sitio.exists():
        subprocess.run([sys.executable, sitio, salida], check=True)
    else:
        (salida / "index.html").write_text(
            '<!doctype html><html lang="es"><meta charset="utf-8"><title>CBX Reader</title>'
            '<meta http-equiv="refresh" content="0;url=./leer/"><a href="./leer/">Abrir CBX Reader</a></html>\n',
            encoding="utf-8")
    total = sum(p.stat().st_size for p in salida.rglob("*") if p.is_file())
    print(f"{salida} · {len(catalogo)} cómics · {total/1048576:.1f} MiB")


if __name__ == "__main__":
    main()
