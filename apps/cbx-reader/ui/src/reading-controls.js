import { evaluateCondition, resolveLocalizedEntry } from "./store.js";

// Texto de los controles que viven dentro de la ilustración.
const labels = {
  slide: ["Abrir tapa", "Slide open", "Faire glisser"],
  open: ["Abrir solapa", "Open flap", "Soulever le rabat"],
  close: ["Cerrar solapa", "Close flap", "Fermer le rabat"],
  lock: ["Fijar la luz", "Pin light", "Fixer la lumière"],
  unlock: ["Soltar la luz", "Release light", "Libérer la lumière"],
  expand: ["Ampliar", "Enlarge", "Agrandir"],
  widget: ["Panel interactivo", "Interactive panel", "Panneau interactif"],
  choice: ["Elige una ruta", "Choose a path", "Choisis un chemin"],
  locked: ["Bloqueada", "Locked", "Verrouillé"],
  previous: ["Volver a buscar pistas", "Go back for clues", "Rechercher des indices"],
  solve: ["Resolver en esta escena", "Solve in this scene", "Résoudre dans cette scène"],
  end: ["Fin de la historia", "The end", "Fin de l’histoire"],
  home: ["Biblioteca", "Library", "Bibliothèque"],
  replay: ["Volver a empezar", "Read again", "Relire"],
  dialogue: ["Diálogo", "Dialogue", "Dialogue"],
  zoom: ["Leer en grande", "Enlarge text", "Agrandir le texte"],
  scrub: ["Arrastra para explorar", "Drag to explore", "Fais glisser pour explorer"],
  noVideo: ["Vídeo no disponible en este lector", "Video unavailable", "Vidéo indisponible"],
};
export function label(locale, key) {
  const idx = ["es", "en", "fr"].indexOf(locale?.split("-")[0]);
  return labels[key][Math.max(0, idx)];
}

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

export function buildChoicesBar(choices, tab, callbacks, panels) {
  const bar = document.createElement("div");
  bar.className = "choices-bar";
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
    const btn = button((unlocked ? "▸ " : "🔒 ") + text(opt.labelKey),
      () => callbacks.onSelectChoice(opt, origin?.beatIndex), "choice-btn");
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
