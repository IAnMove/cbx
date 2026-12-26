import { label } from "./reading-controls.js";
import { assetUrl } from "./backend.js";

/**
 * Pure interpolation helper exported for unit testing (`node --test`).
 */
export function interpolateTransform(from = {}, to = {}, progress = 0) {
  const t = Math.max(0, Math.min(1, progress));
  const lerp = (a, b) => a + (b - a) * t;
  return {
    x: lerp(from.x ?? 0, to.x ?? 0),
    y: lerp(from.y ?? 0, to.y ?? 0),
    rotate: lerp(from.rotate ?? 0, to.rotate ?? 0),
    scale: lerp(from.scale ?? 1, to.scale ?? 1),
    opacity: lerp(from.opacity ?? 1, to.opacity ?? 1),
  };
}

/**
 * Zero-code Pop-Up Book mechanics with full keyboard & accessible button fallbacks (C2, D3):
 * - slider (pull-tab dragging + "Abrir tapa" button)
 * - flap (tap/Enter/button to toggle closed/open image)
 * - flashlight (starts off-center so clues must be discovered + accessible "Ver pista" toggle)
 */
export function createPopupLayerElement(layer, tabId, callbacks = {}) {
  const { locale, onPlaySfx, onApplyActions, initialValue, onPopupStateChange } = callbacks;
  const wrap = document.createElement("div");
  wrap.className = `cbx-layer popup-${layer.mechanic}`;
  if (layer.rect) {
    wrap.style.left = `${layer.rect.x}%`;
    wrap.style.top = `${layer.rect.y}%`;
    wrap.style.width = `${layer.rect.w}%`;
    wrap.style.height = `${layer.rect.h}%`;
  }

  wrap.dataset.layerId = layer.id;
  // Prevent scroll/swipe competition with stage navigation while interacting with pop-ups
  wrap.addEventListener("wheel", (ev) => ev.stopPropagation(), { passive: true });
  wrap.addEventListener("touchstart", (ev) => ev.stopPropagation(), { passive: true });
  wrap.addEventListener("touchend", (ev) => ev.stopPropagation(), { passive: true });

  if (layer.mechanic === "slider") {
    const img = document.createElement("img");
    img.src = assetUrl(tabId, layer.src);
    img.alt = layer.id;
    img.draggable = false;
    wrap.appendChild(img);

    const fromT = layer.fromTransform || { x: 0, y: 0, rotate: 0, scale: 1, opacity: 1 };
    const toT = layer.toTransform || { x: -80, y: 0, rotate: 0, scale: 1, opacity: 0.4 };
    const axis = layer.axis || "x";
    const threshold = layer.completeThreshold ?? 0.9;

    let progress = typeof initialValue === "number" ? initialValue : 0;
    let dragging = false;
    let startPos = 0;
    let startProgress = progress;
    let completed = progress >= threshold;

    const a11yBtn = document.createElement("button");
    a11yBtn.type = "button";
    a11yBtn.className = "popup-a11y-btn";
    a11yBtn.textContent = label(locale, "slide");

    const completeSlider = () => {
      progress = 1.0;
      onPopupStateChange?.(layer.id, progress);
      applyVisual();
      if (!completed) {
        completed = true;
        dragging = false;
        if (layer.sfx && onPlaySfx) onPlaySfx(layer.sfx, 0.85);
        if (layer.onCompleteActions?.length && onApplyActions) {
          onApplyActions(layer.onCompleteActions);
        }
      }
    };

    const applyVisual = () => {
      const tr = interpolateTransform(fromT, toT, progress);
      img.style.transform = `translate(${tr.x}%, ${tr.y}%) rotate(${tr.rotate}deg) scale(${tr.scale})`;
      img.style.opacity = String(tr.opacity);
      if (progress >= threshold) {
        wrap.style.pointerEvents = "none";
        a11yBtn.classList.add("hidden");
      }
    };
    applyVisual();

    a11yBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      completeSlider();
    });
    wrap.appendChild(a11yBtn);

    wrap.addEventListener("pointerdown", (ev) => {
      if (ev.target === a11yBtn) return;
      ev.stopPropagation();
      dragging = true;
      startPos = axis === "y" ? ev.clientY : ev.clientX;
      startProgress = progress;
      wrap.setPointerCapture(ev.pointerId);
    });

    wrap.addEventListener("pointermove", (ev) => {
      if (!dragging) return;
      ev.stopPropagation();
      const rect = wrap.getBoundingClientRect();
      const span = Math.max(60, axis === "y" ? rect.height : rect.width);
      const delta = (axis === "y" ? ev.clientY : ev.clientX) - startPos;
      const dir =
        (axis === "y" ? (toT.y ?? 0) - (fromT.y ?? 0) : (toT.x ?? 0) - (fromT.x ?? 0)) < 0 ? -1 : 1;
      progress = Math.max(0, Math.min(1, startProgress + (delta * dir) / span));
      onPopupStateChange?.(layer.id, progress);
      applyVisual();
      if (!completed && progress >= threshold) {
        completeSlider();
      }
    });

    const stop = () => {
      dragging = false;
    };
    wrap.addEventListener("pointerup", stop);
    wrap.addEventListener("pointercancel", stop);
    return wrap;
  }

  if (layer.mechanic === "flap") {
    let isOpen = Boolean(initialValue);
    const img = document.createElement("img");
    img.src = assetUrl(tabId, isOpen && layer.openSrc ? layer.openSrc : layer.src);
    img.alt = layer.id;
    img.draggable = false;
    if (isOpen) wrap.classList.add("open");
    wrap.appendChild(img);

    const a11yBtn = document.createElement("button");
    a11yBtn.type = "button";
    a11yBtn.className = "popup-a11y-btn";
    const syncBtnLabel = () => {
      a11yBtn.textContent = label(locale, isOpen ? "closeFlap" : "openFlap");
      a11yBtn.setAttribute("aria-pressed", String(isOpen));
    };
    syncBtnLabel();
    wrap.appendChild(a11yBtn);

    const toggleFlap = (ev) => {
      ev.stopPropagation();
      isOpen = !isOpen;
      onPopupStateChange?.(layer.id, isOpen);
      wrap.classList.toggle("open", isOpen);
      img.src = assetUrl(tabId, isOpen && layer.openSrc ? layer.openSrc : layer.src);
      syncBtnLabel();
      if (layer.sfx && onPlaySfx) onPlaySfx(layer.sfx, 0.85);
      if (isOpen && layer.onCompleteActions?.length && onApplyActions) {
        onApplyActions(layer.onCompleteActions);
      }
    };

    wrap.addEventListener("click", toggleFlap);
    a11yBtn.addEventListener("click", toggleFlap);
    return wrap;
  }

  if (layer.mechanic === "flashlight") {
    const reveal = document.createElement("img");
    reveal.src = assetUrl(tabId, layer.revealSrc || layer.src);
    reveal.alt = `${layer.id}_reveal`;
    reveal.draggable = false;
    reveal.style.position = "absolute";
    reveal.style.inset = "0";
    reveal.style.width = "100%";
    reveal.style.height = "100%";
    reveal.style.objectFit = "cover";
    wrap.appendChild(reveal);

    const cover = document.createElement("img");
    cover.className = "flash-cover";
    cover.src = assetUrl(tabId, layer.src);
    cover.alt = `${layer.id}_cover`;
    cover.draggable = false;
    wrap.appendChild(cover);

    const radius = layer.radius ?? 18;
    const spotVmin = Math.max(8, radius * 0.75).toFixed(1);
    let revealedByA11y = Boolean(initialValue);
    wrap.classList.toggle("pinned", revealedByA11y);

    const setSpot = (xPct, yPct, wide = false) => {
      const r = wide ? "48vmin" : `${spotVmin}vmin`;
      const mask = `radial-gradient(circle ${r} at ${xPct.toFixed(1)}% ${yPct.toFixed(1)}%, transparent 0%, transparent 62%, black 100%)`;
      cover.style.webkitMaskImage = mask;
      cover.style.maskImage = mask;
    };

    // Start off-center (14%, 82%) so the hidden UV clue must actually be discovered! (C2)
    if (revealedByA11y) {
      setSpot(50, 50, true);
    } else {
      setSpot(14, 82, false);
    }

    const a11yBtn = document.createElement("button");
    a11yBtn.type = "button";
    a11yBtn.className = "popup-a11y-btn";
    a11yBtn.textContent = label(locale, revealedByA11y ? "unlock" : "lock");
    a11yBtn.setAttribute("aria-pressed", String(revealedByA11y));
    a11yBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      revealedByA11y = !revealedByA11y;
      wrap.classList.toggle("pinned", revealedByA11y);
      onPopupStateChange?.(layer.id, revealedByA11y);
      a11yBtn.textContent = label(locale, revealedByA11y ? "unlock" : "lock");
      a11yBtn.setAttribute("aria-pressed", String(revealedByA11y));
      setSpot(revealedByA11y ? 50 : 14, revealedByA11y ? 50 : 82, revealedByA11y);
    });
    wrap.appendChild(a11yBtn);

    const handleMove = (ev) => {
      if (revealedByA11y || ev.target === a11yBtn) return;
      const rect = wrap.getBoundingClientRect();
      const xp = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * 100;
      const yp = ((ev.clientY - rect.top) / Math.max(1, rect.height)) * 100;
      setSpot(Math.max(0, Math.min(100, xp)), Math.max(0, Math.min(100, yp)), false);
    };

    wrap.addEventListener("pointermove", handleMove);
    // La luz también sigue al puntero sobre las zonas táctiles colocadas encima.
    wrap._followPointer = handleMove;
    wrap.addEventListener("pointerdown", (ev) => {
      if (ev.target === a11yBtn) return;
      ev.stopPropagation();
      handleMove(ev);
    });
    return wrap;
  }

  return wrap;
}
