import test from "node:test";
import assert from "node:assert/strict";
import { TRANSITIONS, cameraFor, needsReader, readingTime, shotTransform } from "../src/cinema.js";
import { anchorBox, balloonShape, letterSize, sfxColors } from "../src/lettering.js";

const pack = { strings: { corto: "Hola.", largo: "x".repeat(200) } };
const globo = (textKey, extra = {}) => ({ id: textKey, textKey, ...extra });

test("la cámara nunca enseña el borde de la ilustración", () => {
  assert.equal(shotTransform(), "translate(0.00%, 0.00%) scale(1)");
  for (const [x, y, zoom] of [[0, 0, 2], [100, 100, 2], [50, 5, 1.7], [30, 70, 0.5]]) {
    const [, mx, my, z] = shotTransform({ x, y, zoom }).match(/translate\((.+)%, (.+)%\) scale\((.+)\)/).map(Number);
    for (const m of [mx, my]) assert.ok(m <= 0 && m >= 100 - 100 * z - 0.01, `${x},${y},${zoom}`);
  }
});

test("la cámara se queda quieta donde hay que tocar", () => {
  const camera = { from: { x: 20, y: 20, zoom: 2 } };
  assert.equal(cameraFor({ camera }).durationMs, 6000);
  assert.equal(cameraFor({ camera, hotspots: [{ id: "h" }] }), null);
  assert.equal(cameraFor({ camera, layers: [{ type: "widget" }] }), null);
  assert.equal(cameraFor({}), null);
});

test("el ritmo del modo cine depende de lo que hay que leer", () => {
  const time = (balloons, step, camera) => readingTime([{ balloons, camera }], {}, step, pack, {});
  assert.equal(time([], 0), 2400);
  assert.ok(time([globo("largo")], 0) > time([globo("corto")], 0));
  assert.equal(time([globo("largo", { trigger: "step", stepIndex: 1 })], 0), 2400);
  assert.ok(time([globo("largo", { trigger: "step", stepIndex: 1 })], 1) > 10000);
  assert.ok(time([globo("largo", { trigger: "step", stepIndex: 1 })], null) > 10000);
  assert.equal(time([], 0, { durationMs: 10000 }), 8500);
});

test("el modo cine espera a los juegos y a las zonas sin descubrir", () => {
  assert.equal(needsReader([{ balloons: [] }], {}), false);
  assert.equal(needsReader([{ layers: [{ type: "widget" }] }], {}), true);
  const zona = [{ hotspots: [{ id: "h", visual: "ring" }] }];
  assert.equal(needsReader(zona, {}), true);
  assert.equal(needsReader(zona, {}, new Set(["h"])), false);
  assert.equal(needsReader([{ hotspots: [{ id: "s", visual: "none" }] }], {}), false);
});

test("el esquema y el lector admiten las mismas transiciones", async () => {
  const { readFile } = await import("node:fs/promises");
  const schema = await readFile(new URL("../../../../schemas/cbx.schema.json", import.meta.url), "utf8");
  assert.ok(schema.includes(`"enum": [${TRANSITIONS.map((t) => `"${t}"`).join(", ")}]`));
});

test("los globos dan trazados válidos con y sin rabillo", () => {
  for (const kind of ["speech", "whisper", "thought", "shout", "caption"]) {
    for (const tip of [null, [60, 180], [-40, 30], [50, 30]]) {
      const { d, dots } = balloonShape(kind, 120, 60, tip);
      assert.ok(d.startsWith("M") && !/NaN|undefined|Infinity/.test(d), `${kind} ${tip}`);
      assert.ok(dots.every((dot) => Number.isFinite(dot.x + dot.y + dot.r) && dot.r > 0));
    }
  }
});

test("el globo ceñido no se sale del espacio del autor", () => {
  const rect = { x: 60, y: 5, w: 35, h: 30 };
  const at = anchorBox(rect, 1000, 800, 200, 100);
  assert.ok(at.x >= 600 && at.x + 200 <= 950 && at.y >= 40 && at.y + 100 <= 280);
});

test("la onomatopeya siempre contrasta con su contorno", () => {
  for (const textColor of ["#000000", "#ffffff", "#ffd21f"]) {
    const { fill, outline } = sfxColors({ textColor });
    assert.notEqual(fill.toLowerCase(), outline.toLowerCase());
  }
  assert.equal(sfxColors({ textColor: "#f00", borderColor: "#fff" }).outline, "#fff");
  assert.ok(letterSize(1200, 800, "speech") > letterSize(360, 500, "speech"));
});
