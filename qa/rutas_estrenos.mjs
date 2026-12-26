// Desde la raíz: node --test qa/rutas_estrenos.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { ComicPackage } from "../apps/cbx-reader/ui/src/cbx-package.js";
import { applyActions, evaluateCondition } from "../apps/cbx-reader/ui/src/store.js";
import { applyChoiceSelection, planAdvance, visiblePanelsInBeat } from "../apps/cbx-reader/ui/src/navigation.js";
import { needsReader } from "../apps/cbx-reader/ui/src/cinema.js";

async function open(t, slug) {
  const blob = new Blob([await readFile(new URL("../dist/" + slug + ".cbx", import.meta.url))]);
  const pkg = await ComicPackage.open(blob, slug + ".cbx");
  t.after(() => pkg.close());
  const { manifest, timeline } = pkg;
  const tab = { manifest, timeline, narrativeState: { ...manifest.initialState }, viewMode: "stage",
    beatIndex: 0, pageIndex: 0, currentStep: 0, history: [] };
  const state = tab.narrativeState;
  function go(id) {
    tab.beatIndex = timeline.idToBeatRange[id][0];
    tab.pageIndex = timeline.beats[tab.beatIndex].pageIndex;
    tab.currentStep = 0;
  }
  const panel = () => visiblePanelsInBeat(timeline.beats[tab.beatIndex], state)[0].panel;
  function choose(id) {
    const option = panel().choices.options.find(o => o.id === id);
    const result = applyChoiceSelection(tab, option);
    if (result.ok) go(timeline.beats[result.targetBeatIndex].id);
    return result.ok;
  }
  function next() {
    for (let i=0; i<20; i++) {
      const plan = planAdvance(tab);
      if (plan.action === "step") { tab.currentStep = plan.nextStep; continue; }
      if (plan.action === "end_of_comic") return null;
      assert.equal(plan.action, "goto_beat");
      go(timeline.beats[plan.beatIndex].id);
      return panel().id;
    }
    assert.fail("Secuencia de diálogos sin fin");
  }
  for (const {panels} of timeline.beats) for (const {panel: p} of panels) {
    for (const b of p.balloons || []) {
      for (const lang of pkg.manifest.reading.locales) assert.ok(pkg.packs.get(lang).strings[b.textKey]);
    }
    for (const fx of p.sfx || []) assert.ok(pkg.blobs.get(fx.src)?.size, fx.src);
  }
  return { tab, panel, state, go, choose, next };
}

test("PDF Arena · cronómetro, segunda oportunidad y rescate con el acta", async t => {
  const {tab, panel, state, go, choose, next} = await open(t,"pdf-arena");
  go("prueba");
  assert.deepEqual(panel().layers[0].allowedStateKeys, ["ms","inicio"]);
  state.inicio = Date.now();
  assert.equal(next(), "acta_v");
  assert.equal(planAdvance(tab).action, "blocked_by_choice");
  assert.ok(choose("volver"));
  assert.equal(state.inicio,0);
  assert.equal(panel().id, "publico");
  assert.equal(next(),"prueba");
  state.ms = 3400;
  assert.equal(next(),"rescate");
  assert.equal(next(),"abrazo");
  assert.equal(next(),"aplausos");
  assert.equal(next(),"lagrima");
  assert.equal(next(),"otra_vez");
  assert.equal(next(),null);
  state.ms = 0;
  go("acta_v");
  assert.ok(choose("manual"));
  assert.equal(panel().id, "rescate");
  assert.equal(state.ms,-1);
});

test("Frecuencia cero · la pista opcional habilita el tercer final y el altavoz cambia la despedida", async t => {
  for (const route of ["canje","adios","boya"]) for (const listen of [false,true]) {
    const {state,panel,go,choose,next} = await open(t,"frecuencia-cero");
    go("radio");
    if (listen) applyActions(panel().hotspots.find(z => z.id==="z_oido").actions,state);
    go("ventana");
    assert.equal(choose("o_boya"),false);
    if (route === "boya") {
      go("equipo");
      applyActions(panel().hotspots.find(z => z.id==="z_reserva").actions,state);
      go("ventana");
    }
    assert.ok(choose("o_"+route));
    assert.equal(state.envio,route);
    assert.equal(next(), {canje:"v_espera",adios:"v_orilla",boya:"v_abrazo"}[route]);
    if (route === "boya") {
      const line = panel().balloons.find(b=>b.id==="abrazo_clave");
      assert.equal(evaluateCondition(line.condition,state),listen);
    }
    assert.equal(next(),null);
  }
});

for (const [slug,view] of [["ultimo-asalto","stage"],["una-bala-de-agua","stage"],["el-mar-de-arriba","scroll"]]) {
  test(slug+" · el modo Cine recorre las dieciséis viñetas sin bloquearse", async t => {
    const {tab,panel,next,state} = await open(t,slug);
    assert.equal(tab.manifest.reading.defaultView,view);
    for (let i=0; i<17; i++) {
      assert.equal(tab.beatIndex,i);
      assert.equal(needsReader([panel()],state),false);
      if (slug==="una-bala-de-agua") assert.equal(panel().balloons?.length ?? 0,0);
      if(i<16) assert.ok(next());
      else assert.equal(next(),null);
    }
  });
}
