import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { evaluateCondition, applyActions, resolveLocalizedEntry } from "../src/store.js";
import {
  applyChoiceSelection,
  buildSavedProgressPayload,
  collectRevealedBalloonIdsForBeat,
  collectRevealedBalloonIdsForPages,
  enterTemporarySession,
  exitTemporarySession,
  getDoubleSpreadPages,
  getReachablePagesForScroll,
  planAdvance,
  planStepBack,
  resetTemporarySessionState,
  resolveBeatIndexByIdOrClamp,
} from "../src/navigation.js";
import { interpolateTransform } from "../src/popup-mechanics.js";
import { CbxAudioEngine, computeTrackInstanceKey, selectActiveAudioTracks } from "../src/audio-engine.js";
import { filterAllowedWidgetState, isWidgetStateMutationAllowed } from "../src/widget-bridge.js";
import { searchComicDialogues } from "../src/search.js";
import { resetWheelCooldownForTest, shouldAcceptWheelGesture } from "../src/stage-renderer.js";
import { computeFittedDrawRect } from "../src/exporter.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../../../..");

test("shared Rust/JS state parity fixture matches 100%", () => {
  const raw = fs.readFileSync(path.join(ROOT, "qa/state_parity_cases.json"), "utf-8");
  const fixture = JSON.parse(raw);
  assert.ok(fixture.cases.length >= 10);
  for (const c of fixture.cases) {
    const st = structuredClone(c.initialState);
    applyActions(c.actions, st);
    assert.equal(evaluateCondition(c.condition, st), c.expectedCondition, `Case failed: ${c.name}`);
  }
});

test("C1: mandatory choice halts advance, routes cleanly, and Back restores snapshot without double-add", () => {
  const tab = {
    beatIndex: 0,
    currentStep: 0,
    narrativeState: { door_unlocked: false, points: 0 },
    history: [],
    timeline: {
      idToBeatRange: {
        b_choice: [0, 0],
        b_bar: [1, 1],
        b_skipped: [2, 2],
        b_roof: [3, 3],
      },
      beats: [
        {
          id: "b_choice",
          index: 0,
          panels: [
            {
              panel: {
                id: "p_choice",
                balloons: [],
                choices: {
                  options: [
                    {
                      id: "opt_bar",
                      labelKey: "bar",
                      condition: { var: "door_unlocked", op: "eq", value: true },
                      actions: [{ type: "add", var: "points", value: 1 }],
                      goto: "b_bar",
                    },
                    {
                      id: "opt_roof",
                      labelKey: "roof",
                      actions: [{ type: "add", var: "points", value: 2 }],
                      goto: "b_roof",
                    },
                  ],
                },
              },
            },
          ],
        },
        { id: "b_bar", index: 1, panels: [{ panel: { id: "p_bar", balloons: [] } }] },
        { id: "b_skipped", index: 2, panels: [{ panel: { id: "p_skip", balloons: [] } }] },
        { id: "b_roof", index: 3, panels: [{ panel: { id: "p_roof", balloons: [] } }] },
      ],
    },
  };

  // Locked bar choice MUST stop linear advance at beat 0
  const adv1 = planAdvance(tab);
  assert.equal(adv1.action, "blocked_by_choice");
  assert.equal(adv1.unlockedCount, 1);

  // Attempting to pick locked bar option is rejected
  const lockedAttempt = applyChoiceSelection(tab, tab.timeline.beats[0].panels[0].panel.choices.options[0]);
  assert.equal(lockedAttempt.ok, false);

  // Choosing rooftop jumps to beat 3 and adds 2 points
  const roofChoice = applyChoiceSelection(tab, tab.timeline.beats[0].panels[0].panel.choices.options[1]);
  assert.equal(roofChoice.ok, true);
  assert.equal(roofChoice.targetBeatIndex, 3);
  assert.equal(tab.narrativeState.points, 2);
  tab.beatIndex = 3;

  // At final beat 3, advance signals end_of_comic
  assert.equal(planAdvance(tab).action, "end_of_comic");

  // Stepping Back from rooftop returns directly to beat 0 (NEVER skipped beat 2!) and restores pre-choice points=0
  const back = planStepBack(tab);
  assert.equal(back.action, "pop_history");
  assert.equal(back.beatIndex, 0);
  assert.equal(back.restoreState.points, 0);
  tab.narrativeState = { ...back.restoreState, door_unlocked: true };
  tab.beatIndex = back.beatIndex;

  // Re-choosing Bar after unlocking yields exact points=1 (no double-count)
  const barChoice = applyChoiceSelection(tab, tab.timeline.beats[0].panels[0].panel.choices.options[0]);
  assert.equal(barChoice.ok, true);
  assert.equal(barChoice.targetBeatIndex, 1);
  assert.equal(tab.narrativeState.points, 1);
});

test("C3: search defaults to spoiler-free read scope and flags locked hits in all scope", () => {
  const mockTab = {
    beatIndex: 0,
    visitedBeatIndices: new Set([0]),
    narrativeState: { talked_to_witness: false },
    localePack: {
      strings: {
        k1: "Lluvia de Neón sobre el callejón",
        k_secret: "Toma este sobre secreto del testigo",
      },
    },
    secondaryLocalePack: {
      label: "English",
      strings: {
        k1: "Neon Rain over the alley",
        k_secret: "Take this secret envelope",
      },
    },
    fallbackLocalePack: null,
    timeline: {
      beats: [
        {
          index: 0,
          pageIndex: 0,
          panels: [
            {
              panel: {
                id: "p1",
                balloons: [
                  { id: "b1", textKey: "k1", speaker: "Inspectora Vega" },
                  {
                    id: "b2",
                    textKey: "k_secret",
                    speaker: "Camarero",
                    condition: { var: "talked_to_witness", op: "eq", value: true },
                  },
                ],
              },
            },
          ],
        },
      ],
    },
  };

  // Default "read" scope MUST NOT leak unmet-condition secret line
  assert.equal(searchComicDialogues(mockTab, "toma este sobre").length, 0);
  // Explicit "all" scope finds it but flags isLocked=true
  const allHits = searchComicDialogues(mockTab, "toma este sobre", { scope: "all" });
  assert.equal(allHits.length, 1);
  assert.equal(allHits[0].isLocked, true);

  // Secondary language search matches and marks matchedInSecondary
  const secHits = searchComicDialogues(mockTab, "alley");
  assert.equal(secHits.length, 1);
  assert.equal(secHits[0].matchedInSecondary, true);

  // Once witness condition is met, default "read" scope finds it cleanly
  mockTab.narrativeState.talked_to_witness = true;
  assert.equal(searchComicDialogues(mockTab, "toma este sobre").length, 1);
});

test("C4: saved progress preserves step, popups, explicit bilingual-off and stable beatId", () => {
  const tab = {
    beatIndex: 1,
    pageIndex: 1,
    currentStep: 2,
    viewMode: "stage",
    locale: "fr",
    secondaryLocale: null,
    secondaryLocaleExplicit: true,
    narrativeState: { hatch_opened: true },
    revealedHotspotIds: new Set(["hs_witness"]),
    popupState: new Map([["rusty_hatch", 1.0]]),
    history: [{ beatIndex: 0, beatId: "s01_p01", step: 0, choiceId: null, stateSnapshot: {} }],
    scrollRatio: 0.42,
    bookmarks: [],
    progressRevision: 3,
    timeline: {
      beats: [{ id: "s01_p01" }, { id: "s01_p02" }],
      idToBeatRange: { s01_p01: [0, 0], s01_p02: [1, 1] },
    },
  };
  const payload = buildSavedProgressPayload(tab);
  assert.equal(payload.beatId, "s01_p02");
  assert.equal(payload.currentStep, 2);
  assert.equal(payload.secondaryLocale, null);
  assert.equal(payload.secondaryLocaleExplicit, true);
  assert.equal(payload.popupState.rusty_hatch, 1.0);
  assert.deepEqual(payload.revealedHotspots, ["hs_witness"]);

  // Stable ID resolves even if beats shifted
  const shiftedTimeline = {
    beats: [{ id: "new_intro" }, { id: "s01_p01" }, { id: "s01_p02" }],
    idToBeatRange: { s01_p02: [2, 2] },
  };
  assert.equal(resolveBeatIndexByIdOrClamp(shiftedTimeline, "s01_p02", 1), 2);
});

test("D3: persistent wheel cooldown absorbs rapid inertia burst into a single transition", () => {
  resetWheelCooldownForTest();
  assert.equal(shouldAcceptWheelGesture(1000), true);
  assert.equal(shouldAcceptWheelGesture(1040), false);
  assert.equal(shouldAcceptWheelGesture(1120), false);
  assert.equal(shouldAcceptWheelGesture(1500), true);
});

test("E2: audio track instance keys isolate identical track IDs across different tabs", () => {
  const k1 = computeTrackInstanceKey("tab-A", { id: "rain", src: "assets/audio/rain_a.ogg" });
  const k2 = computeTrackInstanceKey("tab-B", { id: "rain", src: "assets/audio/rain_b.ogg" });
  assert.notEqual(k1, k2);
  const active = selectActiveAudioTracks(
    [{ id: "rain", startBeat: 0, endBeat: 3, condition: null }],
    2,
    {}
  );
  assert.equal(active.length, 1);
});

test("E3: exporter fit calculation preserves aspect ratio for cover and contain", () => {
  // Portrait 600x1200 image placed in landscape 1600x800 box
  const contain = computeFittedDrawRect(600, 1200, 0, 0, 1600, 800, "contain");
  assert.equal(contain.dw, 400);
  assert.equal(contain.dh, 800);
  assert.equal(contain.dx, 600);

  const cover = computeFittedDrawRect(600, 1200, 0, 0, 1600, 800, "cover");
  assert.equal(cover.sw, 600);
  assert.equal(cover.sh, 300);
  assert.equal(cover.sy, 450);
});

test("slider transform interpolation and widget allowlist remain intact", () => {
  const mid = interpolateTransform({ x: 0, opacity: 1 }, { x: -80, opacity: 0.2 }, 0.5);
  assert.equal(mid.x, -40);
  assert.ok(Math.abs(mid.opacity - 0.6) < 1e-9);
  assert.deepEqual(
    filterAllowedWidgetState({ door_unlocked: false, secret: true }, ["door_unlocked"]),
    { door_unlocked: false }
  );
  assert.equal(isWidgetStateMutationAllowed("secret", ["door_unlocked"]), false);
  assert.equal(resolveLocalizedEntry({ strings: { a: "Hola" } }, "a").text, "Hola");
});

function buildDemoLikeTab(viewMode = "stage") {
  const doorChoices = {
    promptKey: "s01.p04.choice_prompt",
    options: [
      {
        id: "opt_enter_bar",
        labelKey: "choice.enter_bar",
        condition: { var: "door_unlocked", op: "eq", value: true },
        actions: [{ type: "add", var: "route_counter", value: 1 }],
        goto: "page_02_bar",
      },
      {
        id: "opt_climb_roof",
        labelKey: "choice.climb_roof",
        actions: [{ type: "add", var: "route_counter", value: 10 }],
        goto: "p02_v04",
      },
    ],
  };

  const p0 = { panel: { id: "s01_p01", balloons: [{ id: "b_intro", textKey: "k_intro" }] }, beatIndex: 0 };
  const p1 = {
    panel: {
      id: "s01_p02",
      balloons: [
        { id: "b_thunder", textKey: "k_thunder", trigger: "immediate" },
        { id: "b_careful", textKey: "k_careful", trigger: "step", stepIndex: 1 },
        {
          id: "b_witness_uv",
          textKey: "k_witness_uv",
          trigger: "hotspot",
          hotspotId: "hs_witness",
        },
      ],
    },
    beatIndex: 1,
  };
  const p2 = { panel: { id: "s01_p03", balloons: [] }, beatIndex: 2 };
  const p3 = {
    panel: {
      id: "s01_p04",
      layers: [
        { id: "door_base", type: "image", src: "door.png" },
        {
          id: "keypad_widget",
          type: "widget",
          condition: { var: "hatch_opened", op: "eq", value: true },
        },
      ],
      balloons: [
        {
          id: "b_cap_closed",
          textKey: "k_closed",
          condition: {
            all: [
              { var: "hatch_opened", op: "eq", value: false },
              { var: "door_unlocked", op: "eq", value: false },
            ],
          },
        },
        {
          id: "b_cap_open",
          textKey: "k_open",
          condition: {
            all: [
              { var: "hatch_opened", op: "eq", value: true },
              { var: "door_unlocked", op: "eq", value: false },
            ],
          },
        },
        {
          id: "b_cap_unlocked",
          textKey: "k_unlocked",
          condition: {
            all: [
              { var: "hatch_opened", op: "eq", value: true },
              { var: "door_unlocked", op: "eq", value: true },
            ],
          },
        },
      ],
      choices: doorChoices,
    },
    beatIndex: 3,
  };
  const b4 = { panel: { id: "p02_v01", balloons: [] }, beatIndex: 4 };
  const b5 = { panel: { id: "p02_v02", balloons: [] }, beatIndex: 5 };
  const b6 = { panel: { id: "p02_v03", balloons: [] }, beatIndex: 6 };
  const b7 = { panel: { id: "p02_v04", balloons: [] }, beatIndex: 7 };

  const beats = [
    { id: "s01_p01", index: 0, pageIndex: 0, panels: [p0] },
    { id: "s01_p02", index: 1, pageIndex: 1, panels: [p1] },
    { id: "s01_p03", index: 2, pageIndex: 2, panels: [p2] },
    { id: "s01_p04", index: 3, pageIndex: 3, panels: [p3] },
    { id: "p02_v01", index: 4, pageIndex: 4, panels: [b4] },
    { id: "p02_v02", index: 5, pageIndex: 4, panels: [b5] },
    { id: "p02_v03", index: 6, pageIndex: 4, panels: [b6] },
    { id: "p02_v04", index: 7, pageIndex: 4, panels: [b7] },
  ];

  const pages = [
    { index: 0, id: "synth_0", panels: [p0] },
    { index: 1, id: "synth_1", panels: [p1] },
    { index: 2, id: "synth_2", panels: [p2] },
    { index: 3, id: "synth_3", panels: [p3] },
    { index: 4, id: "page_02_bar", panels: [b4, b5, b6, b7] },
  ];

  return {
    viewMode,
    beatIndex: 0,
    pageIndex: 0,
    currentStep: 0,
    scrollRatio: 0,
    exploringMode: false,
    inspectorSandboxActive: false,
    sessionEpoch: 1,
    tempSessionBackup: null,
    tempSessionKind: null,
    narrativeState: { hatch_opened: false, door_unlocked: false, route_counter: 0 },
    history: [],
    revealedHotspotIds: new Set(),
    revealedBalloonIds: new Set(["b_intro"]),
    popupState: new Map(),
    visitedBeatIndices: new Set([0]),
    locale: "es",
    localePack: {
      strings: {
        k_intro: "Lluvia de Neón sobre el callejón",
        k_thunder: "¡KRA-KOOM!",
        k_careful: "Cuidado con las cámaras de la esquina",
        k_witness_uv: "Busca la tinta UV junto a la puerta",
        k_closed: "Desliza la tapa oxidada",
        k_open: "Introduce el código",
        k_unlocked: "Puerta abierta",
      },
    },
    secondaryLocalePack: null,
    fallbackLocalePack: null,
    timeline: {
      beats,
      pages,
      idToBeatRange: {
        s01_p01: [0, 0],
        s01_p02: [1, 1],
        s01_p03: [2, 2],
        s01_p04: [3, 3],
        page_02_bar: [4, 7],
        p02_v01: [4, 4],
        p02_v04: [7, 7],
      },
    },
  };
}

test("P1 §5: Scroll stops at decision beat, Double never pairs decision with branch, and 4->8->Back & 4->5->Back match across all 4 views", () => {
  // 1) Scroll view at step 4 (beatIndex 3) MUST NOT include page 4 (Bar Azul) and MUST expose pendingChoices
  const scrollTab = buildDemoLikeTab("scroll");
  scrollTab.beatIndex = 3;
  scrollTab.pageIndex = 3;
  const scrollReach = getReachablePagesForScroll(scrollTab);
  assert.deepEqual(
    scrollReach.pages.map((p) => p.index),
    [0, 1, 2, 3]
  );
  assert.ok(scrollReach.pendingChoices, "Scroll view must attach pending choices after decision page");
  assert.equal(planAdvance(scrollTab).action, "blocked_by_choice");

  // 2) Double view at step 4 (page 3) MUST render page 3 ALONE (never paired with page 4 Bar Azul)
  const doubleTab = buildDemoLikeTab("double");
  doubleTab.beatIndex = 3;
  doubleTab.pageIndex = 3;
  assert.deepEqual(
    getDoubleSpreadPages(doubleTab).map((p) => p.index),
    [3]
  );
  assert.equal(planAdvance(doubleTab).action, "blocked_by_choice");

  // 3) Test 4 -> 8 -> Back and 4 -> 5 -> Back in EVERY view and while switching views mid-route
  for (const startView of ["stage", "paged", "double", "scroll"]) {
    for (const endView of ["stage", "paged", "double", "scroll"]) {
      const tab = buildDemoLikeTab(startView);
      tab.beatIndex = 3;
      tab.pageIndex = 3;
      const choices = tab.timeline.beats[3].panels[0].panel.choices.options;

      // Route A: 4 -> 8 (Rooftop) -> switch view -> Back -> returns to 4 with pre-choice state
      const roof = applyChoiceSelection(tab, choices[1]);
      assert.equal(roof.ok, true);
      tab.beatIndex = roof.targetBeatIndex; // 7 (Paso 8)
      tab.pageIndex = tab.timeline.beats[tab.beatIndex].pageIndex; // 4
      assert.equal(tab.narrativeState.route_counter, 10);

      // In Double after choosing Rooftop, page 4 MUST stand alone without keeping page 3's door choice
      tab.viewMode = "double";
      assert.deepEqual(
        getDoubleSpreadPages(tab).map((p) => p.index),
        [4]
      );
      // In Scroll after choosing Rooftop, only the chosen route segment [4] is rendered with no door choices
      tab.viewMode = "scroll";
      const afterRoofScroll = getReachablePagesForScroll(tab);
      assert.deepEqual(
        afterRoofScroll.pages.map((p) => p.index),
        [4]
      );
      assert.equal(afterRoofScroll.pendingChoices, null);

      tab.viewMode = endView;
      const backA = planStepBack(tab);
      assert.equal(backA.action, "pop_history", `${startView}->${endView} 4->8->Back must pop history`);
      assert.equal(backA.beatIndex, 3);
      assert.equal(backA.pageIndex, 3);
      assert.equal(backA.restoreState.route_counter, 0);
      tab.narrativeState = { ...backA.restoreState };
      tab.beatIndex = backA.beatIndex;
      tab.pageIndex = backA.pageIndex;

      // Route B: unlock door, 4 -> 5 (Bar) -> switch view -> Back -> returns to 4 with door_unlocked=true & route_counter=0
      tab.narrativeState.hatch_opened = true;
      tab.narrativeState.door_unlocked = true;
      tab.viewMode = startView;
      const bar = applyChoiceSelection(tab, choices[0]);
      assert.equal(bar.ok, true);
      tab.beatIndex = bar.targetBeatIndex; // 4 (Paso 5)
      tab.pageIndex = tab.timeline.beats[tab.beatIndex].pageIndex; // 4
      assert.equal(tab.narrativeState.route_counter, 1);

      tab.viewMode = endView;
      const backB = planStepBack(tab);
      assert.equal(backB.action, "pop_history", `${startView}->${endView} 4->5->Back must pop history`);
      assert.equal(backB.beatIndex, 3);
      assert.equal(backB.pageIndex, 3);
      assert.equal(backB.restoreState.route_counter, 0);
      assert.equal(backB.restoreState.door_unlocked, true);
    }
  }
});

test("P1 §6: Explore Mode and F12 Inspector isolate state, history, expanded widgets, and late events", () => {
  // Scenario 1: Step 1 -> Explore step 4 -> solve 2049 in expanded keypad -> exit Explore -> state untouched + late event dropped
  const tab1 = buildDemoLikeTab("stage");
  const exploreEpoch = enterTemporarySession(tab1, "explore");
  tab1.beatIndex = 3;
  tab1.pageIndex = 3;
  tab1.narrativeState.door_unlocked = true; // simulated expanded keypad 2049 inside Explore
  exitTemporarySession(tab1);
  assert.equal(tab1.beatIndex, 0);
  assert.equal(tab1.narrativeState.door_unlocked, false);
  assert.equal(tab1.exploringMode, false);
  assert.notEqual(tab1.sessionEpoch, exploreEpoch, "Exiting temporary session must bump sessionEpoch");

  // Scenario 2: Choose rooftop (4->8) -> Explore step 7 -> press Back in Explore -> exit Explore -> real Back lands on 4 (not 3)
  const tab2 = buildDemoLikeTab("stage");
  tab2.beatIndex = 3;
  tab2.pageIndex = 3;
  const roofOpt = tab2.timeline.beats[3].panels[0].panel.choices.options[1];
  const chosen = applyChoiceSelection(tab2, roofOpt);
  tab2.beatIndex = chosen.targetBeatIndex; // 7 (Paso 8)
  tab2.pageIndex = 4;

  enterTemporarySession(tab2, "explore");
  tab2.beatIndex = 6; // Explore step 7
  const exploreBack = planStepBack(tab2); // mutates ONLY temporary copy of history!
  assert.equal(exploreBack.action, "pop_history");
  exitTemporarySession(tab2);

  assert.equal(tab2.beatIndex, 7);
  assert.equal(tab2.history.length, 1, "Real history must remain intact after exiting Explore");
  const realBack = planStepBack(tab2);
  assert.equal(realBack.action, "pop_history");
  assert.equal(realBack.beatIndex, 3, "Back after exiting Explore must land on Paso 4 (beatIndex 3)");

  // Scenario 3: At closed door (beat 3) -> F12 -> unlock door -> enter bar -> advance to 6 -> close F12 -> restores beat 3 & door_unlocked=false
  const tab3 = buildDemoLikeTab("stage");
  tab3.beatIndex = 3;
  tab3.pageIndex = 3;
  enterTemporarySession(tab3, "inspector");
  tab3.narrativeState.door_unlocked = true;
  const barOpt = tab3.timeline.beats[3].panels[0].panel.choices.options[0];
  const barRes = applyChoiceSelection(tab3, barOpt);
  tab3.beatIndex = barRes.targetBeatIndex + 1; // beat 5 (Paso 6)
  resetTemporarySessionState(tab3);
  assert.equal(tab3.beatIndex, 3);
  assert.equal(tab3.narrativeState.door_unlocked, false);
  tab3.narrativeState.door_unlocked = true;
  tab3.beatIndex = 5;
  exitTemporarySession(tab3);
  assert.equal(tab3.beatIndex, 3);
  assert.equal(tab3.narrativeState.door_unlocked, false);
  assert.equal(tab3.inspectorSandboxActive, false);
});

test("P1 §7: door shows one instruction per state, keypad hidden when closed, and Solo lo leido never spoils unrevealed dialogues", () => {
  const tab = buildDemoLikeTab("stage");
  const doorPanel = tab.timeline.beats[3].panels[0].panel;
  const keypadLayer = doorPanel.layers.find((l) => l.id === "keypad_widget");

  // 1) Hatch closed: keypad hidden, ONLY b_cap_closed active
  assert.equal(evaluateCondition(keypadLayer.condition, tab.narrativeState), false);
  assert.deepEqual(
    collectRevealedBalloonIdsForBeat(tab.timeline.beats[3], tab.narrativeState),
    ["b_cap_closed"]
  );

  // 2) Hatch open, locked: keypad enabled, ONLY b_cap_open active
  tab.narrativeState.hatch_opened = true;
  assert.equal(evaluateCondition(keypadLayer.condition, tab.narrativeState), true);
  assert.deepEqual(
    collectRevealedBalloonIdsForBeat(tab.timeline.beats[3], tab.narrativeState),
    ["b_cap_open"]
  );

  // 3) Hatch open, unlocked: ONLY b_cap_unlocked active
  tab.narrativeState.door_unlocked = true;
  assert.deepEqual(
    collectRevealedBalloonIdsForBeat(tab.timeline.beats[3], tab.narrativeState),
    ["b_cap_unlocked"]
  );

  // 4) Spoiler-free search ("Solo lo leído") tracks actually revealed balloon IDs
  const readerTab = buildDemoLikeTab("stage");
  // At step 1: neither "tinta UV" nor "Cuidado" is revealed
  assert.equal(searchComicDialogues(readerTab, "tinta UV", { scope: "read" }).length, 0);
  assert.equal(searchComicDialogues(readerTab, "Cuidado", { scope: "read" }).length, 0);
  assert.equal(searchComicDialogues(readerTab, "tinta UV", { scope: "all" }).length, 1);

  // Enter step 2 (beat 1) at step 0 (only thunder visible): "Cuidado" and "tinta UV" still hidden!
  readerTab.beatIndex = 1;
  readerTab.currentStep = 0;
  for (const id of collectRevealedBalloonIdsForBeat(readerTab.timeline.beats[1], readerTab.narrativeState, {
    currentStep: 0,
    revealedHotspotIds: readerTab.revealedHotspotIds,
  })) {
    readerTab.revealedBalloonIds.add(id);
  }
  assert.equal(searchComicDialogues(readerTab, "KRA-KOOM", { scope: "read" }).length, 1);
  assert.equal(searchComicDialogues(readerTab, "Cuidado", { scope: "read" }).length, 0);
  assert.equal(searchComicDialogues(readerTab, "tinta UV", { scope: "read" }).length, 0);

  // Advance step to 1: "Cuidado" is now revealed, "tinta UV" still hidden until hotspot click
  readerTab.currentStep = 1;
  for (const id of collectRevealedBalloonIdsForBeat(readerTab.timeline.beats[1], readerTab.narrativeState, {
    currentStep: 1,
    revealedHotspotIds: readerTab.revealedHotspotIds,
  })) {
    readerTab.revealedBalloonIds.add(id);
  }
  assert.equal(searchComicDialogues(readerTab, "Cuidado", { scope: "read" }).length, 1);
  assert.equal(searchComicDialogues(readerTab, "tinta UV", { scope: "read" }).length, 0);

  // Activate witness hotspot: "tinta UV" now appears and persists in saved payload
  readerTab.revealedHotspotIds.add("hs_witness");
  for (const id of collectRevealedBalloonIdsForBeat(readerTab.timeline.beats[1], readerTab.narrativeState, {
    currentStep: 1,
    revealedHotspotIds: readerTab.revealedHotspotIds,
  })) {
    readerTab.revealedBalloonIds.add(id);
  }
  assert.equal(searchComicDialogues(readerTab, "tinta UV", { scope: "read" }).length, 1);

  const saved = buildSavedProgressPayload(readerTab);
  assert.ok(saved.revealedBalloons.includes("b_careful"));
  assert.ok(saved.revealedBalloons.includes("b_witness_uv"));

  // 5) Page-mode / static-export balloon collection hides unclicked hotspot balloons
  const unclickedPageBalloons = collectRevealedBalloonIdsForPages(
    [readerTab.timeline.pages[1]],
    readerTab.narrativeState,
    { revealedHotspotIds: new Set() }
  );
  assert.deepEqual(unclickedPageBalloons, ["b_thunder", "b_careful"]);

  // 6) Temporary session stores stable beatId for hot-reload re-anchoring + locale key parity across ES/EN/FR
  const reloadTab = buildDemoLikeTab("stage");
  reloadTab.beatIndex = 3;
  reloadTab.pageIndex = 3;
  enterTemporarySession(reloadTab, "inspector");
  assert.equal(reloadTab.tempSessionBackup.beatId, "s01_p04");
  const shifted = {
    beats: [{ id: "inserted_beat" }, ...reloadTab.timeline.beats],
    idToBeatRange: { s01_p04: [4, 4] },
  };
  reloadTab.tempSessionBackup.beatIndex = resolveBeatIndexByIdOrClamp(
    shifted,
    reloadTab.tempSessionBackup.beatId,
    reloadTab.tempSessionBackup.beatIndex
  );
  exitTemporarySession(reloadTab);
  assert.equal(reloadTab.beatIndex, 4);

  const es = JSON.parse(fs.readFileSync(path.join(ROOT, "qa/fixtures/neon-rain/locales/es.json"), "utf-8"));
  const en = JSON.parse(fs.readFileSync(path.join(ROOT, "qa/fixtures/neon-rain/locales/en.json"), "utf-8"));
  const fr = JSON.parse(fs.readFileSync(path.join(ROOT, "qa/fixtures/neon-rain-fr-pack/locale.json"), "utf-8"));
  assert.deepEqual(Object.keys(es.strings).sort(), Object.keys(en.strings).sort());
  assert.deepEqual(Object.keys(es.strings).sort(), Object.keys(fr.strings).sort());
});

test("El lector no inicializa Web Audio sin pistas y tolera una salida averiada", (t) => {
  const prev = globalThis.window;
  t.after(() => {
    if (prev === undefined) delete globalThis.window;
    else globalThis.window = prev;
  });
  let attempts = 0;
  let errors = 0;
  globalThis.window = {
    AudioContext: class {
      constructor() {
        attempts++;
        throw new Error("Audio no disponible");
      }
    },
  };
  const engine = new CbxAudioEngine(() => errors++);
  const tracks = [{ id: "mar", src: "mar.wav", startBeat: 1, endBeat: 2 }];
  assert.deepEqual(engine.syncTracks("a", tracks, 0), []);
  engine.unlockFromGesture();
  assert.equal(attempts, 0);
  engine.playSpotSfx("a", "radio.wav");
  assert.equal(errors, 1);
  assert.deepEqual(engine.syncTracks("a", tracks, 1), []);
  assert.equal(engine.output, "silent");
  assert.equal(errors, 2);
  engine.unlockFromGesture();
  engine.playSpotSfx("a", "radio.wav");
  assert.equal(attempts, 2);
});

test("El sonido básico solo envía efectos y respeta el volumen y el silencio", (t) => {
  const prev = globalThis.window;
  t.after(() => {
    if (prev === undefined) delete globalThis.window;
    else globalThis.window = prev;
  });
  const calls = [];
  globalThis.window = { __TAURI__: { core: { invoke: async (...args) => calls.push(args) } } };
  const engine = new CbxAudioEngine();
  engine.output = "effects";
  engine.setVolumes({ master: 0.5, sfx: 0.25 });
  engine.syncTracks("a", [{ id: "mar", src: "mar.wav", startBeat: 0, endBeat: 1 }], 0);
  engine.unlockFromGesture();
  engine.playSpotSfx("a", "radio.wav", 0.5);
  engine.setVolumes({ muted: true });
  engine.playSpotSfx("a", "radio.wav");
  assert.deepEqual(calls, [
    ["play_basic_effect", { tabId: "a", asset: "radio.wav", volume: 0.0625 }],
  ]);
  assert.equal(engine.ctx, null);
});

test("Scroll advances one scene at a time and Back returns to the actual inline decision", () => {
  const tab = buildDemoLikeTab("scroll");
  tab.pageIndex = tab.beatIndex = 0;
  assert.deepEqual(planAdvance(tab), { action: "goto_beat", beatIndex: 1 });
  const opt = structuredClone(getReachablePagesForScroll(tab).pendingChoices.options[1]);
  assert.equal(applyChoiceSelection(tab, opt, 1).ok, false);
  assert.equal(tab.history.length, 0);
  assert.equal(applyChoiceSelection(tab, opt, 3).ok, true);
  const back = planStepBack(tab);
  assert.equal(back.pageIndex, 3);
  assert.equal(back.beatIndex, 3);
  assert.equal(back.restoreState.route_counter, 0);
});

test("Double does not add a blank page from another ending", () => {
  const tab = buildDemoLikeTab("double");
  tab.pageIndex = 1;
  tab.timeline.pages[2].panels[0].panel.condition = { var: "door_unlocked", op: "eq", value: true };
  assert.deepEqual(getDoubleSpreadPages(tab).map(p => p.index), [1]);
  tab.narrativeState.door_unlocked = true;
  assert.deepEqual(getDoubleSpreadPages(tab).map(p => p.index), [1, 2]);
  tab.pageIndex = 2;
  tab.timeline.pages[1].panels[0].panel.condition = { var: "door_unlocked", op: "eq", value: false };
  assert.deepEqual(getDoubleSpreadPages(tab).map(p => p.index), [2]);
});

import { inReadingArea, scrollAnchorY } from "../src/page-renderer.js";
import { label as controlLabel } from "../src/reading-controls.js";
test("Scroll reaches a short final panel below the reading line only at the bottom", () => {
  const view = { clientHeight: 780, scrollHeight: 6780 };
  const lastPanelTop = 6430;
  assert.equal(scrollAnchorY({ ...view, scrollTop: 5998 }), 6310);
  assert.ok(scrollAnchorY({ ...view, scrollTop: 5999.5 }) >= lastPanelTop);
  assert.ok(scrollAnchorY({ ...view, scrollTop: 6000 }) >= lastPanelTop);
  assert.equal(scrollAnchorY({ ...view, scrollTop: 0, scrollHeight: 780 }), 312);
});
test("Solo lo leído ignores a sliver of a balloon and off-screen text at high zoom", () => {
  const bounds = { top: 0, bottom: 600, left: 0, right: 320, width: 320, height: 600 };
  const rect = { ...bounds, top: 599, bottom: 659, height: 60 };
  assert.equal(inReadingArea(rect, bounds), false);
  assert.equal(inReadingArea({ ...rect, top: 560, bottom: 620 }, bounds), true);
  assert.equal(inReadingArea({ ...bounds, left: 318, right: 638 }, bounds), false);
  assert.equal(inReadingArea({ ...bounds, bottom: 2500, height: 2500 }, bounds), true);
});
test("Comic controls follow the primary language and fall back to Spanish", () => {
  for (const key of ["lock", "open", "expand", "scrub", "choice", "end"]) {
    assert.equal(controlLabel("und", key), controlLabel("es", key));
    assert.notEqual(controlLabel("en-GB", key), controlLabel("es", key));
    assert.notEqual(controlLabel("fr", key), controlLabel("en", key));
  }
});
