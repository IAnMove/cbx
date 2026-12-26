import { label } from "./reading-controls.js";
import { assetUrl } from "./backend.js";
import { evaluateCondition } from "./store.js";
import { createVideoLayerElement } from "./video-layer.js";
import { createPopupLayerElement } from "./popup-mechanics.js";
import { createWidgetLayerElement } from "./widget-bridge.js";
import { renderBalloonsAndHotspots } from "./balloon-svg.js";
import { cameraFor, runCamera, runCameraOnView } from "./cinema.js";

/**
 * Renders a single ResolvedPanel (layers stack + Director's Cut altSrc + video + popups
 * + sandboxed widgets + glowing character hotspots + vector balloons).
 */
export function renderPanelInto(container, resolvedPanel, ctx) {
  const panel = resolvedPanel.panel;
  const {
    tabId,
    manifestFonts = [],
    narrativeState,
    popupState,
    artLayerMode = "final",
    batterySaver = false,
    reducedMotion = false,
    locale,
    localePack,
    secondaryLocalePack,
    fallbackLocalePack,
    currentStep = 0,
    revealedHotspotIds = new Set(),
    showAllDialogues = false,
    isFocused = true,
    isInert = false,
    inspectorOpen = false,
    onHotspotActivate,
    onShowBilingualTooltip,
    onHideBilingualTooltip,
    onOpenReadableModal,
    onExpandWidget,
    onPlaySfx,
    onApplyActions,
    onSetState,
    onPopupStateChange,
    onHaptic,
    onWidgetComplete,
  } = ctx;

  const cleanups = [];
  container.dataset.panelId = panel.id;
  if (resolvedPanel.background) {
    container.style.background = resolvedPanel.background;
  }

  const layerDomMap = new Map();
  let layerOrder = 0;
  const camera = ctx.playCamera && !isInert && !reducedMotion && !batterySaver ? cameraFor(panel) : null;
  let artHost = container;
  if (camera) {
    artHost = document.createElement("div");
    artHost.className = "camera-rig";
    container.appendChild(artHost);
    cleanups.push(ctx.playCamera === "view" ? runCameraOnView(artHost, camera)
      : runCamera(artHost, camera, `${tabId}/${panel.id}`, ctx.restartCamera));
  }
  // A breakout layer uses panel coordinates but lives outside the panel's clip.
  const mountArt = (layer, element) => {
    if (layer.breakout && !isInert && ctx.breakoutHost) {
      ctx.breakoutHost.appendChild(element);
    } else {
      artHost.appendChild(element);
    }
  };

  for (const layer of panel.layers || []) {
    if (!evaluateCondition(layer.condition, narrativeState)) continue;
    const zIndex = String(10 + layerOrder++);

    if (layer.type === "image") {
      const div = document.createElement("div");
      div.className = `cbx-layer fit-${layer.fit || "cover"}`;
      div.style.zIndex = zIndex;
      if (layer.rect) {
        div.style.left = `${layer.rect.x}%`;
        div.style.top = `${layer.rect.y}%`;
        div.style.width = `${layer.rect.w}%`;
        div.style.height = `${layer.rect.h}%`;
      }
      if (layer.opacity != null && layer.opacity < 1) {
        div.style.opacity = String(layer.opacity);
      }
      if (!reducedMotion && !isInert && layer.parallaxDepth && Math.abs(layer.parallaxDepth) > 0.001) {
        div.dataset.parallax = String(layer.parallaxDepth);
      }

      let chosenSrc = layer.src;
      if (artLayerMode === "sketch" && layer.altSrc?.sketch) {
        chosenSrc = layer.altSrc.sketch;
      } else if (artLayerMode === "inks" && layer.altSrc?.inks) {
        chosenSrc = layer.altSrc.inks;
      }

      const img = document.createElement("img");
      img.src = assetUrl(tabId, chosenSrc);
      img.alt = layer.id;
      img.draggable = false;
      div.appendChild(img);
      mountArt(layer, div);
      layerDomMap.set(layer.id, div);
    } else if (layer.type === "video") {
      const el = createVideoLayerElement(layer, tabId, {
        locale,
        batterySaver: batterySaver || isInert,
        reducedMotion,
        initialValue: popupState?.get(layer.id),
        onPopupStateChange,
        isFocused: isFocused && !isInert,
      });
      el.style.zIndex = zIndex;
      if (el._cleanup) cleanups.push(el._cleanup);
      mountArt(layer, el);
      layerDomMap.set(layer.id, el);
    } else if (layer.type === "interactive_popup") {
      if (isInert) {
        const div = document.createElement("div");
        div.className = "cbx-layer fit-cover";
        div.style.zIndex = zIndex;
        const img = document.createElement("img");
        img.src = assetUrl(tabId, layer.src);
        img.alt = layer.id;
        div.appendChild(img);
        container.appendChild(div);
      } else {
        const el = createPopupLayerElement(layer, tabId, {
          locale,
          onPlaySfx,
          onApplyActions,
          initialValue: popupState?.get(layer.id),
          onPopupStateChange,
        });
        el.style.zIndex = zIndex;
        container.appendChild(el);
        layerDomMap.set(layer.id, el);
        if (el._followPointer) {
          const follow = (ev) => {
            if (!el.contains(ev.target)) el._followPointer(ev);
          };
          container.addEventListener("pointermove", follow);
          cleanups.push(() => container.removeEventListener("pointermove", follow));
        }
      }
    } else if (layer.type === "widget") {
      const el = createWidgetLayerElement(layer, tabId, {
        locale,
        localePack,
        narrativeState,
        staticExport: isInert,
        onSetState,
        onPlaySfx,
        onHaptic,
        onComplete: onWidgetComplete,
      });
      el.style.zIndex = zIndex;
      if (el._cleanup) cleanups.push(el._cleanup);
      container.appendChild(el);
      layerDomMap.set(layer.id, el);

      // Accessible full-height expand button for narrow screens / keyboard users (D1)
      if (!isInert && onExpandWidget) {
        const expBtn = document.createElement("button");
        expBtn.type = "button";
        expBtn.className = "widget-expand-btn";
        expBtn.style.zIndex = "24";
        expBtn.textContent = "⤢ " + label(locale, "expand");
        expBtn.title = label(locale, "widget");
        expBtn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          onExpandWidget(layer);
        });
        container.appendChild(expBtn);
      }
    }
  }

  const cleanupBalloons = renderBalloonsAndHotspots({
    container,
    tabId,
    manifestFonts,
    panel,
    layerDomMap,
    reducedMotion,
    locale,
    localePack,
    secondaryLocalePack,
    fallbackLocalePack,
    narrativeState,
    currentStep,
    revealedHotspotIds,
    showAllDialogues,
    isInert,
    onHotspotActivate,
    onShowBilingualTooltip,
    onHideBilingualTooltip,
    onOpenReadableModal,
  });
  cleanups.push(cleanupBalloons);

  if (inspectorOpen && !isInert) {
    const tag = document.createElement("div");
    tag.className = "inspector-tag";
    tag.textContent = `panel: ${panel.id}`;
    container.appendChild(tag);
  }

  return () => {
    for (const fn of cleanups) {
      try {
        fn();
      } catch {}
    }
  };
}
