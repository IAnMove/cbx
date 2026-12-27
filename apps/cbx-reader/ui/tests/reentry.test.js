import test from "node:test";
import assert from "node:assert/strict";
import {
  buildSavedProgressPayload,
  planStepBack,
  restoreReadingPosition,
} from "../src/navigation.js";

// Como en PDF Arena, el acta solo está disponible antes de construir el puente.
function session(savedProgress) {
  const beat = (id, pageIndex, condition) => ({
    id, pageIndex, panels: [{ panel: { id, condition, balloons: [{ trigger: "step", stepIndex: 1 }] } }],
  });
  return {
    manifest: { initialState: { ms: 0, vuelta: false } },
    timeline: {
      beats: [
        beat("prueba", 0),
        beat("acta_v", 1, { var: "ms", op: "eq", value: 0 }),
        beat("rescate", 1),
        beat("extra", 2, { var: "vuelta", op: "eq", value: true }),
      ],
    },
    savedProgress,
  };
}

test("sin partida, la primera viñeta visible usa una copia del estado inicial", () => {
  for (const raw of [null, undefined, [], false, "error"]) {
    const dto = session(raw);
    dto.timeline.beats.shift();
    dto.manifest.initialState.ms = 30;
    const pos = restoreReadingPosition(dto);
    assert.equal(pos.saved, null);
    assert.equal(pos.beatIndex, 1);
    assert.equal(pos.pageIndex, 1);
    assert.equal(pos.currentStep, 0);
    assert.notEqual(pos.narrativeState, dto.manifest.initialState);
  }
});

test("reanudar un acta ya oculta abre el rescate sin saltos de scroll ni diálogo", () => {
  const dto = session({
    beatId: "acta_v", beatIndex: 1, pageIndex: 1, currentStep: 1, viewMode: "scroll",
    narrativeState: { ms: 4300 }, scrollRatio: 0.96, revision: 3,
  });
  const before = structuredClone(dto);
  const pos = restoreReadingPosition(dto);
  assert.deepEqual(dto, before);
  assert.equal(pos.saved.beatId, "rescate");
  assert.equal(pos.beatIndex, 2);
  assert.equal(pos.pageIndex, 1);
  assert.equal(pos.saved.scrollRatio, 0);
  assert.equal(pos.currentStep, 0);
  assert.equal(pos.saved.viewMode, "scroll");
  assert.equal(pos.saved.revision, 3);
  assert.deepEqual(pos.narrativeState, { ms: 4300, vuelta: false });
  const again = restoreReadingPosition(session(pos.saved));
  assert.deepEqual(again, pos);
});

test("si se oculta la última viñeta, se vuelve a la anterior visible", () => {
  const pos = restoreReadingPosition(session({ beatIndex: 3, currentStep: 1, scrollRatio: 1 }));
  assert.equal(pos.beatIndex, 2);
  assert.equal(pos.pageIndex, 1);
  assert.equal(pos.currentStep, 0);
  assert.equal(pos.saved.scrollRatio, 0);
});

test("partida dañada conserva las pistas válidas y tolera arrays y entradas incorrectas", () => {
  const { saved, narrativeState, currentStep } = restoreReadingPosition(session({
    beatIndex: 0, currentStep: 999, scrollRatio: Infinity, viewMode: "unknown",
    bookmarks: {}, history: [null, 1, { beatIndex: -1 }, { beatIndex: 100 }, { beatIndex: 0.5 }],
    revealedHotspots: "puente", revealedBalloons: ["voz", "", {}, null, 2],
    narrativeState: { ms: NaN, vuelta: true, pista: "azul", corrupto: {} },
    popupState: [true], revision: -3,
  }));
  assert.deepEqual(saved.bookmarks, []);
  assert.deepEqual(saved.history, []);
  assert.deepEqual(saved.revealedHotspots, []);
  assert.deepEqual(saved.revealedBalloons, ["voz"]);
  assert.deepEqual(saved.popupState, {});
  assert.deepEqual(narrativeState, { ms: 0, vuelta: true, pista: "azul" });
  assert.equal(saved.viewMode, undefined);
  assert.equal(saved.revision, 0);
  assert.equal(saved.scrollRatio, 0);
  assert.equal(currentStep, 1);
});

test("los identificadores conservan la escena, los marcadores y las decisiones al reordenar una edición", () => {
  const dto = session({
    beatIndex: 1, beatId: "rescate", currentStep: 1, pageIndex: 0, scrollRatio: 0.4,
    narrativeState: { ms: -1 }, popupState: { llave: true, tapa: 0.8 },
    history: [
      { beatIndex: 0, beatId: "eliminado" },
      { beatIndex: 0, beatId: "acta_v", choiceId: "manual", step: 1, stateSnapshot: { ms: 0 } },
    ],
    bookmarks: [null, { beatId: "prueba", beatIndex: 1, label: "Puente", createdAt: 123 }],
  });
  const { saved } = restoreReadingPosition(dto);
  assert.equal(saved.currentStep, 1);
  assert.equal(saved.beatIndex, 2);
  assert.equal(saved.pageIndex, 1);
  assert.equal(saved.scrollRatio, 0);
  assert.deepEqual(saved.popupState, dto.savedProgress.popupState);
  assert.deepEqual(saved.bookmarks, [{ beatId: "prueba", beatIndex: 0, label: "Puente", createdAt: 123 }]);
  assert.equal(saved.history.length, 1);
  const back = planStepBack({ ...saved, timeline: dto.timeline });
  assert.deepEqual(back, {
    action: "pop_history", beatIndex: 1, pageIndex: 1, step: 1, restoreState: { ms: 0, vuelta: false },
  });
  assert.equal(dto.savedProgress.history.length, 2);
});

test("Atrás descarta entradas ocultas o inválidas sin recorrerlas en bucle", () => {
  const { timeline } = session();
  const tab = {
    timeline, narrativeState: { ms: 50 }, viewMode: "stage", beatIndex: 2, currentStep: 0,
    history: [{ beatIndex: 0 }, { beatIndex: 1 }, null, { beatIndex: 50 }],
  };
  assert.equal(planStepBack(tab).beatIndex, 0);
  assert.equal(tab.history.length, 0);
  tab.history = [{ beatIndex: 1 }];
  assert.deepEqual(planStepBack(tab), { action: "goto_beat", beatIndex: 0, step: 0 });
});

test("una partida válida mantiene su avance, modo y pistas al cerrar y reabrir", () => {
  const { timeline } = session();
  for (const viewMode of ["stage", "scroll", "paged", "double"]) {
    const payload = buildSavedProgressPayload({
      timeline, beatIndex: 2, currentStep: 1, pageIndex: 1, viewMode, scrollRatio: 0.4,
      narrativeState: { ms: 3210, vuelta: true }, progressRevision: 7,
      revealedHotspotIds: new Set(["llave"]), revealedBalloonIds: new Set(["voz"]),
      popupState: new Map([["luz", true]]),
    });
    const { saved } = restoreReadingPosition(session(payload));
    for (const key of ["beatId", "beatIndex", "currentStep", "pageIndex", "viewMode", "scrollRatio",
      "narrativeState", "revision", "revealedHotspots", "revealedBalloons", "popupState"]) {
      assert.deepEqual(saved[key], payload[key], key);
    }
  }
});

test("cerrar en Cine conserva la vista habitual en la viñeta alcanzada", () => {
  const { timeline } = session();
  const tab = { timeline, beatIndex: 2, pageIndex: 1, viewMode: "stage", viewBeforeCinema: "scroll" };
  const pos = restoreReadingPosition(session(buildSavedProgressPayload(tab)));
  assert.equal(pos.saved.viewMode, "scroll");
  assert.equal(pos.beatIndex, 2);
  assert.equal(tab.viewMode, "stage");
  tab.viewMode = "double";
  assert.equal(buildSavedProgressPayload(tab).viewMode, "double");
});
