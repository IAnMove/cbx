import { t } from "./strings.js";

// La presentación pertenece al lector, nunca a la partida ni al paquete CBX.
const themes = ["graphite", "paper", "black"];
const themeKey = "cbx.theme";
const lightKey = "cbx.ambient";
const read = key => { try { return localStorage.getItem(key); } catch { return null; } };
const save = (key, value) => { try { localStorage.setItem(key, value); } catch { /* solo esta sesión */ } };

function apply(theme, light) {
  const root = document.documentElement;
  root.dataset.theme = themes.includes(theme) ? theme : themes[0];
  root.classList.toggle("no-ambient", light === "off");
  document.querySelectorAll("[data-palette]").forEach(button => {
    button.setAttribute("aria-pressed", String(root.dataset.theme === button.dataset.palette));
  });
  const control = document.getElementById("chk-ambient");
  if (control) control.checked = light !== "off";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content",
    getComputedStyle(root).getPropertyValue("--bg-oled").trim());
}

export function initAppearance() {
  const load = () => apply(read(themeKey), read(lightKey));
  load();
  window.addEventListener("storage", event => {
    if ([themeKey, lightKey, null].includes(event.key)) load();
  });
}

export function palettes() {
  return `<div class="palette" role="group" aria-label="${t("theme")}">${themes.map(name =>
    `<button type="button" data-palette="${name}" aria-label="${t(name)}" title="${t(name)}"
      aria-pressed="${document.documentElement.dataset.theme === name}"><i></i><span>${t(name)}</span></button>`
  ).join("")}</div>`;
}

export function bindAppearance(container) {
  const root = document.documentElement;
  container.querySelectorAll("[data-palette]").forEach(button => {
    button.addEventListener("click", () => {
      save(themeKey, button.dataset.palette);
      apply(button.dataset.palette, root.classList.contains("no-ambient") ? "off" : "on");
    });
  });
  const control = container.querySelector("#chk-ambient");
  if (!control) return;
  control.checked = !root.classList.contains("no-ambient");
  control.addEventListener("change", () => {
    const light = control.checked ? "on" : "off";
    save(lightKey, light);
    apply(root.dataset.theme, light);
  });
}

// Un solo juego de pictogramas de línea, independiente de las fuentes del dispositivo.
const strokes = {
  library: "M4 4v16M8 4v16M12 6v14M15 5l5 14",
  book: "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14",
  back: "M15 5l-7 7 7 7",
  next: "M9 5l7 7-7 7",
  down: "M5 9l7 7 7-7",
  folder: "M2 19V6a2 2 0 0 1 2-2h6l3 3h7v3M2 19l3-9h17l-3 9z",
  play: "M7 4v16l13-8z",
  pause: "M6 4h3v16H6zM15 4h3v16h-3z",
  sound: "M3 9h4l5-4v14l-5-4H3zM16 8q3 4 0 8M19 5q6 7 0 14",
  mute: "M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6",
  search: "M17 10a7 7 0 1 0-14 0 7 7 0 1 0 14 0M15 15l6 6",
  dialogue: "M6 4h12a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3h-7l-6 4v-4a3 3 0 0 1-2-3V7a3 3 0 0 1 3-3M8 9h8m-8 4h5",
  more: "M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0M18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0",
  bookmark: "M6 4q0-1 1-1h10q1 0 1 1v17l-6-4-6 4z",
  globe: "M21 12a9 9 0 1 0-18 0 9 9 0 1 0 18 0M3 12h18M12 3q-8 9 0 18 8-9 0-18",
  layers: "M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5",
  tools: "M8 6l-6 6 6 6M16 6l6 6-6 6M14 4l-4 16",
  export: "M12 16V3m-5 5 5-5 5 5M3 15v6h18v-6",
  restore: "M8 4L3 9l5 5M3 9h12a5 5 0 0 1 0 10h-3",
};
export function icon(name) {
  return `<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
    stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${strokes[name]}"/></svg>`;
}
