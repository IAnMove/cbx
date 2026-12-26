// Desde la raíz, tras empaquetar las demos, ejecutar «node --test qa/rutas_multimedia.mjs».
// Se comprueban los recorridos con el lector web. El minijuego se simula al
// notificar la apertura de la puerta, sin ejecutar el HTML del paquete.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { ComicPackage } from "../apps/cbx-reader/ui/src/cbx-package.js";
import { selectActiveAudioTracks } from "../apps/cbx-reader/ui/src/audio-engine.js";
import { applyActions, evaluateCondition } from "../apps/cbx-reader/ui/src/store.js";
import { isWidgetStateMutationAllowed } from "../apps/cbx-reader/ui/src/widget-bridge.js";
import {
  applyChoiceSelection, collectRevealedBalloonIdsForBeat, planAdvance, planStepBack,
  visiblePanelsInBeat,
} from "../apps/cbx-reader/ui/src/navigation.js";

const FIJOS = new Set(["neon-rain", "tinta-y-llave", "estacion-cero", "pulso", "orbita-de-papel"]);
const archive = async name => new Blob([await readFile(new URL((FIJOS.has(name.split(".")[0]) ? "./fixtures/" : "../dist/") + name, import.meta.url))]);

async function open(t, name) {
  const pkg = await ComicPackage.open(await archive(name + ".cbx"), name + ".cbx");
  t.after(() => pkg.close());
  if (name === "neon-rain") {
    const fr = "neon-rain.fr.cbxl";
    await pkg.addLocale(await archive(fr), fr);
  }
  const keys = lang => Object.keys(pkg.packs.get(lang).strings).sort();
  assert.deepEqual(keys("es"), keys("en"));
  if (name === "neon-rain") assert.deepEqual(keys("es"), keys("fr"));
  return pkg;
}

function session({ manifest, timeline }) {
  const state = { ...manifest.initialState };
  const tab = {
    timeline, narrativeState: state, viewMode: manifest.reading.defaultView,
    beatIndex: 0, pageIndex: 0, currentStep: 0, history: [],
  };
  const revealedHotspotIds = new Set();
  const beat = () => timeline.beats[tab.beatIndex];
  const panel = (id = beat().id) => {
    const b = timeline.beats[timeline.idToBeatRange[id][0]];
    const match = visiblePanelsInBeat(b, state).find(rp => rp.panel.id === id);
    assert.ok(match, id);
    return match.panel;
  };
  const visible = item => evaluateCondition(item.condition, state);
  const buttons = () => (panel().hotspots || []).filter(visible);
  const layers = id => (panel(id).layers || []).filter(visible);
  const lines = () => collectRevealedBalloonIdsForBeat(beat(), state, {
    currentStep: tab.currentStep, revealedHotspotIds,
  });
  const audio = (id = beat().id) =>
    selectActiveAudioTracks(timeline.audioTracks, timeline.idToBeatRange[id][0], state).map(t => t.id);
  function enter(index) {
    tab.beatIndex = index;
    tab.pageIndex = beat().pageIndex;
    tab.currentStep = 0;
    for (const { panel } of visiblePanelsInBeat(beat(), state)) applyActions(panel.onEnterActions, state);
  }
  function next(id) {
    const move = planAdvance(tab);
    if (move.action === "step") tab.currentStep = move.nextStep;
    else {
      assert.equal(move.action, "goto_beat", id);
      enter(move.beatIndex);
    }
    assert.equal(beat().id, id);
  }
  function tap(id) {
    const hs = buttons().find(h => h.id === id);
    assert.ok(hs, id);
    revealedHotspotIds.add(id);
    applyActions(hs.actions, state);
    if (hs.goto) enter(timeline.idToBeatRange[hs.goto][0]);
  }
  function complete(id) {
    const layer = layers().find(l => l.id === id);
    assert.ok(layer, id);
    applyActions(layer.onCompleteActions, state);
  }
  const end = () => assert.equal(planAdvance(tab).action, "end_of_comic");
  return {
    tab, state, panel, lines, audio, enter, next, tap, complete, end,
    zones: () => buttons().map(h => h.id),
    art: id => layers(id).map(l => l.id),
  };
}

test("Luz de noche conserva ambas respuestas y espera a la luz para iniciar la nana", async t => {
  const pkg = await open(t, "luz-de-noche");
  for (const tuned of [true, false]) {
    const { tap, next, lines, art, zones, audio, end } = session(pkg);
    tap("llamada_entrante");
    assert.deepEqual(lines(), ["chispa", "interferencia"]);
    if (tuned) {
      tap("dial");
      assert.deepEqual(lines(), ["llamada"]);
      assert.ok(art().includes("senal"));
    }
    next("farera");
    assert.deepEqual(lines(), ["pregunta"]);
    next("farera");
    assert.deepEqual(lines(), ["pregunta", tuned ? "silencio" : "eco"]);
    next("luna");
    assert.deepEqual(lines(), ["ninguno", "noche"]);
    assert.deepEqual(audio(), ["mar"]);
    tap("luz");
    assert.deepEqual(zones(), []);
    assert.deepEqual(lines(), ["ninguno", "noche", tuned ? "respuesta" : "compania"]);
    assert.deepEqual(art(), ["cielo", "resplandor", "deseo"]);
    assert.deepEqual(audio(), ["mar", "nana"]);
    end();
  }
});

test("Estación Cero permite recuperar el sol desde el huerto y cosechar una vez", async t => {
  const pkg = await open(t, "estacion-cero");
  for (const remote of [false, true]) {
    const { tap, next, lines, art, zones, audio, end } = session(pkg);
    next("radio");
    assert.deepEqual(lines(), ["pregunta"]);
    next("radio");
    assert.deepEqual(lines(), ["pregunta", "golpes"]);
    next("registro");
    next("registro");
    assert.deepEqual(lines(), ["rebobinar", "rumbo"]);
    next("escarcha");
    next("escarcha");
    assert.deepEqual(lines(), ["linterna", "hojas"]);
    next("rescate");
    assert.deepEqual(audio(), ["motores"]);
    assert.deepEqual(lines(), ["frio"]);
    if (!remote) {
      tap("sol");
      assert.deepEqual(lines(), ["palabras"]);
      assert.deepEqual(zones(), []);
    }
    next("huerto");
    if (remote) {
      assert.deepEqual(lines(), ["espera"]);
      assert.deepEqual(art(), ["cupula"]);
      assert.deepEqual(zones(), ["sol_remoto"]);
      tap("sol_remoto");
    }
    assert.deepEqual(audio(), []);
    assert.deepEqual(lines(), ["final"]);
    assert.deepEqual(art(), ["cupula", "fruto"]);
    assert.deepEqual(zones(), ["manzana"]);
    tap("manzana");
    assert.deepEqual(lines(), ["final", "semillas"]);
    assert.deepEqual(zones(), []);
    end();
  }
});

test("Pulso conserva los latidos al volver y cambia la historia al repetir", async t => {
  const { tap, next, lines, art, zones, state, end } = session(await open(t, "pulso"));
  for (let round = 0; round < 3; round++) {
    assert.equal(state.fase, false);
    assert.equal(state.energia, 0);
    assert.deepEqual(lines(), [round ? "segunda_vuelta" : "herencia", "bajar"]);
    tap("abrir");
    for (const [i, beat] of ["uno", "dos", "tres"].entries()) {
      next("pajaro");
      assert.deepEqual(lines(), ["ayuda"]);
      assert.deepEqual(art(), ["dormido"]);
      tap("volver");
      assert.deepEqual(zones(), ["latido_" + beat]);
      tap("latido_" + beat);
      assert.equal(state.energia, i + 1);
      assert.equal(state.fase, i !== 1);
    }
    assert.deepEqual(zones(), ["despertar"]);
    tap("despertar");
    assert.deepEqual(art(), ["vuelo"]);
    assert.deepEqual(lines(), [round ? "respuesta" : "recuerdo", "canto"]);
    end();
    tap("repetir");
  }
});

test("Lluvia de Neón distingue cuatro finales sin filtrar las pistas de la otra ruta", async t => {
  const pkg = await open(t, "neon-rain");
  for (const [roof, witness, letter, ending] of [
    [true, false, false, "b_exposed"],
    [true, true, false, "b_exposed"],
    [false, false, false, "b_sealed"],
    [false, true, false, "b_sealed"],
    [false, false, true, "b_nine"],
    [false, true, true, "b_loop"],
  ]) {
    const { tab, state, panel, tap, next, lines, art, zones, complete, audio, enter, end } = session(pkg);
    if (witness) {
      tap("hs_witness");
      assert.deepEqual(zones(), []);
    }
    next("s01_p02");
    next("s01_p02");
    next("s01_p02");
    next("beat_clue_investigation");
    next("s01_p04");
    const options = panel().choices.options;
    const bar = options.find(o => o.id === "opt_enter_bar");
    const stairs = options.find(o => o.id === "opt_climb_roof");
    assert.equal(applyChoiceSelection(tab, bar).reason, "condition_not_met");
    if (!roof) {
      complete("rusty_hatch");
      assert.deepEqual(art(), ["keypad_wall", "keypad_widget"]);
      const widget = panel().layers.find(l => l.id === "keypad_widget");
      assert.equal(widget.params.targetCode, "2049");
      assert.ok(pkg.widgetHtml(widget.entry));
      assert.ok(isWidgetStateMutationAllowed("door_unlocked", widget.allowedStateKeys));
      state.door_unlocked = true;
    }
    const before = { ...state };
    const choice = applyChoiceSelection(tab, roof ? stairs : bar);
    assert.equal(choice.ok, true);
    enter(choice.targetBeatIndex);
    assert.deepEqual(audio("p02_v02"), [roof ? "stairs_rain" : "bar_muffled_rain"]);
    if (roof) {
      // En página completa se ven las cuatro viñetas aunque se salte a la última.
      assert.deepEqual(art("p02_v01"), ["stairs_sign"]);
      assert.deepEqual(art("p02_v02"), ["stairs_patrol"]);
      assert.deepEqual(art("p02_v03"), ["stairs_below"]);
    } else {
      assert.equal(panel().id, "p02_v01");
      next("p02_v02");
      assert.deepEqual(lines(), ["b_p02_v02_base"]);
      if (witness) next("p02_v02");
      next("p02_v03");
      assert.deepEqual(lines(), ["b_p02_v03"]);
      if (letter) {
        complete("secret_envelope");
        assert.deepEqual(lines(), [witness ? "b_camera" : "b_file"]);
      }
      next("p02_v04");
    }
    assert.deepEqual(audio(), ["rooftop_rain"]);
    assert.deepEqual(lines(), ["b_p02_v04"]);
    next("p02_v04");
    assert.deepEqual(lines(), ["b_p02_v04", ending]);
    end();
    // El historial de esta simulación solo almacena la decisión.
    assert.equal(planStepBack(tab).action, "step");
    tab.currentStep = 0;
    const back = planStepBack(tab);
    assert.equal(back.beatIndex, tab.timeline.idToBeatRange.s01_p04[0]);
    assert.deepEqual(back.restoreState, before);
  }
});
