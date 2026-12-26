import { applyActions, evaluateCondition } from "./store.js";

export function visiblePanelsInBeat(beat, narrativeState) {
  return (beat?.panels || []).filter((rp) =>
    evaluateCondition(rp.panel.condition, narrativeState)
  );
}

export function visiblePanelsInPage(page, narrativeState) {
  return (page?.panels || []).filter((rp) =>
    evaluateCondition(rp.panel.condition, narrativeState)
  );
}

export function maxStepForBeat(beat, narrativeState) {
  let maxStep = 0;
  for (const rp of visiblePanelsInBeat(beat, narrativeState)) {
    for (const b of rp.panel.balloons || []) {
      if (b.trigger === "step" && evaluateCondition(b.condition, narrativeState)) {
        maxStep = Math.max(maxStep, b.stepIndex || 1);
      }
    }
  }
  return maxStep;
}

export function getActiveChoicesForBeat(beat, narrativeState) {
  for (const rp of visiblePanelsInBeat(beat, narrativeState)) {
    if (rp.panel.choices?.options?.length) {
      return rp.panel.choices;
    }
  }
  return null;
}

export function getActiveChoicesForPage(page, narrativeState) {
  for (const rp of visiblePanelsInPage(page, narrativeState)) {
    if (rp.panel.choices?.options?.length) {
      return rp.panel.choices;
    }
  }
  return null;
}

export function findNextVisibleBeatIndex(beats, fromIndex, narrativeState) {
  for (let i = fromIndex + 1; i < beats.length; i++) {
    if (visiblePanelsInBeat(beats[i], narrativeState).length > 0) {
      return i;
    }
  }
  return -1;
}

export function findPrevVisibleBeatIndex(beats, fromIndex, narrativeState) {
  for (let i = fromIndex - 1; i >= 0; i--) {
    if (visiblePanelsInBeat(beats[i], narrativeState).length > 0) {
      return i;
    }
  }
  return -1;
}

/**
 * Returns the exact IDs of balloons currently visible to the reader in a beat
 * (used for spoiler-free "Solo lo leído" search tracking).
 */
export function collectRevealedBalloonIdsForBeat(
  beat,
  narrativeState,
  { currentStep = 0, revealedHotspotIds = new Set(), showAllDialogues = false } = {}
) {
  const revealed = [];
  for (const rp of visiblePanelsInBeat(beat, narrativeState)) {
    for (const b of rp.panel.balloons || []) {
      if (!evaluateCondition(b.condition, narrativeState)) continue;
      const trigger = b.trigger || "immediate";
      let visible = true;
      if (!showAllDialogues) {
        if (trigger === "step") {
          visible = currentStep >= (b.stepIndex || 1);
        } else if (trigger === "hotspot") {
          visible = Boolean(b.hotspotId && revealedHotspotIds.has(b.hotspotId));
        }
      }
      if (visible) {
        revealed.push(b.id);
      }
    }
  }
  return revealed;
}

/**
 * Returns the exact IDs of balloons currently visible on rendered page(s) in Paged/Double/Scroll.
 * Hotspot-triggered balloons remain hidden until the reader actually taps the hotspot.
 */
export function collectRevealedBalloonIdsForPages(
  pages,
  narrativeState,
  { revealedHotspotIds = new Set(), showAllDialogues = false } = {}
) {
  const revealed = [];
  for (const pg of pages || []) {
    for (const rp of visiblePanelsInPage(pg, narrativeState)) {
      for (const b of rp.panel.balloons || []) {
        if (!evaluateCondition(b.condition, narrativeState)) continue;
        const trigger = b.trigger || "immediate";
        if (!showAllDialogues && trigger === "hotspot") {
          if (!b.hotspotId || !revealedHotspotIds.has(b.hotspotId)) continue;
        }
        revealed.push(b.id);
      }
    }
  }
  return revealed;
}

/**
 * Computes the pages rendered in Double-Page Spread without ever pairing a decision page
 * with the post-decision branch page (neither before nor after choosing).
 */
export function getDoubleSpreadPages(tab) {
  const pages = tab?.timeline?.pages || [];
  if (pages.length === 0) return [];
  const idx = Math.max(0, Math.min(pages.length - 1, tab.pageIndex ?? 0));
  const cur = pages[idx];

  // Cover page or any page containing an active choice stands alone.
  if (idx === 0 || getActiveChoicesForPage(cur, tab.narrativeState)) {
    return [cur];
  }

  const start = idx % 2 === 1 ? idx : idx - 1;
  const pair = [];
  if (start === idx) {
    pair.push(pages[start]);
    if (
      start + 1 < pages.length &&
      visiblePanelsInPage(pages[start + 1], tab.narrativeState).length &&
      !getActiveChoicesForPage(pages[start + 1], tab.narrativeState)
    ) {
      pair.push(pages[start + 1]);
    }
  } else {
    // idx is start + 1; only include left sibling if it is NOT a decision page
    if (visiblePanelsInPage(pages[start], tab.narrativeState).length &&
        !getActiveChoicesForPage(pages[start], tab.narrativeState)) {
      pair.push(pages[start]);
    }
    pair.push(pages[idx]);
  }
  return pair;
}

/**
 * Computes the reachable pages for Continuous Scroll view:
 * - Never renders pages past an unresolved decision point.
 * - After a decision jumps to a later page, renders the active route segment starting after
 *   the last decision page before `tab.pageIndex` up to the next decision point (if any).
 */
export function getReachablePagesForScroll(tab) {
  const pages = tab?.timeline?.pages || [];
  if (pages.length === 0) {
    return { pages: [], pendingChoices: null, decisionPageIndex: -1 };
  }
  const curIdx = Math.max(0, Math.min(pages.length - 1, tab.pageIndex ?? 0));

  // Find the start of the active route segment: right after any earlier decision page
  let segmentStart = 0;
  for (let i = curIdx - 1; i >= 0; i--) {
    if (getActiveChoicesForPage(pages[i], tab.narrativeState)) {
      segmentStart = i + 1;
      break;
    }
  }

  const reachable = [];
  let pendingChoices = null;
  let decisionPageIndex = -1;

  for (let i = segmentStart; i < pages.length; i++) {
    const pg = pages[i];
    if (visiblePanelsInPage(pg, tab.narrativeState).length === 0) continue;
    reachable.push(pg);
    const choices = getActiveChoicesForPage(pg, tab.narrativeState);
    if (choices) {
      pendingChoices = choices;
      decisionPageIndex = i;
      break;
    }
  }

  if (reachable.length === 0) {
    reachable.push(pages[curIdx]);
  }
  return { pages: reachable, pendingChoices, decisionPageIndex };
}

/**
 * Centralized reading advance rule (SPEC CBX v1.0 §11.3) unified across all 4 views:
 * - In Stage: reveals pending sequential dialogue steps, stops on active choices, or advances beat.
 * - In Paged / Double: stops on any active choices visible in the current spread, otherwise turns
 *   to the next reachable page.
 * - In Scroll: stops on pending choices if present at the end of the reachable segment.
 */
export function planAdvance(tab, { showAllDialogues = false } = {}) {
  const beats = tab.timeline?.beats || [];
  const pages = tab.timeline?.pages || [];
  const beat = beats[tab.beatIndex];
  if (!beat) return { action: "noop" };

  if (tab.viewMode === "paged" || tab.viewMode === "double") {
    const visiblePages =
      tab.viewMode === "double"
        ? getDoubleSpreadPages(tab)
        : pages[tab.pageIndex]
          ? [pages[tab.pageIndex]]
          : [];

    for (const pg of visiblePages) {
      const choices = getActiveChoicesForPage(pg, tab.narrativeState);
      if (choices && !tab.exploringMode) {
        const unlockedCount = choices.options.filter((o) =>
          evaluateCondition(o.condition, tab.narrativeState)
        ).length;
        return { action: "blocked_by_choice", choices, unlockedCount };
      }
    }

    const lastShownIdx = visiblePages.length
      ? Math.max(...visiblePages.map((p) => p.index))
      : tab.pageIndex;
    let nextPageIdx = -1;
    for (let i = lastShownIdx + 1; i < pages.length; i++) {
      if (visiblePanelsInPage(pages[i], tab.narrativeState).length > 0) {
        nextPageIdx = i;
        break;
      }
    }
    if (nextPageIdx < 0) {
      return { action: "end_of_comic" };
    }
    const nextBeatIdx =
      visiblePanelsInPage(pages[nextPageIdx], tab.narrativeState)[0]?.beatIndex ??
      pages[nextPageIdx]?.panels?.[0]?.beatIndex ??
      tab.beatIndex;
    return { action: "goto_page", pageIndex: nextPageIdx, beatIndex: nextBeatIdx };
  }

  if (tab.viewMode === "scroll") {
    // A decision further down the strip must not skip the scenes leading up to it.
    const activeChoices = getActiveChoicesForBeat(beat, tab.narrativeState);
    if (activeChoices && !tab.exploringMode) {
      const unlockedCount = activeChoices.options.filter((o) =>
        evaluateCondition(o.condition, tab.narrativeState)
      ).length;
      return { action: "blocked_by_choice", choices: activeChoices, unlockedCount };
    }
    const nextBeatIndex = findNextVisibleBeatIndex(beats, tab.beatIndex, tab.narrativeState);
    if (nextBeatIndex < 0) {
      return { action: "end_of_comic" };
    }
    return { action: "goto_beat", beatIndex: nextBeatIndex };
  }

  const maxStep = maxStepForBeat(beat, tab.narrativeState);
  if (!showAllDialogues && tab.currentStep < maxStep) {
    return { action: "step", nextStep: tab.currentStep + 1 };
  }

  const choices = getActiveChoicesForBeat(beat, tab.narrativeState);
  if (choices && !tab.exploringMode) {
    const unlockedCount = choices.options.filter((o) =>
      evaluateCondition(o.condition, tab.narrativeState)
    ).length;
    return { action: "blocked_by_choice", choices, unlockedCount };
  }

  const nextBeatIndex = findNextVisibleBeatIndex(beats, tab.beatIndex, tab.narrativeState);
  if (nextBeatIndex < 0) {
    return { action: "end_of_comic" };
  }

  return { action: "goto_beat", beatIndex: nextBeatIndex };
}

/**
 * Applies a reader choice cleanly across all views:
 * - Re-checks condition and target existence before mutating anything.
 * - Pushes a full state snapshot into `tab.history` so going Back restores pre-choice state
 *   and prevents double-counting `add` actions if the reader changes route.
 */
export function applyChoiceSelection(tab, option, originIndex = tab.beatIndex) {
  const curBeat = tab.timeline.beats[originIndex];
  if (originIndex !== tab.beatIndex) {
    // Rust serializes pages and beats separately. Find the canonical option
    // by its stable identifiers, even when both objects came from JSON.
    const options = visiblePanelsInBeat(curBeat, tab.narrativeState)
      .flatMap(rp => rp.panel.choices?.options || []);
    option = options.find(o => o.id === option?.id && o.goto === option?.goto);
    if (!option) return { ok: false, reason: "invalid_origin" };
  }
  if (!option || !evaluateCondition(option.condition, tab.narrativeState)) {
    return { ok: false, reason: "condition_not_met" };
  }
  const range = tab.timeline?.idToBeatRange?.[option.goto];
  if (!Array.isArray(range) || range.length < 1) {
    return { ok: false, reason: "invalid_target" };
  }
  const targetBeatIndex = range[0];

  tab.history.push({
    beatIndex: originIndex,
    beatId: curBeat?.id || null,
    pageIndex: curBeat?.pageIndex ?? tab.pageIndex,
    step: originIndex === tab.beatIndex ? tab.currentStep : maxStepForBeat(curBeat, tab.narrativeState),
    choiceId: option.id,
    stateSnapshot: JSON.parse(JSON.stringify(tab.narrativeState || {})),
  });

  if (option.actions?.length) {
    applyActions(option.actions, tab.narrativeState);
  }
  return { ok: true, targetBeatIndex };
}

/**
 * Step Back honoring the reader's real reading path across ALL 4 views:
 * - In Stage, steps back sequential dialogue within the current beat first.
 * - Pops the last visited entry from `tab.history`; if that entry was a decision point,
 *   restores its pre-decision `stateSnapshot` cleanly regardless of current viewMode.
 * - Falls back to previous visible page (in Paged/Double) or beat when history is empty.
 */
export function planStepBack(tab) {
  if (tab.viewMode === "stage" && tab.currentStep > 0) {
    return { action: "step", nextStep: tab.currentStep - 1 };
  }
  if (Array.isArray(tab.history) && tab.history.length > 0) {
    const prev = tab.history.pop();
    return {
      action: "pop_history",
      beatIndex: prev.beatIndex,
      pageIndex:
        typeof prev.pageIndex === "number"
          ? prev.pageIndex
          : tab.timeline?.beats?.[prev.beatIndex]?.pageIndex ?? 0,
      step: prev.step ?? 0,
      restoreState: prev.choiceId ? prev.stateSnapshot : null,
    };
  }
  if (tab.viewMode === "paged" || tab.viewMode === "double") {
    const pages = tab.timeline?.pages || [];
    const visiblePages =
      tab.viewMode === "double"
        ? getDoubleSpreadPages(tab)
        : pages[tab.pageIndex]
          ? [pages[tab.pageIndex]]
          : [];
    const firstShownIdx = visiblePages.length
      ? Math.min(...visiblePages.map((p) => p.index))
      : tab.pageIndex;
    for (let i = firstShownIdx - 1; i >= 0; i--) {
      const panels = visiblePanelsInPage(pages[i], tab.narrativeState);
      if (panels.length > 0) {
        return {
          action: "goto_page",
          pageIndex: i,
          beatIndex: panels[0].beatIndex ?? 0,
          step: 0,
        };
      }
    }
    return { action: "noop" };
  }
  const prevIdx = findPrevVisibleBeatIndex(
    tab.timeline?.beats || [],
    tab.beatIndex,
    tab.narrativeState
  );
  if (prevIdx >= 0) {
    return { action: "goto_beat", beatIndex: prevIdx, step: 0 };
  }
  return { action: "noop" };
}

/**
 * Isolated per-tab temporary session for Explore Mode and F12 Inspector.
 * Snapshots all mutable reading state so exploring or testing widgets/variables
 * can never leak into the reader's real progress or history.
 */
export function enterTemporarySession(tab, kind) {
  if (!tab.tempSessionBackup) {
    const popupObj = {};
    if (tab.popupState instanceof Map) {
      for (const [k, v] of tab.popupState.entries()) {
        popupObj[k] = v;
      }
    }
    tab.tempSessionBackup = {
      beatIndex: tab.beatIndex,
      beatId: tab.timeline?.beats?.[tab.beatIndex]?.id || null,
      pageIndex: tab.pageIndex,
      currentStep: tab.currentStep,
      scrollRatio: tab.scrollRatio || 0,
      narrativeState: JSON.parse(JSON.stringify(tab.narrativeState || {})),
      history: JSON.parse(JSON.stringify(tab.history || [])),
      revealedHotspotIds: Array.from(tab.revealedHotspotIds || []),
      revealedBalloonIds: Array.from(tab.revealedBalloonIds || []),
      popupState: popupObj,
      visitedBeatIndices: Array.from(tab.visitedBeatIndices || []),
    };
    tab.tempSessionKind = kind;
  }
  tab.sessionEpoch = (tab.sessionEpoch || 0) + 1;
  if (kind === "explore") {
    tab.exploringMode = true;
  } else if (kind === "inspector") {
    tab.inspectorSandboxActive = true;
  }
  return tab.sessionEpoch;
}

export function resetTemporarySessionState(tab) {
  const backup = tab.tempSessionBackup;
  if (!backup) return false;
  tab.beatIndex = backup.beatIndex;
  tab.pageIndex = backup.pageIndex;
  tab.currentStep = backup.currentStep;
  tab.scrollRatio = backup.scrollRatio;
  tab.narrativeState = JSON.parse(JSON.stringify(backup.narrativeState));
  tab.history = JSON.parse(JSON.stringify(backup.history));
  tab.revealedHotspotIds = new Set(backup.revealedHotspotIds);
  tab.revealedBalloonIds = new Set(backup.revealedBalloonIds);
  tab.popupState = new Map(Object.entries(backup.popupState));
  tab.visitedBeatIndices = new Set(backup.visitedBeatIndices);
  tab.sessionEpoch = (tab.sessionEpoch || 0) + 1;
  return true;
}

export function exitTemporarySession(tab) {
  const hadBackup = Boolean(tab.tempSessionBackup);
  if (hadBackup) {
    resetTemporarySessionState(tab);
    tab.tempSessionBackup = null;
    tab.tempSessionKind = null;
  } else {
    tab.sessionEpoch = (tab.sessionEpoch || 0) + 1;
  }
  tab.exploringMode = false;
  tab.inspectorSandboxActive = false;
  return hadBackup;
}

export function resolveBeatIndexByIdOrClamp(timeline, beatId, fallbackIndex) {
  const beats = timeline?.beats || [];
  if (beats.length === 0) return 0;
  if (beatId) {
    const exact = beats.findIndex((b) => b.id === beatId);
    if (exact >= 0) return exact;
    const range = timeline.idToBeatRange?.[beatId];
    if (Array.isArray(range) && range.length >= 1) {
      return Math.max(0, Math.min(beats.length - 1, range[0]));
    }
  }
  return Math.max(0, Math.min(beats.length - 1, fallbackIndex ?? 0));
}

export function buildSavedProgressPayload(tab) {
  const beat = tab.timeline?.beats?.[tab.beatIndex];
  const popupObj = {};
  if (tab.popupState instanceof Map) {
    for (const [k, v] of tab.popupState.entries()) {
      popupObj[k] = v;
    }
  }
  return {
    beatIndex: tab.beatIndex,
    beatId: beat?.id || null,
    pageIndex: tab.pageIndex,
    currentStep: tab.currentStep || 0,
    viewMode: tab.viewMode,
    locale: tab.locale,
    secondaryLocale: tab.secondaryLocale || null,
    secondaryLocaleExplicit: Boolean(tab.secondaryLocaleExplicit),
    narrativeState: tab.narrativeState || {},
    revealedHotspots: Array.from(tab.revealedHotspotIds || []),
    revealedBalloons: Array.from(tab.revealedBalloonIds || []),
    popupState: popupObj,
    history: (tab.history || []).slice(-60),
    scrollRatio: tab.scrollRatio || 0,
    bookmarks: tab.bookmarks || [],
    totalBeats: tab.timeline?.beats?.length || 0,
    revision: tab.progressRevision || 0,
  };
}
