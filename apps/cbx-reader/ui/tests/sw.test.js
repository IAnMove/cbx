import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const scope = "https://example.test/cbx/leer/";
const version = "1234567890abcdef";
const prefix = "cbx-reader:" + scope + ":";
const current = prefix + version;
const old = "cbx-c81014dfbfd3";
const other = "cbx-000000000000";
const script = readFileSync(new URL("../../web/sw.js", import.meta.url), "utf8")
  .replace("__VERSION__", version)
  .replace("__INDEX__", JSON.stringify("<title>CBX</title>"))
  .replace("__FILES__", JSON.stringify({ "./src/app.js": "sha256-example" }));

function worker(addAll) {
  const events = {};
  const actions = [];
  runInNewContext(script, {
    URL, Request, Response,
    self: {
      registration: { scope },
      addEventListener(name, callback) { events[name] = callback; },
      skipWaiting() { actions.push("activate"); },
      clients: { claim() { actions.push("claim"); } },
    },
    caches: {
      open(name) { assert.equal(name, current); return { addAll }; },
      keys() { return [current, old, other, prefix + "old", "cbx-reader:https://example.test/leer/:old", "cbx-music"]; },
      match(url, opts) { return url === scope && opts.cacheName === old; },
      delete(name) { actions.push("delete " + name); },
    },
  });
  const run = name => {
    let pending;
    events[name]({ waitUntil(task) { pending = task; } });
    return pending;
  };
  const load = path => {
    let response;
    events.fetch({ request: new Request(scope + path), respondWith(value) { response = value; } });
    return response;
  };
  return { actions, run, load };
}

test("una descarga fallida retira solo la copia incompleta, sin activar el servicio", async () => {
  const { run, actions } = worker(() => { throw new Error("offline"); });
  await assert.rejects(run("install"), /offline/);
  assert.deepEqual(actions, ["delete " + current]);
});

test("el lector instalado en /cbx/ migra su antigua caché sin afectar a otras aplicaciones", async () => {
  const { run, actions, load } = worker(([request]) => {
    assert.equal(request.url, scope + "src/app.js?cbx=" + version);
    assert.equal(request.integrity, "sha256-example");
    assert.equal(request.cache, "reload");
  });
  await run("install");
  await run("activate");
  assert.deepEqual(actions, ["activate", "claim", "delete " + old, "delete " + prefix + "old"]);
  for (const path of ["?abrir=comics/libro.cbx", "index.html?lang=ja"]) {
    assert.equal(await load(path).text(), "<title>CBX</title>");
  }
  for (const path of ["comics/libro.cbx", "comics/libro.cbxl", "../../actualizar/"]) {
    assert.equal(load(path), undefined);
  }
});
