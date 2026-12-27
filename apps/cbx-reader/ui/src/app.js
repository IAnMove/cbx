import {
  assetUrl,
  canPickFiles,
  closeComicTab,
  getAudioOutput,
  getStartupFiles,
  importExternalCbxl,
  isCbxlPath,
  isTauriEnv,
  listCatalogue,
  listRecentComics,
  loadTabLocale,
  onHotReload,
  openComicTab,
  pickFileDialog,
  pickFolderDialog,
  reloadLiveTab,
  removeFromLibrary,
  resolveEditorialCollision,
  saveReadingProgress,
  toggleBookmark,
} from "./backend.js";
import { applyActions, createStore, resolveLocalizedEntry } from "./store.js";
import {
  applyChoiceSelection,
  buildSavedProgressPayload,
  collectRevealedBalloonIdsForBeat,
  collectRevealedBalloonIdsForPages,
  enterTemporarySession,
  exitTemporarySession,
  findNextVisibleBeatIndex,
  getDoubleSpreadPages,
  maxStepForBeat,
  planAdvance,
  planStepBack,
  resetTemporarySessionState,
  restoreReadingPosition,
  resolveBeatIndexByIdOrClamp,
  visiblePanelsInBeat,
  visiblePanelsInPage,
} from "./navigation.js";
import { needsReader, readingTime } from "./cinema.js";
import { renderStageView } from "./stage-renderer.js";
import { renderPagedView } from "./page-renderer.js";
import { CbxAudioEngine, onStageReady } from "./audio-engine.js";
import { triggerHaptics } from "./atmosphere.js";
import { searchComicDialogues } from "./search.js";
import { attachInspectorCoordinateTracker, renderInspectorSidebar } from "./inspector.js";
import { exportActiveComic } from "./exporter.js";
import { label } from "./reading-controls.js";
import { createWidgetLayerElement } from "./widget-bridge.js";
import { LANGUAGE_KEY, catalogEntry, getLanguage, initLanguage, languages, localeForBook, setLanguage, supportedLanguage } from "./language.js";
import { t } from "./strings.js";

import { bindAppearance, icon, initAppearance, palettes } from "./appearance.js";
import { createPageFit } from "./viewport-fit.js";

initLanguage();
initAppearance();
const store = createStore();
store.state.reducedMotion =
  typeof window !== "undefined" &&
  Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
store.state.searchScope = "read"; // "read" (default, spoiler-free) | "all"
store.state.searchQuery = "";

const audio = new CbxAudioEngine(() => {
  showToast(t("noAudio"));
});

const elTabbar = document.getElementById("tabbar");
const elToolbar = document.getElementById("toolbar");
const elStatusBanner = document.getElementById("status-banner");
const elViewport = document.getElementById("viewport");
const elInspector = document.getElementById("inspector");
const elTimeline = document.getElementById("timeline");
const elPopover = document.getElementById("popover");
const elModal = document.getElementById("modal-overlay");
const elToast = document.getElementById("toast");
const fitPage = createPageFit(document.getElementById("app"));

let cleanupViewport = () => {};
let cleanupInspectorCoords = () => {};
let cleanupModal = () => {};
let lastFocusedBeforeModal = null;
let toastTimer = null;

function showToast(msg) {
  elToast.textContent = msg;
  elToast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => elToast.classList.remove("visible"), 2600);
}

function showStatusBanner(message, { kind = "error", actions = [] } = {}) {
  elStatusBanner.className = `status-banner${kind === "info" ? " info" : ""}`;
  elStatusBanner.innerHTML = `<span>${escapeHtml(message)}</span><div class="status-banner-actions"></div>`;
  const actionsWrap = elStatusBanner.querySelector(".status-banner-actions");
  for (const act of actions) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn";
    b.textContent = act.label;
    b.addEventListener("click", act.onClick);
    actionsWrap.appendChild(b);
  }
  const dismiss = document.createElement("button");
  dismiss.type = "button";
  dismiss.className = "tab-close";
  dismiss.textContent = "×";
  dismiss.title = t("close");
  dismiss.addEventListener("click", hideStatusBanner);
  actionsWrap.appendChild(dismiss);
  elStatusBanner.classList.remove("hidden");
}

function hideStatusBanner() {
  elStatusBanner.classList.add("hidden");
}

function openModal(title, buildBody) {
  cleanupModal();
  if (elModal.classList.contains("hidden")) {
    lastFocusedBeforeModal =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }
  elModal.innerHTML = `
    <div class="modal-card">
      <div class="modal-header">
        <h3 id="modal-title">${escapeHtml(title)}</h3>
        <button type="button" class="btn" id="modal-close-btn">${t("scene")}</button>
      </div>
      <div id="modal-body"></div>
    </div>
  `;
  const body = elModal.querySelector("#modal-body");
  const maybeCleanup = buildBody(body);
  cleanupModal = typeof maybeCleanup === "function" ? maybeCleanup : () => {};
  elModal.querySelector("#modal-close-btn").addEventListener("click", closeModal);
  elModal.onclick = (ev) => {
    if (ev.target === elModal) closeModal();
  };
  elModal.setAttribute("aria-labelledby", "modal-title");
  for (const el of [elTabbar, elToolbar, elViewport.parentElement, elTimeline, elStatusBanner]) el.inert = true;
  elModal.classList.remove("hidden");
  elModal.querySelector("#modal-close-btn").focus();
}

function closeModal() {
  if (!elModal.classList.contains("hidden")) {
    cleanupModal();
    cleanupModal = () => {};
    elModal.classList.add("hidden");
    elModal.innerHTML = "";
    for (const el of [elTabbar, elToolbar, elViewport.parentElement, elTimeline, elStatusBanner]) el.inert = false;
    const toRestore = lastFocusedBeforeModal;
    lastFocusedBeforeModal = null;
    if (toRestore?.isConnected) toRestore.focus({ preventScroll: true });
    else if (toRestore?.classList.contains("widget-expand-btn")) {
      elViewport.querySelector(".choice-btn:not(:disabled), .widget-expand-btn")?.focus({ preventScroll: true });
    }
  }
}

function escapeHtml(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function syncTabCustomFonts(tab) {
  if (!tab || typeof document === "undefined") return;
  const styleId = `cbx-fonts-${tab.tabId}`;
  const fonts = tab.manifest?.fonts || [];
  let styleEl = document.getElementById(styleId);
  if (fonts.length === 0) {
    styleEl?.remove();
    return;
  }
  if (!styleEl) {
    styleEl = document.createElement("style");
    styleEl.id = styleId;
    document.head.appendChild(styleEl);
  }
  const overrides = tab.localePack?.fontOverrides || {};
  const rules = fonts.map((f) => {
    const srcRel = overrides[f.id] || f.src;
    const url = assetUrl(tab.tabId, srcRel);
    const weight = f.weight || "normal";
    const style = f.style || "normal";
    return `@font-face { font-family: "cbx-${tab.tabId}-${f.id}"; src: url("${url}"); font-weight: ${weight}; font-style: ${style}; font-display: swap; }`;
  });
  styleEl.textContent = rules.join("\n");
}

function removeTabCustomFonts(tabId) {
  if (typeof document === "undefined") return;
  document.getElementById(`cbx-fonts-${tabId}`)?.remove();
}

function artModes(tab) {
  const modes = new Set(["final"]);
  for (const beat of tab?.timeline?.beats || []) {
    for (const rp of beat.panels) {
      for (const l of rp.panel.layers || []) {
        if (l.type !== "image") continue;
        if (l.altSrc?.sketch) modes.add("sketch");
        if (l.altSrc?.inks) modes.add("inks");
      }
    }
  }
  return [...modes];
}

function getBeatDisplayTitle(tab, beat) {
  if (!beat) return "";
  const containerId = beat.panels?.[0]?.sourceContainerId;
  const scene = (tab.manifest.scenes || []).find((s) => s.id === containerId);
  const page = (tab.manifest.pages || []).find((p) => p.id === containerId);
  const titleKey = scene?.titleKey || page?.titleKey;
  if (titleKey) {
    return resolveLocalizedEntry(tab.localePack, titleKey, tab.fallbackLocalePack).text;
  }
  return `${t("step")} ${beat.index + 1}`;
}

function recordRevealedBalloonsForBeat(tab) {
  if (!tab || tab.viewMode === "scroll" || tab.exploringMode || tab.inspectorSandboxActive) return;
  const beat = tab.timeline?.beats?.[tab.beatIndex];
  if (!beat) return;
  const ids = collectRevealedBalloonIdsForBeat(beat, tab.narrativeState, {
    currentStep: tab.currentStep || 0,
    revealedHotspotIds: tab.revealedHotspotIds || new Set(),
    showAllDialogues: store.state.showAllDialogues,
  });
  for (const id of ids) {
    tab.revealedBalloonIds.add(id);
  }
}

function recordRevealedBalloonsForPages(tab, pages) {
  if (!tab || tab.exploringMode || tab.inspectorSandboxActive) return;
  const ids = collectRevealedBalloonIdsForPages(pages, tab.narrativeState, {
    revealedHotspotIds: tab.revealedHotspotIds || new Set(),
    showAllDialogues: store.state.showAllDialogues,
  });
  for (const id of ids) {
    tab.revealedBalloonIds.add(id);
  }
}

function reloadTabFromDisk(tab) {
  const path = tab.path;
  const oldId = tab.tabId;
  return closeComicTab(oldId)
    .catch(() => {})
    .then(() => {
      store.state.tabs = store.state.tabs.filter((t) => t.tabId !== oldId);
      if (store.state.activeTabId === oldId) {
        store.state.activeTabId = null;
      }
      return openPathAsTab(path);
    });
}

function persistTabProgress(tab, { force = false } = {}) {
  // Con el identificador en disputa, guardar pisaría la partida de la otra obra.
  if (!tab || tab.exploringMode || tab.inspectorSandboxActive || tab.collisionPending) {
    // Mientras no se responda, la pregunta vuelve: cerrar el aviso no puede perder la lectura.
    if (tab?.collisionPending && !tab.exploringMode && !tab.inspectorSandboxActive) tab.askCollision?.();
    return Promise.resolve();
  }
  tab.saveChain = (tab.saveChain || Promise.resolve()).then(async () => {
    if (tab.exploringMode || tab.inspectorSandboxActive) return;
    const payload = buildSavedProgressPayload(tab);
    try {
      const newRev = await saveReadingProgress(
        tab.workKey,
        tab.manifest.id,
        tab.manifest.metadata.title,
        tab.path,
        tab.isLiveDir,
        tab.isLegacyCbz,
        payload,
        force
      );
      if (typeof newRev === "number") {
        tab.progressRevision = newRev;
      }
      tab.saveError = null;
    } catch (err) {
      const msg = String(err || "");
      tab.saveError = msg;
      if (msg.includes("CONFLICT:")) {
        showStatusBanner(
          t("newer"),
          {
            kind: "error",
            actions: [
              {
                label: t("saveMine"),
                onClick: () => {
                  hideStatusBanner();
                  persistTabProgress(tab, { force: true });
                },
              },
              {
                label: t("reload"),
                onClick: () => {
                  hideStatusBanner();
                  reloadTabFromDisk(tab);
                },
              },
            ],
          }
        );
      } else {
        showStatusBanner(t("saveError"), {
          kind: "error",
          actions: [
            {
              label: t("retry"),
              onClick: () => {
                hideStatusBanner();
                persistTabProgress(tab);
              },
            },
          ],
        });
      }
    }
  });
  return tab.saveChain;
}

// Solo se recarga a petición del lector y con su última posición a salvo.
if (window.cbxWeb) window.cbxWeb.prepareUpdate = async () => {
  elViewport.querySelector(".scroll-mode")?.flushPosition?.();
  await Promise.all(store.state.tabs.map(tab => tab.saveChain));
  if (opening.size || store.state.tabs.some(tab => tab.saveError || tab.tempSessionBackup || tab.collisionPending)) {
    return false;
  }
  return window.cbxWeb.canReload();
};

// Sólo una entrada o un nuevo diálogo crea un disparo. Si el mismo paso
// se repinta antes de tiempo, su nueva vista recoge el disparo pendiente.
let stageCue = null;
function queueStageSfx(tab, trigger) {
  stageCue = null;
  if (audio.output === "silent" || audio.volumes.muted || !audio.volumes.master || !audio.volumes.sfx) return;
  const { beatIndex, currentStep, sessionEpoch } = tab;
  const panels = visiblePanelsInBeat(tab.timeline.beats[beatIndex], tab.narrativeState);
  const sounds = panels.flatMap(({ panel }) => panel.sfx || []).filter(sfx =>
    trigger === "step" ? sfx.trigger === "step" && sfx.stepIndex === currentStep :
      !sfx.trigger || sfx.trigger === "enter" || (store.state.showAllDialogues && sfx.trigger === "step")
  );
  if (sounds.length) stageCue = { tab, beatIndex, currentStep, sessionEpoch, trigger, sounds };
  const next = findNextVisibleBeatIndex(tab.timeline.beats, beatIndex, tab.narrativeState);
  for (const { panel } of [...panels, ...visiblePanelsInBeat(tab.timeline.beats[next], tab.narrativeState)]) {
    for (const sfx of panel.sfx || []) {
      if (sfx.trigger !== "hotspot") audio.prepareEffect(tab.tabId, sfx.src);
    }
  }
}

function bindStageSfx(tab) {
  const cue = stageCue;
  if (!cue || cue.tab !== tab || cue.beatIndex !== tab.beatIndex ||
      cue.currentStep !== tab.currentStep || cue.sessionEpoch !== tab.sessionEpoch) {
    stageCue = null;
    return () => {};
  }
  const play = () => {
    if (stageCue !== cue) return;
    stageCue = null;
    if (store.getActiveTab() !== tab || document.hidden) return;
    for (const sfx of cue.sounds) audio.playSpotSfx(tab.tabId, sfx.src, sfx.volume ?? 0.85);
  };
  // El diálogo se ajusta en el primer frame y conserva el dibujo ya visible.
  if (cue.trigger === "step") {
    const frame = requestAnimationFrame(play);
    return () => cancelAnimationFrame(frame);
  }
  return onStageReady(elViewport.querySelector(".stage-active-beat"),
    cue.sounds.map(sfx => audio.prepareEffect(tab.tabId, sfx.src)), play);
}

// En Página y Doble suenan las viñetas en orden, al ritmo de lectura.
let sheetTimers = [];
let playingSheet = null;
function clearSheetSfx() {
  sheetTimers.forEach(clearTimeout);
  sheetTimers = [];
  playingSheet = null;
}

function playSheetSfx(tab) {
  playingSheet = { tab, viewMode: tab.viewMode, pageIndex: tab.pageIndex };
  const pages = tab.viewMode === "double" ? getDoubleSpreadPages(tab) : [tab.timeline.pages[tab.pageIndex]];
  let at = 0;
  for (const { panel } of pages.flatMap((page) => visiblePanelsInPage(page, tab.narrativeState))) {
    for (const sfx of panel.sfx || []) {
      if (sfx.trigger === "hotspot") continue;
      const play = () => {
        if (store.getActiveTab() === tab && !document.hidden) audio.playSpotSfx(tab.tabId, sfx.src, sfx.volume ?? 0.85);
      };
      if (at) sheetTimers.push(setTimeout(play, at + (sfx.trigger === "step" ? 900 : 0)));
      else play();
    }
    // De un vistazo se lee más deprisa que viñeta a viñeta.
    at += Math.min(2600, readingTime([{ balloons: panel.balloons }], tab.narrativeState, null, tab.localePack, tab.fallbackLocalePack) * 0.6);
  }
}

function triggerBeatEnterEffects(tab, { executeActions = true } = {}) {
  clearSheetSfx();
  const sheet = tab.viewMode === "paged" || tab.viewMode === "double";
  const beat = tab.timeline.beats[tab.beatIndex];
  if (!beat) return;
  if (!store.state.reducedMotion) {
    triggerHaptics(beat.atmosphere?.haptics);
  }
  for (const rp of visiblePanelsInBeat(beat, tab.narrativeState)) {
    if (executeActions && !tab.exploringMode && rp.panel.onEnterActions?.length) {
      applyActions(rp.panel.onEnterActions, tab.narrativeState);
    }
    if (tab.viewMode !== "scroll") continue;
    for (const sfx of rp.panel.sfx || []) {
      if (sfx.trigger === "enter" || !sfx.trigger) {
        audio.playSpotSfx(tab.tabId, sfx.src, sfx.volume ?? 0.85);
      }
    }
  }
  if (tab.viewMode === "stage") queueStageSfx(tab, "enter");
  if (sheet) playSheetSfx(tab);
  syncAudio(tab);
}

function syncAudio(tab) {
  if (!tab) {
    audio.stopAll();
    store.state.audio.activeTrackIds = [];
    return;
  }
  const activeIds = audio.syncTracks(
    tab.tabId,
    tab.timeline.audioTracks || [],
    tab.beatIndex,
    tab.narrativeState
  );
  store.state.audio.activeTrackIds = activeIds;
}

async function handlePendingCbxlOpen(cbxlPath) {
  const active = store.getActiveTab();
  if (active && !active.isLegacyCbz) {
    try {
      const updated = await importExternalCbxl(active.tabId, cbxlPath);
      active.locales = updated;
      const added = updated.find((l) => l.sourcePath === cbxlPath);
      if (added) await switchLocale(active, added.locale);
      else renderAll();
      return;
    } catch (err) {
      showStatusBanner(t("missingLang") + " " + err, { kind: "error" });
      return;
    }
  }
  renderAll();
  showStatusBanner(t("needBook"), {
    kind: "info",
    actions: [
      {
        label: t("open"),
        onClick: async () => {
          hideStatusBanner();
          const comicPath = await pickFileDialog([
            { name: "CBX", extensions: ["cbx"] },
          ]);
          if (comicPath) {
            await openPathAsTab(comicPath);
            await handlePendingCbxlOpen(cbxlPath);
          }
        },
      },
    ],
  });
}

// Comparte la apertura hasta que la pestaña esté lista. Dos toques rápidos
// en una portada no deben descargar dos copias ni competir al guardar.
const opening = new Map();
let requestedPath = null;
function openPathAsTab(path) {
  if (!isCbxlPath(path)) requestedPath = path;
  if (!opening.has(path)) {
    const task = loadPathAsTab(path).finally(() => opening.delete(path));
    opening.set(path, task);
  }
  return opening.get(path);
}

async function loadPathAsTab(path) {
  if (isCbxlPath(path)) {
    await handlePendingCbxlOpen(path);
    return;
  }
  // Un cómic ya abierto se recupera: dos pestañas de la misma obra chocan al guardar.
  const already = store.state.tabs.find((t) => t.path === path);
  if (already) {
    activateTab(already);
    return;
  }
  let dto;
  try {
    dto = await openComicTab(path);
    const { saved, beatIndex, pageIndex, narrativeState, currentStep } = restoreReadingPosition(dto);
    const fallbackLocalePack = await loadTabLocale(
      dto.tabId, dto.manifest.reading.defaultLocale
    ).catch(() => ({ strings: {} }));
    const { locale, localePack } = await bookLanguage(dto, fallbackLocalePack);

    const preferredView = dto.manifest.reading.defaultView || "stage";
    const defaultView = saved?.viewMode ||
      (window.innerWidth < 768 && preferredView !== "scroll" ? "stage" : preferredView);

    // La última portada pulsada gana aunque otra descarga termine después.
    if (window.cbxWeb && requestedPath !== path) {
      await closeComicTab(dto.tabId);
      return;
    }
    const popupState = new Map(Object.entries(saved?.popupState || {}));
    const visited = new Set([beatIndex]);
    for (const h of saved?.history || []) {
      if (typeof h.beatIndex === "number") visited.add(h.beatIndex);
    }
    for (let i = 0; i <= beatIndex; i++) {
      if (!saved?.history?.length) visited.add(i);
    }

    const tab = {
      tabId: dto.tabId,
      workKey: dto.workKey || `cbx::${dto.manifest.id}`,
      path: dto.path,
      isLiveDir: dto.isLiveDir,
      isLegacyCbz: dto.isLegacyCbz,
      manifest: dto.manifest,
      timeline: dto.timeline,
      locales: dto.locales,
      validation: dto.validation || null,
      viewMode: defaultView,
      beatIndex,
      pageIndex,
      currentStep,
      revealedHotspotIds: new Set(saved?.revealedHotspots || []),
      revealedBalloonIds: new Set(saved?.revealedBalloons || []),
      popupState,
      history: Array.isArray(saved?.history) ? [...saved.history] : [],
      visitedBeatIndices: visited,
      scrollRatio: saved?.scrollRatio || 0,
      locale,
      localePack,
      // Las partidas antiguas podían tener un segundo idioma activado.
      secondaryLocale: null,
      secondaryLocaleExplicit: true,
      fallbackLocalePack,
      narrativeState,
      sessionEpoch: 1,
      tempSessionBackup: null,
      tempSessionKind: null,
      inspectorSandboxActive: false,
      exploringMode: false,
      bookmarks: saved?.bookmarks || [],
      progressRevision: Number.isSafeInteger(dto.progressRevision) && dto.progressRevision >= 0
        ? dto.progressRevision : saved?.revision ?? 0,
      saveChain: Promise.resolve(),
      saveError: null,
    };

    leaveCurrentTab();
    store.state.tabs.push(tab);
    store.state.activeTabId = tab.tabId;
    store.state.openPopover = null;
    syncTabCustomFonts(tab);
    hideStatusBanner();
    // Do NOT re-execute onEnterActions when restoring a saved position (C4)
    triggerBeatEnterEffects(tab, { executeActions: !saved });
    recordRevealedBalloonsForBeat(tab);
    renderAll({ animateBeat: true });

    if (dto.collision) {
      tab.collisionPending = true;
      tab.askCollision = () => showStatusBanner(
        t("sameId", dto.collision.existingTitle),
        {
          kind: "info",
          actions: [
            {
              label: t("sameWork"),
              onClick: async () => {
                hideStatusBanner();
                try {
                  const res = await resolveEditorialCollision(
                    tab.manifest.id,
                    tab.manifest.metadata.title,
                    tab.path,
                    tab.isLiveDir,
                    false,
                    buildSavedProgressPayload(tab)
                  );
                  if (res?.workKey) tab.workKey = res.workKey;
                  if (typeof res?.revision === "number") tab.progressRevision = res.revision;
                  tab.collisionPending = false;
                  persistTabProgress(tab);
                  showToast(t("saved"));
                } catch (e) {
                  showStatusBanner(t("saveError") + " " + e, { kind: "error" });
                }
              },
            },
            {
              label: t("separate"),
              onClick: async () => {
                hideStatusBanner();
                try {
                  const res = await resolveEditorialCollision(
                    tab.manifest.id,
                    tab.manifest.metadata.title,
                    tab.path,
                    tab.isLiveDir,
                    true,
                    buildSavedProgressPayload(tab)
                  );
                  if (res?.workKey) tab.workKey = res.workKey;
                  if (typeof res?.revision === "number") tab.progressRevision = res.revision;
                  tab.collisionPending = false;
                  // Lo cargado al abrir era la partida de la otra obra.
                  if (tab.tempSessionBackup) exitTemporarySession(tab);
                  restartComic(tab);
                  showToast(t("saved"));
                } catch (e) {
                  showStatusBanner(t("saveError") + " " + e, { kind: "error" });
                }
              },
            },
          ],
        }
      );
      tab.askCollision();
    }

    showToast(tab.localePack?.metadata?.title || tab.manifest.metadata.title);
  } catch (err) {
    if (dto) {
      store.state.tabs = store.state.tabs.filter(t => t.tabId !== dto.tabId);
      if (store.state.activeTabId === dto.tabId) store.state.activeTabId = null;
      removeTabCustomFonts(dto.tabId);
      audio.stopTab(dto.tabId);
      await closeComicTab(dto.tabId).catch(() => {});
    }
    if (window.cbxWeb && requestedPath !== path) return;
    if (!store.getActiveTab()) {
      store.state.recents = await listRecentComics().catch(() => store.state.recents);
    }
    renderAll();
    showStatusBanner(t("openError") + " " + err, { kind: "error" });
  }
}

// Conserva las traducciones externas con variantes regionales sin perder la
// preferencia general cuando otro libro solo incluye el idioma base.
let selectedTag = getLanguage();
async function bookLanguage(book, fallback, requested = selectedTag) {
  const code = localeForBook(book, requested);
  const original = book.manifest.reading.defaultLocale;
  const pack = code === original ? fallback : await loadTabLocale(book.tabId, code).catch(() => null);
  if (requested !== selectedTag) return bookLanguage(book, fallback);
  return pack ? { locale: code, localePack: pack } : { locale: original, localePack: fallback };
}

let changeId = 0;
async function switchLocale(source, code, persist = true) {
  if (!code || (source && !source.locales.some(l => l.locale === code))) return;
  const id = ++changeId;
  selectedTag = code;
  setLanguage(code, persist);
  const updates = await Promise.all(store.state.tabs.map(async tab => {
    // Recargar el paquete si una traducción que acabamos de importar sustituye a otra.
    const original = tab.manifest.reading.defaultLocale;
    const fallback = source === tab && code === original
      ? await loadTabLocale(tab.tabId, original).catch(() => tab.fallbackLocalePack)
      : tab.fallbackLocalePack;
    return { tab, fallback, active: await bookLanguage(tab, fallback) };
  }));
  if (id !== changeId) return;
  elToast.classList.remove("visible");
  store.state.searchQuery = "";
  elViewport.querySelector(".scroll-mode")?.flushPosition?.();
  closeModal();
  store.state.openPopover = null;
  for (const { tab, fallback, active } of updates) {
    if (!store.state.tabs.includes(tab)) continue;
    tab.fallbackLocalePack = fallback;
    Object.assign(tab, active);
    syncTabCustomFonts(tab);
    // El idioma ya está guardado en el lector. Escribir todas las partidas
    // aquí provocaría conflictos al cambiarlo desde otra ventana.
  }
  renderAll();
  if (source && source.locale !== code) showToast(t("missingLang"));
}

function languageMenu(select, tab = null) {
  select.setAttribute("aria-label", t("language"));
  select.title = t("apply");
  const locales = tab?.locales || Object.entries(languages).map(([locale, label]) => ({ locale, label }));
  const current = tab?.locale || getLanguage();
  // El orden alfabético de los archivos del ZIP no cambia el orden del menú.
  const order = Object.keys(languages);
  const position = code => order.includes(code) ? order.indexOf(code) : order.length;
  for (const { locale, label, external } of [...locales].sort((a, b) => position(a.locale) - position(b.locale))) {
    const name = locale === "und" ? t("original") : label || locale;
    const option = new Option(external ? name + " · " + t("external") : name, locale, false, current === locale);
    option.lang = locale;
    select.add(option);
  }
  select.disabled = locales.length < 2;
  select.addEventListener("change", () => switchLocale(tab, select.value));
}

// También al volver desde el historial o al cambiar el idioma en otra pestaña.
function syncLanguage() {
  let saved;
  try { saved = supportedLanguage(localStorage.getItem(LANGUAGE_KEY)); } catch {}
  if (saved && saved !== getLanguage()) switchLocale(null, saved, false);
}
window.addEventListener("storage", event => { if (event.key === LANGUAGE_KEY) syncLanguage(); });
window.addEventListener("pageshow", event => { if (event.persisted) syncLanguage(); });

function enterExploreMode(tab, targetBeatIndex) {
  const maxIdx = Math.max(0, tab.timeline.beats.length - 1);
  const clamped = Math.max(0, Math.min(maxIdx, targetBeatIndex));
  if (!visiblePanelsInBeat(tab.timeline.beats[clamped], tab.narrativeState).length) {
    showToast(t("otherPath"));
    return;
  }
  enterTemporarySession(tab, "explore");
  tab.scrollRatio = 0;
  tab.beatIndex = clamped;
  tab.pageIndex = tab.timeline.beats[clamped]?.pageIndex ?? 0;
  tab.currentStep = 0;
  syncAudio(tab);
  renderAll({ animateBeat: true });
  showStatusBanner(t("explore"), {
    kind: "info",
    actions: [
      {
        label: t("myStory"),
        onClick: () => exitExploreMode(tab),
      },
    ],
  });
}

function exitExploreMode(tab) {
  if (!tab?.exploringMode) return;
  closeModal();
  exitTemporarySession(tab);
  hideStatusBanner();
  syncAudio(tab);
  renderAll({ animateBeat: true });
}

function toggleInspector(activeTab) {
  const nextOpen = !store.state.inspectorOpen;
  store.state.inspectorOpen = nextOpen;
  if (nextOpen) {
    if (activeTab && !activeTab.exploringMode) {
      enterTemporarySession(activeTab, "inspector");
    }
  } else {
    closeModal();
    for (const t of store.state.tabs) {
      if (t.inspectorSandboxActive) {
        exitTemporarySession(t);
      }
    }
    if (activeTab) {
      syncAudio(activeTab);
    }
  }
  renderAll();
}

function navigateToBeat(
  tab,
  beatIndex,
  step = 0,
  { pushHistory = false, executeActions = true, pageIndex = null } = {}
) {
  const maxIdx = Math.max(0, tab.timeline.beats.length - 1);
  const next = Math.max(0, Math.min(maxIdx, beatIndex));
  const changed = next !== tab.beatIndex;
  if (changed && pushHistory) {
    const curBeat = tab.timeline.beats[tab.beatIndex];
    tab.history.push({
      beatIndex: tab.beatIndex,
      beatId: curBeat?.id || null,
      pageIndex: tab.pageIndex,
      step: tab.currentStep,
      choiceId: null,
      stateSnapshot: {},
    });
  }
  tab.beatIndex = next;
  tab.pageIndex = pageIndex ?? (tab.timeline.beats[next]?.pageIndex ?? 0);
  tab.currentStep = step;
  tab.scrollRatio = 0;
  if (!tab.exploringMode && !tab.inspectorSandboxActive) {
    tab.visitedBeatIndices.add(next);
  }
  if (changed) {
    triggerBeatEnterEffects(tab, { executeActions });
  }
  recordRevealedBalloonsForBeat(tab);
  persistTabProgress(tab);
  renderAll({ animateBeat: changed });
}

function navigateToTargetId(tab, targetId) {
  const range = tab.timeline.idToBeatRange?.[targetId];
  if (Array.isArray(range) && range.length >= 1) {
    navigateToBeat(tab, range[0], 0, { pushHistory: true, executeActions: true });
  }
}

function advance(tab) {
  if (!tab) return;
  audio.unlockFromGesture();

  elViewport.querySelector(".scroll-mode")?.flushPosition?.();
  const plan = planAdvance(tab, { showAllDialogues: store.state.showAllDialogues });
  if (plan.action === "step") {
    tab.currentStep = plan.nextStep;
    queueStageSfx(tab, "step");
    recordRevealedBalloonsForBeat(tab);
    persistTabProgress(tab);
    renderToolbar();
    renderViewportAndInspector({ animateBeat: false });
  } else if (plan.action === "blocked_by_choice") {
    const choicesBar = elViewport.querySelector(".choices-bar");
    const firstEnabled = choicesBar?.querySelector("button:not(:disabled)");
    choicesBar?.scrollIntoView?.({ behavior: store.state.reducedMotion ? "auto" : "smooth", block: "center" });
    (firstEnabled || choicesBar)?.focus();
    showToast(
      plan.unlockedCount > 0
        ? t("choice")
        : t("resolve")
    );
  } else if (plan.action === "goto_page") {
    navigateToBeat(tab, plan.beatIndex, 0, {
      pushHistory: true,
      executeActions: true,
      pageIndex: plan.pageIndex,
    });
  } else if (plan.action === "goto_beat") {
    navigateToBeat(tab, plan.beatIndex, 0, { pushHistory: tab.viewMode !== "scroll", executeActions: true });
  } else if (plan.action === "end_of_comic") {
    showToast(t("end"));
  }
}

function stepBack(tab) {
  if (!tab) return;
  audio.unlockFromGesture();

  elViewport.querySelector(".scroll-mode")?.flushPosition?.();
  const plan = planStepBack(tab);
  if (plan.action === "step") {
    tab.currentStep = plan.nextStep;
    persistTabProgress(tab);
    renderToolbar();
    renderViewportAndInspector({ animateBeat: false });
  } else if (plan.action === "pop_history") {
    if (plan.restoreState) {
      tab.narrativeState = JSON.parse(JSON.stringify(plan.restoreState));
    }
    navigateToBeat(tab, plan.beatIndex, plan.step, {
      pushHistory: false,
      executeActions: false,
      pageIndex: plan.pageIndex,
    });
  } else if (plan.action === "goto_page") {
    navigateToBeat(tab, plan.beatIndex, plan.step, {
      pushHistory: false,
      executeActions: false,
      pageIndex: plan.pageIndex,
    });
  } else if (plan.action === "goto_beat") {
    navigateToBeat(tab, plan.beatIndex, plan.step, {
      pushHistory: false,
      executeActions: false,
    });
  }
}

function restartComic(tab) {
  closeModal();
  // Al explorar se relee la copia: la partida guardada espera intacta en tempSessionBackup.
  const temporary = tab.exploringMode || tab.inspectorSandboxActive;
  tab.sessionEpoch = (tab.sessionEpoch || 0) + 1;
  tab.beatIndex = 0;
  tab.pageIndex = 0;
  tab.currentStep = 0;
  tab.scrollRatio = 0;
  tab.history = [];
  tab.revealedHotspotIds = new Set();
  tab.revealedBalloonIds = new Set();
  tab.popupState = new Map();
  tab.visitedBeatIndices = new Set([0]);
  tab.narrativeState = { ...(tab.manifest.initialState || {}) };
  if (!temporary) hideStatusBanner();
  triggerBeatEnterEffects(tab, { executeActions: true });
  recordRevealedBalloonsForBeat(tab);
  persistTabProgress(tab);
  renderAll({ animateBeat: true });
  showToast(temporary ? t("explore") : t("restart"));
}

function leaveCurrentTab() {
  const tab = store.getActiveTab();
  if (!tab) return;
  elViewport.querySelector(".scroll-mode")?.flushPosition?.();
  if (store.state.cinema) toggleCinema(false);
  if (tab.tempSessionBackup) exitTemporarySession(tab);
  closeModal();
  store.state.inspectorOpen = false;
  hideStatusBanner();
}

function activateTab(tab) {
  requestedPath = tab.path;
  if (tab !== store.getActiveTab()) leaveCurrentTab();
  store.state.activeTabId = tab.tabId;
  store.state.openPopover = null;
  syncAudio(tab);
  renderAll();
  if (tab.collisionPending) tab.askCollision?.();
}

async function goHome() {
  const tab = store.getActiveTab();
  requestedPath = null;
  leaveCurrentTab();
  await tab?.saveChain;
  if (requestedPath !== null || tab !== store.getActiveTab()) return;
  if (window.cbxDemo && tab?.saveError &&
      !window.confirm(t("unsaved"))) return;
  if (window.cbxDemo) return window.cbxDemo.home();
  store.state.activeTabId = null;
  store.state.openPopover = null;
  audio.stopAll();
  hideStatusBanner();
  store.state.recents = await listRecentComics().catch(() => store.state.recents);
  if (!store.getActiveTab()) renderAll();
}

function renderTabbar() {
  elTabbar.innerHTML = "";
  const homeTab = document.createElement("button");
  homeTab.type = "button";
  homeTab.className = `tab-item${store.state.activeTabId === null ? " active" : ""}`;
  homeTab.innerHTML = icon("library") + (window.cbxDemo ? t("demos") : t("home"));
  homeTab.addEventListener("click", () => goHome());
  elTabbar.appendChild(homeTab);

  for (const tab of store.state.tabs) {
    const item = document.createElement("div");
    item.className = `tab-item${store.state.activeTabId === tab.tabId ? " active" : ""}`;
    const title = tab.localePack?.metadata?.title || tab.manifest.metadata.title;
    item.innerHTML = `
      <span>${escapeHtml(title)}</span>
      <span class="tab-badge${tab.isLiveDir ? " live" : ""}">${tab.isLiveDir ? "LIVE" : tab.isLegacyCbz ? "CBZ" : "CBX"}</span>
      <button type="button" class="tab-close" aria-label="${t("closeTab")}" title="${t("closeTab")}">×</button>
    `;
    const tabName = item.firstElementChild;
    tabName.tabIndex = 0;
    tabName.setAttribute("role", "button");
    tabName.title = title;
    tabName.addEventListener("keydown", ev => {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        activateTab(tab);
      }
    });
    item.addEventListener("click", () => activateTab(tab));
    item.querySelector(".tab-close").addEventListener("click", async (ev) => {
      ev.stopPropagation();
      if (window.cbxDemo) return goHome();
      if (store.getActiveTab() === tab) leaveCurrentTab();
      await tab.saveChain;
      audio.stopTab(tab.tabId);
      removeTabCustomFonts(tab.tabId);
      await closeComicTab(tab.tabId);
      store.state.tabs = store.state.tabs.filter((t) => t.tabId !== tab.tabId);
      if (store.state.activeTabId === tab.tabId) {
        store.state.activeTabId = store.state.tabs[0]?.tabId ?? null;
      }
      syncAudio(store.getActiveTab());
      if (!store.state.activeTabId) {
        store.state.recents = await listRecentComics().catch(() => store.state.recents);
      }
      renderAll();
    });
    elTabbar.appendChild(item);
  }

  if (canPickFiles()) {
    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "tab-add-btn";
    addBtn.title = t("open") + " (.cbx / .cbz)";
    addBtn.textContent = "+";
    addBtn.addEventListener("click", () => handleOpenFile());
    elTabbar.appendChild(addBtn);
  }
}

async function handleOpenFile() {
  const path = await pickFileDialog([
    { name: "CBX / CBZ / CBXL", extensions: ["cbx", "cbz", "cbxl"] },
  ]);
  if (path) await openPathAsTab(path);
}

async function handleOpenFolder() {
  const dir = await pickFolderDialog();
  if (dir) await openPathAsTab(dir);
}

async function handleImportCbxl(tab) {
  const path = await pickFileDialog([
    { name: t("addLang") + " (.cbxl / .json)", extensions: ["cbxl", "json"] },
  ]);
  if (!path) return;
  try {
    const updated = await importExternalCbxl(tab.tabId, path);
    tab.locales = updated;
    const lastExt = updated.find((l) => l.sourcePath === path) || updated[updated.length - 1];
    if (lastExt) await switchLocale(tab, lastExt.locale);
    else renderAll();
  } catch (err) {
    showStatusBanner(t("missingLang") + " " + err, { kind: "error" });
  }
}

function renderToolbar() {
  const tab = store.getActiveTab();
  if (!tab) {
    elToolbar.classList.add("hidden");
    return;
  }
  elToolbar.classList.remove("hidden");
  const beat = tab.timeline.beats[tab.beatIndex];
  const sceneTitle = getBeatDisplayTitle(tab, beat);
  const totalBeats = tab.timeline.beats.length;
  const stage = tab.viewMode === "stage";
  const pageCount = tab.timeline.pages.length;
  const singleSheet = pageCount === 1 && totalBeats > 1;
  const progress = stage
    ? t("progress", t(singleSheet ? "panel" : "step"), tab.beatIndex + 1, totalBeats)
    : t("progress", t("page"), tab.pageIndex + 1, pageCount);
  const maxStep = maxStepForBeat(beat, tab.narrativeState);
  const pendingSteps =
    tab.viewMode === "stage" && !store.state.showAllDialogues && tab.currentStep < maxStep;
  const next = planAdvance(tab, { showAllDialogues: store.state.showAllDialogues });
  const pageTurnAvailable = next.action === "goto_page";
  const rtl = !stage && tab.manifest.reading?.direction === "rtl";

  const audioLabel = t(store.state.audio.muted ? "mute" : audio.output === "effects" ? "basic" : audio.output === "silent" ? "silent" : "audio");
  const nextButton = (id, name, glyph) => `<button type="button" class="btn primary" id="${id}" aria-label="${name}" title="${name}"><span>${t("next")}</span>${icon(glyph)}</button>`;
  elToolbar.innerHTML = `
    <div class="toolbar-group">
      <button type="button" class="btn narrow-only" id="btn-home" aria-label="${window.cbxDemo ? t("demos") : t("home")}">${icon("library")}</button>
      ${!stage && pageCount === 1 ? "" : `<button type="button" class="btn" id="btn-back" title="${t("back")}" aria-label="${t("back")}">${icon(rtl ? "next" : "back")}<span class="action-label">${t("back")}</span></button>`}
      <span class="toolbar-title"><span>${escapeHtml(sceneTitle)}</span><small>${progress}</small></span>
      ${
        tab.exploringMode
          ? `<button type="button" class="btn primary" id="btn-exit-explore" aria-label="${t("myStory")}">${icon("restore")}<span class="action-label">${t("myStory")}</span></button>`
          : ""
      }
      ${
        pendingSteps
          ? nextButton("btn-next-step", t("progress", t("nextDialogue"), tab.currentStep + 1, maxStep), "dialogue")
          : tab.viewMode === "scroll" && next.action === "blocked_by_choice"
            ? `<button type="button" class="btn primary" id="btn-next-step" aria-label="${t("choice")}"><span>${t("choice")}</span>${icon("down")}</button>`
          : next.action === "goto_beat"
            ? nextButton("btn-next-step", t("nextPanel"), "next")
          : pageTurnAvailable
            ? nextButton("btn-next-page", t("nextPage"), rtl ? "back" : "next")
            : ""
      }
      ${singleSheet ? `<button type="button" class="btn" id="btn-sheet-view" title="${stage ? t("sheet") : t("panels")}" aria-label="${stage ? t("sheet") : t("panels")}">${icon(stage ? "book" : "layers")}<span class="action-label">${stage ? t("sheet") : t("panels")}</span></button>` : ""}
    </div>
    <div class="toolbar-group toolbar-tools">
      <button type="button" class="btn ${store.state.cinema ? "active" : "wide-only"}" id="btn-cine" aria-label="${t(store.state.cinema ? "pause" : "cine")}" aria-pressed="${Boolean(store.state.cinema)}" title="${t("auto")}">${icon(store.state.cinema ? "pause" : "play")}<span class="action-label">${t(store.state.cinema ? "pause" : "cine")}</span></button>
      <select class="select wide-only" id="sel-locale"></select>
      <button type="button" class="btn wide-only ${store.state.audio.activeTrackIds.length && !store.state.audio.muted ? "active" : ""}" id="btn-audio" title="${audioLabel}" aria-label="${audioLabel}">
        ${icon(store.state.audio.muted || audio.output === "silent" ? "mute" : "sound")}
      </button>
      <button type="button" class="btn wide-only ${store.state.showAllDialogues ? "active" : ""}" id="btn-show-all" title="${t("allLines")}" aria-label="${t("allLines")}" aria-pressed="${Boolean(store.state.showAllDialogues)}">${icon("dialogue")}</button>
      <button type="button" class="btn wide-only" id="btn-search" title="${t("searchLines")} (Ctrl+F)" aria-label="${t("search")}">${icon("search")}</button>
      <button type="button" class="btn" id="btn-more" aria-label="${t("more")}" title="${t("options")}">${icon("more")}<span class="action-label">${t("more")}</span></button>
    </div>
  `;

  elToolbar.querySelector("#btn-cine")?.addEventListener("click", () => toggleCinema());
  elToolbar.querySelector("#btn-home").addEventListener("click", () => goHome());
  elToolbar.querySelector("#btn-back")?.addEventListener("click", () => stepBack(tab));
  elToolbar.querySelector("#btn-sheet-view")?.addEventListener("click", () => {
    tab.viewMode = stage ? "paged" : "stage";
    store.state.openPopover = null;
    persistTabProgress(tab);
    renderAll();
  });
  elToolbar.querySelector("#btn-exit-explore")?.addEventListener("click", () => exitExploreMode(tab));
  elToolbar.querySelector("#btn-next-step")?.addEventListener("click", () => advance(tab));
  elToolbar.querySelector("#btn-next-page")?.addEventListener("click", () => advance(tab));

  languageMenu(elToolbar.querySelector("#sel-locale"), tab);

  elToolbar.querySelector("#btn-audio").addEventListener("click", () => {
    store.state.openPopover = store.state.openPopover === "audio" ? null : "audio";
    renderPopover();
  });
  elToolbar.querySelector("#btn-show-all").addEventListener("click", () => {
    store.state.showAllDialogues = !store.state.showAllDialogues;
    renderAll();
  });
  elToolbar.querySelector("#btn-search").addEventListener("click", () => {
    store.state.openPopover = store.state.openPopover === "search" ? null : "search";
    renderPopover();
  });
  elToolbar.querySelector("#btn-more").addEventListener("click", () => {
    store.state.openPopover = store.state.openPopover === "more" ? null : "more";
    renderPopover();
  });
}

function renderPopover() {
  const tab = store.getActiveTab();
  const kind = store.state.openPopover;
  for (const [id, value] of [["btn-more","more"], ["btn-search","search"], ["btn-audio","audio"]]) {
    const button = elToolbar.querySelector("#" + id);
    if (!button) continue;
    button.setAttribute("aria-expanded", String(kind === value));
    button.classList.toggle("open", kind === value);
  }
  if (!tab || !kind) {
    elPopover.classList.add("hidden");
    return;
  }
  elPopover.classList.remove("hidden");

  if (kind === "more") {
    const modes = artModes(tab);
    const nextMode = modes[(modes.indexOf(store.state.artLayerMode) + 1) % modes.length];
    const isBookmarked = (tab.bookmarks || []).some((b) => b.beatIndex === tab.beatIndex);
    elPopover.innerHTML = `
      <h3>${t("options")} <button type="button" class="tab-close" id="pop-close" aria-label="${t("close")}">×</button></h3>
      <label class="language-row">
        <span>${t("language")}<small>${t("apply")}</small></span>
        <select class="select" id="sel-main-locale"></select>
      </label>
      <div class="narrow-only narrow-tools">
        <button type="button" class="btn ${store.state.cinema ? "active" : ""}" id="btn-cine-narrow">${icon(store.state.cinema ? "pause" : "play")} ${t(store.state.cinema ? "pause" : "cine")}</button>
        <button type="button" class="btn" data-open="audio">${icon("sound")} ${t("audio")}</button>
        <button type="button" class="btn" data-open="search">${icon("search")} ${t("search")}</button>
        <button type="button" class="btn ${store.state.showAllDialogues ? "active" : ""}" id="btn-all-narrow">${icon("dialogue")} ${t("allLines")}</button>
      </div>
      <div class="setting-title">${t("theme")}</div>
      ${palettes()}
      <label class="slider-row ambient-option"><input type="checkbox" id="chk-ambient"> ${t("ambientLight")}</label>
      <div class="setting-title">${t("view")}</div>
      <div class="segmented" style="margin-bottom:10px;width:100%;justify-content:space-between;">
        <button type="button" class="btn ${tab.viewMode === "stage" ? "active" : ""}" data-view="stage">${t("stage")}</button>
        <button type="button" class="btn ${tab.viewMode === "paged" ? "active" : ""}" data-view="paged">${t("page")}</button>
        <button type="button" class="btn ${tab.viewMode === "double" ? "active" : ""}" data-view="double">${t("double")}</button>
        <button type="button" class="btn ${tab.viewMode === "scroll" ? "active" : ""}" data-view="scroll">${t("scroll")}</button>
      </div>
      ${
        tab.viewMode !== "stage"
          ? `<div class="slider-row"><span>${t("zoomView")}</span><button type="button" class="btn" id="btn-zoom-out">−</button><button type="button" class="btn" id="btn-zoom-in">+</button></div>`
          : ""
      }
      <div class="option-list">
        ${
          canPickFiles()
            ? `<button type="button" class="btn" id="btn-add-cbxl">${icon("globe")} ${t("addLang")} (.cbxl)</button>`
            : ""
        }
        <button type="button" class="btn ${isBookmarked ? "active" : ""}" id="btn-bookmark">${icon("bookmark")} ${isBookmarked ? t("removeMark") : t("addMark")}</button>
        <button type="button" class="btn ${store.state.artLayerMode !== "final" ? "active" : ""}" id="btn-dc" ${modes.length < 2 ? "hidden disabled" : ""}>${icon("layers")} ${t(nextMode)}</button>
        <label class="slider-row" style="margin:4px 0;"><input type="checkbox" id="chk-reduced" ${store.state.reducedMotion ? "checked" : ""}> ${t("reduced")}</label>
        ${
          isTauriEnv()
            ? `<button type="button" class="btn" id="btn-open-export">${icon("export")} ${t("export")} PDF / CBZ</button>`
            : `<div style="font-size:11px;color:var(--muted);">${t("desktop")}</div>`
        }
        <button type="button" class="btn ${store.state.inspectorOpen ? "active" : ""}" id="btn-inspector">${icon("tools")} ${t("tools")}</button>
      </div>
    `;
    elPopover.querySelector("#pop-close").addEventListener("click", () => {
      store.state.openPopover = null;
      renderPopover();
    });
    bindAppearance(elPopover);
    languageMenu(elPopover.querySelector("#sel-main-locale"), tab);
    elPopover.querySelectorAll("[data-open]").forEach((btn) =>
      btn.addEventListener("click", () => {
        store.state.openPopover = btn.dataset.open;
        renderPopover();
      })
    );
    elPopover.querySelector("#btn-cine-narrow")?.addEventListener("click", () => {
      store.state.openPopover = null;
      toggleCinema();
    });
    elPopover.querySelector("#btn-all-narrow").addEventListener("click", () => {
      store.state.showAllDialogues = !store.state.showAllDialogues;
      renderAll();
    });
    elPopover.querySelectorAll("[data-view]").forEach((btn) => {
      btn.addEventListener("click", () => {
        tab.viewMode = btn.dataset.view;
        persistTabProgress(tab);
        renderAll();
      });
    });
    elPopover.querySelector("#btn-zoom-in")?.addEventListener("click", () => {
      store.state.zoom = Math.min(2.2, +(store.state.zoom + 0.15).toFixed(2));
      renderViewportAndInspector({ animateBeat: false });
    });
    elPopover.querySelector("#btn-zoom-out")?.addEventListener("click", () => {
      store.state.zoom = Math.max(0.5, +(store.state.zoom - 0.15).toFixed(2));
      renderViewportAndInspector({ animateBeat: false });
    });
    elPopover.querySelector("#btn-add-cbxl")?.addEventListener("click", () => handleImportCbxl(tab));
    elPopover.querySelector("#btn-bookmark").addEventListener("click", async () => {
      const beat = tab.timeline.beats[tab.beatIndex];
      const label = `${getBeatDisplayTitle(tab, beat)} (${t("step")} ${tab.beatIndex + 1})`;
      const updated = await toggleBookmark(
        tab.workKey,
        tab.manifest.id,
        tab.beatIndex,
        beat?.id || null,
        label
      ).catch(() => null);
      if (updated && Array.isArray(updated.bookmarks) && isTauriEnv()) {
        tab.bookmarks = updated.bookmarks;
        if (typeof updated.revision === "number") {
          tab.progressRevision = updated.revision;
        }
      } else {
        const idx = tab.bookmarks.findIndex((b) => b.beatIndex === tab.beatIndex);
        if (idx >= 0) tab.bookmarks.splice(idx, 1);
        else tab.bookmarks.push({ beatIndex: tab.beatIndex, beatId: beat?.id || null, label, createdAt: Date.now() });
        persistTabProgress(tab);
      }
      renderAll();
    });
    elPopover.querySelector("#btn-dc").addEventListener("click", () => {
      store.state.artLayerMode = nextMode;
      store.state.openPopover = null;
      renderAll();
    });
    elPopover.querySelector("#chk-reduced").addEventListener("change", (ev) => {
      store.state.reducedMotion = ev.target.checked;
      document.documentElement.classList.toggle("reduced-motion", store.state.reducedMotion);
      renderAll();
    });
    elPopover.querySelector("#btn-open-export")?.addEventListener("click", () => {
      store.state.openPopover = "export";
      renderPopover();
    });
    elPopover.querySelector("#btn-inspector").addEventListener("click", () => {
      store.state.openPopover = null;
      toggleInspector(tab);
    });
  } else if (kind === "audio") {
    elPopover.innerHTML = `
      <h3>${t("audio")} <button type="button" class="tab-close" id="pop-close" aria-label="${t("close")}">×</button></h3>
      ${audio.output === "effects" ? `<p>${t("linux")}</p>` : ""}
      ${audio.output === "silent" ? `<p>${t("noAudio")}</p>` : ""}
      <div class="slider-row"><span>${t("master")}</span><input type="range" id="vol-master" min="0" max="1" step="0.05" value="${store.state.audio.master}"></div>
      <div class="slider-row"><span>${t("ambient")}</span><input type="range" id="vol-ambient" min="0" max="1" step="0.05" value="${store.state.audio.ambient}" ${audio.output === "web" ? "" : "disabled"}></div>
      <div class="slider-row"><span>${t("effects")}</span><input type="range" id="vol-sfx" min="0" max="1" step="0.05" value="${store.state.audio.sfx}"></div>
      <div class="slider-row">
        <label><input type="checkbox" id="chk-mute" ${store.state.audio.muted ? "checked" : ""}> ${t("muteAll")} (M)</label>
      </div>
      <div class="slider-row">
        <label><input type="checkbox" id="chk-battery" ${store.state.batterySaver ? "checked" : ""}> ${t("battery")}</label>
      </div>
    `;
    elPopover.querySelector("#pop-close").addEventListener("click", () => {
      store.state.openPopover = null;
      renderPopover();
    });
    const updateVol = () => {
      store.state.audio.master = Number(elPopover.querySelector("#vol-master").value);
      store.state.audio.ambient = Number(elPopover.querySelector("#vol-ambient").value);
      store.state.audio.sfx = Number(elPopover.querySelector("#vol-sfx").value);
      store.state.audio.muted = elPopover.querySelector("#chk-mute").checked;
      audio.setVolumes(store.state.audio);
      renderToolbar();
    };
    ["#vol-master", "#vol-ambient", "#vol-sfx", "#chk-mute"].forEach((s) =>
      elPopover.querySelector(s).addEventListener("input", updateVol)
    );
    elPopover.querySelector("#chk-battery").addEventListener("change", (ev) => {
      store.state.batterySaver = ev.target.checked;
      renderViewportAndInspector({ animateBeat: false });
    });
  } else if (kind === "search") {
    elPopover.innerHTML = `
      <h3>${t("searchLines")} (Ctrl+F) <button type="button" class="tab-close" id="pop-close" aria-label="${t("close")}">×</button></h3>
      <input type="text" class="search-input" id="search-box" placeholder="${t("query")}" value="${escapeHtml(store.state.searchQuery)}" />
      <div class="segmented" style="margin-bottom:8px;width:100%;">
        <button type="button" class="btn ${store.state.searchScope === "read" ? "active" : ""}" id="scope-read" style="flex:1;justify-content:center;">${t("readOnly")}</button>
        <button type="button" class="btn ${store.state.searchScope === "all" ? "active" : ""}" id="scope-all" style="flex:1;justify-content:center;">${t("all")}</button>
      </div>
      ${
        store.state.searchScope === "all"
          ? `<div style="font-size:11px;color:var(--accent-amber);margin-bottom:8px;">⚠️ ${t("spoilers")}</div>`
          : ""
      }
      <div id="search-results"></div>
    `;
    const closeSearch = () => {
      store.state.openPopover = null;
      renderPopover();
      elToolbar.querySelector("#btn-search")?.focus();
    };
    elPopover.querySelector("#pop-close").addEventListener("click", closeSearch);
    const box = elPopover.querySelector("#search-box");
    const resDiv = elPopover.querySelector("#search-results");

    const runQuery = () => {
      store.state.searchQuery = box.value;
      const hits = searchComicDialogues(tab, box.value, { scope: store.state.searchScope });
      resDiv.innerHTML = "";
      if (!box.value.trim()) {
        resDiv.innerHTML = `<div style="color:var(--muted);font-size:12px;">${t("query")}</div>`;
        return;
      }
      if (hits.length === 0) {
        resDiv.innerHTML = `<div style="color:var(--muted);font-size:12px;">${t("noHits")}</div>`;
        return;
      }
      for (const h of hits) {
        const card = document.createElement("button");
        card.type = "button";
        card.className = "search-result";
        card.style.width = "100%";
        card.style.textAlign = "left";
        card.style.background = "transparent";
        card.style.color = "inherit";
        const tags = [];
        if (h.isLocked) tags.push("🔒 " + t("locked"));
        card.innerHTML = `
          <div style="color:var(--ink);font-weight:600;margin-bottom:2px;">${t("step")} ${h.beatIndex + 1} ${h.speaker ? `· ${escapeHtml(h.speaker)}` : ""} ${tags.length ? `· ${escapeHtml(tags.join(" · "))}` : ""}</div>
          <div>${escapeHtml(h.text)}</div>
        `;
        card.addEventListener("click", () => {
          if (h.isLocked) {
            showToast(t("lockedLine"));
          } else if (h.isUnread) {
            enterExploreMode(tab, h.beatIndex);
            if (tab.exploringMode) {
              tab.currentStep = h.stepIndex || 0;
              if (h.hotspotId) tab.revealedHotspotIds.add(h.hotspotId);
              renderAll();
            }
          } else {
            navigateToBeat(tab, h.beatIndex, h.stepIndex || 0, {
              pushHistory: true,
              executeActions: false,
            });
            if (h.hotspotId) {
              tab.revealedHotspotIds.add(h.hotspotId);
              renderViewportAndInspector({ animateBeat: false });
            }
          }
          closeSearch();
        });
        resDiv.appendChild(card);
      }
    };

    elPopover.querySelector("#scope-read").addEventListener("click", () => {
      store.state.searchScope = "read";
      renderPopover();
    });
    elPopover.querySelector("#scope-all").addEventListener("click", () => {
      store.state.searchScope = "all";
      renderPopover();
    });
    box.addEventListener("input", runQuery);
    box.focus();
    runQuery();
  } else if (kind === "export") {
    elPopover.innerHTML = `
      <h3>${t("export")} <button type="button" class="tab-close" id="pop-close" aria-label="${t("close")}">×</button></h3>
      <p style="font-size:12px;color:var(--muted);margin-top:0;">
        <strong>${escapeHtml(tab.localePack?.label || tab.locale)}</strong> · ${t("exportNote")}
      </p>
      <div style="display:flex;gap:8px;">
        <button type="button" class="btn primary" id="do-export-pdf" style="flex:1;justify-content:center;">${t("export")} PDF</button>
        <button type="button" class="btn" id="do-export-cbz" style="flex:1;justify-content:center;">${t("export")} CBZ</button>
      </div>
    `;
    elPopover.querySelector("#pop-close").addEventListener("click", () => {
      store.state.openPopover = null;
      renderPopover();
    });
    elPopover.querySelector("#do-export-pdf").addEventListener("click", () => {
      store.state.openPopover = null;
      renderPopover();
      exportActiveComic(tab, "pdf", showToast).catch((e) =>
        showStatusBanner(String(e), { kind: "error" })
      );
    });
    elPopover.querySelector("#do-export-cbz").addEventListener("click", () => {
      store.state.openPopover = null;
      renderPopover();
      exportActiveComic(tab, "cbz", showToast).catch((e) =>
        showStatusBanner(String(e), { kind: "error" })
      );
    });
  }
}

function renderTimelineStrip() {
  const tab = store.getActiveTab();
  if (!tab || (tab.viewMode !== "stage" && tab.timeline.pages.length === 1)) {
    elTimeline.classList.add("hidden");
    elTimeline.innerHTML = "";
    return;
  }
  elTimeline.classList.remove("hidden");
  elTimeline.innerHTML = "";

  const beats = tab.timeline.beats || [];
  const bookmarkedSet = new Set((tab.bookmarks || []).map((b) => b.beatIndex));

  beats.forEach((beat, idx) => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = `beat-chip${idx === tab.beatIndex ? " active" : ""}`;
    const reachable = visiblePanelsInBeat(beat, tab.narrativeState).length > 0;
    const visited = reachable && tab.visitedBeatIndices.has(idx);
    if (!reachable) {
      chip.disabled = true;
      chip.title = t("otherPath");
    }
    const label = getBeatDisplayTitle(tab, beat);
    const name = visited ? label : t("step") + " " + (idx + 1);
    chip.classList.toggle("visited", visited);
    chip.classList.toggle("marked", bookmarkedSet.has(idx));
    if (reachable) chip.title = name;
    chip.setAttribute("aria-label", (idx + 1) + " · " + chip.title);
    chip.textContent = idx + 1;
    chip.addEventListener("click", () => {
      if (!visiblePanelsInBeat(beat, tab.narrativeState).length) return;
      if (visited) {
        navigateToBeat(tab, idx, 0, { pushHistory: true, executeActions: false });
      } else {
        enterExploreMode(tab, idx);
      }
    });
    elTimeline.appendChild(chip);
    if (idx === tab.beatIndex) {
      chip.setAttribute("aria-current", "step");
      requestAnimationFrame(() => chip.scrollIntoView({ inline: "nearest", block: "nearest" }));
    }
  });
}

function renderHomeScreen() {
  elInspector.classList.add("hidden");
  elPopover.classList.add("hidden");
  const recentTitle = r => store.state.tabs.find(tab => tab.path === r.path)?.localePack?.metadata?.title
    || r.titles?.[getLanguage()] || r.title;
  const firstRecent = store.state.recents[0];
  elViewport.innerHTML = `
    <div class="home-screen">
      <div class="home-settings">
        <div class="wordmark"><img src="./pliegue.svg" alt="" width="42" height="42" /><b>CBX</b> Reader</div>
        ${palettes()}
        <label class="language-row">
          ${icon("globe")}<select class="select" id="home-locale" title="${t("language")}"></select>
        </label>
      </div>
      <div class="home-hero">
        <img src="./pliegue-entero.svg" class="mascot" width="720" height="532" alt="${t("mascot")}" />
        <div class="library-info">
        <h1>${t("home")}</h1>
        <p>${window.cbxWeb ? t("privateFiles") : t("intro")}</p>
        <div class="home-actions">
          ${
            firstRecent
              ? `<button type="button" class="btn primary" id="home-continue">${icon("play")} ${t("resume")} «${escapeHtml(recentTitle(firstRecent))}» (${t("step")} ${(firstRecent.progress?.beatIndex ?? 0) + 1})</button>`
              : ""
          }
          ${
            canPickFiles()
              ? `<button type="button" class="btn ${firstRecent ? "" : "primary"}" id="home-open-file">${icon("folder")} ${t("open")} (.cbx / .cbz)</button>
                 ${isTauriEnv() ? `<button type="button" class="btn" id="home-open-folder">${icon("tools")} ${t("creator")}</button>` : ""}`
              : `<div style="color:var(--muted);font-size:13px;">${t("open")} · <code>cbx serve comic.cbx</code></div>`
          }
        </div>
        </div>
      </div>
      <div class="recents-section">
        <h2>${t("recents")}</h2>
        <div class="recents-grid" id="recents-grid"></div>
      </div>
      <div class="recents-section hidden" id="catalogue">
        <h2>${t("catalog")}</h2>
        <div class="recents-grid" id="catalogue-grid"></div>
      </div>
    </div>
  `;

  bindAppearance(elViewport);
  languageMenu(elViewport.querySelector("#home-locale"));
  elViewport.querySelector("#home-continue")?.addEventListener("click", () => {
    openPathAsTab(firstRecent.path);
  });
  elViewport.querySelector("#home-open-file")?.addEventListener("click", () => handleOpenFile());
  elViewport.querySelector("#home-open-folder")?.addEventListener("click", () => handleOpenFolder());

  coverUrls.splice(0).forEach((u) => URL.revokeObjectURL(u));
  renderCatalogue();
  const grid = elViewport.querySelector("#recents-grid");
  if (store.state.recents.length === 0) {
    grid.parentElement.hidden = true;
  } else {
    for (const r of store.state.recents) {
      const total = r.progress?.totalBeats || r.totalBeats || 1;
      const cur = (r.progress?.beatIndex ?? 0) + 1;
      const pct = r.progress ? Math.min(100, Math.round((cur / total) * 100)) : 0;
      const card = document.createElement("div");
      card.className = "recent-card";
      card.tabIndex = 0;
      const relocateNote = r.needsRelocate
        ? `<div style="font-size:11px;color:var(--accent-amber);">⚠️ ${t("locate")}</div>`
        : "";
      card.innerHTML = `
        <div class="recent-title">${escapeHtml(recentTitle(r))}</div>
        <div class="recent-meta">${t("progress", t("step"), cur, total)}</div>
        ${relocateNote}
        <div class="progress-bar"><div class="progress-fill" style="width:${pct}%"></div></div>
      `;
      if (r.cover) card.prepend(coverImage(URL.createObjectURL(r.cover), true));
      if (window.cbxWeb) {
        const del = document.createElement("button");
        del.type = "button";
        del.className = "tab-close card-remove";
        del.textContent = "×";
        del.setAttribute("aria-label", t("delete") + " · " + recentTitle(r));
        del.addEventListener("click", async (ev) => {
          ev.stopPropagation();
          if (!window.confirm(t("deleteConfirm", recentTitle(r)))) return;
          const tab = store.state.tabs.find((t) => t.path === r.path);
          if (tab) {
            removeTabCustomFonts(tab.tabId);
            await closeComicTab(tab.tabId);
            store.state.tabs = store.state.tabs.filter((t) => t !== tab);
          }
          await removeFromLibrary(r.path);
          goHome();
        });
        card.appendChild(del);
      }
      const openOrRelocate = async () => {
        if (r.needsRelocate && isTauriEnv()) {
          const picked = await pickFileDialog([
            { name: "CBX / CBZ", extensions: ["cbx", "cbz"] },
          ]);
          if (picked) await openPathAsTab(picked);
          return;
        }
        await openPathAsTab(r.path);
      };
      card.addEventListener("click", openOrRelocate);
      card.addEventListener("keydown", (ev) => {
        if (ev.target !== card) return;
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          openOrRelocate();
        }
      });
      grid.appendChild(card);
    }
  }
}

const coverUrls = [];
function coverImage(url, revoke = false) {
  const img = document.createElement("img");
  img.className = "card-cover";
  img.alt = "";
  img.loading = "lazy";
  // Se liberan al repintar la biblioteca: hacerlo al cargar deja la imagen negra en Android.
  if (revoke) coverUrls.push(url);
  img.src = url;
  return img;
}

async function renderCatalogue() {
  const items = await listCatalogue();
  const box = elViewport.querySelector("#catalogue");
  if (!items.length || !box) return;
  box.classList.remove("hidden");
  const grid = box.querySelector("#catalogue-grid");
  grid.replaceChildren(
    ...items.map((item) => {
      const it = catalogEntry(item);
      const card = document.createElement("button");
      card.type = "button";
      card.className = "recent-card";
      card.innerHTML = `<div class="genre">${escapeHtml(it.genero)}</div>
        <div class="recent-title">${escapeHtml(it.titulo)}</div>
        <div class="synopsis">${escapeHtml(it.resumen)}</div>`;
      const image = coverImage(`./comics/${it.portada}`);
      image.style.objectPosition = it.encuadre || "center";
      card.prepend(image);
      const guide = document.createElement("div");
      guide.className = "catalogue-guide";
      guide.textContent = it.guia;
      card.appendChild(guide);
      card.addEventListener("click", () => {
        showToast(`${t("opening")} ${it.titulo}…`);
        openPathAsTab(new URL(`./comics/${it.archivo}`, location.href).href);
      });
      return card;
    })
  );
}

function renderViewportAndInspector({ animateBeat = false } = {}) {
  const focused = document.activeElement;
  const panel = focused?.closest("[data-panel-id]");
  const panelId = panel?.dataset.panelId;
  const hsIndex = panel ? Array.from(panel.querySelectorAll(".cbx-hotspot")).indexOf(focused) : -1;
  const layerId = focused?.closest("[data-layer-id]")?.dataset.layerId;
  cleanupViewport();
  cleanupInspectorCoords();
  cleanupViewport = cleanupInspectorCoords = () => {};

  const tab = store.getActiveTab();
  fitPage(tab, store.state);
  if (playingSheet && (playingSheet.tab !== tab || playingSheet.viewMode !== tab.viewMode ||
      playingSheet.pageIndex !== tab.pageIndex)) clearSheetSfx();
  if (tab?.viewMode !== "stage") stageCue = null;
  if (!tab) {
    renderHomeScreen();
    return;
  }

  // Una pista puede desbloquear o retirar viñetas del recorrido.
  const refreshStory = () => {
    syncAudio(tab);
    renderToolbar();
    renderTimelineStrip();
    renderViewportAndInspector({ animateBeat: false });
  };
  const capturedEpoch = tab.sessionEpoch;
  const callbacks = {
    animateBeat,
    onAdvance: () => advance(tab),
    onStepBack: () => stepBack(tab),
    onGoHome: () => goHome(),
    onRestartComic: () => restartComic(tab),
    onReadBalloons: (ids) => {
      if (tab.sessionEpoch !== capturedEpoch || tab.exploringMode || tab.inspectorSandboxActive) return;
      const before = tab.revealedBalloonIds.size;
      for (const id of ids) tab.revealedBalloonIds.add(id);
      if (before !== tab.revealedBalloonIds.size) persistTabProgress(tab);
    },
    onRenderedPages: (pages) => {
      if (tab.sessionEpoch !== capturedEpoch) return;
      recordRevealedBalloonsForPages(tab, pages);
    },
    onScrollPositionChange: ({ scrollRatio, pageIndex, beatIndex }) => {
      if (tab.sessionEpoch !== capturedEpoch) return;
      tab.scrollRatio = scrollRatio;
      if (typeof pageIndex === "number") tab.pageIndex = pageIndex;
      if (typeof beatIndex === "number" && beatIndex !== tab.beatIndex) {
        tab.beatIndex = beatIndex;
        if (!tab.exploringMode && !tab.inspectorSandboxActive) {
          tab.visitedBeatIndices.add(beatIndex);
        }
        triggerBeatEnterEffects(tab, { executeActions: false });
        renderToolbar();
        renderTimelineStrip();
      }
      persistTabProgress(tab);
    },
    onOpenReadableModal: (speaker, text, { note } = {}) => {
      openModal(speaker, body => {
        body.className = "readable-dialogue";
        const line = (tag, content, lang) => {
          const el = document.createElement(tag);
          el.textContent = content;
          if (lang) el.lang = lang;
          body.appendChild(el);
        };
        line("p", text, tab.locale);
        if (note) line("aside", note, tab.locale);
      });
    },
    onExpandWidget: (layer) => {
      const modalEpoch = tab.sessionEpoch;
      openModal(label(tab.locale, "widget"), (body) => {
        const el = createWidgetLayerElement(layer, tab.tabId, {
          locale: tab.locale,
          localePack: tab.localePack,
          narrativeState: tab.narrativeState,
          onSetState: (k, v) => {
            if (tab.sessionEpoch !== modalEpoch) return;
            tab.narrativeState[k] = v;
            recordRevealedBalloonsForBeat(tab);
            persistTabProgress(tab);
            refreshStory();
          },
          onPlaySfx: (src, vol) => {
            if (tab.sessionEpoch !== modalEpoch) return;
            audio.playSpotSfx(tab.tabId, src, vol);
          },
          onHaptic: (pat) => {
            if (tab.sessionEpoch !== modalEpoch) return;
            if (!store.state.reducedMotion) triggerHaptics(pat);
          },
          onComplete: (payload) => {
            if (tab.sessionEpoch !== modalEpoch) return;
            closeModal();
            if (payload?.goto || payload?.advance) callbacks.onWidgetComplete(payload);
          },
        });
        el.className = "modal-iframe";
        el.style.position = "static";
        el.style.left = "";
        el.style.top = "";
        el.style.width = "100%";
        el.style.height = "min(65vh, 420px)";
        body.appendChild(el);
        return el._cleanup;
      });
    },
    onHotspotActivate: (hs, sourcePanel) => {
      if (tab.sessionEpoch !== capturedEpoch) return;
      audio.unlockFromGesture();
      tab.revealedHotspotIds.add(hs.id);
      if (hs.sfx) audio.playSpotSfx(tab.tabId, hs.sfx, 0.85);
      const curBeat = tab.timeline?.beats?.[tab.beatIndex];
      const origins = sourcePanel ? [sourcePanel] : (curBeat?.panels || []).map(rp => rp.panel);
      for (const origin of origins) {
        for (const sfx of origin.sfx || []) {
          if (sfx.trigger === "hotspot" && sfx.hotspotId === hs.id) {
            audio.playSpotSfx(tab.tabId, sfx.src, sfx.volume ?? 0.85);
          }
        }
      }
      if (hs.actions?.length) {
        applyActions(hs.actions, tab.narrativeState);
      }
      recordRevealedBalloonsForBeat(tab);
      persistTabProgress(tab);
      if (hs.goto) {
        navigateToTargetId(tab, hs.goto);
        return;
      }
      refreshStory();
    },
    onPlaySfx: (src, vol) => {
      if (tab.sessionEpoch !== capturedEpoch) return;
      audio.unlockFromGesture();
      audio.playSpotSfx(tab.tabId, src, vol);
    },
    onApplyActions: (acts) => {
      if (tab.sessionEpoch !== capturedEpoch) return;
      if (applyActions(acts, tab.narrativeState)) {
        recordRevealedBalloonsForBeat(tab);
        persistTabProgress(tab);
        refreshStory();
      }
    },
    onSetState: (key, val) => {
      if (tab.sessionEpoch !== capturedEpoch) return;
      tab.narrativeState[key] = val;
      recordRevealedBalloonsForBeat(tab);
      persistTabProgress(tab);
      refreshStory();
    },
    onPopupStateChange: (layerId, val) => {
      if (tab.sessionEpoch !== capturedEpoch) return;
      tab.popupState.set(layerId, val);
      persistTabProgress(tab);
    },
    onHaptic: (pattern) => {
      if (tab.sessionEpoch !== capturedEpoch) return;
      if (!store.state.reducedMotion) triggerHaptics(pattern);
    },
    onWidgetComplete: (payload) => {
      if (tab.sessionEpoch !== capturedEpoch) return;
      if (payload?.goto) {
        navigateToTargetId(tab, payload.goto);
      } else if (payload?.advance) {
        advance(tab);
      } else {
        renderViewportAndInspector({ animateBeat: false });
      }
    },
    onSelectChoice: (opt, origin) => {
      if (tab.sessionEpoch !== capturedEpoch) return;
      if (tab.exploringMode) {
        showToast(t("exitExplore"));
        return;
      }
      const res = applyChoiceSelection(tab, opt, origin);
      if (!res.ok) {
        showToast(t("locked"));
        return;
      }
      navigateToBeat(tab, res.targetBeatIndex, 0, {
        pushHistory: false,
        executeActions: true,
      });
    },
  };

  if (tab.viewMode === "stage") {
    const dispose = renderStageView(elViewport, tab, store.state, callbacks);
    const cancelCue = bindStageSfx(tab);
    cleanupViewport = () => { cancelCue(); dispose(); };
    recordRevealedBalloonsForBeat(tab);
  } else {
    cleanupViewport = renderPagedView(elViewport, tab, store.state, callbacks);
  }

  // A state change rebuilds the panel. Keep the keyboard on the same control
  // (or the next phase of the same interaction, as in Pulso).
  if (panelId && (hsIndex >= 0 || layerId)) {
    const current = Array.from(elViewport.querySelectorAll("[data-panel-id]")).find(el =>
      el.dataset.panelId === panelId && !el.closest('[aria-hidden="true"]'));
    if (current) {
      const spots = Array.from(current.querySelectorAll(".cbx-hotspot"));
      const target = hsIndex >= 0
        ? spots.find(btn => btn.dataset.hotspotId === focused.dataset.hotspotId) || spots[hsIndex]
        : Array.from(current.querySelectorAll("[data-layer-id]")).find(el => el.dataset.layerId === layerId)
            ?.querySelector("button:not(.hidden)");
      (target || current.querySelector(".widget-expand-btn") ||
        elViewport.querySelector(".choice-btn:not(:disabled), .end-comic-bar .primary"))
        ?.focus({ preventScroll: true });
    }
  }

  if (store.state.inspectorOpen) {
    renderInspectorSidebar(elInspector, tab, {
      onSetSandboxState: (k, v) => {
        if (!tab.inspectorSandboxActive) {
          enterTemporarySession(tab, "inspector");
        }
        tab.narrativeState[k] = v;
        renderViewportAndInspector({ animateBeat: false });
      },
      onResetSandboxState: () => {
        resetTemporarySessionState(tab);
        syncAudio(tab);
        renderAll({ animateBeat: false });
      },
    });
    cleanupInspectorCoords = attachInspectorCoordinateTracker(elViewport, elInspector, showToast);
  } else {
    elInspector.classList.add("hidden");
  }
}

// Modo cine: la historia avanza sola y se detiene en decisiones, juegos y menús.
let cinemaClock = { key: "", elapsed: 0, need: 0, waiting: false };
const CINEMA_TICK = 250;

function toggleCinema(on = !store.state.cinema) {
  const tab = store.getActiveTab();
  store.state.cinema = on;
  // El cine va viñeta a viñeta. Al parar se recupera la vista que había.
  if (tab && on && tab.viewMode !== "stage") {
    tab.viewBeforeCinema = tab.viewMode;
    tab.viewMode = "stage";
    tab.currentStep = 0;
  } else if (tab && !on && tab.viewBeforeCinema) {
    tab.viewMode = tab.viewBeforeCinema;
    tab.pageIndex = tab.timeline.beats[tab.beatIndex]?.pageIndex ?? tab.pageIndex;
    tab.scrollRatio = 0;
    tab.viewBeforeCinema = null;
  }
  cinemaClock = { key: "", elapsed: 0, need: 0, waiting: false };
  audio.unlockFromGesture();
  if (tab) persistTabProgress(tab);
  renderAll({ animateBeat: on });
  if (on) showToast(t("playing"));
}

setInterval(() => {
  const tab = store.getActiveTab();
  if (!store.state.cinema || !tab || document.hidden) return;
  if (tab.viewMode !== "stage") {
    // El lector ha elegido otra vista a mano.
    tab.viewBeforeCinema = null;
    toggleCinema(false);
    return;
  }
  if (tab.exploringMode || tab.inspectorSandboxActive || store.state.openPopover || !elModal.classList.contains("hidden")) return;
  const beat = tab.timeline.beats[tab.beatIndex];
  const panels = visiblePanelsInBeat(beat, tab.narrativeState).map((rp) => rp.panel);
  const step = store.state.showAllDialogues ? null : tab.currentStep;
  const key = [tab.tabId, tab.beatIndex, step].join();
  if (key !== cinemaClock.key) {
    cinemaClock = { key, elapsed: 0, waiting: false,
      need: readingTime(panels, tab.narrativeState, step, tab.localePack, tab.fallbackLocalePack) };
  }
  cinemaClock.elapsed += CINEMA_TICK;
  if (cinemaClock.elapsed < cinemaClock.need || cinemaClock.waiting) return;
  const next = planAdvance(tab, { showAllDialogues: store.state.showAllDialogues }).action;
  if (next === "end_of_comic") toggleCinema(false);
  else if (next === "blocked_by_choice") cinemaClock.waiting = true;
  else if (next !== "step" && needsReader(panels, tab.narrativeState, tab.revealedHotspotIds)) {
    cinemaClock.waiting = true;
    showToast(t("interact"));
  } else advance(tab);
}, CINEMA_TICK);

function renderAll({ animateBeat = false } = {}) {
  elTabbar.classList.toggle("empty", !store.state.tabs.length);
  document.documentElement.lang = getLanguage();
  elViewport.lang = store.getActiveTab()?.locale || getLanguage();
  elTabbar.setAttribute("aria-label", t("tabs"));
  const active = store.getActiveTab();
  window.cbxWeb?.setCurrent(active);
  document.title = active ? (active.localePack?.metadata?.title || active.manifest.metadata.title) + " · CBX" : "CBX Reader";
  document.documentElement.classList.toggle("cinema", Boolean(store.state.cinema && store.getActiveTab()));
  document.documentElement.classList.toggle("reduced-motion", store.state.reducedMotion);
  renderTabbar();
  renderToolbar();
  renderPopover();
  renderTimelineStrip();
  renderViewportAndInspector({ animateBeat });
}

/** Botón Atrás de Android: cierra lo que esté encima, luego vuelve a la biblioteca. Devuelve false para salir. */
window.cbxAtras = () => {
  if (!elModal.classList.contains("hidden")) closeModal();
  else if (store.state.openPopover) {
    store.state.openPopover = null;
    renderPopover();
  } else if (store.getActiveTab()) goHome();
  else return false;
  return true;
};
if (window.cbxWeb) {
  window.cbxAbrir = (url) => openPathAsTab(url);
  window.cbxWeb.listenForNavigation(goHome, openPathAsTab);
}

// Global keyboard shortcuts respecting focused buttons/inputs & Escape from search (C3, D3)
window.addEventListener("keydown", (ev) => {
  if (ev.defaultPrevented) return;
  if (ev.key === "Escape") {
    if (!elModal.classList.contains("hidden")) {
      ev.preventDefault();
      closeModal();
      return;
    }
    if (store.state.openPopover) {
      ev.preventDefault();
      store.state.openPopover = null;
      renderPopover();
      elToolbar.querySelector("#btn-search")?.focus();
      return;
    }
  }

  // While a modal dialog (readable text or expanded widget) is open, block all global
  // reading shortcuts so background story never advances or steps back.
  if (!elModal.classList.contains("hidden")) {
    return;
  }

  const tab = store.getActiveTab();
  if (tab && store.state.cinema && ev.key === "Escape") {
    toggleCinema(false);
    return;
  }
  if (ev.key === "F12") {
    ev.preventDefault();
    toggleInspector(tab);
    return;
  }
  if (!tab) return;

  if (ev.key.toLowerCase() === "c" && !ev.ctrlKey && !ev.metaKey && !ev.altKey &&
      !ev.target?.closest?.("input, select, textarea")) {
    ev.preventDefault();
    toggleCinema();
    return;
  }
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "f") {
    ev.preventDefault();
    store.state.openPopover = "search";
    renderPopover();
    return;
  }
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "d") {
    ev.preventDefault();
    store.state.openPopover = "more";
    renderPopover();
    elPopover.querySelector("#btn-bookmark")?.click();
    return;
  }

  const activeTag = ev.target?.tagName || "";
  if (
    activeTag === "INPUT" ||
    activeTag === "TEXTAREA" ||
    activeTag === "SELECT" ||
    ev.target?.isContentEditable
  ) {
    return;
  }
  // Never hijack Space/Enter on focused buttons, links, or interactive sliders (D3)
  if (
    (ev.key === " " || ev.key === "Enter") &&
    (activeTag === "BUTTON" || activeTag === "A" || ["button", "slider"].includes(ev.target?.getAttribute?.("role")))
  ) {
    return;
  }

  if (tab.viewMode !== "stage") {
    const sheet = elViewport.querySelector(".paged-viewport");
    const dy = { ArrowDown: 48, ArrowUp: -48, PageDown: 0.85 * sheet?.clientHeight, PageUp: -0.85 * sheet?.clientHeight }[ev.key];
    if (sheet && dy && (dy < 0 ? sheet.scrollTop > 0 : sheet.scrollTop + sheet.clientHeight < sheet.scrollHeight - 1)) {
      ev.preventDefault();
      sheet.scrollTop += dy;
      return;
    }
  }
  const rtl = tab.viewMode !== "stage" && tab.manifest.reading?.direction === "rtl";
  if (ev.key === (rtl ? "ArrowLeft" : "ArrowRight") || ev.key === "ArrowDown" || ev.key === " " || ev.key === "PageDown") {
    ev.preventDefault();
    advance(tab);
  } else if (ev.key === (rtl ? "ArrowRight" : "ArrowLeft") || ev.key === "ArrowUp" || ev.key === "PageUp") {
    ev.preventDefault();
    stepBack(tab);
  } else if (ev.key.toLowerCase() === "m") {
    store.state.audio.muted = !store.state.audio.muted;
    audio.setVolumes(store.state.audio);
    renderToolbar();
    showToast(store.state.audio.muted ? t("mute") : t("audio"));
  } else if (ev.key.toLowerCase() === "l" && tab.locales.length > 1) {
    const menu = elToolbar.querySelector("#sel-locale");
    switchLocale(tab, menu.options[(menu.selectedIndex + 1) % menu.length].value);
  }
});

// Pasar página deslizando el dedo en horizontal. Las piezas interactivas conservan su gesto.
{
  let from = null;
  elViewport.addEventListener("touchstart", (ev) => {
    const t = ev.touches[0];
    const own = ev.target.closest?.("[data-magnified],.popup-slider,.popup-flashlight,.scrub-overlay,.choices-bar,.end-comic-bar,input");
    from = ev.touches.length === 1 && !own ? { x: t.clientX, y: t.clientY } : null;
  }, { passive: true });
  elViewport.addEventListener("touchend", (ev) => {
    const tab = store.getActiveTab();
    if (!from || !tab || tab.viewMode === "scroll") return;
    const t = ev.changedTouches[0], dx = t.clientX - from.x, dy = t.clientY - from.y;
    from = null;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.8) return;
    if (tab.viewMode !== "stage" && store.state.zoom > 1) return;
    const forward = tab.manifest.reading?.direction === "rtl" && tab.viewMode !== "stage" ? dx > 0 : dx < 0;
    if (forward) advance(tab);
    else stepBack(tab);
  }, { passive: true });
}

// Abrir soltando un archivo sobre la ventana (lector web).
if (window.cbxWeb) {
  window.addEventListener("dragover", (ev) => ev.preventDefault());
  window.addEventListener("drop", async (ev) => {
    ev.preventDefault();
    const file = ev.dataTransfer?.files?.[0];
    if (file) await openPathAsTab(await window.cbxWeb.importFile(file));
  });
  window.launchQueue?.setConsumer?.(async (params) => {
    for (const h of params.files || []) await openPathAsTab(await window.cbxWeb.importFile(await h.getFile()));
  });
}

window.addEventListener("pointerdown", () => audio.unlockFromGesture(), { once: true });

// Hot reload preserves the preferred language and stable beatId (E4).
onHotReload(async (payload) => {
  const tab = store.state.tabs.find((t) => t.tabId === payload?.tabId);
  if (!tab) return;
  const currentBeatId = tab.timeline.beats[tab.beatIndex]?.id || null;
  try {
    const fresh = await reloadLiveTab(tab.tabId);
    const freshFallback = await loadTabLocale(
      tab.tabId,
      fresh.manifest.reading.defaultLocale
    ).catch(() => tab.fallbackLocalePack);
    const active = await bookLanguage({ ...fresh, tabId: tab.tabId }, freshFallback);

    tab.manifest = fresh.manifest;
    audio.clearEffects(tab.tabId);
    tab.timeline = fresh.timeline;
    tab.locales = fresh.locales;
    tab.validation = fresh.validation;
    tab.fallbackLocalePack = freshFallback;
    Object.assign(tab, active);
    tab.beatIndex = resolveBeatIndexByIdOrClamp(fresh.timeline, currentBeatId, tab.beatIndex);
    tab.pageIndex = fresh.timeline.beats[tab.beatIndex]?.pageIndex ?? 0;
    if (tab.tempSessionBackup) {
      tab.tempSessionBackup.beatIndex = resolveBeatIndexByIdOrClamp(
        fresh.timeline,
        tab.tempSessionBackup.beatId,
        tab.tempSessionBackup.beatIndex
      );
      tab.tempSessionBackup.pageIndex =
        fresh.timeline.beats[tab.tempSessionBackup.beatIndex]?.pageIndex ?? 0;
    }

    syncTabCustomFonts(tab);
    syncAudio(tab);
    renderAll();
    showToast("🟢 " + t("refreshed"));
  } catch (err) {
    // Keep last valid view intact on reload failure (E4)
    showStatusBanner(t("liveError") + " " + err, {
      kind: "error",
    });
  }
});

async function boot() {
  audio.output = await getAudioOutput().catch(() => "silent");
  const startup = await getStartupFiles().catch(() => []);
  if (startup.length > 0) {
    if (window.cbxWeb) {
      // Un primer acceso con mala cobertura debe permitir volver a la biblioteca.
      showStatusBanner(t("opening") + "…", {
        kind: "info", actions: [{ label: t("home"), onClick: goHome }],
      });
      renderTabbar();
    } else showToast(t("opening") + "…");
    for (const p of startup) {
      await openPathAsTab(p);
      if (window.cbxWeb && requestedPath !== p) return;
    }
    const params = new URLSearchParams(window.location.search);
    const tab = store.getActiveTab();
    if (tab && params.size > 0) {
      // Paquetes externos con idiomas que no están en la interfaz.
      if (params.get("locale") && !supportedLanguage(params.get("locale"))) await switchLocale(tab, params.get("locale"));
      if (params.get("view")) tab.viewMode = params.get("view");
      if (params.get("sketch") === "1") store.state.artLayerMode = "sketch";
      if (params.get("showAll") === "1") store.state.showAllDialogues = true;
      if (params.get("inspector") === "1") store.state.inspectorOpen = true;
      if (params.get("hotspot")) tab.revealedHotspotIds.add(params.get("hotspot"));
      if (params.get("unlock") === "1") {
        tab.narrativeState.talked_to_witness = true;
        tab.narrativeState.hatch_opened = true;
        tab.narrativeState.door_unlocked = true;
        tab.narrativeState.envelope_opened = true;
        tab.popupState.set("rusty_hatch", 1.0);
        tab.popupState.set("secret_envelope", true);
      }
      if (params.get("beat") !== null) {
        const bIdx = Number(params.get("beat"));
        const st = Number(params.get("step") || 0);
        if (Number.isInteger(bIdx) && visiblePanelsInBeat(tab.timeline.beats[bIdx], tab.narrativeState).length) {
          navigateToBeat(tab, bIdx, Number.isInteger(st) && st >= 0 ? st : 0, { pushHistory: false, executeActions: false });
        }
      } else if (["view", "sketch", "showAll", "inspector", "hotspot", "unlock"].some(k => params.has(k))) {
        renderAll();
      }
    }
  } else {
    store.state.recents = await listRecentComics().catch(() => []);
    renderAll();
  }
  // E1 guarantee: if all startup opens failed, ensure Biblioteca is visible
  if (!store.getActiveTab() && elViewport.innerHTML.trim() === "") {
    renderAll();
  }
}

boot();
