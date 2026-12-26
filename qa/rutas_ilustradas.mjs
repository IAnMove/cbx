// Desde la raíz, tras empaquetar los cómics, ejecutar «node --test qa/rutas_ilustradas.mjs».
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { ComicPackage } from "../apps/cbx-reader/ui/src/cbx-package.js";
import {
  collectRevealedBalloonIdsForBeat, collectRevealedBalloonIdsForPages,
  getDoubleSpreadPages, maxStepForBeat, planAdvance,
} from "../apps/cbx-reader/ui/src/navigation.js";
import { applyActions, evaluateCondition } from "../apps/cbx-reader/ui/src/store.js";
import { needsReader } from "../apps/cbx-reader/ui/src/cinema.js";

// Los cómics retirados de la colección siguen aquí como pruebas del formato.
const FIJOS = new Set(["neon-rain", "tinta-y-llave", "estacion-cero", "pulso", "orbita-de-papel"]);
for (const [slug, rtl] of [["ramen-relampago", true], ["gato-y-cactus", false],
  ["capitana-cometa", false], ["orbita-de-papel", true]]) {
  test(slug + " conserva el orden de lectura, las pausas y los diálogos en ambos idiomas", async t => {
    const data = await readFile(new URL((FIJOS.has(slug) ? "./fixtures/" : "../dist/") + slug + ".cbx", import.meta.url));
    const pkg = await ComicPackage.open(new Blob([data]), slug + ".cbx");
    t.after(() => pkg.close());
    const { manifest, timeline } = pkg;
    const { beats, pages } = timeline;
    const state = { ...manifest.initialState };
    const tab = { timeline, narrativeState: state, viewMode: manifest.reading.defaultView, beatIndex: 0, pageIndex: 0 };
    assert.equal(manifest.reading.direction, rtl ? "rtl" : "ltr");
    const secuencial = slug === "capitana-cometa" || slug === "ramen-relampago";
    if (secuencial) {
      assert.equal(tab.viewMode, "stage");
      const efectos = [];
      for (const [i, beat] of beats.entries()) {
        assert.equal(tab.beatIndex, i);
        const panels = beat.panels.map(p => p.panel);
        assert.equal(needsReader(panels, state), false);
        for (const panel of panels) for (const fx of panel.sfx || []) {
          efectos.push([i + 1, fx.src.split("/").pop(), fx.stepIndex || 0]);
          assert.ok(!fx.stepIndex || (fx.trigger === "step" && fx.stepIndex <= maxStepForBeat(beat, state)));
        }
        tab.currentStep = 0;
        const steps = maxStepForBeat(beat, state);
        for (; tab.currentStep < steps; tab.currentStep++) {
          assert.deepEqual(planAdvance(tab), { action: "step", nextStep: tab.currentStep + 1 });
        }
        if (i === beats.length - 1) assert.equal(planAdvance(tab).action, "end_of_comic");
        else {
          assert.deepEqual(planAdvance(tab), { action: "goto_beat", beatIndex: i + 1 });
          tab.beatIndex++;
        }
      }
      assert.deepEqual(efectos, rtl ? [
        [3, "clac.mp3", 0], [6, "dragon.mp3", 0], [7, "boing.mp3", 1], [8, "trueno.mp3", 0],
        [9, "caida.mp3", 0], [11, "miau.mp3", 0], [12, "sorbo.mp3", 0], [14, "grillos.mp3", 0],
      ] : [
        [4, "timbre.mp3", 0], [5, "zum.mp3", 0], [6, "paf.mp3", 0],
        [10, "fanfarria.mp3", 0], [11, "domingo.mp3", 1],
      ]);
      Object.assign(tab, { beatIndex: 0, currentStep: 0, viewMode: rtl ? "double" : "paged" });
    } else assert.equal(tab.viewMode, rtl ? "double" : "paged");
    const seen = [];
    for (let i = 0; i < pages.length; i++) {
      const shown = rtl ? getDoubleSpreadPages(tab) : [pages[tab.pageIndex]];
      seen.push(...shown.map(p => p.index));
      const next = planAdvance(tab);
      if (next.action === "end_of_comic") break;
      assert.equal(next.action, "goto_page");
      tab.beatIndex = next.beatIndex;
      tab.pageIndex = next.pageIndex;
    }
    assert.deepEqual(seen, pages.map(p => p.index));
    for (const beat of beats) {
      let ids = collectRevealedBalloonIdsForBeat(beat, state);
      const full = collectRevealedBalloonIdsForPages([pages[beat.pageIndex]], state);
      for (let currentStep = 1; currentStep <= maxStepForBeat(beat, state); currentStep++) {
        const updated = collectRevealedBalloonIdsForBeat(beat, state, { currentStep });
        assert.ok(updated.length > ids.length);
        ids = updated;
      }
      for (const { panel } of beat.panels) for (const b of panel.balloons || []) {
        for (const lang of ["es", "en"]) assert.ok(pkg.packs.get(lang).strings[b.textKey]);
        assert.equal(ids.includes(b.id), b.trigger !== "hotspot");
        assert.equal(full.includes(b.id), b.trigger !== "hotspot");
      }
    }
    if (slug === "orbita-de-papel") {
      const eclipse = beats.filter(b => b.pageIndex === 5);
      assert.deepEqual(eclipse.map(b => b.panels.length), [2, 2, 2]);
      const last = beats.at(-1), hs = last.panels[0].panel.hotspots[0];
      assert.ok(evaluateCondition(hs.condition, state));
      assert.ok(applyActions(hs.actions, state));
      const opts = { revealedHotspotIds: new Set([hs.id]) };
      assert.equal(collectRevealedBalloonIdsForBeat(last, state, opts).length, 2);
      assert.ok(collectRevealedBalloonIdsForPages([pages.at(-1)], state, opts).includes("p9_3_linea2"));
      assert.equal(evaluateCondition(hs.condition, state), false);
    }
  });
}
