import { buildChoicesBar, buildEndBar, fitChoicesToArt } from "./reading-controls.js";
import {
  planAdvance,
  getActiveChoicesForPage,
  getDoubleSpreadPages,
  getReachablePagesForScroll,
  visiblePanelsInPage,
} from "./navigation.js";
import { renderPanelInto } from "./panel-renderer.js";
import { attachParallax } from "./atmosphere.js";

const SVG_NS = "http://www.w3.org/2000/svg";

// A short final panel may never reach the usual reading line on a tall screen.
export function scrollAnchorY({ scrollTop, scrollHeight, clientHeight }) {
  const end = scrollHeight - clientHeight;
  // scrollTop can be fractional even when both heights are integer CSS pixels.
  if (end > 0 && scrollTop > 0 && end - scrollTop <= 1) return scrollHeight;
  return scrollTop + clientHeight * 0.4;
}

// On a short panel, aligning its top with the viewport would put the next
// panel under the reading line. Keep the requested panel on that line.
export function scrollTargetY({ scrollHeight, clientHeight }, top, height, ratio) {
  const end = Math.max(0, scrollHeight - clientHeight);
  const saved = Math.min(end, ratio * end);
  // After rotation or a change of zoom, the saved fraction may miss the panel.
  if (saved > 0 && saved < top + height && saved + clientHeight > top) return saved;
  // Align a large panel at the top. On a tall phone put the reading line
  // in the first quarter of a short panel, leaving room for the next step.
  const line = clientHeight * 0.4;
  const inset = height > line ? 0 : line - height / 4;
  return Math.max(0, Math.min(end, top - inset));
}

// A sliver of the next page must not add its dialogue to "Solo lo leído".
export function inReadingArea(rect, bounds) {
  const overlap = Math.min(rect.bottom, bounds.bottom) - Math.max(rect.top, bounds.top);
  const width = Math.min(rect.right, bounds.right) - Math.max(rect.left, bounds.left);
  return overlap > 0 && width > 0 && overlap >= Math.min(rect.height, bounds.height) / 2 &&
    width >= Math.min(rect.width, bounds.width) / 2;
}

function buildPageElement(resolvedPage, tab, appState, callbacks, cleanups) {
  const pageEl = document.createElement("div");
  pageEl.className = "comic-page";
  pageEl.dataset.pageId = resolvedPage.id;
  pageEl.dataset.pageIndex = String(resolvedPage.index);
  const firstVisible = visiblePanelsInPage(resolvedPage, tab.narrativeState)[0];
  pageEl.dataset.beatIndex = String(firstVisible?.beatIndex ?? resolvedPage.panels?.[0]?.beatIndex ?? 0);
  pageEl.style.background = resolvedPage.background || "#ffffff";

  const ar = tab.manifest.reading?.pageAspectRatio || "2:3";
  const [aw, ah] = ar.split(":").map(Number);
  if (aw > 0 && ah > 0) {
    pageEl.style.aspectRatio = `${aw} / ${ah}`;
    pageEl.style.setProperty("--sheet-ratio", String(aw / ah));
  }

  for (const rp of visiblePanelsInPage(resolvedPage, tab.narrativeState)) {
    const frame = rp.frame;
    const slotWrap = document.createElement("div");
    slotWrap.className = "page-panel-slot";

    if (frame.points && frame.points.length >= 3) {
      const polyStr = frame.points
        .map(([x, y]) => `${x.toFixed(2)}% ${y.toFixed(2)}%`)
        .join(", ");
      slotWrap.style.clipPath = `polygon(${polyStr})`;
    }

    const inner = document.createElement("div");
    inner.className = "panel-inner";
    inner.dataset.beatIndex = String(rp.beatIndex);
    inner.style.position = "absolute";
    inner.style.left = `${frame.rect.x}%`;
    inner.style.top = `${frame.rect.y}%`;
    inner.style.width = `${frame.rect.w}%`;
    inner.style.height = `${frame.rect.h}%`;

    let breakoutHost;
    if (rp.panel.layers?.some((layer) => layer.breakout)) {
      breakoutHost = document.createElement("div");
      breakoutHost.className = "breakout-host";
      breakoutHost.style.cssText = inner.style.cssText;
      pageEl.appendChild(breakoutHost);
    }
    const cleanup = renderPanelInto(inner, rp, {
      breakoutHost,
      playCamera: tab.viewMode === "scroll" ? "view" : null,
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
      currentStep: Infinity,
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
    cleanups.push(cleanup);

    slotWrap.appendChild(inner);
    pageEl.appendChild(slotWrap);

    if (frame.border && frame.border.style !== "none" && frame.border.width > 0) {
      const svg = document.createElementNS(SVG_NS, "svg");
      svg.setAttribute("viewBox", "0 0 100 100");
      svg.setAttribute("preserveAspectRatio", "none");
      svg.style.position = "absolute";
      svg.style.inset = "0";
      svg.style.width = "100%";
      svg.style.height = "100%";
      svg.style.pointerEvents = "none";
      svg.style.zIndex = "24";

      const poly = document.createElementNS(SVG_NS, "polygon");
      poly.setAttribute(
        "points",
        (frame.points || []).map(([x, y]) => `${x},${y}`).join(" ")
      );
      poly.setAttribute("fill", "none");
      poly.setAttribute("stroke", frame.border.color || "#0f172a");
      poly.setAttribute("stroke-width", String((frame.border.width || 2.5) * 0.22));
      poly.setAttribute("vector-effect", "non-scaling-stroke");
      svg.appendChild(poly);
      pageEl.appendChild(svg);
    }
  }

  return pageEl;
}

/**
 * Renders Paged, Double-Page Spread (respecting LTR/RTL and decision boundaries),
 * and Continuous Scroll views (stopping at pending decisions with inline choices).
 */
export function renderPagedView(viewport, tab, appState, callbacks) {
  const cleanups = [];
  const previous = viewport.querySelector(".paged-viewport");
  const keyFor = (page, beat) => JSON.stringify([
    tab.tabId, tab.sessionEpoch, tab.viewMode, page, tab.viewMode === "scroll" ? beat : null, appState.zoom,
  ]);
  const sheetKey = keyFor(tab.pageIndex, tab.beatIndex);
  const keepScroll = previous?.dataset.sheet === sheetKey;
  const offset = keepScroll ? [previous.scrollLeft, previous.scrollTop] : null;
  viewport.innerHTML = "";

  const pages = tab.timeline.pages || [];
  if (pages.length === 0) return () => {};

  const container = document.createElement("div");
  container.className = `paged-viewport${tab.viewMode === "scroll" ? " scroll-mode" : ""}`;
  container.dataset.sheet = sheetKey;
  if (appState.zoom > 1) container.classList.add("zoomed");
  container.style.setProperty("--sheet-zoom", String(appState.zoom || 1));
  if (appState.inspectorOpen) container.classList.add("inspector-active");

  const visiblePages = [];
  const visibleIn = pg => visiblePanelsInPage(pg, tab.narrativeState);
  const canFinish = !tab.exploringMode && !tab.inspectorSandboxActive;
  let restoreScroll;

  if (tab.viewMode === "scroll") {
    const { pages: reachablePages, pendingChoices } = getReachablePagesForScroll(tab);
    const pageEls = [];

    for (const pg of reachablePages) {
      const el = buildPageElement(pg, tab, appState, callbacks, cleanups);
      el.style.width = "calc(min(86vw, 620px) * var(--sheet-zoom))";
      el.style.marginInline = "auto";
      container.appendChild(el);
      pageEls.push({ el, pg });
      visiblePages.push(pg);
    }

    const last = reachablePages.at(-1);
    if (pendingChoices) {
      container.appendChild(buildChoicesBar(pendingChoices, tab, callbacks, visibleIn(last)));
    } else if (canFinish && last) {
      container.appendChild(buildEndBar(tab, callbacks, visibleIn(last)));
    }

    const recordVisible = () => {
      const bounds = container.getBoundingClientRect();
      const ids = [];
      for (const { el } of pageEls) {
        const rect = el.getBoundingClientRect();
        if (rect.bottom <= bounds.top || rect.top >= bounds.bottom) continue;
        for (const b of el.querySelectorAll("[data-balloon-id]")) {
          if (inReadingArea(b.getBoundingClientRect(), bounds)) ids.push(b.dataset.balloonId);
        }
      }
      callbacks.onReadBalloons?.(ids);
    };
    // Restore as soon as the strip has layout. A second render before the first
    // animation frame must see the real position, not the initial zero offset.
    let restoredTop;
    restoreScroll = () => {
      if (!offset) {
        const page = pageEls.find(p => p.pg.index === tab.pageIndex)?.el;
        if (page) {
          const panel = page.querySelector(`.panel-inner[data-beat-index="${tab.beatIndex}"]`);
          container.scrollTop = scrollTargetY(container, page.offsetTop + (panel?.offsetTop || 0),
            panel?.offsetHeight ?? page.offsetHeight, tab.scrollRatio);
        }
      }
      restoredTop = container.scrollTop;
    };
    const frame = requestAnimationFrame(recordVisible);

    let scrollTimer = null;
    const updatePosition = () => {
      clearTimeout(scrollTimer);
      scrollTimer = null;
      const denom = Math.max(1, container.scrollHeight - container.clientHeight);
      const scrollRatio = Math.max(0, Math.min(1, container.scrollTop / denom));
      const anchorY = scrollAnchorY(container);
      let active = pageEls[0];
      for (const entry of pageEls) {
        if (entry.el.offsetTop <= anchorY) active = entry;
      }
      if (!active) return;
      const pageIndex = active.pg.index;
      const panels = Array.from(active.el.querySelectorAll(".panel-inner"));
      const at = panels.filter(el => el.offsetTop + active.el.offsetTop <= anchorY);
      const panel = at.find(el => Number(el.dataset.beatIndex) === tab.beatIndex &&
        el.offsetTop + active.el.offsetTop + el.offsetHeight >= anchorY) || at.at(-1);
      const beatIndex = Number(panel?.dataset.beatIndex ?? active.el.dataset.beatIndex);
      container.dataset.sheet = keyFor(pageIndex, beatIndex);
      recordVisible();
      callbacks.onScrollPositionChange?.({ scrollRatio, pageIndex, beatIndex });
    };
    const onScroll = () => {
      // At the ends of the strip several panels can share a clamped position.
      // A synthetic scroll from restoration must not undo a Back/Next command.
      if (container.scrollTop === restoredTop) return;
      restoredTop = null;
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(updatePosition, 120);
    };
    // Flush before a tap or before leaving the reader, even during inertial scrolling.
    const flush = () => { if (scrollTimer !== null) updatePosition(); };
    container.addEventListener("click", flush, true);
    container.flushPosition = flush;
    window.addEventListener("pagehide", flush);
    container.addEventListener("scroll", onScroll, { passive: true });
    cleanups.push(() => {
      cancelAnimationFrame(frame);
      clearTimeout(scrollTimer);
      container.removeEventListener("scroll", onScroll);
      window.removeEventListener("pagehide", flush);
    });
  } else {
    const idx = Math.max(0, Math.min(pages.length - 1, tab.pageIndex));
    const pair = tab.viewMode === "double" ? [...getDoubleSpreadPages(tab)] : [pages[idx]];
    const row = document.createElement("div");
    row.className = pair.length > 1 ? "spread-row double" : "spread-row";
    if (tab.manifest.reading?.direction === "rtl") row.classList.add("rtl");
    for (const pg of pair) {
      row.appendChild(buildPageElement(pg, tab, appState, callbacks, cleanups));
      visiblePages.push(pg);
    }
    container.appendChild(row);
  }

  // Render Choices bar in Paged/Double view if a visible page contains an active decision
  if (tab.viewMode !== "scroll") {
    callbacks.onRenderedPages?.(visiblePages);
    let pageChoices = null;
    for (const pg of visiblePages) {
      const ch = getActiveChoicesForPage(pg, tab.narrativeState);
      if (ch) pageChoices = ch;
    }
    if (pageChoices) {
      const ratio = Number(container.querySelector(".comic-page")?.style.getPropertyValue("--sheet-ratio"));
      if (ratio > 0) {
        container.classList.add("choice-art");
        container.style.setProperty("--panel-ratio", String(visiblePages.length * ratio));
      }
      const tray = buildChoicesBar(pageChoices, tab, callbacks, visiblePages.flatMap(visibleIn));
      viewport.appendChild(tray);
      cleanups.push(fitChoicesToArt(tray, container.querySelector(".spread-row")));
    } else if (canFinish && planAdvance(tab).action === "end_of_comic") {
      viewport.appendChild(buildEndBar(tab, callbacks, visiblePages.flatMap(visibleIn)));
    }
  }

  if (!appState.batterySaver && !appState.reducedMotion) {
    cleanups.push(attachParallax(container));
  }

  viewport.appendChild(container);
  if (offset) {
    container.scrollLeft = offset[0];
    container.scrollTop = offset[1];
  }
  restoreScroll?.();
  return () => {
    for (const fn of cleanups) {
      try {
        fn();
      } catch {}
    }
  };
}
