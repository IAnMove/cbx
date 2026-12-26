import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { browserLanguage, languages, localeForBook, catalogEntry, supportedLanguage } from "../src/language.js";
import { messages, translate } from "../src/strings.js";
import { speakerName } from "../src/store.js";
import { ComicPackage } from "../src/cbx-package.js";
import { readingTime } from "../src/cinema.js";

const codes = Object.keys(languages);
const dist = new URL("../../../../dist/", import.meta.url);

test("el idioma del lector prevalece sobre la antigua partida y admite variantes regionales", () => {
  assert.equal(browserLanguage(["ko-KR", "pt-BR", "de"]), "pt");
  assert.equal(browserLanguage(["zh-Hans-CN"]), "zh");
  assert.equal(browserLanguage(["fi", "ar"]), "es");
  assert.equal(supportedLanguage("constructor"), null);
  const book = {
    manifest: { reading: { defaultLocale: "es" } },
    locales: ["es", "de", "pt-BR", "en", "en-US"].map(locale => ({ locale })),
    savedProgress: { locale: "en", secondaryLocale: "es" },
  };
  assert.equal(localeForBook(book, "de-DE"), "de");
  assert.equal(localeForBook(book, "pt"), "pt-BR");
  assert.equal(localeForBook(book, "en-US"), "en-US");
  assert.equal(localeForBook(book, "en-AU"), "en");
  assert.equal(localeForBook(book, "fr"), "es");
  assert.equal(localeForBook(book, "de"), "de");
});

test("catálogo y rótulos usan el idioma elegido y admiten libros antiguos", () => {
  const item = { titulo: "Libro", genero: "A", titulos: { de: "Buch" }, textos: { de: { genero: "B" } } };
  assert.equal(catalogEntry(item, "de").titulo, "Buch");
  assert.equal(catalogEntry(item, "de").genero, "B");
  assert.equal(catalogEntry(item, "it").titulo, "Libro");
  assert.equal(speakerName({ strings: { "speaker.Gato": "Cat" } }, "Gato"), "Cat");
  assert.equal(speakerName({}, "Vera"), "Vera");
  for (const [key, row] of Object.entries(messages)) {
    assert.equal(row.length, codes.length, key);
    const slots = text => (text.match(/\{\d+\}/g) || []).sort();
    for (const value of row) {
      assert.ok(value.trim(), key);
      assert.deepEqual(slots(value), slots(row[0]), key);
    }
  }
  assert.equal(translate("pt-BR", "next"), "Avançar");
  assert.equal(translate("de", "progress", "Seite", 2, 5), "Seite 2 von 5");
});

test("Cine deja tiempo para leer ideogramas", () => {
  const duration = text => readingTime([{ balloons: [{ textKey: "a" }] }], {}, 0, { strings: { a: text } });
  assert.ok(duration("読".repeat(32)) > duration("a".repeat(32)));
});

test("los once paquetes incluyen títulos, notas, diálogos y widgets en los ocho idiomas", async () => {
  const books = fs.readdirSync(new URL("../../../../examples/", import.meta.url), {withFileTypes: true})
    .filter(file => file.isDirectory()).map(file => file.name);
  assert.ok(books.length >= 11);
  for (const slug of books) {
    const file = slug + ".cbx";
    const book = await ComicPackage.open(new Blob([fs.readFileSync(new URL(file, dist))]), file);
    try {
      const keys = Object.keys(book.packs.get("es").strings).sort();
      const notes = pack => Object.keys(pack.strings).filter(key => pack.strings[key]?.note).sort();
      for (const code of codes) {
        const name = slug + "/" + code;
        assert.ok(book.manifest.reading.locales.includes(code), name);
        const pack = book.packs.get(code);
        assert.equal(pack.label, languages[code], name);
        assert.ok(pack.metadata.title && pack.metadata.summary, name);
        assert.deepEqual(Object.keys(pack.strings).sort(), keys, name);
        assert.deepEqual(notes(pack), notes(book.packs.get("es")), name);
        for (const key of keys) {
          const value = pack.strings[key];
          assert.ok((value.text ?? value).trim(), name + " " + key);
        }
      }
    } finally { book.close(); }
  }
});
