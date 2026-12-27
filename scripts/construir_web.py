"""Construye dist/web: una carpeta estática con la página, el lector instalable y los cómics.

python3 scripts/construir_web.py
Se puede subir tal cual a cualquier alojamiento con HTTPS. Requiere rsvg-convert para los iconos.
"""
import hashlib
import json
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
    for f in ("index.html", "app.webmanifest"):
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
    ficheros = sorted(p for p in destino.rglob("*") if p.is_file() and p.suffix not in {".cbx", ".cbxl"})
    lista = json.dumps(["./" if p == destino / "index.html" else "./" + p.relative_to(destino).as_posix() for p in ficheros])
    servicio_js = (WEB / "sw.js").read_text(encoding="utf-8").replace("__FILES__", lista)
    huella = hashlib.sha256(servicio_js.encode("utf-8"))
    for fichero in ficheros:
        huella.update(fichero.read_bytes())
    (destino / "sw.js").write_text(servicio_js.replace("__VERSION__", huella.hexdigest()[:12]), encoding="utf-8")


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
