/**
 * Reactive state store for CBX Reader: multi-tab sessions, narrative state evaluator,
 * locale resolution, and reading navigation.
 */

export const NUMERIC_EPSILON = 1e-9;

function toFiniteNumber(v) {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function valuesEqual(a, b) {
  if (typeof a === "boolean" && typeof b === "boolean") return a === b;
  if (typeof a === "number" && typeof b === "number") return Math.abs(a - b) <= NUMERIC_EPSILON;
  if (typeof a === "string" && typeof b === "string") return a === b;
  return false;
}

export function evaluateCondition(cond, narrativeState) {
  if (!cond) return true;
  if (Array.isArray(cond.all)) {
    return cond.all.every((c) => evaluateCondition(c, narrativeState));
  }
  if (Array.isArray(cond.any)) {
    return cond.any.some((c) => evaluateCondition(c, narrativeState));
  }
  const cur = narrativeState[cond.var];
  if (cur === undefined) {
    return cond.op === "neq";
  }
  const target = cond.value;
  switch (cond.op) {
    case "eq":
      return valuesEqual(cur, target);
    case "neq":
      return !valuesEqual(cur, target);
    case "gt": {
      const a = toFiniteNumber(cur);
      const b = toFiniteNumber(target);
      return a !== null && b !== null && a > b + NUMERIC_EPSILON;
    }
    case "gte": {
      const a = toFiniteNumber(cur);
      const b = toFiniteNumber(target);
      return a !== null && b !== null && a >= b - NUMERIC_EPSILON;
    }
    case "lt": {
      const a = toFiniteNumber(cur);
      const b = toFiniteNumber(target);
      return a !== null && b !== null && a < b - NUMERIC_EPSILON;
    }
    case "lte": {
      const a = toFiniteNumber(cur);
      const b = toFiniteNumber(target);
      return a !== null && b !== null && a <= b + NUMERIC_EPSILON;
    }
    default:
      return false;
  }
}

export function applyActions(actions, narrativeState) {
  if (!Array.isArray(actions) || actions.length === 0) return false;
  let changed = false;
  for (const act of actions) {
    if (!act || !act.var) continue;
    if (act.type === "set") {
      if (!valuesEqual(narrativeState[act.var], act.value)) {
        narrativeState[act.var] = act.value;
        changed = true;
      }
    } else if (act.type === "toggle") {
      const cur = narrativeState[act.var];
      narrativeState[act.var] = typeof cur === "boolean" ? !cur : true;
      changed = true;
    } else if (act.type === "add") {
      const base = toFiniteNumber(narrativeState[act.var]) ?? 0;
      const delta = act.value !== undefined ? (toFiniteNumber(act.value) ?? 1) : 1;
      narrativeState[act.var] = base + delta;
      changed = true;
    }
  }
  return changed;
}

export function resolveLocalizedEntry(localePack, key, fallbackPack = null) {
  const raw = localePack?.strings?.[key] ?? fallbackPack?.strings?.[key];
  if (raw == null) return { text: key, fontSizeScale: 1.0, altAsset: null, note: null };
  if (typeof raw === "string") {
    return { text: raw, fontSizeScale: 1.0, altAsset: null, note: null };
  }
  return {
    text: raw.text ?? key,
    fontSizeScale: raw.fontSizeScale ?? 1.0,
    altAsset: raw.altAsset ?? null,
    note: raw.note ?? null,
  };
}

// El guion puede dar nombre a un personaje por idioma, p. ej. "speaker.Árbitro".
export function speakerName(pack, name) {
  const key = "speaker." + name;
  return name && pack?.strings?.[key] != null ? resolveLocalizedEntry(pack, key).text : name;
}

export function createStore() {
  const listeners = new Set();
  const state = {
    tabs: [],
    activeTabId: null,
    recents: [],
    audio: {
      master: 0.85,
      ambient: 0.8,
      sfx: 0.9,
      muted: false,
      activeTrackIds: [],
    },
    artLayerMode: "final", // "final" | "sketch" | "inks"
    showAllDialogues: false,
    batterySaver: false,
    inspectorOpen: false,
    openPopover: null, // "audio" | "search" | "bookmarks" | "export" | null
    zoom: 1.0,
  };

  function notify() {
    for (const fn of listeners) fn(state);
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function getActiveTab() {
    return state.tabs.find((t) => t.tabId === state.activeTabId) || null;
  }

  return {
    state,
    subscribe,
    notify,
    getActiveTab,
  };
}
