import { label } from "./reading-controls.js";
import { assetUrl } from "./backend.js";
import { evaluateCondition, resolveLocalizedEntry } from "./store.js";

import { COLUMN_RATIO, TEXT_AREA, anchorBox, balloonShape, letterSize, sfxColors } from "./lettering.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const BACKGROUND = { caption: "#fef3c7", whisper: "rgba(241, 245, 249, 0.94)", shout: "#fef08a" };

function drawBalloon(el, balloon, w, h, tip) {
  const kind = balloon.kind || "speech";
  if (kind === "art_region" || kind === "sfx") return;
  const style = balloon.style || {};
  const { d, dots } = balloonShape(kind, w, h, tip);
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", "cbx-balloon-svg");
  svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  const paint = (node) => {
    node.setAttribute("fill", style.bgColor || BACKGROUND[kind] || "#ffffff");
    node.setAttribute("stroke", style.borderColor || "#0f172a");
    node.setAttribute("stroke-width", String(style.borderWidth ?? (kind === "caption" ? 2 : 2.5)));
    node.setAttribute("stroke-linejoin", kind === "shout" || kind === "caption" ? "miter" : "round");
    if (kind === "whisper") node.setAttribute("stroke-dasharray", "7,5");
    svg.appendChild(node);
  };
  const path = document.createElementNS(SVG_NS, "path");
  path.setAttribute("d", d);
  paint(path);
  for (const dot of dots) {
    const circle = document.createElementNS(SVG_NS, "circle");
    circle.setAttribute("cx", dot.x);
    circle.setAttribute("cy", dot.y);
    circle.setAttribute("r", dot.r);
    paint(circle);
  }
  el.querySelector(".cbx-balloon-svg")?.remove();
  el.insertBefore(svg, el.firstChild);
}

function estimateFontSizePx(text, balloon, entryScale, containerWidth) {
  const style = balloon.style || {};
  const minSz = style.minFontSize ?? 10;
  const maxSz = style.maxFontSize ?? (balloon.kind === "sfx" ? 36 : 18);
  const boxW = Math.max(80, (containerWidth * balloon.rect.w) / 100);
  const len = Math.max(1, text.length);
  const densityFactor = Math.sqrt(boxW / (len * 5.2));
  const raw = Math.min(maxSz, Math.max(minSz, 13 * densityFactor * entryScale));
  return Math.round(raw * 10) / 10;
}

/** Largest value in [lo, hi] that passes `fits`; `lo` when none does. */
function largest(lo, hi, fits, rounds = 8) {
  if (fits(hi)) return hi;
  for (let i = 0; i < rounds; i++) {
    const mid = (lo + hi) / 2;
    if (fits(mid)) lo = mid;
    else hi = mid;
  }
  return lo;
}

function fitBalloon({ el, textEl, b, entry }, W, H, sheetW, sheetH) {
  const kind = b.kind || "speech", style = b.style || {}, scale = entry.fontSizeScale || 1;
  const boxW = (W * b.rect.w) / 100, boxH = (H * b.rect.h) / 100;
  const [kx, ky] = TEXT_AREA[kind] || TEXT_AREA.speech;
  const letter = letterSize(sheetW, sheetH, kind);
  const padX = kind === "caption" ? letter * 1.1 : 0, padY = kind === "caption" ? letter * 0.72 : 0;
  const innerW = Math.max(8, boxW * kx - padX), innerH = Math.max(8, boxH * ky - padY);
  // Typewriter lines reserve the room of the whole sentence from the start.
  const shown = textEl.textContent;
  if (shown !== entry.text) textEl.textContent = entry.text;
  const s = textEl.style;
  s.width = `${innerW}px`;
  s.maxHeight = "none";
  // La hoja de estilo parte palabras solo como último recurso: aquí se evita llegar a eso.
  const longestWord = () => {
    s.width = "min-content";
    const width = textEl.offsetWidth;
    s.width = `${innerW}px`;
    return width + 1;
  };
  const fits = (size) => {
    s.fontSize = `${size}px`;
    return longestWord() <= innerW + 2 && textEl.scrollHeight <= innerH + 1 && textEl.scrollWidth <= innerW + 1;
  };
  const min = style.minFontSize ?? 10;
  let max;
  if (kind === "sfx") max = innerH; // The author's box is the size of the lettering.
  else if (kind === "art_region") max = Math.max(estimateFontSizePx(entry.text, b, scale, W), (style.maxFontSize ?? 18) * scale);
  else max = Math.min(letter, style.maxFontSize ?? 28) * scale;
  const size = Math.floor(largest(Math.min(min, max), max, fits) * 2) / 2;
  fits(size);
  const ok = textEl.scrollHeight <= innerH + 1 && textEl.scrollWidth <= innerW + 1;
  el.classList.toggle("overflows", !ok);

  let w = boxW, h = boxH, at = { x: (W * b.rect.x) / 100, y: (H * b.rect.y) / 100 };
  if (ok && kind !== "sfx" && kind !== "art_region") {
    // Narrowest column for each number of lines, until the balloon has a pleasant shape.
    const word = longestWord();
    const narrow = (from, height) => {
      let lo = Math.min(word, from), hi = from;
      for (let i = 0; i < 7; i++) {
        const mid = (lo + hi) / 2;
        s.width = `${mid}px`;
        if (textEl.offsetHeight <= height && textEl.scrollWidth <= Math.ceil(mid)) hi = mid;
        else lo = mid;
      }
      return Math.ceil(hi);
    };
    const line = size * 1.24;
    let height = textEl.offsetHeight, hi = narrow(innerW, height);
    while (hi / height > COLUMN_RATIO[kind] && height + line <= innerH) {
      const next = narrow(hi, height + line + 1);
      if (next >= hi - 1) break;
      hi = next;
      s.width = `${hi}px`;
      height = textEl.offsetHeight;
    }
    s.width = `${hi}px`;
    w = Math.min(boxW, (hi + padX) / kx);
    h = Math.min(boxH, (textEl.offsetHeight + padY) / ky);
    if (kind !== "caption") w = Math.min(boxW, Math.max(w, h * 1.3));
    at = anchorBox(b.rect, W, H, w, h);
  }
  if (!ok) s.maxHeight = `${innerH}px`;
  el.style.left = `${at.x}px`;
  el.style.top = `${at.y}px`;
  el.style.width = `${w}px`;
  el.style.height = `${h}px`;
  if (shown !== entry.text) textEl.textContent = shown;
  const tip = Array.isArray(b.tailTip) ? [(W * b.tailTip[0]) / 100 - at.x, (H * b.tailTip[1]) / 100 - at.y] : null;
  drawBalloon(el, b, w, h, tip);
}

export function renderBalloonsAndHotspots({
  container,
  tabId,
  manifestFonts = [],
  panel,
  layerDomMap,
  locale,
  reducedMotion,
  localePack,
  secondaryLocalePack,
  fallbackLocalePack,
  narrativeState,
  currentStep,
  revealedHotspotIds,
  showAllDialogues,
  isInert = false,
  onHotspotActivate,
  onShowBilingualTooltip,
  onHideBilingualTooltip,
  onOpenReadableModal,
}) {
  const cleanups = [];
  // 1. Render Hotspots (including glowing interactive characters!)
  const hotspots = panel.hotspots || [];
  for (const hs of hotspots) {
    if (!evaluateCondition(hs.condition, narrativeState)) continue;

    if (hs.layerId && layerDomMap.has(hs.layerId) && hs.visual !== "none") {
      const layerEl = layerDomMap.get(hs.layerId);
      layerEl.style.setProperty("--glow-color", hs.glowColor || "#38bdf8");
      layerEl.classList.add("layer-glow-active");
    }

    const btn = document.createElement("button");
    btn.type = "button";
    btn.dataset.hotspotId = hs.id;
    if (isInert) btn.tabIndex = -1;
    const useLayerSilhouette = hs.shape === "layer" && hs.layerId && layerDomMap.has(hs.layerId);
    btn.className = `cbx-hotspot visual-${useLayerSilhouette ? "none" : hs.visual || "glow"}`;
    btn.style.setProperty("--glow-color", hs.glowColor || "#38bdf8");

    if (hs.rect) {
      btn.style.left = `${hs.rect.x}%`;
      btn.style.top = `${hs.rect.y}%`;
      btn.style.width = `${hs.rect.w}%`;
      btn.style.height = `${hs.rect.h}%`;
    } else if (Array.isArray(hs.points) && hs.points.length >= 3) {
      const xs = hs.points.map((p) => p[0]);
      const ys = hs.points.map((p) => p[1]);
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      const minY = Math.min(...ys);
      const maxY = Math.max(...ys);
      btn.style.left = `${minX}%`;
      btn.style.top = `${minY}%`;
      btn.style.width = `${Math.max(2, maxX - minX)}%`;
      btn.style.height = `${Math.max(2, maxY - minY)}%`;
      const poly = hs.points
        .map(
          ([x, y]) =>
            `${(((x - minX) / Math.max(1, maxX - minX)) * 100).toFixed(1)}% ${(((y - minY) / Math.max(1, maxY - minY)) * 100).toFixed(1)}%`
        )
        .join(", ");
      btn.style.clipPath = `polygon(${poly})`;
      btn.classList.add("polygon");
    }

    if (hs.labelKey) {
      const lbl = resolveLocalizedEntry(localePack, hs.labelKey, fallbackLocalePack).text;
      btn.title = lbl;
      btn.setAttribute("aria-label", lbl);
      const pill = document.createElement("span");
      pill.className = "hotspot-pill";
      pill.textContent = lbl;
      btn.appendChild(pill);
    }

    btn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      onHotspotActivate?.(hs, panel);
    });
    container.appendChild(btn);
  }

  // 2. Render Balloons layer with post-mount auto-fit measurement (D1)
  const balloonsLayer = document.createElement("div");
  balloonsLayer.className = "balloons-layer";
  const measuredEntries = [];
  let fitText;

  for (const b of panel.balloons || []) {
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
    if (!visible) continue;

    const entry = resolveLocalizedEntry(localePack, b.textKey, fallbackLocalePack);
    const el = document.createElement("div");
    el.className = `cbx-balloon kind-${b.kind || "speech"} effect-${b.effect || "none"}`;
    el.dataset.balloonId = b.id;
    if (trigger === "step" && !showAllDialogues && !isInert && !reducedMotion &&
        (!b.effect || b.effect === "none") && currentStep === (b.stepIndex || 1)) el.classList.add("just-in");
    el.style.left = `${b.rect.x}%`;
    el.style.top = `${b.rect.y}%`;
    el.style.width = `${b.rect.w}%`;
    el.style.height = `${b.rect.h}%`;
    if (b.style?.rotation) {
      el.style.rotate = `${b.style.rotation}deg`;
    }

    if (b.speaker) {
      el.setAttribute("aria-label", `${b.speaker}: ${entry.text}`);
    } else if (entry.text) {
      el.setAttribute("aria-label", entry.text);
    }

    if (entry.altAsset && tabId) {
      const altImg = document.createElement("img");
      altImg.src = assetUrl(tabId, entry.altAsset);
      altImg.alt = entry.text || b.id;
      altImg.draggable = false;
      altImg.style.width = "100%";
      altImg.style.height = "100%";
      altImg.style.objectFit = "contain";
      altImg.style.pointerEvents = "none";
      el.appendChild(altImg);
    } else {
      const textEl = document.createElement("div");
      textEl.className = "cbx-balloon-text";
      if (b.fontId) {
        const fontDef = (manifestFonts || []).find((f) => f.id === b.fontId);
        const scopedFamily = tabId ? `"cbx-${tabId}-${b.fontId}"` : "";
        const baseFamily = fontDef?.family ? JSON.stringify(fontDef.family) : "";
        textEl.style.fontFamily = [scopedFamily, baseFamily, "var(--font-comic)"]
          .filter(Boolean)
          .join(", ");
      }
      if (b.effect === "typewriter" && !isInert && !reducedMotion) {
        textEl.textContent = "";
        let ci = 0;
        const full = entry.text;
        const tid = setInterval(() => {
          ci += 1;
          textEl.textContent = full.slice(0, ci);
          if (ci >= full.length) { clearInterval(tid); fitText?.(); }
        }, 24);
        cleanups.push(() => clearInterval(tid));
      } else {
        textEl.textContent = entry.text;
      }

      const approxPanelW = container.clientWidth || 720;
      textEl.style.fontSize = `${estimateFontSizePx(entry.text, b, entry.fontSizeScale, approxPanelW)}px`;
      if (b.style?.textColor) textEl.style.color = b.style.textColor;
      if (b.kind === "sfx") {
        const { fill, outline, depth } = sfxColors(b.style);
        textEl.style.color = fill;
        textEl.style.setProperty("--sfx-outline", outline);
        textEl.style.setProperty("--sfx-depth", depth);
      }
      if (b.style?.align) textEl.style.textAlign = b.style.align;
      el.appendChild(textEl);

      measuredEntries.push({ el, textEl, b, entry });
    }

    if (!isInert && onOpenReadableModal && entry.text) {
      // The entire bubble is the target, including short lines in a very small panel.
      const translated = secondaryLocalePack?.strings?.[b.textKey] != null
        ? resolveLocalizedEntry(secondaryLocalePack, b.textKey) : null;
      const language = secondaryLocalePack?.label || secondaryLocalePack?.locale;
      const note = entry.note || translated?.note;
      el.tabIndex = 0;
      el.setAttribute("role", "button");
      el.setAttribute("aria-haspopup", "dialog");
      el.title = label(locale, "zoom");
      const open = () => onOpenReadableModal(b.speaker || label(locale, "dialogue"),
        entry.text, { translated: translated?.text, language, note });
      el.addEventListener("keydown", ev => {
        if (ev.key !== "Enter" && ev.key !== " ") return;
        ev.preventDefault();
        open();
      });
      let held = false;
      el.addEventListener("click", ev => {
        ev.stopPropagation();
        if (!held && !window.getSelection()?.toString()) open();
        held = false;
      });
      if (translated) {
        let holdTimer;
        const showTip = (x, y) => onShowBilingualTooltip?.({ x, y,
          langLabel: language, text: translated.text, note });
        el.addEventListener("pointerenter", ev => {
          if (ev.altKey) showTip(ev.clientX, ev.clientY);
        });
        el.addEventListener("contextmenu", ev => {
          ev.preventDefault();
          showTip(ev.clientX, ev.clientY);
        });
        el.addEventListener("pointerdown", ev => {
          held = false;
          clearTimeout(holdTimer);
          holdTimer = setTimeout(() => {
            held = true;
            showTip(ev.clientX, ev.clientY);
          }, 380);
        });
        const cancel = () => {
          clearTimeout(holdTimer);
          onHideBilingualTooltip?.();
        };
        for (const event of ["pointerleave", "pointerup", "pointercancel"]) el.addEventListener(event, cancel);
        cleanups.push(() => clearTimeout(holdTimer));
      }
    }

    balloonsLayer.appendChild(el);
  }

  container.appendChild(balloonsLayer);

  // Fit the lettering once mounted: one text size per sheet, then wrap each balloon around it.
  if (measuredEntries.length > 0 && typeof requestAnimationFrame !== "undefined") {
    balloonsLayer.style.visibility = "hidden";
    const refitAll = () => {
      const W = container.clientWidth, H = container.clientHeight;
      if (!W || !H) return;
      const sheet = container.closest?.(".comic-page") || container;
      for (const item of measuredEntries) fitBalloon(item, W, H, sheet.clientWidth, sheet.clientHeight);
      balloonsLayer.style.visibility = "";
    };
    fitText = refitAll;
    const rafId = requestAnimationFrame(refitAll);
    cleanups.push(() => cancelAnimationFrame(rafId));
    // La fuente del cómic puede llegar después de medir (WebView de Android): se vuelve a ajustar.
    document.fonts?.addEventListener?.("loadingdone", refitAll);
    cleanups.push(() => document.fonts?.removeEventListener?.("loadingdone", refitAll));
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(refitAll);
      ro.observe(container);
      cleanups.push(() => ro.disconnect());
    }
  }

  return () => {
    for (const fn of cleanups) {
      try {
        fn();
      } catch {}
    }
  };
}
