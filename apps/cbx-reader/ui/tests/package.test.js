import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import os from "node:os";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { ComicPackage, inflateRaw } from "../src/cbx-package.js";
import { saveReadingProgress } from "../src/backend.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const books = ["dist", "qa/fixtures"].flatMap((d) => fs.readdirSync(path.join(ROOT, d)).filter((f) => f.endsWith(".cbx")).map((f) => path.join(ROOT, d, f)));

/** Rust escribe todos los valores por defecto; el manifiesto puede omitirlos. Se comparan los datos presentes. */
function same(js, rust, at = "") {
  if (typeof rust === "number") return assert.ok(Math.abs(js - rust) < 1e-9, `${at}: ${js} != ${rust}`);
  if (Array.isArray(rust)) {
    assert.equal(js?.length, rust.length, at);
    return rust.forEach((v, i) => same(js[i], v, `${at}[${i}]`));
  }
  if (rust && typeof rust === "object") {
    for (const k of Object.keys(rust)) if (js[k] !== undefined || !at.includes(".panel")) same(js[k], rust[k], `${at}.${k}`);
    return;
  }
  assert.equal(js ?? null, rust ?? null, at);
}

test("la línea de lectura web coincide con la de Rust en todos los cómics", { skip: !books.length }, async () => {
  // Large collections exceed the default child_process pipe buffer.
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "cbx-parity-"));
  const file = path.join(temp, "sessions.jsonl");
  const fd = fs.openSync(file, "w");
  let out;
  try {
    execFileSync("cargo", ["run", "-q", "--offline", "--locked", "-p", "cbx-core", "--example", "demo_session", "--", ...books], {
      cwd: ROOT, stdio: ["ignore", fd, "inherit"],
    });
    out = fs.readFileSync(file, "utf8").trim().split("\n");
    assert.equal(out.length, books.length);
  } finally {
    fs.closeSync(fd);
    fs.rmSync(temp, { recursive: true, force: true });
  }
  for (const [i, file] of books.entries()) {
    const pkg = await ComicPackage.open(new Blob([fs.readFileSync(file)]), path.basename(file));
    const rust = JSON.parse(out[i]).session.timeline;
    same(pkg.timeline, rust, path.basename(file));
    assert.deepEqual(Object.keys(pkg.timeline.idToBeatRange).sort(), Object.keys(rust.idToBeatRange).sort());
  }
});

test("inflate propio equivale a zlib", () => {
  const rnd = Buffer.from(Array.from({ length: 70000 }, (_, i) => (i * i * 31 + (i >> 3)) & (i % 5 ? 63 : 255)));
  for (const data of [Buffer.from("a"), Buffer.from("cómic ".repeat(9000)), rnd]) {
    for (const opts of [{ level: 0 }, { level: 1 }, { level: 9 }, { strategy: zlib.constants.Z_FIXED }]) {
      assert.deepEqual(Buffer.from(inflateRaw(zlib.deflateRawSync(data, opts), data.length)), data);
    }
  }
  assert.throws(() => inflateRaw(zlib.deflateRawSync(rnd), 100));
});

test("un archivo dañado o que no es cómic se rechaza", async () => {
  await assert.rejects(ComicPackage.open(new Blob(["hola"])), /válido/);
  if (books.length) await assert.rejects(ComicPackage.open(new Blob([fs.readFileSync(books[0]).subarray(0, 5000)])));
});

test("los minijuegos se sirven sin red, sea cual sea su extensión", { skip: !books.length }, async () => {
  const file = books.find((f) => f.includes("tinta"));
  const pkg = await ComicPackage.open(new Blob([fs.readFileSync(file)]));
  assert.match(pkg.widgetHtml("assets/widgets/astros/index.html"), /^<!DOCTYPE html><meta http-equiv="Content-Security-Policy" content="default-src 'none'.*connect-src 'none'">/);
  assert.match(await pkg.sealWidget("assets/widgets/x/a.htm", "<p>"), /connect-src 'none'/);
});

test("guardar en web no pisa un avance más reciente", async () => {
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const save = (p, force) => saveReadingProgress("w", "c", "t", "p", false, false, p, force);
  assert.equal(await save({ revision: 0, beatIndex: 1 }), 1);
  assert.equal(await save({ revision: 1, beatIndex: 7 }), 2);
  await assert.rejects(save({ revision: 1, beatIndex: 1 }), /CONFLICT:2/);
  assert.equal(JSON.parse(mem.get("cbx_progress_w")).beatIndex, 7);
  assert.equal(await save({ revision: 1, beatIndex: 1 }, true), 3);
  mem.set("cbx_progress_w", JSON.stringify({ revision: "?", beatIndex: 4 }));
  assert.equal(await save({ revision: "?", beatIndex: 5 }), 1);
  assert.equal(JSON.parse(mem.get("cbx_progress_w")).revision, 1);
  delete globalThis.localStorage;
});

/** ZIP mínimo sin comprimir. */
function zipOf(files) {
  const parts = [], dir = [];
  let at = 0;
  for (const [name, data] of files) {
    const n = Buffer.from(name), head = Buffer.alloc(30), c = Buffer.alloc(46);
    head.writeUInt32LE(0x04034b50, 0);
    c.writeUInt32LE(0x02014b50, 0);
    for (const [b, o] of [[head, 18], [c, 20]]) {
      b.writeUInt32LE(data.length, o);
      b.writeUInt32LE(data.length, o + 4);
      b.writeUInt16LE(n.length, o + 8);
    }
    c.writeUInt32LE(at, 42);
    parts.push(head, n, data);
    dir.push(c, n);
    at += 30 + n.length + data.length;
  }
  const d = Buffer.concat(dir), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(d.length, 12);
  end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, d, end]);
}

test("un .cbz se abre en orden natural e ignora lo que no es imagen", async () => {
  const x = Buffer.from("x");
  const cbz = zipOf([["p10.jpg", x], ["p2.jpg", x], ["p1.png", x], ["ComicInfo.xml", x], ["__MACOSX/p1.png", x]]);
  const pkg = await ComicPackage.open(new Blob([cbz]), "Mi_comic.cbz");
  assert.equal(pkg.manifest.metadata.title, "Mi comic");
  assert.deepEqual(pkg.timeline.pages.map((p) => p.panels[0].panel.layers[0].src), ["p1.png", "p2.jpg", "p10.jpg"]);
});

test("una traducción .cbxl externa se añade y la de otro cómic se rechaza", { skip: !books.length }, async () => {
  const open = async (n) => ComicPackage.open(new Blob([fs.readFileSync(books.find((f) => path.basename(f) === n))]), n);
  const fr = new Blob([fs.readFileSync(path.join(ROOT, "qa/fixtures/neon-rain.fr.cbxl"))]);
  const pkg = await open("neon-rain.cbx");
  assert.ok((await pkg.addLocale(fr, "neon-rain.fr.cbxl")).some((l) => l.locale === "fr" && l.external));
  await assert.rejects((await open("pulso.cbx")).addLocale(fr, "neon-rain.fr.cbxl"), /otro cómic/);
});
