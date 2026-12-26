// Desde la raíz del proyecto, ejecutar «node --test qa/rutas_misterio.mjs».
// Usa el motor del lector y los manifiestos fuente. Los widgets se simulan
// solo en el punto en que notifican su solución al lector, sin ejecutar HTML.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildTimeline } from "../apps/cbx-reader/ui/src/cbx-package.js";
import { evaluateCondition, applyActions } from "../apps/cbx-reader/ui/src/store.js";
import { isWidgetStateMutationAllowed } from "../apps/cbx-reader/ui/src/widget-bridge.js";
import {
  applyChoiceSelection, getReachablePagesForScroll, planAdvance, visiblePanelsInBeat,
} from "../apps/cbx-reader/ui/src/navigation.js";

const read = file => JSON.parse(readFileSync(new URL((file.startsWith("tinta-y-llave") ? "./fixtures/" : "../examples/") + file, import.meta.url), "utf8"));
const titles = ["las-diez-y-diez", "planta-menos-siete", "tinta-y-llave"];
const manifests = new Map(titles.map(name => [name, read(name + "/comic.json")]));

function session(name) {
  const manifest = manifests.get(name);
  const timeline = buildTimeline(manifest);
  const state = { ...manifest.initialState };
  const tab = {
    manifest, timeline, narrativeState: state, beatIndex: 0, pageIndex: 0,
    currentStep: 0, viewMode: manifest.reading.defaultView, history: [],
  };
  const visible = item => evaluateCondition(item.condition, state);
  const panel = () => visiblePanelsInBeat(timeline.beats[tab.beatIndex], state)[0].panel;
  const shown = () => panel().balloons.filter(visible).map(b => b.id);
  const zones = () => (panel().hotspots || []).filter(visible);
  function enter(index) {
    tab.beatIndex = index;
    tab.pageIndex = timeline.beats[index].pageIndex;
    tab.currentStep = 0;
    applyActions(panel().onEnterActions || [], state);
  }
  function tap(id) {
    const zone = zones().find(h => h.id === id);
    assert.ok(zone, id);
    applyActions(zone.actions || [], state);
    if (zone.goto) enter(timeline.idToBeatRange[zone.goto][0]);
  }
  function flap() {
    const layer = panel().layers.find(l => l.mechanic === "flap" && visible(l));
    assert.ok(layer, panel().id);
    applyActions(layer.onCompleteActions, state);
  }
  function solve(key) {
    const layer = panel().layers.find(l => l.type === "widget" && visible(l));
    assert.ok(layer && isWidgetStateMutationAllowed(key, layer.allowedStateKeys), key);
    state[key] = true;
  }
  function choose(id, unlocked = true) {
    const option = panel().choices.options.find(o => o.id === id);
    assert.ok(option, id);
    const selection = applyChoiceSelection(tab, option);
    assert.equal(selection.ok, unlocked, id);
    if (unlocked) enter(selection.targetBeatIndex);
    else assert.equal(selection.reason, "condition_not_met", id);
  }
  function next(id) {
    const move = planAdvance(tab, { showAllDialogues: true });
    assert.equal(move.beatIndex, timeline.idToBeatRange[id][0], id);
    enter(move.beatIndex);
  }
  function end() {
    assert.equal(planAdvance(tab, { showAllDialogues: true }).action, "end_of_comic");
  }
  return { tab, state, tap, flap, solve, choose, next, shown, zones, end };
}

function orders(items) {
  if (!items.length) return [[]];
  return items.flatMap(key => orders(items.filter(item => item !== key)).map(rest => [key, ...rest]));
}

test("Cada relato tiene las mismas claves en todos sus idiomas, destinos válidos y zonas dentro de la viñeta", () => {
  for (const [title, manifest] of manifests) {
    const { idToBeatRange } = buildTimeline(manifest);
    const es = read(title + "/locales/es.json").strings;
    for (const lang of manifest.reading.locales) {
      const strings = read(`${title}/locales/${lang}.json`).strings;
      assert.deepEqual(Object.keys(es).sort(), Object.keys(strings).sort(), title + "/" + lang);
    }
    for (const page of manifest.pages) {
      for (const panel of page.panels) {
        const items = [...panel.balloons, ...panel.layers, ...(panel.hotspots || []), ...(panel.choices?.options || [])];
        for (const item of items) {
          if (item.goto) assert.ok(idToBeatRange[item.goto], item.id);
          if (!item.rect) continue;
          const { x, y, w, h } = item.rect;
          assert.ok(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= 100 && y + h <= 100, item.id);
        }
      }
    }
  }
});

const suspects = ["clara", "elsa", "bruno"];

test("Las diez y diez admite 24 órdenes de inspección y 6 de interrogatorio", () => {
  for (const objects of orders(["cuerpo", "foto", "reloj", "caja"])) {
    for (const people of orders(suspects)) {
      const { next, choose, shown, zones, tap, flap, solve, end } = session("las-diez-y-diez");
      next("llegada");
      next("puerta_tienda");
      next("tienda");
      for (const id of objects) {
        assert.equal(shown().length, 1);
        assert.equal(zones().length, 4);
        tap("z_" + id);
        if (id === "reloj") tap("z_agujas");
        if (id === "caja") {
          solve("caja");
          assert.deepEqual(shown(), ["n9", "n10"]);
          tap("z_copia");
          assert.deepEqual(shown(), ["n9", "n10b"]);
        }
        if (id === "foto" || id === "cuerpo") flap();
        choose("volver_" + id);
      }
      assert.deepEqual(shown(), ["n2_fin"]);
      choose("a_sospechosos");
      for (const person of people) {
        choose("o_pruebas", false);
        choose("o_acusar", false);
        assert.equal(shown().length, 1);
        assert.equal(zones().length, 3);
        tap("z_" + person);
        next(person + "_q");
        choose("otro_" + person);
      }
      choose("o_pruebas");
      choose("dictamen", false);
      solve("deduccion");
      choose("dictamen");
      choose("ac_bruno");
      next("recuerdo");
      next("confiesa");
      next("escaparate");
      next("amanecer");
      end();
    }
  }
});

test("Las tres acusaciones sin resolver el caso permiten reabrirlo", () => {
  for (const accused of suspects) {
    const { choose, tap, next, state, shown } = session("las-diez-y-diez");
    next("llegada");
    next("puerta_tienda");
    next("tienda");
    choose("a_sospechosos");
    for (const person of suspects) {
      tap("z_" + person);
      next(person + "_q");
      choose("otro_" + person);
    }
    choose("o_pruebas", false);
    choose("o_acusar");
    choose("ac_" + accused);
    if (accused === "bruno") {
      next("sin_pruebas");
      choose("otra_sin");
    } else {
      choose("otra_" + accused);
    }
    assert.equal(state.acusado, "nadie");
    assert.deepEqual(shown(), ["n11_agujas"]);
  }
});

const either = [true, false];

test("Planta −7 permite usar u omitir las dos pistas, cambiar de decisión y ver ambos epílogos", () => {
  for (const pulse of either) for (const double of either) for (const alone of either) {
    const { tab, tap, next, shown, choose, state, end } = session("planta-menos-siete");
    assert.equal(getReachablePagesForScroll(tab).pages.length, 6);
    next("turno");
    next("boton");
    if (pulse) tap("z_pulso");
    assert.deepEqual(shown(), ["n2", pulse ? "n3b" : "n3"]);
    next("bajada");
    next("linterna");
    if (double) tap("z_doble");
    assert.deepEqual(shown(), double ? ["n7b", pulse ? "n8c" : "n8b"] : ["n7", "n8"]);
    next("puertas");
    choose(alone ? "o_cerrar" : "o_entrar");
    assert.equal(state.sola, alone);
    choose("o_otra_" + (alone ? "a" : "b"));
    assert.ok(!state.sola && !state.juntas);
    choose(alone ? "o_entrar" : "o_cerrar");
    choose("o_fin_" + (alone ? "b" : "a"));
    assert.deepEqual(shown(), alone ? ["n12b", "n13b"] : ["n12", "n13"]);
    end();
  }
});

test("Tinta y llave conserva la pista de la carta y recuerda la llave en ambos finales", () => {
  for (const key of either) for (const letter of either) for (const sky of either) {
    const { tap, flap, shown, next, choose, solve, end } = session("tinta-y-llave");
    if (key) tap("buscar_llave");
    assert.equal(shown().length, 2);
    next("carta");
    if (letter) flap();
    assert.deepEqual(shown(), [letter ? "carta.abierta" : "carta.cerrada"]);
    next("cierre");
    choose("leer", false);
    solve("abierto");
    choose("leer");
    assert.deepEqual(shown(), [key ? "libro.llave" : "libro.voz"]);
    choose(sky ? "elegir_cielo" : "elegir_paginas");
    assert.deepEqual(shown(), [(sky ? "fin.aire" : "fin.tinta") + (key ? "_llave" : "")]);
    end();
  }
});
