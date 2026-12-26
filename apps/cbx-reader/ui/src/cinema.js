/** Cámara de viñeta y modo cine (avance automático al ritmo de lectura). */
import { evaluateCondition, resolveLocalizedEntry } from "./store.js";

export const TRANSITIONS = ["fade", "slide", "zoom", "flash", "shake", "iris"];
const WHOLE = { x: 50, y: 50, zoom: 1 };

/** Encuadre como transform CSS. Nunca enseña el borde de la ilustración. */
export function shotTransform(shot = WHOLE) {
  const { x, y, zoom } = { ...WHOLE, ...shot };
  const z = Math.max(1, zoom);
  const move = (p) => Math.min(0, Math.max(100 - 100 * z, 50 - p * z));
  return `translate(${move(x).toFixed(2)}%, ${move(y).toFixed(2)}%) scale(${z})`;
}

/** Con zonas táctiles o juegos el dibujo no se mueve: el dedo tiene que acertar. */
export function cameraFor(panel) {
  if (!panel.camera || panel.hotspots?.length) return null;
  if (panel.layers?.some((l) => l.type === "widget" || l.type === "interactive_popup")) return null;
  const { from = WHOLE, to = WHOLE, durationMs = 6000 } = panel.camera;
  return { from: shotTransform(from), to: shotTransform(to), durationMs };
}

/** En Scroll la cámara espera a que la viñeta esté a la vista. */
export function runCameraOnView(rig, camera) {
  if (typeof IntersectionObserver === "undefined") return () => {};
  rig.style.transform = camera.from;
  let animation = null;
  const observer = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    observer.disconnect();
    rig.style.transform = camera.to;
    animation = rig.animate([{ transform: camera.from }, { transform: camera.to }],
      { duration: camera.durationMs, easing: "cubic-bezier(.3,.05,.3,1)", fill: "both" });
  }, { threshold: 0.4 });
  observer.observe(rig);
  return () => {
    observer.disconnect();
    animation?.cancel();
  };
}

const started = new Map();
/** Mueve la cámara. Al repintar la viñeta por un diálogo nuevo, continúa donde iba. */
export function runCamera(rig, camera, key, restart, now = performance.now()) {
  if (restart || !started.has(key)) started.set(key, now);
  rig.style.transform = camera.to;
  const animation = rig.animate?.([{ transform: camera.from }, { transform: camera.to }],
    { duration: camera.durationMs, easing: "cubic-bezier(.3,.05,.3,1)", fill: "both" });
  if (animation) animation.currentTime = Math.min(camera.durationMs, now - started.get(key));
  return () => animation?.cancel();
}

/** Milisegundos para leer lo que acaba de aparecer. `step` null cuenta la página entera. */
export function readingTime(panels, state, step, pack, fallback) {
  let letters = 0, camera = 0;
  for (const panel of panels) {
    if (step === null || step === 0) camera = Math.max(camera, cameraFor(panel)?.durationMs || 0);
    for (const b of panel.balloons || []) {
      if (!evaluateCondition(b.condition, state) || b.trigger === "hotspot") continue;
      const at = b.trigger === "step" ? b.stepIndex || 1 : 0;
      if (step !== null && at !== step) continue;
      const text = resolveLocalizedEntry(pack, b.textKey, fallback).text || "";
      // Un único ideograma puede representar una palabra completa.
      letters += text.length + (text.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu)?.length || 0);
    }
  }
  return Math.max(2400, 1100 + letters * 58, camera * 0.85);
}

/** El modo cine espera si la escena pide tocar algo. */
export function needsReader(panels, state, revealed = new Set()) {
  return panels.some((panel) =>
    (panel.layers || []).some((l) => ["widget", "interactive_popup"].includes(l.type) && evaluateCondition(l.condition, state)) ||
    (panel.hotspots || []).some((h) => h.visual !== "none" && !revealed.has(h.id) && evaluateCondition(h.condition, state)));
}
