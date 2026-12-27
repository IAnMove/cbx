import test from "node:test";
import assert from "node:assert/strict";
import { bindAppearance, initAppearance } from "../src/appearance.js";
import { translate } from "../src/strings.js";

test("el aspecto persiste para toda la biblioteca, se sincroniza y funciona sin almacenamiento", t => {
  const values = new Map([["cbx.theme", "paper"], ["cbx.ambient", "off"]]);
  const root = { dataset: {}, classList: {
    toggle(key, on) { this[key] = on; },
    contains(key) { return this[key]; },
  }};
  const palette = new EventTarget();
  palette.dataset = { palette: "black" };
  palette.setAttribute = (key, value) => { palette[key] = value; };
  const light = new EventTarget();
  const doc = { documentElement: root, querySelectorAll: () => [palette],
    querySelector: id => id === "#chk-ambient" ? light : null,
    getElementById: () => light };
  const page = new EventTarget();
  const storage = { getItem: key => values.get(key), setItem: (key, v) => values.set(key, v) };
  for (const [k,v] of Object.entries({ window: page, document: doc, localStorage: storage })) {
    const old = Object.getOwnPropertyDescriptor(globalThis, k);
    Object.defineProperty(globalThis, k, { configurable: true, value: v });
    t.after(() => old ? Object.defineProperty(globalThis, k, old) : delete globalThis[k]);
  }
  initAppearance();
  bindAppearance(doc);
  assert.equal(root.dataset.theme, "paper");
  assert.equal(light.checked, false);
  palette.dispatchEvent(new Event("click"));
  assert.equal(values.get("cbx.theme"), "black");
  assert.equal(palette["aria-pressed"], "true");
  light.checked = true;
  light.dispatchEvent(new Event("change"));
  assert.equal(values.get("cbx.ambient"), "on");
  assert.deepEqual([...values.keys()], ["cbx.theme", "cbx.ambient"]);
  values.set("cbx.theme", "unknown");
  page.dispatchEvent(Object.assign(new Event("storage"), { key: "cbx.theme" }));
  assert.equal(root.dataset.theme, "graphite");
  storage.setItem = () => { throw new Error("storage disabled"); };
  palette.dispatchEvent(new Event("click"));
  assert.equal(root.dataset.theme, "black");
  assert.notEqual(translate("es", "ambientLight"), translate("es", "ambient"));
});
