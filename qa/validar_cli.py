"""Comprobaciones de regresión para CBX. Solo escribe en carpetas temporales.

Desde la raíz, tras compilar la CLI, ejecutar python3 qa/validar_cli.py.
La variable CBX_BIN permite seleccionar otro ejecutable.
"""

import json
import os
import shutil
import subprocess
import tempfile
import unittest
import zipfile
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
CBX = Path(os.environ.get("CBX_BIN", ROOT / "target/debug/cbx")).resolve()
DEMO = ROOT / "qa/fixtures/neon-rain.cbx"
FRENCH = ROOT / "qa/fixtures/neon-rain.fr.cbxl"


class CbxCli(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory(prefix="cbx-qa-")
        self.addCleanup(work.cleanup)
        self.work = Path(work.name)
        self.project = self.work / "obra"

    def cli(self, *args, success=True):
        result = subprocess.run(
            [CBX, *args], cwd=self.work, capture_output=True, text=True,
            stdin=subprocess.DEVNULL, timeout=30
        )
        self.assertGreaterEqual(result.returncode, 0, "CLI interrumpida")
        self.assertNotEqual(result.returncode, 101, result.stderr or "Pánico de Rust")
        if success:
            self.assertEqual(result.returncode, 0, result.stderr or result.stdout)
        return result

    def manifest(self):
        self.cli("unpack", DEMO, "-o", self.project)
        self.cli("validate", self.project)
        return json.loads((self.project / "comic.json").read_text(encoding="utf-8"))

    def expect_invalid(self):
        accepted = []
        for args in [("validate", self.project), ("pack", self.project, "-o", "salida.cbx")]:
            result = self.cli(*args, success=False)
            if result.returncode == 0:
                accepted.append(args[0])
        self.assertFalse(accepted, f"Se aceptó el proyecto inválido en {accepted}")

    def test_control_demo(self):
        self.cli("validate", DEMO)
        self.cli("validate", FRENCH)
        self.cli("pack", ROOT / "qa/fixtures/neon-rain", "-o", "demo.cbx")
        self.cli("validate", "demo.cbx")
        with zipfile.ZipFile(self.work / "demo.cbx") as book:
            first = book.infolist()[0]
            self.assertEqual(first.filename, "mimetype")
            self.assertEqual(first.compress_type, zipfile.ZIP_STORED)
            self.assertEqual(book.read(first), b"application/vnd.cbx+zip")
            self.assertIsNone(book.testzip())

    def test_control_destino_inexistente(self):
        data = self.manifest()
        data["scenes"][0]["panels"][-1]["choices"]["options"][0]["goto"] = "no_existe"
        (self.project / "comic.json").write_text(json.dumps(data), encoding="utf-8")
        self.expect_invalid()

    def test_init_conserva_ediciones(self):
        self.cli("init", self.project)
        edits = ["comic.yaml", "assets/images/p01.svg", "locales/es.json", "locales/en.json"]
        before = {}
        for name in edits:
            path = self.project / name
            if name.endswith(".json"):
                data = json.loads(path.read_text(encoding="utf-8"))
                data["strings"]["s01.p01.b01"] = "Diálogo editado"
                before[name] = json.dumps(data).encode()
            elif name.endswith(".svg"):
                before[name] = path.read_bytes() + b"\n<!-- Arte editado -->\n"
            else:
                before[name] = path.read_bytes() + b"\n# Notas de edicion\n"
            path.write_bytes(before[name])
        self.cli("init", self.project, success=False)
        lost = [name for name in edits if (self.project / name).read_bytes() != before[name]]
        self.assertFalse(lost, f"Archivos sobrescritos: {lost}")

    def test_unpack_conserva_ediciones(self):
        self.cli("unpack", DEMO, "-o", self.project)
        path = self.project / "locales/es.json"
        data = json.loads(path.read_text(encoding="utf-8"))
        data["strings"]["s01.p01.caption"] = "Una noche en el Sector 7."
        edited = json.dumps(data).encode()
        path.write_bytes(edited)
        self.cli("unpack", DEMO, "-o", self.project, success=False)
        self.assertTrue(path.read_bytes() == edited, "Se reemplazó la traducción editada")

    def test_titulo_con_comillas(self):
        title = 'El bar "Azul"'
        self.cli("init", self.project, "--title", title)
        self.cli("validate", self.project)
        self.cli("pack", self.project, "-o", "libro.cbx")
        with zipfile.ZipFile(self.work / "libro.cbx") as book:
            self.assertEqual(json.loads(book.read("comic.json"))["metadata"]["title"], title)

    def test_obra_sin_vinetas(self):
        data = self.manifest()
        data.pop("pages")
        data.pop("audioTracks")
        data["scenes"] = [{"id": "vacia", "panels": []}]
        (self.project / "comic.json").write_text(json.dumps(data), encoding="utf-8")
        self.expect_invalid()

    def test_idioma_incoherente(self):
        self.cli("init", self.project)
        path = self.project / "locales/es.json"
        data = json.loads(path.read_text(encoding="utf-8"))
        data["locale"] = "en"
        path.write_text(json.dumps(data), encoding="utf-8")
        self.expect_invalid()

    def test_idioma_secundario_danado(self):
        self.cli("init", self.project)
        (self.project / "locales/en.json").write_text("{", encoding="utf-8")
        result = self.cli("validate", self.project, "--json", success=False)
        if result.returncode == 0:
            report = json.loads(result.stdout)
            self.assertTrue(report.get("warnings") or report.get("errors"), result.stdout)
        packed = self.cli("pack", self.project, "-o", "obra.cbx", success=False)
        self.assertNotEqual(packed.returncode, 0, packed.stdout)

    def test_version_cbxl_incorrecta(self):
        with zipfile.ZipFile(FRENCH) as package:
            data = json.loads(package.read("locale.json"))
        data["cbxLocaleVersion"] = "0.0"
        with zipfile.ZipFile(self.work / "prueba.cbxl", "w") as package:
            package.writestr("mimetype", "application/vnd.cbxl+zip")
            package.writestr("locale.json", json.dumps(data))
        result = self.cli("validate", "prueba.cbxl", success=False)
        self.assertNotEqual(result.returncode, 0, result.stdout)

    def test_pack_excluye_notas_y_salida(self):
        self.cli("init", self.project)
        (self.project / "notas.txt").write_text("Borrador interno", encoding="utf-8")
        self.cli("pack", self.project, "-o", "fuera.cbx")
        unexpected = []
        with zipfile.ZipFile(self.work / "fuera.cbx") as package:
            if "notas.txt" in package.namelist():
                unexpected.append("notas.txt")
        out = self.project / "dentro.cbx"
        result = self.cli("pack", self.project, "-o", out, success=False)
        if result.returncode == 0:
            with zipfile.ZipFile(out) as package:
                if out.name in package.namelist():
                    unexpected.append(out.name)
        else:
            self.assertFalse(out.exists(), "Quedó un archivo parcial")
        self.assertFalse(unexpected, f"Se incluyeron archivos ajenos: {unexpected}")

    def test_frances_desde_directorio_actual(self):
        for path in (DEMO, FRENCH):
            shutil.copyfile(path, self.work / path.name)
        for path in ("./neon-rain.cbx", "neon-rain.cbx"):
            with self.subTest(path=path):
                result = self.cli("inspect", path)
                self.assertRegex(result.stdout, r"\bfr\b")


if __name__ == "__main__":
    if not CBX.is_file():
        raise SystemExit(f"No se encontró {CBX}. Compila cbx-cli o define CBX_BIN.")
    unittest.main(verbosity=2)
