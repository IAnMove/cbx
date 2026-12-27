import { buildChoicesBar, buildEndBar, fitChoicesToArt, label } from "./reading-controls.js";
import {
  findNextVisibleBeatIndex,
  findPrevVisibleBeatIndex,
  getActiveChoicesForBeat,
  maxStepForBeat,
  visiblePanelsInBeat,
} from "./navigation.js";
import { applyAmbilight, attachParallax, ParticleController } from "./atmosphere.js";
import { renderPanelInto } from "./panel-renderer.js";
import { TRANSITIONS } from "./cinema.js";

// Persistent wheel gesture cooldown across re-renders (D3):
// prevents a single trackpad inertia burst from skipping multiple dialogues/beats.
let lastWheelTransitionTs = 0;
export const WHEEL_COOLDOWN_MS = 450;

export function shouldAcceptWheelGesture(nowTs = Date.now()) {
  if (nowTs - lastWheelTransitionTs < WHEEL_COOLDOWN_MS) {
    return false;
  }
  lastWheelTransitionTs = nowTs;
  return true;
}

export function resetWheelCooldownForTest() {
  lastWheelTransitionTs = 0;
}

function parseAspectRatioValue(ratioStr) {
  if (!ratioStr || ratioStr === "auto") return null;
  const parts = ratioStr.split(":").map(Number);
  if (parts.length === 2 && parts[0] > 0 && parts[1] > 0) {
    return { aw: parts[0], ah: parts[1], ratio: parts[0] / parts[1] };
  }
  return null;
}

/**
 * Renders Stage Flow Mode ("Sin Páginas"):
 * - Active Beat centered at optimal size (responsive 94vw stacking on narrow screens, D1)
 * - Inert blurred peeks above/below (no focusable controls or active iframes inside peeks, D3)
 * - Hides next peek on `reveal === "cut"` OR when active beat has mandatory `choices` (C1)
 * - End-of-comic bar ("Fin · Volver a la biblioteca" / "Releer") on the final beat (C1)
 */
export function renderStageView(viewport, tab, appState, callbacks) {
  const cleanups = [];
  viewport.innerHTML = "";

  const beats = tab.timeline.beats || [];
  const beat = beats[tab.beatIndex];
  if (!beat) return () => {};

  const visiblePanels = visiblePanelsInBeat(beat, tab.narrativeState);
  const activeChoices = getActiveChoicesForBeat(beat, tab.narrativeState);
  const nextVisibleIdx = findNextVisibleBeatIndex(beats, tab.beatIndex, tab.narrativeState);
  const prevVisibleIdx = findPrevVisibleBeatIndex(beats, tab.beatIndex, tab.narrativeState);
  const isEndOfComic = nextVisibleIdx < 0 && !activeChoices &&
    (appState.showAllDialogues || tab.currentStep >= maxStepForBeat(beat, tab.narrativeState));

  const stage = document.createElement("div");
  stage.className = "stage-container";
  if (appState.inspectorOpen) stage.classList.add("inspector-active");

  const ambi = document.createElement("div");
  ambi.className = "ambilight-backdrop";
  applyAmbilight(ambi, beat.atmosphere);
  stage.appendChild(ambi);

  const pCanvas = document.createElement("canvas");
  pCanvas.className = "particles-canvas";
  stage.appendChild(pCanvas);

  // Previous inert blurred peek
  if (prevVisibleIdx >= 0) {
    const prevBeat = beats[prevVisibleIdx];
    const prevPanels = visiblePanelsInBeat(prevBeat, tab.narrativeState);
    if (prevPanels[0]) {
      const prevPeek = document.createElement("div");
      prevPeek.className = "stage-peek prev";
      prevPeek.setAttribute("aria-hidden", "true");
      prevPeek.inert = true;
      const cleanupPrev = renderPanelInto(prevPeek, prevPanels[0], {
        tabId: tab.tabId,
        manifestFonts: tab.manifest.fonts || [],
        narrativeState: tab.narrativeState,
        popupState: tab.popupState,
        artLayerMode: appState.artLayerMode,
        batterySaver: true,
        reducedMotion: true,
        locale: tab.locale,
        localePack: tab.localePack,
        fallbackLocalePack: tab.fallbackLocalePack,
        currentStep: 99,
        revealedHotspotIds: new Set(),
        showAllDialogues: false,
        isFocused: false,
        isInert: true,
      });
      cleanups.push(cleanupPrev);
      stage.appendChild(prevPeek);
    }
  }

  // Next inert blurred peek — hidden on `reveal: "cut"` AND when a choice blocks linear advance!
  if (nextVisibleIdx >= 0 && !activeChoices) {
    const nextBeat = beats[nextVisibleIdx];
    if (nextBeat.reveal !== "cut") {
      const nextPanels = visiblePanelsInBeat(nextBeat, tab.narrativeState);
      if (nextPanels[0]) {
        const nextPeek = document.createElement("div");
        nextPeek.className = "stage-peek next";
        nextPeek.setAttribute("aria-hidden", "true");
        nextPeek.inert = true;
        const cleanupNext = renderPanelInto(nextPeek, nextPanels[0], {
          tabId: tab.tabId,
          manifestFonts: tab.manifest.fonts || [],
          narrativeState: tab.narrativeState,
          popupState: tab.popupState,
          artLayerMode: appState.artLayerMode,
          batterySaver: true,
          reducedMotion: true,
          locale: tab.locale,
          localePack: tab.localePack,
          fallbackLocalePack: tab.fallbackLocalePack,
          currentStep: 0,
          revealedHotspotIds: new Set(),
          showAllDialogues: false,
          isFocused: false,
          isInert: true,
        });
        cleanups.push(cleanupNext);
        stage.appendChild(nextPeek);
      }
    }
  }

  // Active Beat container — animate ONLY when entering a new beat, NOT when stepping dialogues (D3)
  const activeBeatEl = document.createElement("div");
  activeBeatEl.className = `stage-active-beat layout-${beat.layout || "row"}${callbacks.animateBeat ? " animate-enter" : ""}`;
  const transition = visiblePanels[0]?.panel.transition;
  if (callbacks.animateBeat && TRANSITIONS.includes(transition)) activeBeatEl.classList.add(`enter-${transition}`);

  if (tab.manifest.reading?.direction === "rtl") activeBeatEl.classList.add("rtl");
  activeBeatEl.style.setProperty("--panels", String(visiblePanels.length));

  for (const rp of visiblePanels) {
    const panelWrap = document.createElement("div");
    panelWrap.className = "stage-panel-wrapper";
    const ar = parseAspectRatioValue(rp.panel.aspectRatio);
    if (ar && visiblePanels.length === 1) {
      panelWrap.style.flex = "0 0 auto";
      panelWrap.style.aspectRatio = `${ar.aw} / ${ar.ah}`;
      activeBeatEl.style.setProperty("--panel-ratio", String(ar.ratio));
      panelWrap.style.width = "var(--single-panel-width)";
      panelWrap.style.height = "auto";
    } else if (ar && visiblePanels.length > 1) {
      panelWrap.style.flex = "0 1 auto";
      panelWrap.style.aspectRatio = `${ar.aw} / ${ar.ah}`;
      panelWrap.classList.add("paired-panel");
      panelWrap.style.setProperty("--ratio", String(ar.ratio));
      panelWrap.style.height = "auto";
    }

    let holder = panelWrap;
    let breakoutHost;
    if (rp.panel.layers?.some((layer) => layer.breakout)) {
      holder = document.createElement("div");
      holder.className = "stage-panel-wrapper with-breakout";
      holder.style.cssText = panelWrap.style.cssText;
      if (panelWrap.classList.contains("paired-panel")) {
        holder.classList.add("paired-panel");
        panelWrap.classList.remove("paired-panel");
      }
      panelWrap.style.cssText = "width:100%;height:100%";
      breakoutHost = document.createElement("div");
      breakoutHost.className = "breakout-host";
      holder.appendChild(panelWrap);
      holder.appendChild(breakoutHost);
    }
    const cleanupPanel = renderPanelInto(panelWrap, rp, {
      breakoutHost,
      playCamera: true,
      restartCamera: Boolean(callbacks.animateBeat),
      tabId: tab.tabId,
      manifestFonts: tab.manifest.fonts || [],
      narrativeState: tab.narrativeState,
      popupState: tab.popupState,
      artLayerMode: appState.artLayerMode,
      batterySaver: appState.batterySaver,
      reducedMotion: appState.reducedMotion,
      locale: tab.locale,
      localePack: tab.localePack,
      fallbackLocalePack: tab.fallbackLocalePack,
      currentStep: tab.currentStep,
      revealedHotspotIds: tab.revealedHotspotIds,
      showAllDialogues: appState.showAllDialogues,
      isFocused: true,
      isInert: false,
      inspectorOpen: appState.inspectorOpen,
      onHotspotActivate: callbacks.onHotspotActivate,
      onOpenReadableModal: callbacks.onOpenReadableModal,
      onExpandWidget: callbacks.onExpandWidget,
      onPlaySfx: callbacks.onPlaySfx,
      onApplyActions: callbacks.onApplyActions,
      onSetState: callbacks.onSetState,
      onPopupStateChange: callbacks.onPopupStateChange,
      onHaptic: callbacks.onHaptic,
      onWidgetComplete: callbacks.onWidgetComplete,
    });
    cleanups.push(cleanupPanel);
    activeBeatEl.appendChild(holder);
  }

  stage.appendChild(activeBeatEl);

  if (!appState.batterySaver && !appState.reducedMotion) {
    cleanups.push(attachParallax(stage));
  }

  const ready = appState.showAllDialogues || tab.currentStep >= maxStepForBeat(beat, tab.narrativeState);
  if (activeChoices && ready) {
    const tray = buildChoicesBar(activeChoices, tab, callbacks, visiblePanels);
    stage.appendChild(tray);
    if (activeBeatEl.style.getPropertyValue("--panel-ratio")) {
      activeBeatEl.classList.add("choice-art");
      cleanups.push(fitChoicesToArt(tray, activeBeatEl.firstElementChild));
    }
  } else if (isEndOfComic && !tab.exploringMode && !tab.inspectorSandboxActive) {
    stage.appendChild(buildEndBar(tab, callbacks, visiblePanels));
  }

  // Floating Prev / Next buttons
  const upBtn = document.createElement("button");
  upBtn.type = "button";
  upBtn.className = "stage-nav-btn up";
  upBtn.textContent = "↑";
  upBtn.title = label(tab.locale, "back") + " (↑)";
  upBtn.setAttribute("aria-label", label(tab.locale, "back"));
  upBtn.disabled = tab.beatIndex === 0 && tab.currentStep === 0 && tab.history.length === 0;
  upBtn.addEventListener("click", () => callbacks.onStepBack());
  stage.appendChild(upBtn);

  if (!isEndOfComic && !(activeChoices && ready)) {
    const downBtn = document.createElement("button");
    downBtn.type = "button";
    downBtn.className = "stage-nav-btn down";
    downBtn.textContent = "↓";
    downBtn.title = label(tab.locale, "next") + " (↓)";
    downBtn.setAttribute("aria-label", label(tab.locale, "next"));
    downBtn.addEventListener("click", () => callbacks.onAdvance());
    stage.appendChild(downBtn);
  }

  // Persistent inertia-safe wheel handler (D3)
  const onWheel = (ev) => {
    if (ev.ctrlKey || ev.target?.closest?.(".choices-bar, .end-comic-bar")) return;
    if (Math.abs(ev.deltaY) < 24) return;
    if (!shouldAcceptWheelGesture()) return;
    if (ev.deltaY > 0) callbacks.onAdvance();
    else callbacks.onStepBack();
  };
  stage.addEventListener("wheel", onWheel, { passive: true });

  let touchStartY = null, touchStartX = 0;
  stage.addEventListener(
    "touchstart",
    (ev) => {
      touchStartX = ev.touches[0]?.clientX;
      touchStartY = ev.touches.length === 1 && !ev.target?.closest?.("[data-magnified], .choices-bar, .end-comic-bar")
        ? ev.touches[0].clientY : null;
    },
    { passive: true }
  );
  stage.addEventListener(
    "touchend",
    (ev) => {
      if (touchStartY === null) return;
      const dy = ev.changedTouches[0].clientY - touchStartY;
      touchStartY = null;
      if (Math.abs(dy) > 55 && Math.abs(dy) > Math.abs(ev.changedTouches[0].clientX - touchStartX)) {
        if (dy < 0) callbacks.onAdvance();
        else callbacks.onStepBack();
      }
    },
    { passive: true }
  );

  viewport.appendChild(stage);
  // The initial particle distribution uses the canvas's mounted dimensions.
  const particles = new ParticleController(pCanvas);
  particles.setMode(
    appState.batterySaver || appState.reducedMotion ? "none" : beat.atmosphere?.particles || "none"
  );
  cleanups.push(() => particles.destroy());

  return () => {
    for (const fn of cleanups) {
      try {
        fn();
      } catch {}
    }
  };
}
