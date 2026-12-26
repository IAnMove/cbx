"""Pruebas adicionales de publicación. Usan exclusivamente copias temporales.

Desde la raíz, ejecutar python3 qa/segunda_revision_cli.py con el binario release.
Para otro binario, definir CBX_BIN. Los casos expresan el resultado deseado.
"""

import json
import os
import subprocess
import tempfile
import unittest
import zipfile
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
CBX = Path(os.environ.get("CBX_BIN", ROOT / "target/release/cbx")).resolve()
DEMO = ROOT / "qa/fixtures/neon-rain.cbx"
FR = ROOT / "qa/fixtures/neon-rain-fr-pack/locale.json"


class Publicacion(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(prefix="cbx-publicacion-")
        self.addCleanup(tmp.cleanup)
        self.work = Path(tmp.name)
        self.book = self.work / "obra"

    def cli(self, *args, require_success=True):
        result = subprocess.run(
            [CBX, *args], cwd=self.work, stdin=subprocess.DEVNULL,
            capture_output=True, text=True, timeout=30
        )
        self.assertGreaterEqual(result.returncode, 0, "CLI interrumpida")
        self.assertNotEqual(result.returncode, 101, result.stderr)
        if require_success:
            self.assertEqual(result.returncode, 0, result.stderr or result.stdout)
        return result

    def unpack(self):
        self.cli("unpack", DEMO, "-o", self.book)
        self.cli("validate", self.book)

    def test_control_publicacion(self):
        self.unpack()
        self.cli("pack", self.book, "-o", "copia.cbx")
        self.cli("validate", "copia.cbx")
        with zipfile.ZipFile(self.work / "copia.cbx") as z:
            self.assertIn("assets/widgets/keypad/index.html", z.namelist())
            self.assertIn("locales/es.json", z.namelist())
            self.assertIsNone(z.testzip())

    def test_pack_locale_no_reemplaza_el_original(self):
        path = self.work / "fr.json"
        original = FR.read_bytes()
        path.write_bytes(original)
        result = self.cli("pack-locale", path, "-o", path, require_success=False)
        self.assertTrue(path.read_bytes() == original, "El JSON se sustituyó por un ZIP")
        self.assertNotEqual(result.returncode, 0)

    def test_init_force_sobre_json(self):
        self.cli("init", "base", "--title", "Anterior")
        self.cli("pack", "base", "-o", "anterior.cbx")
        self.cli("unpack", "anterior.cbx", "-o", self.book)
        result = self.cli("init", self.book, "--force", "--title", "Nueva",
                          require_success=False)
        self.cli("validate", self.book)
        title = "Nueva" if result.returncode == 0 else "Anterior"
        self.assertIn(title, self.cli("inspect", self.book).stdout)

    def test_salida_interna_con_padre_nuevo(self):
        self.cli("init", self.book)
        out = self.book / "nueva" / "copia.cbx"
        result = self.cli("pack", self.book, "-o", out, require_success=False)
        self.assertNotEqual(result.returncode, 0, "Se publicó dentro de la obra")
        self.assertFalse(out.exists())

    def test_idioma_visible_no_desaparece_sin_aviso(self):
        self.unpack()
        (self.book / "locales/fr.json").write_bytes(FR.read_bytes())
        check = self.cli("validate", self.book, "--json", require_success=False)
        if check.returncode:
            return
        report = json.loads(check.stdout)
        if any("fr.json" in json.dumps(w) for w in report.get("warnings", [])):
            return
        result = self.cli("pack", self.book, "-o", "copia.cbx", require_success=False)
        if result.returncode == 0:
            with zipfile.ZipFile(self.work / "copia.cbx") as z:
                self.assertIn("locales/fr.json", z.namelist(), "Se omitió el francés sin aviso")

    def test_nombre_de_campo_erroneo(self):
        self.unpack()
        path = self.book / "comic.json"
        data = json.loads(path.read_text(encoding="utf-8"))
        panel = next(p for s in data["scenes"] for p in s["panels"] if "choices" in p)
        panel["choice"] = panel.pop("choices")
        path.write_text(json.dumps(data), encoding="utf-8")
        check = self.cli("validate", self.book, require_success=False)
        pack = self.cli("pack", self.book, "-o", "copia.cbx", require_success=False)
        self.assertTrue(check.returncode and pack.returncode,
                        "Se aceptó un manifiesto que perdería una decisión")

    def test_cbxl_escala_negativa(self):
        data = json.loads(FR.read_text(encoding="utf-8"))
        data["strings"]["s01.p01.caption"] = {"text": "Test", "fontSizeScale": -1}
        with zipfile.ZipFile(self.work / "fr.cbxl", "w") as z:
            z.writestr("mimetype", "application/vnd.cbxl+zip")
            z.writestr("locale.json", json.dumps(data))
        result = self.cli("validate", "fr.cbxl", require_success=False)
        self.assertNotEqual(result.returncode, 0, "Se aceptó una escala negativa")


if __name__ == "__main__":
    if not CBX.is_file():
        raise SystemExit(f"No se encontró {CBX}. Compila cbx-cli o define CBX_BIN.")
    unittest.main(verbosity=2)
