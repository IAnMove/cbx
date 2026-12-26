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

const store = createStore();
store.state.reducedMotion =
  typeof window !== "undefined" &&
  Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
store.state.searchScope = "read"; // "read" (default, spoiler-free) | "all"
store.state.searchQuery = "";

const audio = new CbxAudioEngine(() => {
  showToast("No se pudo reproducir el sonido. Puedes seguir leyendo.");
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
const elBilingual = document.getElementById("bilingual-tooltip");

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
  dismiss.title = "Cerrar aviso";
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
        <button type="button" class="btn" id="modal-close-btn">Volver a la escena</button>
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

function showBilingualTooltip({ x, y, langLabel, text, note }) {
  elBilingual.innerHTML = `
    <div class="lang-tag">${escapeHtml(langLabel)}</div>
    <div>${escapeHtml(text)}</div>
    ${note ? `<div class="translator-note">${escapeHtml(note)}</div>` : ""}
  `;
  elBilingual.classList.remove("hidden");
  const left = Math.min(window.innerWidth - elBilingual.offsetWidth - 12, x + 12);
  const top = Math.min(window.innerHeight - elBilingual.offsetHeight - 12, y - 16);
  elBilingual.style.left = `${Math.max(12, left)}px`;
  elBilingual.style.top = `${Math.max(12, top)}px`;
}

function hideBilingualTooltip() {
  elBilingual.classList.add("hidden");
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
  return `Paso ${beat.index + 1}`;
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
          "Tu avance está pendiente de guardar porque hubo otro cambio más reciente.",
          {
            kind: "error",
            actions: [
              {
                label: "Guardar mi versión",
                onClick: () => {
                  hideStatusBanner();
                  persistTabProgress(tab, { force: true });
                },
              },
              {
                label: "Recargar",
                onClick: () => {
                  hideStatusBanner();
                  reloadTabFromDisk(tab);
                },
              },
            ],
          }
        );
      } else {
        showStatusBanner("No se pudo guardar tu progreso.", {
          kind: "error",
          actions: [
            {
              label: "Reintentar",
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

// En Página y Doble se ven varias viñetas a la vez: suenan en orden, al ritmo de lectura.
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
      showStatusBanner(`No se pudo aplicar la traducción: ${err}`, { kind: "error" });
      return;
    }
  }
  renderAll();
  showStatusBanner("Esta traducción (.cbxl) necesita el cómic original abierto.", {
    kind: "info",
    actions: [
      {
        label: "Elegir cómic",
        onClick: async () => {
          hideStatusBanner();
          const comicPath = await pickFileDialog([
            { name: "Cómics CBX", extensions: ["cbx"] },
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

async function openPathAsTab(path) {
  if (isCbxlPath(path)) {
    await handlePendingCbxlOpen(path);
    return;
  }
  // Un cómic ya abierto se recupera: dos pestañas de la misma obra chocan al guardar.
  const already = store.state.tabs.find((t) => t.path === path);
  if (already) {
    store.state.activeTabId = already.tabId;
    store.state.openPopover = null;
    syncAudio(already);
    renderAll();
    return;
  }
  try {
    const dto = await openComicTab(path);
    const saved = dto.savedProgress;
    const defaultLoc = dto.locales.some(l => l.locale === saved?.locale)
      ? saved.locale : dto.manifest.reading.defaultLocale;
    const preferred = dto.locales.find(l => l.locale === saved?.secondaryLocale && l.locale !== defaultLoc);
    const secondaryLoc = preferred?.locale || (saved?.secondaryLocaleExplicit && !saved.secondaryLocale
      ? null : dto.locales.find(l => l.locale !== defaultLoc)?.locale || null);

    const fallbackLocalePack = await loadTabLocale(
      dto.tabId,
      dto.manifest.reading.defaultLocale
    ).catch(() => ({ strings: {} }));

    const localePack =
      defaultLoc === dto.manifest.reading.defaultLocale
        ? fallbackLocalePack
        : await loadTabLocale(dto.tabId, defaultLoc).catch(() => fallbackLocalePack);

    const secondaryLocalePack = secondaryLoc
      ? await loadTabLocale(dto.tabId, secondaryLoc).catch(() => null)
      : null;

    const preferredView = dto.manifest.reading.defaultView || "stage";
    const defaultView = saved?.viewMode ||
      (window.innerWidth < 768 && preferredView !== "scroll" ? "stage" : preferredView);

    const restoredBeatIndex = resolveBeatIndexByIdOrClamp(
      dto.timeline,
      saved?.beatId,
      saved?.beatIndex ?? 0
    );
    const restoredPageIndex =
      dto.timeline.beats[restoredBeatIndex]?.pageIndex ??
      Math.min(saved?.pageIndex ?? 0, Math.max(0, dto.timeline.pages.length - 1));

    const popupState = new Map(Object.entries(saved?.popupState || {}));
    const visited = new Set([restoredBeatIndex]);
    for (const h of saved?.history || []) {
      if (typeof h.beatIndex === "number") visited.add(h.beatIndex);
    }
    for (let i = 0; i <= restoredBeatIndex; i++) {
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
      beatIndex: restoredBeatIndex,
      pageIndex: restoredPageIndex,
      currentStep: saved?.currentStep ?? 0,
      revealedHotspotIds: new Set(saved?.revealedHotspots || []),
      revealedBalloonIds: new Set(saved?.revealedBalloons || []),
      popupState,
      history: Array.isArray(saved?.history) ? [...saved.history] : [],
      visitedBeatIndices: visited,
      scrollRatio: saved?.scrollRatio || 0,
      locale: defaultLoc,
      secondaryLocale: secondaryLoc,
      secondaryLocaleExplicit: Boolean(saved?.secondaryLocaleExplicit),
      localePack,
      secondaryLocalePack,
      fallbackLocalePack,
      narrativeState: {
        ...(dto.manifest.initialState || {}),
        ...(saved?.narrativeState || {}),
      },
      sessionEpoch: 1,
      tempSessionBackup: null,
      tempSessionKind: null,
      inspectorSandboxActive: false,
      exploringMode: false,
      bookmarks: saved?.bookmarks || [],
      progressRevision: dto.progressRevision ?? saved?.revision ?? 0,
      saveChain: Promise.resolve(),
      saveError: null,
    };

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
        `Este archivo comparte el identificador editorial con «${dto.collision.existingTitle}». ¿Qué deseas hacer?`,
        {
          kind: "info",
          actions: [
            {
              label: "Es otra edición de la misma obra",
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
                  showToast("Vinculado a la misma obra");
                } catch (e) {
                  showStatusBanner(`No se pudo vincular la obra: ${e}`, { kind: "error" });
                }
              },
            },
            {
              label: "Guardar por separado",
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
                  showToast("Progreso separado para este archivo");
                } catch (e) {
                  showStatusBanner(`No se pudo separar la obra: ${e}`, { kind: "error" });
                }
              },
            },
          ],
        }
      );
      tab.askCollision();
    }

    showToast(`Abierto: ${tab.manifest.metadata.title}`);
  } catch (err) {
    renderAll();
    showStatusBanner(`No se pudo abrir "${path}": ${err}`, { kind: "error" });
  }
}

async function switchLocale(tab, newLocale) {
  try {
    const pack = await loadTabLocale(tab.tabId, newLocale);
    if (tab.secondaryLocale === newLocale) {
      tab.secondaryLocale = tab.locale;
      tab.secondaryLocalePack = tab.localePack;
    }
    tab.locale = newLocale;
    tab.localePack = pack;
    syncTabCustomFonts(tab);
    await persistTabProgress(tab);
    renderAll();
    showToast(`Idioma: ${pack.label || newLocale}`);
  } catch (err) {
    showToast(`No se pudo cargar idioma ${newLocale}: ${err}`);
  }
}

async function switchSecondaryLocale(tab, newLocale) {
  tab.secondaryLocaleExplicit = true;
  tab.secondaryLocale = newLocale || null;
  tab.secondaryLocalePack = newLocale
    ? await loadTabLocale(tab.tabId, newLocale).catch(() => null)
    : null;
  await persistTabProgress(tab);
  renderAll();
}

function enterExploreMode(tab, targetBeatIndex) {
  const maxIdx = Math.max(0, tab.timeline.beats.length - 1);
  const clamped = Math.max(0, Math.min(maxIdx, targetBeatIndex));
  if (!visiblePanelsInBeat(tab.timeline.beats[clamped], tab.narrativeState).length) {
    showToast("Esta escena pertenece a otra ruta. Vuelve a la decisión para elegirla.");
    return;
  }
  enterTemporarySession(tab, "explore");
  tab.scrollRatio = 0;
  tab.beatIndex = clamped;
  tab.pageIndex = tab.timeline.beats[clamped]?.pageIndex ?? 0;
  tab.currentStep = 0;
  syncAudio(tab);
  renderAll({ animateBeat: true });
  showStatusBanner("Explorando el libro libremente · Sin aplicar efectos ni alterar tu progreso.", {
    kind: "info",
    actions: [
      {
        label: "Volver a mi historia",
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
        ? "Elige una ruta para continuar"
        : "Resuelve el requisito en la escena antes de elegir"
    );
  } else if (plan.action === "goto_page") {
    navigateToBeat(tab, plan.beatIndex, 0, {
      pushHistory: true,
      executeActions: true,
      pageIndex: plan.pageIndex,
    });
  } else if (plan.action === "goto_beat") {
    navigateToBeat(tab, plan.beatIndex, 0, { pushHistory: true, executeActions: true });
  } else if (plan.action === "end_of_comic") {
    showToast("Fin de la historia");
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
  showToast(temporary ? "Desde el principio. Tu historia sigue guardada" : "Lectura reiniciada");
}

async function goHome() {
  const tab = store.getActiveTab();
  elViewport.querySelector(".scroll-mode")?.flushPosition?.();
  await tab?.saveChain;
  if (window.cbxDemo && tab?.saveError &&
      !window.confirm("Tu último cambio no se ha guardado. ¿Salir de todas formas?")) return;
  if (window.cbxDemo) return window.cbxDemo.home();
  if (store.state.cinema) toggleCinema(false);
  store.state.activeTabId = null;
  store.state.openPopover = null;
  audio.stopAll();
  hideStatusBanner();
  store.state.recents = await listRecentComics().catch(() => store.state.recents);
  renderAll();
}

function renderTabbar() {
  elTabbar.innerHTML = "";
  const homeTab = document.createElement("button");
  homeTab.type = "button";
  homeTab.className = `tab-item${store.state.activeTabId === null ? " active" : ""}`;
  homeTab.textContent = window.cbxDemo ? "← Otras demos" : "🏠 Biblioteca";
  homeTab.addEventListener("click", () => goHome());
  elTabbar.appendChild(homeTab);

  for (const tab of store.state.tabs) {
    const item = document.createElement("div");
    item.className = `tab-item${store.state.activeTabId === tab.tabId ? " active" : ""}`;
    const title = tab.localePack?.metadata?.title || tab.manifest.metadata.title;
    item.innerHTML = `
      <span>${escapeHtml(title)}</span>
      <span class="tab-badge${tab.isLiveDir ? " live" : ""}">${tab.isLiveDir ? "LIVE" : tab.isLegacyCbz ? "CBZ" : "CBX"}</span>
      <button type="button" class="tab-close" title="Cerrar pestaña">×</button>
    `;
    item.addEventListener("click", () => {
      store.state.activeTabId = tab.tabId;
      if (store.state.inspectorOpen && !tab.exploringMode && !tab.inspectorSandboxActive) {
        enterTemporarySession(tab, "inspector");
      }
      syncAudio(tab);
      renderAll();
    });
    item.querySelector(".tab-close").addEventListener("click", async (ev) => {
      ev.stopPropagation();
      if (window.cbxDemo) return goHome();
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
    addBtn.title = "Abrir cómic (.cbx / .cbz)";
    addBtn.textContent = "+";
    addBtn.addEventListener("click", () => handleOpenFile());
    elTabbar.appendChild(addBtn);
  }
}

async function handleOpenFile() {
  const path = await pickFileDialog([
    { name: "Cómics CBX / CBZ / Traducciones", extensions: ["cbx", "cbz", "cbxl"] },
  ]);
  if (path) await openPathAsTab(path);
}

async function handleOpenFolder() {
  const dir = await pickFolderDialog();
  if (dir) await openPathAsTab(dir);
}

async function handleImportCbxl(tab) {
  const path = await pickFileDialog([
    { name: "Paquete de Traducción (.cbxl / .json)", extensions: ["cbxl", "json"] },
  ]);
  if (!path) return;
  try {
    const updated = await importExternalCbxl(tab.tabId, path);
    tab.locales = updated;
    const lastExt = updated.find((l) => l.sourcePath === path) || updated[updated.length - 1];
    if (lastExt) await switchLocale(tab, lastExt.locale);
    else renderAll();
  } catch (err) {
    showStatusBanner(`No se pudo añadir la traducción: ${err}`, { kind: "error" });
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
    ? `${singleSheet ? "Viñeta" : "Paso"} ${tab.beatIndex + 1} de ${totalBeats}`
    : `Página ${tab.pageIndex + 1} de ${pageCount}`;
  const maxStep = maxStepForBeat(beat, tab.narrativeState);
  const pendingSteps =
    tab.viewMode === "stage" && !store.state.showAllDialogues && tab.currentStep < maxStep;
  const next = planAdvance(tab, { showAllDialogues: store.state.showAllDialogues });
  const pageTurnAvailable = next.action === "goto_page";
  const rtl = !stage && tab.manifest.reading?.direction === "rtl";

  elToolbar.innerHTML = `
    <div class="toolbar-group">
      <button type="button" class="btn narrow-only" id="btn-home" aria-label="${window.cbxDemo ? "Otras demos" : "Biblioteca"}">⌂</button>
      ${!stage && pageCount === 1 ? "" : `<button type="button" class="btn" id="btn-back" title="Volver al paso anterior" aria-label="Anterior">${rtl ? "→" : "←"}<span class="wide-only"> Anterior</span></button>`}
      <span class="toolbar-title"><span>${escapeHtml(sceneTitle)}</span><span class="wide-only"> · </span><small>${progress}</small></span>
      ${
        tab.exploringMode
          ? `<button type="button" class="btn primary" id="btn-exit-explore" aria-label="Volver a mi historia">↩<span class="wide-only"> Volver a mi historia</span></button>`
          : ""
      }
      ${
        pendingSteps
          ? `<button type="button" class="btn primary" id="btn-next-step"><span class="wide-only">Siguiente diálogo (${tab.currentStep + 1} de ${maxStep})</span><span class="narrow-only">Sigue 💬</span></button>`
          : stage && next.action === "goto_beat"
            ? `<button type="button" class="btn primary" id="btn-next-step">Siguiente<span class="wide-only"> viñeta</span> →</button>`
          : pageTurnAvailable
            ? `<button type="button" class="btn primary" id="btn-next-page"><span class="wide-only">Página siguiente</span><span class="narrow-only">Página</span> ${rtl ? "←" : "→"}</button>`
            : ""
      }
      ${singleSheet ? `<button type="button" class="btn" id="btn-sheet-view">${stage ? "Ver página" : "Ver por viñetas"}</button>` : ""}
    </div>
    <div class="toolbar-group toolbar-tools">
      <button type="button" class="btn ${store.state.cinema ? "active" : "wide-only"}" id="btn-cine" aria-label="${store.state.cinema ? "Pausar el modo cine" : "Modo cine"}" aria-pressed="${Boolean(store.state.cinema)}" title="Avanza solo, a tu ritmo de lectura (C)">${store.state.cinema ? '⏸<span class="wide-only"> Pausa</span>' : "▶ Cine"}</button>
      <select class="select wide-only" id="sel-locale" aria-label="Idioma principal" title="Idioma principal"></select>
      <button type="button" class="btn wide-only ${store.state.audio.activeTrackIds.length && !store.state.audio.muted ? "active" : ""}" id="btn-audio">
        ${store.state.audio.muted ? "Silencio" : audio.output === "effects" ? "Sonido básico" : audio.output === "silent" ? "Sin sonido" : "Sonido"}
      </button>
      <button type="button" class="btn wide-only ${store.state.showAllDialogues ? "active" : ""}" id="btn-show-all" title="Mostrar todos los diálogos de la escena">
        💬 Ver diálogos
      </button>
      <button type="button" class="btn wide-only ${store.state.openPopover === "search" ? "active" : ""}" id="btn-search" title="Buscar diálogos (Ctrl+F)">🔍</button>
      <button type="button" class="btn ${store.state.openPopover === "more" ? "active" : ""}" id="btn-more">Más ▾</button>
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

  const selLoc = elToolbar.querySelector("#sel-locale");
  for (const loc of tab.locales) {
    const opt = document.createElement("option");
    opt.value = loc.locale;
    opt.textContent = loc.external ? `${loc.label} (externa)` : loc.label;
    if (loc.locale === tab.locale) opt.selected = true;
    selLoc.appendChild(opt);
  }
  selLoc.addEventListener("change", () => switchLocale(tab, selLoc.value));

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
      <h3>Opciones de Lectura <button type="button" class="tab-close" id="pop-close" aria-label="Cerrar">×</button></h3>
      <div class="narrow-only narrow-tools">
        <select class="select" id="sel-main-locale" aria-label="Idioma principal"></select>
        <button type="button" class="btn ${store.state.cinema ? "active" : ""}" id="btn-cine-narrow">${store.state.cinema ? "⏸ Pausa" : "▶ Cine"}</button>
        <button type="button" class="btn" data-open="audio">🔊 Sonido</button>
        <button type="button" class="btn" data-open="search">🔍 Buscar</button>
        <button type="button" class="btn ${store.state.showAllDialogues ? "active" : ""}" id="btn-all-narrow">💬 Ver todo</button>
      </div>
      <div style="font-size:11px;color:#94a3b8;margin-bottom:6px;">Modo de vista</div>
      <div class="segmented" style="margin-bottom:10px;width:100%;justify-content:space-between;">
        <button type="button" class="btn ${tab.viewMode === "stage" ? "active" : ""}" data-view="stage">Escenario</button>
        <button type="button" class="btn ${tab.viewMode === "paged" ? "active" : ""}" data-view="paged">Página</button>
        <button type="button" class="btn ${tab.viewMode === "double" ? "active" : ""}" data-view="double">Doble</button>
        <button type="button" class="btn ${tab.viewMode === "scroll" ? "active" : ""}" data-view="scroll">Scroll</button>
      </div>
      ${
        tab.viewMode !== "stage"
          ? `<div class="slider-row"><span>Zoom</span><button type="button" class="btn" id="btn-zoom-out">−</button><button type="button" class="btn" id="btn-zoom-in">+</button></div>`
          : ""
      }
      <div class="slider-row">
        <span>Segundo idioma</span>
        <select class="select" id="sel-sec-locale" style="flex:1;"></select>
      </div>
      <div style="display:flex;flex-direction:column;gap:6px;margin-top:8px;">
        ${
          canPickFiles()
            ? `<button type="button" class="btn" id="btn-add-cbxl">🌍 Añadir traducción (.cbxl)</button>`
            : ""
        }
        <button type="button" class="btn ${isBookmarked ? "active" : ""}" id="btn-bookmark">🔖 ${isBookmarked ? "Quitar marcador" : "Añadir marcador (Ctrl+D)"}</button>
        <button type="button" class="btn ${store.state.artLayerMode !== "final" ? "active" : ""}" id="btn-dc" ${modes.length < 2 ? "disabled" : ""}>✏️ ${{final:"Ver arte final", sketch:"Ver boceto original", inks:"Ver tintas"}[nextMode]}</button>
        <label class="slider-row" style="margin:4px 0;"><input type="checkbox" id="chk-reduced" ${store.state.reducedMotion ? "checked" : ""}> Reducir movimiento y efectos</label>
        ${
          isTauriEnv()
            ? `<button type="button" class="btn" id="btn-open-export">🖨️ Exportar a PDF o CBZ</button>`
            : `<div style="font-size:11px;color:#64748b;">${canPickFiles() ? "La exportación a PDF o CBZ está en la app de escritorio." : "La exportación PDF/CBZ y añadir .cbxl están disponibles en la app de escritorio."}</div>`
        }
        <button type="button" class="btn ${store.state.inspectorOpen ? "active" : ""}" id="btn-inspector">🛠️ Herramientas de autor (F12)</button>
      </div>
    `;
    elPopover.querySelector("#pop-close").addEventListener("click", () => {
      store.state.openPopover = null;
      renderPopover();
    });
    const mainLoc = elPopover.querySelector("#sel-main-locale");
    for (const loc of tab.locales) {
      mainLoc.add(new Option(loc.label, loc.locale, false, loc.locale === tab.locale));
    }
    mainLoc.addEventListener("change", () => switchLocale(tab, mainLoc.value));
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
    const selSec = elPopover.querySelector("#sel-sec-locale");
    const noneOpt = document.createElement("option");
    noneOpt.value = "";
    noneOpt.textContent = "Desactivado";
    selSec.appendChild(noneOpt);
    for (const loc of tab.locales) {
      if (loc.locale === tab.locale) continue;
      const opt = document.createElement("option");
      opt.value = loc.locale;
      opt.textContent = loc.label;
      if (loc.locale === tab.secondaryLocale) opt.selected = true;
      selSec.appendChild(opt);
    }
    selSec.addEventListener("change", () => switchSecondaryLocale(tab, selSec.value));

    elPopover.querySelector("#btn-add-cbxl")?.addEventListener("click", () => handleImportCbxl(tab));
    elPopover.querySelector("#btn-bookmark").addEventListener("click", async () => {
      const beat = tab.timeline.beats[tab.beatIndex];
      const label = `${getBeatDisplayTitle(tab, beat)} (Paso ${tab.beatIndex + 1})`;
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
      <h3>Sonido <button type="button" class="tab-close" id="pop-close">×</button></h3>
      ${audio.output === "effects" ? "<p>Solo efectos breves. Para oír el ambiente en Linux, instala los complementos Good de GStreamer y reinicia el lector.</p>" : ""}
      ${audio.output === "silent" ? "<p>Sin salida de audio. Puedes seguir leyendo y usar los controles de la obra.</p>" : ""}
      <div class="slider-row"><span>Maestro</span><input type="range" id="vol-master" min="0" max="1" step="0.05" value="${store.state.audio.master}"></div>
      <div class="slider-row"><span>Ambiente</span><input type="range" id="vol-ambient" min="0" max="1" step="0.05" value="${store.state.audio.ambient}" ${audio.output === "web" ? "" : "disabled"}></div>
      <div class="slider-row"><span>Efectos SFX</span><input type="range" id="vol-sfx" min="0" max="1" step="0.05" value="${store.state.audio.sfx}"></div>
      <div class="slider-row">
        <label><input type="checkbox" id="chk-mute" ${store.state.audio.muted ? "checked" : ""}> Silenciar todo (M)</label>
      </div>
      <div class="slider-row">
        <label><input type="checkbox" id="chk-battery" ${store.state.batterySaver ? "checked" : ""}> Ahorro batería (solo carteles estáticos)</label>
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
      <h3>Buscar diálogos (Ctrl+F) <button type="button" class="tab-close" id="pop-close">×</button></h3>
      <input type="text" class="search-input" id="search-box" placeholder="Escribe texto o personaje..." value="${escapeHtml(store.state.searchQuery)}" />
      <div class="segmented" style="margin-bottom:8px;width:100%;">
        <button type="button" class="btn ${store.state.searchScope === "read" ? "active" : ""}" id="scope-read" style="flex:1;justify-content:center;">Solo lo leído</button>
        <button type="button" class="btn ${store.state.searchScope === "all" ? "active" : ""}" id="scope-all" style="flex:1;justify-content:center;">Toda la obra</button>
      </div>
      ${
        store.state.searchScope === "all"
          ? `<div style="font-size:11px;color:#fbbf24;margin-bottom:8px;">⚠️ Puede mostrar escenas aún no leídas o rutas bloqueadas.</div>`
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
        resDiv.innerHTML = `<div style="color:#64748b;font-size:12px;">Escribe una palabra para buscar</div>`;
        return;
      }
      if (hits.length === 0) {
        resDiv.innerHTML = `<div style="color:#64748b;font-size:12px;">Sin resultados en «${store.state.searchScope === "read" ? "Solo lo leído" : "Toda la obra"}»</div>`;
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
        if (h.matchedInSecondary && h.secondaryLangLabel) tags.push(`en ${h.secondaryLangLabel}`);
        if (h.isLocked) tags.push("🔒 bloqueado");
        card.innerHTML = `
          <div style="color:#38bdf8;font-weight:600;margin-bottom:2px;">Paso ${h.beatIndex + 1} ${h.speaker ? `· ${escapeHtml(h.speaker)}` : ""} ${tags.length ? `· ${escapeHtml(tags.join(" · "))}` : ""}</div>
          <div>${escapeHtml(h.text)}</div>
        `;
        card.addEventListener("click", () => {
          if (h.isLocked) {
            showToast("Este diálogo depende de otra decisión o de una pista pendiente.");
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
      <h3>Exportación Estática <button type="button" class="tab-close" id="pop-close">×</button></h3>
      <p style="font-size:12px;color:#94a3b8;margin-top:0;">
        Exporta el cómic en <strong>${escapeHtml(tab.localePack?.label || tab.locale)}</strong> usando los carteles estáticos de vídeos y widgets.
      </p>
      <div style="display:flex;gap:8px;">
        <button type="button" class="btn primary" id="do-export-pdf" style="flex:1;justify-content:center;">Exportar PDF</button>
        <button type="button" class="btn" id="do-export-cbz" style="flex:1;justify-content:center;">Exportar CBZ</button>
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
      chip.title = "Disponible en otra ruta";
    }
    const label = getBeatDisplayTitle(tab, beat);
    const mark = bookmarkedSet.has(idx) ? " 🔖" : "";
    chip.textContent = `${idx + 1}. ${visited ? label : `Paso ${idx + 1}`}${mark}`;
    chip.addEventListener("click", () => {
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
  const firstRecent = store.state.recents[0];
  elViewport.innerHTML = `
    <div class="home-screen">
      <div class="home-hero">
        <h1>CBX Reader</h1>
        <p>Lee cómics interactivos, traducibles y sonoros en formato abierto <strong>.cbx</strong> y tus <strong>.cbz</strong> de siempre.</p>
        <div class="home-actions">
          ${
            firstRecent
              ? `<button type="button" class="btn primary" id="home-continue">▶ Continuar «${escapeHtml(firstRecent.title)}» (Paso ${(firstRecent.progress?.beatIndex ?? 0) + 1})</button>`
              : ""
          }
          ${
            canPickFiles()
              ? `<button type="button" class="btn ${firstRecent ? "" : "primary"}" id="home-open-file">📂 Abrir cómic (.cbx / .cbz)</button>
                 ${isTauriEnv() ? `<button type="button" class="btn" id="home-open-folder">🛠️ Abrir como creador (carpeta en vivo)</button>` : ""}`
              : `<div style="color:#94a3b8;font-size:13px;">Modo vista previa web: inicia <code>cbx serve archivo.cbx</code> para abrir un cómic.</div>`
          }
        </div>
      </div>
      <div class="recents-section">
        <h2>Recientes</h2>
        <div class="recents-grid" id="recents-grid"></div>
      </div>
      <div class="recents-section hidden" id="catalogue">
        <h2>Cómics incluidos</h2>
        <div class="recents-grid" id="catalogue-grid"></div>
      </div>
    </div>
  `;

  elViewport.querySelector("#home-continue")?.addEventListener("click", () => {
    openPathAsTab(firstRecent.path);
  });
  elViewport.querySelector("#home-open-file")?.addEventListener("click", () => handleOpenFile());
  elViewport.querySelector("#home-open-folder")?.addEventListener("click", () => handleOpenFolder());

  coverUrls.splice(0).forEach((u) => URL.revokeObjectURL(u));
  renderCatalogue();
  const grid = elViewport.querySelector("#recents-grid");
  if (store.state.recents.length === 0) {
    grid.innerHTML = `<div style="color:#94a3b8;font-size:13px;">Aún no hay lecturas recientes. ${
      window.cbxWeb ? "Elige un cómic incluido o abre uno tuyo. Tus archivos no salen de este dispositivo." : "Abre <code>dist/las-diez-y-diez.cbx</code> para probar la demo."
    }</div>`;
  } else {
    for (const r of store.state.recents) {
      const total = r.progress?.totalBeats || 1;
      const cur = (r.progress?.beatIndex ?? 0) + 1;
      const pct = Math.min(100, Math.round((cur / total) * 100));
      const card = document.createElement("div");
      card.className = "recent-card";
      card.tabIndex = 0;
      const relocateNote = r.needsRelocate
        ? `<div style="font-size:11px;color:#fbbf24;">⚠️ Archivo movido · Clic para localizar</div>`
        : "";
      card.innerHTML = `
        <div class="recent-title">${escapeHtml(r.title)}</div>
        <div style="font-size:12px;color:#7dd3fc;">Paso ${cur} de ${total} · Idioma: ${escapeHtml(r.progress?.locale || "es")}</div>
        ${relocateNote}
        <div class="progress-bar"><div class="progress-fill" style="width:${pct}%"></div></div>
      `;
      if (r.cover) card.prepend(coverImage(URL.createObjectURL(r.cover), true));
      if (window.cbxWeb) {
        const del = document.createElement("button");
        del.type = "button";
        del.className = "tab-close card-remove";
        del.textContent = "×";
        del.setAttribute("aria-label", `Quitar «${r.title}» de este dispositivo`);
        del.addEventListener("click", async (ev) => {
          ev.stopPropagation();
          if (!window.confirm(`¿Quitar «${r.title}» de la biblioteca? Tu avance se conserva.`)) return;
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
            { name: "Cómics CBX / CBZ", extensions: ["cbx", "cbz"] },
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
    ...items.map((it) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "recent-card";
      card.innerHTML = `<div class="recent-title">${escapeHtml(it.titulo)}</div>
        <div style="font-size:12px;color:#7dd3fc;">${escapeHtml(it.genero)}</div>
        <div style="font-size:13px;color:#cbd5e1;line-height:1.45;">${escapeHtml(it.resumen)}</div>`;
      const image = coverImage(`./comics/${it.portada}`);
      image.style.objectPosition = it.encuadre || "center";
      card.prepend(image);
      const guide = document.createElement("div");
      guide.className = "catalogue-guide";
      guide.textContent = it.guia;
      card.appendChild(guide);
      card.addEventListener("click", () => {
        showToast(`Abriendo ${it.titulo}…`);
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
  hideBilingualTooltip();

  const tab = store.getActiveTab();
  if (playingSheet && (playingSheet.tab !== tab || playingSheet.viewMode !== tab.viewMode ||
      playingSheet.pageIndex !== tab.pageIndex)) clearSheetSfx();
  if (tab?.viewMode !== "stage") stageCue = null;
  if (!tab) {
    renderHomeScreen();
    return;
  }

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
    onOpenReadableModal: (speaker, text, { translated, language, note } = {}) => {
      hideBilingualTooltip();
      openModal(speaker, body => {
        body.className = "readable-dialogue";
        const line = (tag, content, lang) => {
          const el = document.createElement(tag);
          el.textContent = content;
          if (lang) el.lang = lang;
          body.appendChild(el);
        };
        line("p", text, tab.locale);
        if (translated) {
          line("strong", language);
          line("p", translated, tab.secondaryLocale);
        }
        if (note) line("aside", note);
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
            syncAudio(tab);
            renderViewportAndInspector({ animateBeat: false });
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
      syncAudio(tab);
      renderToolbar();
      renderViewportAndInspector({ animateBeat: false });
    },
    onShowBilingualTooltip: showBilingualTooltip,
    onHideBilingualTooltip: hideBilingualTooltip,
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
        syncAudio(tab);
        renderViewportAndInspector({ animateBeat: false });
      }
    },
    onSetState: (key, val) => {
      if (tab.sessionEpoch !== capturedEpoch) return;
      tab.narrativeState[key] = val;
      recordRevealedBalloonsForBeat(tab);
      persistTabProgress(tab);
      syncAudio(tab);
      renderViewportAndInspector({ animateBeat: false });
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
        showToast("Sal del modo Explorar para tomar decisiones en la historia");
        return;
      }
      const res = applyChoiceSelection(tab, opt, origin);
      if (!res.ok) {
        showToast("Opción no disponible todavía");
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
  if (on) showToast("Modo cine: avanza solo. Pulsa ⏸ para parar");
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
    showToast("Aquí te toca a ti: explora la escena y pulsa Siguiente");
  } else advance(tab);
}, CINEMA_TICK);

function renderAll({ animateBeat = false } = {}) {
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
if (window.cbxWeb) window.cbxAbrir = (url) => openPathAsTab(url);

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
    showToast(store.state.audio.muted ? "Audio silenciado" : "Audio activado");
  } else if (ev.key.toLowerCase() === "l" && tab.locales.length > 1) {
    const idx = tab.locales.findIndex((l) => l.locale === tab.locale);
    const next = tab.locales[(idx + 1) % tab.locales.length];
    switchLocale(tab, next.locale);
  }
});

// Pasar página deslizando el dedo en horizontal. Las piezas interactivas conservan su gesto.
{
  let from = null;
  elViewport.addEventListener("touchstart", (ev) => {
    const t = ev.touches[0];
    const own = ev.target.closest?.(".popup-slider,.popup-flashlight,.scrub-overlay,.choices-bar,.end-comic-bar,input");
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

// Complete Hot-Reload updating default, active & secondary locales + stable beatId (E4)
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
    const freshActive = await loadTabLocale(tab.tabId, tab.locale).catch(() => freshFallback);
    const freshSec = tab.secondaryLocale
      ? await loadTabLocale(tab.tabId, tab.secondaryLocale).catch(() => null)
      : null;

    tab.manifest = fresh.manifest;
    audio.clearEffects(tab.tabId);
    tab.timeline = fresh.timeline;
    tab.locales = fresh.locales;
    tab.validation = fresh.validation;
    tab.fallbackLocalePack = freshFallback;
    tab.localePack = freshActive;
    tab.secondaryLocalePack = freshSec;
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
    showToast("🟢 Hot-Reload aplicado");
  } catch (err) {
    // Keep last valid view intact on reload failure (E4)
    showStatusBanner(`Hot-Reload detenido (se mantiene la última vista válida): ${err}`, {
      kind: "error",
    });
  }
});

async function boot() {
  audio.output = await getAudioOutput().catch(() => "silent");
  store.state.recents = await listRecentComics().catch(() => []);
  const startup = await getStartupFiles().catch(() => []);
  if (startup.length > 0) {
    for (const p of startup) {
      await openPathAsTab(p);
    }
    const params = new URLSearchParams(window.location.search);
    const tab = store.getActiveTab();
    if (tab && params.size > 0) {
      if (params.get("locale")) await switchLocale(tab, params.get("locale"));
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
        if (Number.isFinite(bIdx)) {
          navigateToBeat(tab, bIdx, st, { pushHistory: false, executeActions: false });
        }
      } else {
        renderAll();
      }
    }
  } else {
    renderAll();
  }
  // E1 guarantee: if all startup opens failed, ensure Biblioteca is visible
  if (!store.getActiveTab() && elViewport.innerHTML.trim() === "") {
    renderAll();
  }
}

boot();
