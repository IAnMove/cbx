import { evaluateCondition, resolveLocalizedEntry } from "./store.js";

import { translate as label } from "./strings.js";
export { label };

function button(text, fn, cls = "btn") {
  const el = document.createElement("button");
  el.type = "button";
  el.className = cls;
  el.textContent = text;
  el.addEventListener("click", ev => {
    ev.stopPropagation();
    fn();
  });
  return el;
}

// La etiqueta sigue siendo el texto del botón, también para los lectores de pantalla.
function choiceIcon(unlocked) {
  const ns = "http://www.w3.org/2000/svg";
  const icon = document.createElementNS(ns, "svg");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", unlocked
    ? "M9 5.5 15.5 12 9 18.5"
    : "M7.5 10V7a4.5 4.5 0 0 1 9 0v3M6 10h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2ZM12 14v3");
  icon.appendChild(path);
  return icon;
}

// La caja de Escenario puede ser mucho más ancha que la ilustración.
// Sigue el ancho dibujado también al girar la tableta o entrar en Cine.
export function fitChoicesToArt(tray, art) {
  if (!art || typeof ResizeObserver === "undefined") return () => {};
  let frame;
  const observer = new ResizeObserver(([entry]) => {
    const width = Math.round(entry.contentRect.width);
    if (!width) return;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => tray.style.setProperty("--drawing-width", width + "px"));
  });
  observer.observe(art);
  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
  };
}

export function buildChoicesBar(choices, tab, callbacks, panels) {
  const bar = document.createElement("div");
  bar.className = "choices-bar";
  bar.dataset.options = String(choices.options.length);
  bar.setAttribute("role", "region");
  bar.tabIndex = -1;
  const text = key => resolveLocalizedEntry(tab.localePack, key, tab.fallbackLocalePack).text;
  const prompt = document.createElement("div");
  prompt.className = "choices-prompt";
  // Una sola salida no es una decisión: basta con su botón.
  if (choices.options.length === 1 && !choices.promptKey) prompt.hidden = true;
  prompt.textContent = choices.promptKey ? text(choices.promptKey) : label(tab.locale, "choice");
  bar.setAttribute("aria-label", prompt.textContent);
  bar.appendChild(prompt);
  const list = document.createElement("div");
  list.className = "choices-list";
  let locked = 0;
  const origin = panels.find(rp => rp.panel.choices === choices);
  for (const opt of choices.options) {
    const unlocked = evaluateCondition(opt.condition, tab.narrativeState);
    const btn = button(text(opt.labelKey),
      () => callbacks.onSelectChoice(opt, origin?.beatIndex), "choice-btn");
    btn.appendChild(choiceIcon(unlocked));
    if (!unlocked) {
      locked++;
      btn.disabled = true;
      btn.classList.add("locked");
      btn.setAttribute("aria-label", label(tab.locale, "locked") + " · " + text(opt.labelKey));
    }
    list.appendChild(btn);
  }
  bar.appendChild(list);
  if (locked) {
    const hasPuzzle = panels.some(({ panel }) => panel.layers?.some(layer =>
      ["widget", "interactive_popup"].includes(layer.type) && evaluateCondition(layer.condition, tab.narrativeState)
    ));
    if (hasPuzzle) {
      bar.appendChild(button(label(tab.locale, "solve"), () => {
        const area = bar.closest(".stage-container,.viewport");
        const panel = Array.from(area.querySelectorAll("[data-panel-id]")).find(el =>
          el.dataset.panelId === origin?.panel.id && !el.closest('[aria-hidden="true"]'));
        const target = panel?.querySelector(".popup-slider button:not(.hidden),.widget-expand-btn,.popup-a11y-btn")
          || area.querySelector(".widget-expand-btn,.popup-a11y-btn:not(.hidden)");
        if (target) {
          target.scrollIntoView({ block: "nearest" });
          target.focus();
          if (target.classList.contains("widget-expand-btn")) target.click();
        }
      }, "btn choice-hint"));
    } else if (locked === choices.options.length && (origin?.beatIndex ?? tab.beatIndex) > 0) {
      bar.appendChild(button("← " + label(tab.locale, "previous"), callbacks.onStepBack, "btn choice-hint"));
    }
  }
  return bar;
}

export function buildEndBar(tab, callbacks, panels) {
  const bar = document.createElement("div");
  bar.className = "end-comic-bar";
  // Prefer an unanswered line. If the last panel still needs an action
  // (e.g. power the greenhouse), offer it before declaring the story over.
  const last = panels.reduce((acc, rp) => !acc || rp.beatIndex >= acc.beatIndex ? rp : acc, null);
  const available = hs => hs.labelKey && hs.visual !== "none" && evaluateCondition(hs.condition, tab.narrativeState);
  const pending = panels.flatMap(({ panel }) => (panel.hotspots || []).filter(hs =>
    available(hs) && !tab.revealedHotspotIds.has(hs.id) &&
    panel.balloons?.some(b => b.trigger === "hotspot" && b.hotspotId === hs.id &&
      evaluateCondition(b.condition, tab.narrativeState))
  ))[0] || last?.panel.hotspots?.find(hs => available(hs) && hs.condition &&
    (hs.goto ? tab.timeline.idToBeatRange[hs.goto]?.[0] > 0 : !tab.revealedHotspotIds.has(hs.id)));
  if (pending) {
    const text = resolveLocalizedEntry(tab.localePack, pending.labelKey, tab.fallbackLocalePack).text;
    bar.appendChild(button(text, () => callbacks.onHotspotActivate(pending), "btn primary"));
  } else {
    const title = document.createElement("strong");
    title.textContent = label(tab.locale, "end");
    bar.appendChild(title);
  }
  bar.appendChild(button(label(tab.locale, "home"), callbacks.onGoHome, pending ? "btn" : "btn primary"));
  bar.appendChild(button(label(tab.locale, "replay"), callbacks.onRestartComic));
  return bar;
}
