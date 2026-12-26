/**
 * Motor CBX para el navegador: abre .cbx, .cbxl y .cbz sin servidor.
 * Reproduce la misma línea de lectura que cbx-core (ver qa de paridad en tests/package.test.js).
 */

const MIME = {
  svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp",
  gif: "image/gif", avif: "image/avif", mp3: "audio/mpeg", ogg: "audio/ogg", opus: "audio/ogg",
  wav: "audio/wav", m4a: "audio/mp4", aac: "audio/aac", flac: "audio/flac", webm: "video/webm",
  mp4: "video/mp4", woff2: "font/woff2", woff: "font/woff", ttf: "font/ttf", otf: "font/otf",
  html: "text/html", js: "text/javascript", css: "text/css", json: "application/json",
};
export const mimeOf = (name) => MIME[name.split(".").pop().toLowerCase()] || "application/octet-stream";

const MAX_ENTRY = 512 * 1024 * 1024;
const MAX_ENTRIES = 20000;
const WIDGET_CSP =
  "default-src 'none'; script-src 'unsafe-inline' data:; style-src 'unsafe-inline' data:; img-src data: blob:; media-src data: blob:; font-src data:; connect-src 'none'";

// ---------- ZIP ----------
/** DEFLATE mínimo para navegadores sin DecompressionStream (Safari anterior a 16.4). */
export function inflateRaw(src, size) {
  const out = new Uint8Array(size);
  let pos = 0, bit = 0, hold = 0, o = 0;
  const bits = (n) => {
    while (bit < n) {
      if (pos >= src.length) throw new Error("ZIP dañado");
      hold |= src[pos++] << bit;
      bit += 8;
    }
    const v = hold & ((1 << n) - 1);
    hold >>>= n;
    bit -= n;
    return v;
  };
  const table = (lens) => {
    const count = new Uint16Array(16), offs = new Uint16Array(16), symbols = new Uint16Array(lens.length);
    for (const l of lens) count[l]++;
    count[0] = 0;
    for (let i = 1; i < 16; i++) offs[i] = offs[i - 1] + count[i - 1];
    lens.forEach((l, s) => { if (l) symbols[offs[l]++] = s; });
    return { count, symbols };
  };
  const decode = ({ count, symbols }) => {
    let code = 0, first = 0, index = 0;
    for (let len = 1; len < 16; len++) {
      code |= bits(1);
      const c = count[len];
      if (code - c < first) return symbols[index + (code - first)];
      index += c;
      first = (first + c) << 1;
      code <<= 1;
    }
    throw new Error("ZIP dañado");
  };
  const LB = [3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258];
  const LE = [0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0];
  const DB = [1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577];
  const DE = [0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13];
  let last;
  do {
    last = bits(1);
    const type = bits(2);
    if (type === 0) {
      hold = bit = 0;
      const len = src[pos] | (src[pos + 1] << 8);
      pos += 4;
      if (pos + len > src.length || o + len > size) throw new Error("ZIP dañado");
      out.set(src.subarray(pos, pos + len), o);
      pos += len;
      o += len;
      continue;
    }
    if (type === 3) throw new Error("ZIP dañado");
    let lit, dist;
    if (type === 1) {
      lit = table(Array.from({ length: 288 }, (_, i) => (i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8)));
      dist = table(new Array(30).fill(5));
    } else {
      const nl = bits(5) + 257, nd = bits(5) + 1, nc = bits(4) + 4, cl = new Array(19).fill(0);
      for (let i = 0; i < nc; i++) cl[[16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15][i]] = bits(3);
      const ct = table(cl), lens = [];
      while (lens.length < nl + nd) {
        const s = decode(ct);
        if (s < 16) lens.push(s);
        else {
          const v = s === 16 ? lens[lens.length - 1] : 0;
          let n = s === 16 ? 3 + bits(2) : s === 17 ? 3 + bits(3) : 11 + bits(7);
          while (n--) lens.push(v);
        }
      }
      lit = table(lens.slice(0, nl));
      dist = table(lens.slice(nl, nl + nd));
    }
    for (;;) {
      const s = decode(lit);
      if (s === 256) break;
      if (s < 256) {
        if (o >= size) throw new Error("ZIP dañado");
        out[o++] = s;
        continue;
      }
      let len = LB[s - 257] + bits(LE[s - 257]);
      const ds = decode(dist), d = DB[ds] + bits(DE[ds]);
      if (d > o || o + len > size) throw new Error("ZIP dañado");
      while (len--) { out[o] = out[o - d]; o++; }
    }
  } while (!last);
  if (o !== size) throw new Error("ZIP dañado");
  return out;
}

const bytesOf = async (blob) => new Uint8Array(await blob.arrayBuffer());

export class ZipReader {
  static async open(blob) {
    const tailStart = Math.max(0, blob.size - 65557);
    const tail = await bytesOf(blob.slice(tailStart));
    let e = tail.length - 22;
    while (e >= 0 && !(tail[e] === 0x50 && tail[e + 1] === 0x4b && tail[e + 2] === 5 && tail[e + 3] === 6)) e--;
    if (e < 0) throw new Error("El archivo no es un .cbx ni un .cbz válido.");
    const dv = new DataView(tail.buffer);
    const total = dv.getUint16(e + 10, true), dirSize = dv.getUint32(e + 12, true), dirPos = dv.getUint32(e + 16, true);
    if (dirPos === 0xffffffff || total === 0xffff) throw new Error("Los ZIP de más de 4 GB no se pueden abrir en el navegador.");
    if (total > MAX_ENTRIES || dirPos + dirSize > blob.size) throw new Error("El archivo está incompleto o dañado.");
    const dir = await bytesOf(blob.slice(dirPos, dirPos + dirSize));
    const d = new DataView(dir.buffer), zip = new ZipReader(), txt = new TextDecoder();
    zip.blob = blob;
    zip.entries = new Map();
    for (let p = 0, i = 0; i < total; i++) {
      if (p + 46 > dir.length || d.getUint32(p, true) !== 0x02014b50) throw new Error("El archivo está incompleto o dañado.");
      const nl = d.getUint16(p + 28, true), xl = d.getUint16(p + 30, true), cl = d.getUint16(p + 32, true);
      const name = txt.decode(dir.subarray(p + 46, p + 46 + nl));
      if (!name.endsWith("/") && !name.includes("\\") && !name.split("/").includes("..")) {
        zip.entries.set(name, {
          name, flags: d.getUint16(p + 8, true), method: d.getUint16(p + 10, true),
          csize: d.getUint32(p + 20, true), size: d.getUint32(p + 24, true), at: d.getUint32(p + 42, true),
        });
      }
      p += 46 + nl + xl + cl;
    }
    return zip;
  }

  has(name) {
    return this.entries.has(name);
  }

  /** Lo guardado sin comprimir se devuelve como vista del archivo: no ocupa memoria. */
  async blobOf(name) {
    const e = this.entries.get(name);
    if (!e) throw new Error(`Falta «${name}» en el archivo.`);
    if (e.flags & 1) throw new Error("Los archivos con contraseña no son compatibles.");
    if (e.size > MAX_ENTRY) throw new Error(`«${name}» es demasiado grande.`);
    const head = new DataView(await this.blob.slice(e.at, e.at + 30).arrayBuffer());
    if (head.byteLength < 30 || head.getUint32(0, true) !== 0x04034b50) throw new Error("El archivo está incompleto o dañado.");
    const start = e.at + 30 + head.getUint16(26, true) + head.getUint16(28, true);
    const raw = this.blob.slice(start, start + e.csize, mimeOf(name));
    if (e.method === 0) return raw;
    if (e.method !== 8) throw new Error("Compresión ZIP no compatible.");
    return new Blob([await inflate(raw, e.size)], { type: mimeOf(name) });
  }

  async text(name) {
    return (await this.blobOf(name)).text();
  }

  async json(name) {
    try {
      return JSON.parse((await this.text(name)).replace(/^\uFEFF/, ""));
    } catch (err) {
      if (err instanceof SyntaxError) throw new Error(`«${name}» no contiene JSON válido.`);
      throw err;
    }
  }
}

async function inflate(blob, size) {
  let stream = null;
  try {
    stream = new DecompressionStream("deflate-raw");
  } catch {
    return inflateRaw(await bytesOf(blob), size);
  }
  // Corta en cuanto se supera el tamaño declarado: evita bombas ZIP.
  const reader = blob.stream().pipeThrough(stream).getReader();
  const out = new Uint8Array(size);
  let o = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (o + value.length > size) {
      reader.cancel().catch(() => {});
      throw new Error("ZIP dañado");
    }
    out.set(value, o);
    o += value.length;
  }
  if (o !== size) throw new Error("ZIP dañado");
  return out;
}

// ---------- plantillas y línea de lectura (igual que templates.rs y timeline.rs) ----------
const BORDER = { width: 2.5, color: "#0f172a", style: "solid" };
const FULL = { x: 0, y: 0, w: 100, h: 100 };
const NO_BORDER = { width: 0, color: "#0f172a", style: "none" };

function fromRect(rect, border) {
  const { x, y, w, h } = rect;
  return {
    shape: (rect.radius || 0) > 0 ? "rounded" : "rect",
    rect,
    points: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]],
    border: { ...BORDER, ...border },
  };
}

function fromPolygon(points, border) {
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  const x0 = Math.min(100, ...xs), y0 = Math.min(100, ...ys);
  const x1 = Math.max(0, ...xs), y1 = Math.max(0, ...ys);
  return {
    shape: "polygon",
    rect: { x: x0, y: y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) },
    points,
    border: { ...BORDER, ...border },
  };
}

function fromFrame(f) {
  if (!f) return fromRect(FULL, NO_BORDER);
  if (f.shape === "polygon" && f.points?.length >= 3) return fromPolygon(f.points, f.border);
  const rect = { ...(f.rect || FULL) };
  if (f.shape === "rounded" && rect.radius == null) rect.radius = 2;
  return fromRect(rect, f.border);
}

export function templateSlots(template, margin, gutter, direction) {
  const m = Math.min(20, Math.max(0, margin)), g = Math.min(15, Math.max(0, gutter));
  const u = 100 - 2 * m, w = (u - g) / 2, h2 = (u - g) / 2, h3 = (u - 2 * g) / 3;
  const s = (x, y, ww, hh) => fromRect({ x, y, w: ww, h: hh }, BORDER);
  const pair = (a, b) => (direction === "rtl" ? [b, a] : [a, b]);
  const row = (y, h) => pair(s(m, y, w, h), s(m + w + g, y, w, h));
  switch (template) {
    case "splash": return [s(m, m, u, u)];
    case "split-h": return [s(m, m, u, h2), s(m, m + h2 + g, u, h2)];
    case "split-v": return pair(s(m, m, w, u), s(m + w + g, m, w, u));
    case "cinematic-3": return [0, 1, 2].map((i) => s(m, m + i * (h3 + g), u, h3));
    case "grid-2x2": return [...row(m, h2), ...row(m + h2 + g, h2)];
    case "grid-2x3": return [0, 1, 2].flatMap((i) => row(m + i * (h3 + g), h3));
    case "hero-top-3": {
      const t = (u - g) * 0.55;
      return [s(m, m, u, t), ...row(m + t + g, (u - g) * 0.45)];
    }
    case "hero-bottom-3": {
      const t = (u - g) * 0.45;
      return [...row(m, t), s(m, m + t + g, u, (u - g) * 0.55)];
    }
    case "manga-4-diagonal": {
      const r = 100 - m, b = 100 - m, k = g / 2;
      const y1l = m + u * 0.3, y1r = m + u * 0.22, y2l = m + u * 0.63, y2r = m + u * 0.71;
      const xt = m + u * 0.53, xb = m + u * 0.44, ym = (y2l + y2r) * 0.5 + k;
      const p = (pts) => fromPolygon(pts, BORDER);
      return [
        p([[m, m], [r, m], [r, y1r - k], [m, y1l - k]]),
        p([[m, y1l + k], [r, y1r + k], [r, y2r - k], [m, y2l - k]]),
        ...pair(
          p([[m, y2l + k], [xt - k, ym], [xb - k, b], [m, b]]),
          p([[xt + k, ym], [r, y2r + k], [r, b], [xb + k, b]])
        ),
      ];
    }
    default: return [];
  }
}

function atmosphere(parent, child) {
  const out = { particles: "none", ...(parent || {}) };
  if (child?.ambilight != null) out.ambilight = child.ambilight;
  if (child?.particles && child.particles !== "none") out.particles = child.particles;
  if (child?.haptics != null) out.haptics = child.haptics;
  return out;
}

function panelLayers(p) {
  if (p.layers?.length || !p.image) return { ...p, layers: p.layers || [] };
  return { ...p, layers: [{ type: "image", id: `${p.id}_base`, src: p.image, altSrc: p.altSrc, fit: "cover" }] };
}

export function buildTimeline(manifest) {
  const beats = [], pages = [], ids = {};
  const groups = (panels) => {
    const out = [];
    panels.forEach((p, i) => {
      const prev = out[out.length - 1];
      if (p.beatId && prev && prev[0].p.beatId === p.beatId) prev.push({ p, i });
      else out.push([{ p, i }]);
    });
    return out;
  };
  const build = (box, defaultBg, frameOf, pageFor) => {
    if (!box.panels?.length) throw new Error(`«${box.id}» no tiene viñetas.`);
    const first = beats.length, all = [], bg = box.background ?? defaultBg;
    for (const group of groups(box.panels)) {
      const lead = group[0].p, index = beats.length, pageIndex = pages.length;
      const id = lead.beatId || lead.id;
      const panels = group.map(({ p, i }) => {
        ids[p.id] = [index, index];
        return {
          panel: panelLayers(p), frame: frameOf(p, i), effectiveAtmosphere: atmosphere(box.atmosphere, p.atmosphere),
          background: p.background ?? bg, pageIndex, beatIndex: index, sourceContainerId: box.id,
        };
      });
      ids[id] = [index, index];
      const beat = {
        index, id, layout: lead.beatLayout || "row", reveal: lead.reveal || "peek", background: lead.background ?? bg,
        atmosphere: atmosphere(box.atmosphere, lead.atmosphere), pageIndex, panels,
      };
      beats.push(beat);
      all.push(...panels);
      pageFor?.(beat);
    }
    ids[box.id] = [first, beats.length - 1];
    return all;
  };
  for (const scene of manifest.scenes || []) {
    build(scene, "#090d16", (p) => fromFrame(p.frame), (beat) => {
      const n = beat.panels.length, k = 100 / n;
      pages.push({
        index: pages.length, id: `synth_${beat.id}`, titleKey: scene.titleKey, template: "splash", background: beat.background,
        atmosphere: beat.atmosphere, synthetic: true,
        panels: beat.panels.map((rp, i) => ({
          ...rp,
          frame: fromRect(n === 1 ? FULL : beat.layout === "column" ? { x: 0, y: i * k, w: 100, h: k } : { x: i * k, y: 0, w: k, h: 100 }, BORDER),
        })),
      });
    });
  }
  for (const page of manifest.pages || []) {
    const template = page.template || "custom";
    const slots = templateSlots(template, page.margin ?? 3, page.gutter ?? 2, manifest.reading?.direction || "ltr");
    const panels = build(page, "#ffffff", (p, i) => (p.frame ? fromFrame(p.frame) : slots[p.slot ?? i] || fromFrame(null)));
    pages.push({
      index: pages.length, id: page.id, titleKey: page.titleKey, template, background: page.background ?? "#ffffff",
      atmosphere: atmosphere(null, page.atmosphere), synthetic: false, panels,
    });
  }
  if (!beats.length) throw new Error("El cómic no tiene viñetas.");
  const audioTracks = (manifest.audioTracks || []).map((t) => {
    const a = ids[t.range?.from]?.[0] ?? 0, b = ids[t.range?.to]?.[1] ?? beats.length - 1;
    return {
      id: t.id, src: t.src, kind: t.kind || "ambient", loop: t.loop ?? true, volume: t.volume ?? 0.7,
      fadeInMs: t.fadeInMs ?? 1500, fadeOutMs: t.fadeOutMs ?? 1500, startBeat: Math.min(a, b), endBeat: Math.max(a, b),
      condition: t.condition,
    };
  });
  return { beats, pages, audioTracks, idToBeatRange: ids };
}

// ---------- paquetes ----------
const plainTitle = (name) => name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim() || "Cómic";

function cbzManifest(zip, fileName, size) {
  const images = [...zip.entries.keys()]
    .filter((n) => /\.(jpe?g|png|webp|gif|avif)$/i.test(n) && !/(^|\/)(__MACOSX|\.)/.test(n))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }));
  if (!images.length) throw new Error("Este archivo no contiene un cómic que el lector reconozca.");
  let h = 2166136261;
  for (const c of images.map((n) => n + zip.entries.get(n).size).join("|")) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  return {
    cbxVersion: "1.0", id: `cbz.web.${(h >>> 0).toString(16)}.${size}`,
    metadata: { title: plainTitle(fileName), creators: [], genres: [], tags: ["legacy-cbz"], coverAsset: images[0] },
    reading: { direction: "ltr", defaultView: "paged", defaultLocale: "und", locales: ["und"], pageAspectRatio: "2:3" },
    initialState: {},
    pages: images.map((src, i) => ({
      id: `page_${i + 1}`, template: "splash", margin: 0, gutter: 0, background: "#05070e",
      panels: [{ id: `panel_${i + 1}`, aspectRatio: "2:3", reveal: "cut", layers: [{ type: "image", id: `img_${i + 1}`, src, fit: "contain" }] }],
    })),
  };
}

function checkLocale(pack, comicId) {
  if (pack?.cbxLocaleVersion !== "1.0" || !/^[A-Za-z0-9-]{2,35}$/.test(pack.locale || "") || typeof pack.strings !== "object") {
    throw new Error("La traducción no tiene el formato CBXL 1.0.");
  }
  if (comicId && pack.comicId && pack.comicId !== comicId) throw new Error("Esta traducción pertenece a otro cómic.");
  return pack;
}

/** Cómic abierto: manifiesto, línea de lectura, idiomas y recursos como URL locales. */
export class ComicPackage {
  static async open(blob, fileName = "comic.cbx") {
    const zip = await ZipReader.open(blob);
    const pkg = new ComicPackage();
    pkg.fileName = fileName;
    pkg.urls = new Map();
    pkg.blobs = new Map();
    pkg.html = new Map();
    pkg.isCbz = !zip.has("comic.json");
    if (pkg.isCbz && zip.has("comic.yaml")) throw new Error("Falta comic.json. Empaqueta el cómic con «cbx pack».");
    if (pkg.isCbz && zip.has("locale.json")) throw new Error("Esto es una traducción. Abre primero el cómic y añádela desde «Más».");
    pkg.manifest = pkg.isCbz ? cbzManifest(zip, fileName, blob.size) : await zip.json("comic.json");
    const m = pkg.manifest;
    if (m.cbxVersion !== "1.0" || !m.id || !m.metadata?.title) throw new Error("El cómic no es compatible con CBX 1.0.");
    m.reading = { direction: "ltr", defaultView: "stage", defaultLocale: "es", pageAspectRatio: "2:3", ...m.reading };
    pkg.timeline = buildTimeline(m);
    pkg.packs = new Map();
    pkg.locales = [];
    if (pkg.isCbz) {
      pkg.packs.set("und", { locale: "und", label: "Original (CBZ)", strings: {} });
      pkg.locales.push({ locale: "und", label: "Original (CBZ)", external: false });
    } else {
      for (const name of [...zip.entries.keys()].filter((n) => /^locales\/[^/]+\.json$/.test(n)).sort()) {
        const pack = checkLocale(await zip.json(name), m.id);
        pkg.packs.set(pack.locale, pack);
        pkg.locales.push({ locale: pack.locale, label: pack.label || pack.locale, external: false });
      }
    }
    await pkg.loadAssets(zip, "");
    return pkg;
  }

  async loadAssets(zip, prefix) {
    const names = [...zip.entries.keys()].filter((n) => this.isCbz || /^(assets|fonts|thumbs)\//.test(n));
    // De seis en seis: rápido sin saturar la memoria del móvil.
    for (let i = 0; i < names.length; i += 6) {
      await Promise.all(names.slice(i, i + 6).map(async (n) => {
        const b = await zip.blobOf(n);
        this.blobs.set(prefix + n, b);
        if (/^assets\/widgets\/.*\.html?$/i.test(n)) this.html.set(prefix + n, await b.text());
      }));
    }
    for (const [name, text] of this.html) if (!this.srcdoc?.has(name)) {
      (this.srcdoc ||= new Map()).set(name, await this.sealWidget(name, text));
    }
  }

  /** Cierra la red del minijuego e incrusta sus archivos vecinos. */
  async sealWidget(name, text) {
    const base = name.split("/").slice(0, -1);
    const refs = [...new Set([...text.matchAll(/\b(?:src|href)\s*=\s*["']([^"'#?:]+)["']/gi)].map((m) => m[1]))];
    for (const ref of refs) {
      const parts = [...base];
      for (const s of ref.split("/")) s === ".." ? parts.pop() : s !== "." && s && parts.push(s);
      const blob = this.blobs.get(parts.join("/"));
      if (!blob) continue;
      const bytes = await bytesOf(blob);
      let bin = "";
      for (let i = 0; i < bytes.length; i += 32768) bin += String.fromCharCode(...bytes.subarray(i, i + 32768));
      text = text.replaceAll(`"${ref}"`, `"data:${mimeOf(ref)};base64,${btoa(bin)}"`).replaceAll(`'${ref}'`, `'data:${mimeOf(ref)};base64,${btoa(bin)}'`);
    }
    // El documento empieza por la política: nada del minijuego se analiza antes.
    return `<!DOCTYPE html><meta http-equiv="Content-Security-Policy" content="${WIDGET_CSP}">${text.replace(/^\s*<!doctype[^>]*>/i, "")}`;
  }

  url(path) {
    if (!this.urls.has(path)) {
      const b = this.blobs.get(path);
      this.urls.set(path, b ? URL.createObjectURL(b) : "");
    }
    return this.urls.get(path);
  }

  widgetHtml(entry) {
    return this.srcdoc?.get(entry) ?? null;
  }

  async addLocale(blob, source) {
    let pack, zip = null;
    if (/\.json$/i.test(source)) pack = JSON.parse(await blob.text());
    else {
      zip = await ZipReader.open(blob);
      const name = zip.has("locale.json") ? "locale.json" : [...zip.entries.keys()].find((n) => /^locales\/[^/]+\.json$/.test(n));
      if (!name) throw new Error("El archivo no contiene una traducción CBXL.");
      pack = await zip.json(name);
    }
    checkLocale(pack, this.manifest.id);
    if (zip) {
      const prefix = `__cbxl__/${pack.locale}/`;
      await this.loadAssets(zip, prefix);
      const local = (p) => (this.blobs.has(prefix + p) ? prefix + p : p);
      for (const v of Object.values(pack.strings)) if (v?.altAsset) v.altAsset = local(v.altAsset);
      for (const k of Object.keys(pack.fontOverrides || {})) pack.fontOverrides[k] = local(pack.fontOverrides[k]);
    }
    this.packs.set(pack.locale, pack);
    this.locales = this.locales.filter((l) => l.locale !== pack.locale);
    this.locales.push({ locale: pack.locale, label: pack.label || pack.locale, external: true, sourcePath: source });
    return structuredClone(this.locales);
  }

  close() {
    for (const u of this.urls.values()) if (u) URL.revokeObjectURL(u);
    this.urls.clear();
    this.blobs.clear();
  }
}
