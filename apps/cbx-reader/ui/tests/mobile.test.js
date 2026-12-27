import test from "node:test";
import assert from "node:assert/strict";
import { createPageFit } from "../src/viewport-fit.js";

function phone(viewMode) {
  const viewport = Object.assign(new EventTarget(), { scale: 1, offsetLeft: 0, offsetTop: 0 });
  const root = {
    attributes: new Set(),
    toggleAttribute(key, enabled) {
      if (enabled) this.attributes.add(key);
      else this.attributes.delete(key);
    },
    style: {
      removeProperty(name) {
        delete this[name === "transform-origin" ? "transformOrigin" : name];
      },
    },
  };
  const fit = createPageFit(root, viewport);
  const state = { zoom: 1 };
  const tab = { tabId: "a", viewMode, pageIndex: 0, beatIndex: 0, currentStep: 0 };
  fit(tab, state);
  return {
    state, style: root.style,
    magnified: () => root.attributes.has("data-magnified"),
    render: changes => fit(Object.assign(tab, changes), state),
    gesture(scale, offsetLeft, offsetTop) {
      const event = scale === viewport.scale ? "scroll" : "resize";
      Object.assign(viewport, { scale, offsetLeft, offsetTop });
      viewport.dispatchEvent(new Event(event));
    },
  };
}

test("Escenario conserva el zoom al revelar otro diálogo y encuadra la siguiente viñeta", () => {
  const mobile = phone("stage");
  mobile.state.zoom = 1.5;
  mobile.gesture(2, 45, 80);
  mobile.render({ currentStep: 1 });
  assert.equal(mobile.magnified(), true);
  assert.equal(mobile.state.zoom, 1.5);
  assert.equal(mobile.style.transform, undefined);

  mobile.render({ beatIndex: 1, currentStep: 0 });
  assert.equal(mobile.state.zoom, 1);
  assert.equal(mobile.magnified(), false);
  assert.equal(mobile.style.transformOrigin, "0 0");
  assert.equal(mobile.style.transform, "translate(45px,80px) scale(0.5)");
});

test("al ampliar y arrastrar se mantiene el encuadre base hasta volver a alejar", () => {
  const mobile = phone("paged");
  mobile.gesture(2, 10, 50);
  mobile.render({ pageIndex: 1 });
  mobile.gesture(2, 20, 70);
  assert.equal(mobile.style.transform, "translate(20px,70px) scale(0.5)");
  mobile.gesture(4, 33, 99);
  mobile.gesture(4, 70, 120);
  assert.equal(mobile.magnified(), true);
  assert.equal(mobile.style.transform, "translate(20px,70px) scale(0.5)");
  mobile.gesture(1.25, 30, 55);
  assert.equal(mobile.magnified(), false);
  assert.equal(mobile.style.transform, "translate(30px,55px) scale(0.8)");
  mobile.gesture(1, 0, 0);
  assert.equal(mobile.style.transformOrigin, undefined);
  assert.equal(mobile.style.transform, undefined);
});

test("Página y Doble restablecen el zoom solo al cambiar de hoja", () => {
  for (const viewMode of ["paged", "double"]) {
    const mobile = phone(viewMode);
    mobile.state.zoom = 2;
    mobile.gesture(2, 42, 30);
    mobile.render({ beatIndex: 1 });
    assert.equal(mobile.state.zoom, 2);
    assert.equal(mobile.magnified(), true);
    mobile.render({ pageIndex: viewMode === "double" ? 2 : 1 });
    assert.equal(mobile.state.zoom, 1);
    assert.equal(mobile.magnified(), false);
    assert.equal(mobile.style.transform, "translate(42px,30px) scale(0.5)");
  }
});

test("Scroll permite recorrer la tira ampliada y se reajusta al cambiar de libro o vista", () => {
  const mobile = phone("scroll");
  mobile.state.zoom = 1.5;
  mobile.gesture(2, 50, 60);
  mobile.render({ pageIndex: 4, beatIndex: 6, scrollRatio: 0.4 });
  assert.equal(mobile.state.zoom, 1.5);
  assert.equal(mobile.magnified(), true);
  mobile.render({ tabId: "b" });
  assert.equal(mobile.state.zoom, 1);
  assert.equal(mobile.style.transform, "translate(50px,60px) scale(0.5)");
  mobile.gesture(4, 60, 120);
  mobile.render({ viewMode: "paged" });
  assert.equal(mobile.style.transform, "translate(60px,120px) scale(0.25)");
});

test("sin visualViewport se sigue restableciendo el zoom propio del lector", () => {
  const fit = createPageFit({}, null);
  const state = { zoom: 1 };
  const tab = { tabId: "a", viewMode: "paged", pageIndex: 2 };
  fit(tab, state);
  state.zoom = 2;
  fit(tab, state);
  assert.equal(state.zoom, 2);
  fit({ ...tab, pageIndex: 3 }, state);
  assert.equal(state.zoom, 1);
});

// Cada carga del adaptador tiene sus propios libros abiertos y su propia ruta activa.
let load = 0;
async function loadLibrary() {
  await import(`../src/web-library.js?mobile=${++load}`);
  return window.cbxWeb;
}

async function browser(t, query = "") {
  const window = new EventTarget();
  window.top = window;
  const location = new URL("https://example.test/leer/" + query);
  const entries = [{ state: null, href: location.href }];
  let index = 0;
  function move(delta) {
    if (!entries[index + delta]) return;
    index += delta;
    location.href = entries[index].href;
    window.dispatchEvent(Object.assign(new Event("popstate"), { state: entries[index].state }));
  }
  const history = {
    get state() { return entries[index].state; },
    replaceState(state, title, href) {
      entries[index] = { state: structuredClone(state), title, href };
      location.href = href;
    },
    pushState(state, title, href) {
      index++;
      entries.length = index;
      this.replaceState(state, title, href);
    },
    back: () => move(-1),
    forward: () => move(1),
  };
  const session = new Map();
  const sessionStorage = { getItem: key => session.get(key), setItem: (key, value) => session.set(key, value) };
  const globals = { window, location, history, sessionStorage, localStorage: undefined, indexedDB: undefined };
  for (const [key, value] of Object.entries(globals)) {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, key);
    t.after(() => {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    });
    Object.defineProperty(globalThis, key, { configurable: true, value });
  }
  const library = await loadLibrary();
  const visits = [];
  function visit(path) {
    visits.push(path);
    library.setCurrent(path ? { path, workKey: "comic" } : null);
  }
  library.listenForNavigation(() => visit(null), visit);
  return { library, entries, history, location, visits };
}

test("Atrás vuelve a Biblioteca y Adelante recupera el último libro sin acumular entradas", async t => {
  const { library, entries, history, location, visits } = await browser(t, "?locale=fr");
  const first = new URL("comics/primero.cbx", location).href;
  const second = new URL("comics/segundo.cbx", location).href;
  library.setCurrent(null);
  library.setCurrent({ path: first });
  library.setCurrent({ path: first });
  library.setCurrent({ path: second });
  assert.equal(entries.length, 2);
  assert.equal(location.searchParams.get("abrir"), "comics/segundo.cbx");
  history.back();
  assert.equal(location.search, "?locale=fr");
  history.forward();
  assert.deepEqual(visits, [null, second]);
  // La casita también permite volver con Adelante.
  library.setCurrent(null);
  assert.equal(history.state.cbxReader, "library");
  history.forward();
  assert.equal(entries.length, 2);
  assert.deepEqual(visits, [null, second, null, second]);
});

test("el enlace directo conserva su viñeta inicial y no la arrastra al cambiar de obra", async t => {
  const { library, entries, location } = await browser(t, "?abrir=comics/a.cbx&beat=9&view=scroll&locale=ja");
  const [path] = await library.startup();
  library.setCurrent({ path });
  assert.equal(location.searchParams.get("beat"), "9");
  library.setCurrent({ path: new URL("comics/b.cbx", location).href });
  assert.equal(entries.length, 1);
  assert.equal(location.searchParams.get("abrir"), "comics/b.cbx");
  assert.equal(location.searchParams.has("beat"), false);
  assert.equal(location.searchParams.has("view"), false);
  assert.equal(location.searchParams.get("locale"), "ja");
});

test("un archivo importado se recupera con Adelante y recarga sin publicar su nombre en el historial", async t => {
  const { library, entries, history, location, visits } = await browser(t);
  const path = "local/3d-mi-borrador-privado.cbz";
  library.setCurrent(null);
  library.setCurrent({ path });
  assert.equal(location.search, "");
  assert.doesNotMatch(JSON.stringify(entries), /borrador|local\//);
  history.back();
  assert.deepEqual(await library.startup(), []);
  history.forward();
  assert.deepEqual(visits, [null, path]);
  const reloaded = await loadLibrary();
  assert.deepEqual(await reloaded.startup(), [path]);
  assert.doesNotMatch(JSON.stringify(entries), /borrador|local\//);
});

test("cuando el archivo solo está en memoria, la actualización automática espera", async t => {
  const { library, entries } = await browser(t);
  library.setCurrent(null);
  assert.equal(library.canReload(), true);
  const file = Object.assign(new Blob(["CBX"]), { name: "borrador privado.cbx" });
  const path = await library.importFile(file);
  library.setCurrent({ path });
  assert.equal(library.canReload(), false);
  assert.doesNotMatch(JSON.stringify(entries), /borrador|local\//);
});
