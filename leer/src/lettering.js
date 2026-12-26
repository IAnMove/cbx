/**
 * Rotulación: geometría de los bocadillos y medida del texto.
 * Las formas se calculan en píxeles, con el rabillo fundido en el mismo trazo que el globo.
 */
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const n1 = (v) => Number(v.toFixed(1));

/** Parte de la caja que puede ocupar el texto sin tocar el borde. */
export const TEXT_AREA = {
  speech: [0.84, 0.76], whisper: [0.84, 0.76], thought: [0.76, 0.68], shout: [0.7, 0.58],
  caption: [1, 1], sfx: [0.94, 0.86], art_region: [0.8, 0.92],
};

/** Cuerpo de letra común a toda la lámina: los diálogos no cambian de tamaño entre viñetas. */
export function letterSize(sheetW, sheetH, kind = "speech") {
  const base = clamp(Math.min(sheetW, sheetH * 1.25) * 0.041, 15, 32);
  return base * (kind === "shout" ? 1.18 : kind === "whisper" ? 0.94 : 1);
}

/** Proporción buscada: un globo se lee mejor en dos o tres líneas que en una tira. */
export const COLUMN_RATIO = { speech: 2.7, whisper: 2.7, thought: 2.2, shout: 2.1, caption: 5 };

/** Posición del globo ya ceñido: conserva el lado al que lo arrimó el autor. */
export function anchorBox(rect, W, H, w, h) {
  const side = (pos, size) => (size >= 99 ? 0.5 : clamp(pos / (100 - size), 0, 1));
  const boxW = (W * rect.w) / 100, boxH = (H * rect.h) / 100;
  return {
    x: (W * rect.x) / 100 + (boxW - w) * side(rect.x, rect.w),
    y: (H * rect.y) / 100 + (boxH - h) * side(rect.y, rect.h),
  };
}

function edge(theta, a, b, n) {
  const c = Math.cos(theta), s = Math.sin(theta);
  const r = (Math.abs(c / a) ** n + Math.abs(s / b) ** n) ** (-1 / n);
  return [a + c * r, b + s * r];
}

/** Punta del rabillo: apunta a quien habla sin llegar a taparle la cara. */
function tailEnd(from, tip, h) {
  const dx = tip[0] - from[0], dy = tip[1] - from[1], dist = Math.hypot(dx, dy);
  const len = Math.min(dist * 0.86, Math.max(h * 0.9, 34));
  return { x: from[0] + (dx / dist) * len, y: from[1] + (dy / dist) * len, len, ux: dx / dist, uy: dy / dist };
}

/**
 * Devuelve el trazo del globo y, en los pensamientos, sus burbujas.
 * `tip` son píxeles relativos a la esquina del globo.
 */
export function balloonShape(kind, w, h, tip = null) {
  const a = w / 2, b = h / 2;
  const inside = tip && (Math.abs(tip[0] - a) / a) ** 2.6 + (Math.abs(tip[1] - b) / b) ** 2.6 <= 1.12;
  const aim = tip && !inside ? Math.atan2(tip[1] - b, tip[0] - a) : null;
  const dots = [];

  if (kind === "caption") return { d: `M1 1H${n1(w - 1)}V${n1(h - 1)}H1Z`, dots };

  if (kind === "shout") {
    const spikes = 15, step = TAU / spikes;
    // Irregular pero estable: el mismo globo no cambia de forma al repintar.
    const wobble = (i) => 0.5 + 0.5 * Math.sin(i * 12.9898 + spikes);
    const lead = aim === null ? -1 : Math.round(((aim + TAU) % TAU) / step) % spikes;
    const pts = [];
    for (let i = 0; i < spikes; i++) {
      const [ox, oy] = edge(i * step, a, b, 2.2);
      const k = 0.9 + 0.1 * wobble(i);
      let p = [a + (ox - a) * k, b + (oy - b) * k];
      if (i === lead) {
        const end = tailEnd(edge(aim, a, b, 2.2), tip, h * 0.7);
        p = [end.x, end.y];
      }
      const [ix, iy] = edge((i + 0.5) * step, a, b, 2.6);
      const q = 0.76 + 0.05 * wobble(i + 7);
      pts.push(p, [a + (ix - a) * q, b + (iy - b) * q]);
    }
    return { d: `M${pts.map((p) => p.map(n1).join(" ")).join("L")}Z`, dots };
  }

  if (kind === "thought") {
    const bumps = clamp(Math.round((w + h) / 34), 9, 18);
    // Lóbulos iguales: se reparten por longitud de contorno, no por ángulo.
    const ring = Array.from({ length: 241 }, (_, i) => edge((i / 240) * TAU, a * 0.93, b * 0.88, 2.4));
    const walk = [0];
    for (let i = 1; i < ring.length; i++) walk.push(walk[i - 1] + Math.hypot(ring[i][0] - ring[i - 1][0], ring[i][1] - ring[i - 1][1]));
    let d = "", prev = null;
    for (let i = 0; i <= bumps; i++) {
      const [x, y] = ring[walk.findIndex((v) => v >= (i / bumps) * walk[240] - 1e-6)];
      const p = [x + a * 0.07, y + b * 0.12];
      const r = prev ? Math.hypot(p[0] - prev[0], p[1] - prev[1]) * 0.56 : 0;
      d += prev ? `A${n1(r)} ${n1(r)} 0 0 1 ${n1(p[0])} ${n1(p[1])}` : `M${n1(p[0])} ${n1(p[1])}`;
      prev = p;
    }
    if (aim !== null) {
      const from = edge(aim, a, b, 2.5), end = tailEnd(from, tip, h);
      for (const [k, r] of [[0.22, 0.085], [0.58, 0.058], [0.92, 0.036]]) {
        dots.push({ x: n1(from[0] + (end.x - from[0]) * k), y: n1(from[1] + (end.y - from[1]) * k), r: n1(Math.max(2.5, Math.min(w, h * 1.6) * r)) });
      }
    }
    return { d: d + "Z", dots };
  }

  const N = 96, pts = Array.from({ length: N }, (_, i) => edge((i / N) * TAU, a, b, 2.9));
  if (aim === null) return { d: `M${pts.map((p) => p.map(n1).join(" ")).join("L")}Z`, dots };
  const root = edge(aim, a, b, 2.9), end = tailEnd(root, tip, h);
  const half = clamp(Math.min(w, h) * 0.13, 5, 13);
  const start = pts.reduce((best, p, i) =>
    Math.hypot(p[0] - root[0], p[1] - root[1]) < Math.hypot(pts[best][0] - root[0], pts[best][1] - root[1]) ? i : best, 0);
  const near = (p) => Math.hypot(p[0] - root[0], p[1] - root[1]) < half;
  let lo = start, hi = start;
  while (near(pts[(lo - 1 + N) % N]) && start - lo < N / 3) lo--;
  while (near(pts[(hi + 1) % N]) && hi - start < N / 3) hi++;
  const p1 = pts[(lo - 1 + N) % N], p2 = pts[(hi + 1) % N];
  const bend = end.len * 0.16 * (end.ux >= 0 ? 1 : -1);
  const mid = (p) => `${n1((p[0] + end.x) / 2 - end.uy * bend)} ${n1((p[1] + end.y) / 2 + end.ux * bend)}`;
  let d = `M${p2.map(n1).join(" ")}`;
  for (let i = hi + 2; i <= lo - 1 + N; i++) d += `L${pts[((i % N) + N) % N].map(n1).join(" ")}`;
  return { d: `${d}Q${mid(p1)} ${n1(end.x)} ${n1(end.y)}Q${mid(p2)} ${p2.map(n1).join(" ")}Z`, dots };
}

function luminance(color) {
  const hex = /^#([\da-f]{3}|[\da-f]{6})$/i.exec(color || "")?.[1];
  if (!hex) return null;
  const v = (hex.length === 3 ? [...hex].map((c) => c + c) : hex.match(/../g)).map((c) => parseInt(c, 16) / 255);
  return 0.2126 * v[0] ** 2.2 + 0.7152 * v[1] ** 2.2 + 0.0722 * v[2] ** 2.2;
}

/** Colores de una onomatopeya. Si el autor no elige borde, se usa el que contrasta con la letra. */
export function sfxColors(style = {}) {
  const fill = style.textColor || "#fef08a";
  const outline = style.borderColor || ((luminance(fill) ?? 1) > 0.32 ? "#0f172a" : "#ffffff");
  const depth = style.bgColor || ((luminance(outline) ?? 0) > 0.32 ? "#0f172a" : "rgba(2,6,23,.6)");
  return { fill, outline, depth };
}
