import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

// Sin IndexedDB, el adaptador usa la misma biblioteca en memoria que en modo privado.
test("reabrir usa la versión guardada, conserva la copia válida y actualiza la URL", async t => {
  const page = new URL("https://example.test/cbx/leer/");
  const path = new URL("./comics/pdf-arena.cbx", page).href;
  const book = fs.readFileSync(new URL("../../../../dist/pdf-arena.cbx", import.meta.url));
  const previous = {};
  const globals = { window: {}, location: page, history: { replaceState(_, __, href) { page.href = href; } } };
  for (const [k,v] of Object.entries(globals)) {
    previous[k] = Object.getOwnPropertyDescriptor(globalThis, k);
    Object.defineProperty(globalThis, k, { configurable: true, value: v });
  }
  t.after(() => {
    for (const [k,d] of Object.entries(previous)) {
      if (d) Object.defineProperty(globalThis, k, d);
      else delete globalThis[k];
    }
  });
  let version = "1", calls = 0, broken = false;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url === "./comics/catalogo.json") return Response.json([{ archivo:"pdf-arena.cbx", version }]);
    assert.equal(url, path);
    assert.equal(options.cache, "reload");
    calls++;
    return new Response(broken ? "<html>Error</html>" : book);
  });
  await import("../src/web-library.js");
  const library = window.cbxWeb;
  async function visit() {
    const tab = await library.openTab(path);
    library.setCurrent(tab);
    assert.equal(page.searchParams.get("abrir"), "comics/pdf-arena.cbx");
    assert.equal(tab.manifest.id, "org.cbx.pdf-arena");
    assert.equal(tab.locales.length, 8);
    library.closeTab(tab.tabId);
    library.setCurrent(null);
    assert.equal(page.searchParams.has("abrir"), false);
  }
  await visit();
  await visit();
  assert.equal(calls, 1);
  version = "2";
  broken = true;
  await visit();
  assert.equal(calls, 2);
  broken = false;
  await visit();
  await visit();
  assert.equal(calls, 3);
  assert.equal((await library.recents()).length, 1);
  assert.equal(library.canReload(), true);
  library.setCurrent({ path: "local/photo.cbz", workKey: "local" });
  assert.equal(page.search, "");
  assert.ok(!library.canReload(), "sin almacenamiento de sesión, no puede reanudarse un archivo local");
  library.setCurrent(null);
  await library.importFile(new File([book], "importado.cbx"));
  assert.equal(library.canReload(), false, "sin IndexedDB, recargar perdería el libro importado");
});
