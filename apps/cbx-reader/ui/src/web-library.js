/**
 * Biblioteca del lector web: guarda los cómics en el dispositivo y los abre sin servidor.
 * Al importarse registra `window.cbxWeb`, que backend.js usa en lugar de Tauri.
 */
import { diagnostic } from "./diagnostics.js";
import { ComicPackage } from "./cbx-package.js";

const open = new Map(); // tabId -> ComicPackage
const memory = new Map(); // respaldo si el navegador no permite IndexedDB (modo privado)
let serial = 0;

const db = new Promise((resolve) => {
  try {
    const rq = indexedDB.open("cbx-library", 1);
    rq.onupgradeneeded = () => rq.result.createObjectStore("books", { keyPath: "path" });
    rq.onsuccess = () => resolve(rq.result);
    rq.onerror = rq.onblocked = () => resolve(null);
  } catch {
    resolve(null);
  }
});

async function books(mode, action) {
  const d = await db;
  if (!d) return undefined;
  return new Promise((resolve, reject) => {
    const tx = d.transaction("books", mode);
    const rq = action(tx.objectStore("books"));
    tx.oncomplete = () => resolve(rq?.result);
    tx.onerror = tx.onabort = () => reject(tx.error || new Error(diagnostic("saveFailed")));
  });
}

async function put(record) {
  try {
    if (await db) {
      await books("readwrite", (s) => s.put(record));
      navigator.storage?.persist?.().catch(() => {});
      return;
    }
  } catch {
    // Sin espacio: se puede leer ahora, aunque no quedará en la biblioteca.
  }
  memory.set(record.path, record);
}

const get = async (path) => memory.get(path) || (await books("readonly", (s) => s.get(path)).catch(() => null));

async function importFile(file) {
  const path = `local/${file.size.toString(36)}-${file.name}`;
  // Copia propia: algunos móviles invalidan el archivo original al cerrar el selector.
  const blob = new Blob([await file.arrayBuffer()], { type: "application/octet-stream" });
  if (/\.(cbxl|json)$/i.test(file.name)) memory.set(path, { path, name: file.name, blob });
  else await put({ path, name: file.name, blob, title: file.name, added: Date.now(), pending: true });
  return path;
}

function pick(extensions) {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    // iOS y Android atenúan extensiones que no conocen: ahí se admite todo y se comprueba después.
    if (!/iP(hone|ad|od)|Android|Mac.*Mobile/.test(navigator.userAgent) && !(navigator.maxTouchPoints > 1)) {
      input.accept = extensions.map((e) => `.${e}`).join(",");
    }
    input.style.display = "none";
    document.body.append(input);
    const end = (v) => { input.remove(); resolve(v); };
    input.addEventListener("change", async () => {
      const f = input.files?.[0];
      if (!f) return end(null);
      try { end(await importFile(f)); } catch { end(null); }
    });
    input.addEventListener("cancel", () => end(null));
    input.click();
  });
}

async function download(url) {
  const path = new URL(url, location.href).href;
  if (new URL(path).protocol !== location.protocol && !path.startsWith("https:")) throw new Error(diagnostic("invalidUrl"));
  try {
    const res = await fetch(path);
    if (!res.ok) throw new Error(diagnostic("httpError", res.status));
    const blob = await res.blob(), old = await get(path);
    const record = { ...(old || {}), path, name: decodeURIComponent(path.split("/").pop().split("?")[0]), blob, added: old?.added || Date.now() };
    await put(record);
    return record;
  } catch (err) {
    const saved = await get(path); // sin conexión
    if (saved) return saved;
    throw new Error(diagnostic("downloadFailed", err.message || err));
  }
}

function progress(workKey) {
  try {
    return JSON.parse(localStorage.getItem(`cbx_progress_${workKey}`) || "null");
  } catch {
    return null;
  }
}

/** Dos obras distintas con el mismo id editorial no comparten partida. */
function workKeyFor(manifest) {
  const base = `cbx::${manifest.id}`, tag = `cbx_title_${base}`;
  try {
    const owner = localStorage.getItem(tag);
    if (owner && owner !== manifest.metadata.title) return `${base}::${manifest.metadata.title}`;
    localStorage.setItem(tag, manifest.metadata.title);
  } catch {}
  return base;
}

// Use only the local catalogue for bundled sidecars. Keep the last working
// translation with its book, so reopening without a connection still works.
async function bundledLocales(record, pkg) {
  const base = new URL("./comics/", location.href);
  if (!record.path.startsWith(base.href) || pkg.isCbz) return;
  const items = await window.cbxWeb.catalogue();
  const entry = items.find(item => new URL(item.archivo, base).href === record.path);
  const files = entry?.traducciones || Object.keys(record.translations || {});
  record.translations ||= {};
  for (const name of files) {
    if (!/^[\w.-]+\.cbxl$/i.test(name)) continue;
    try {
      const response = await fetch(new URL(name, base));
      if (!response.ok) throw new Error();
      const blob = await response.blob();
      await pkg.addLocale(blob, name);
      record.translations[name] = blob;
    } catch {
      const saved = record.translations[name];
      if (saved) await pkg.addLocale(saved, name).catch(() => {});
    }
  }
}

window.cbxWeb = {
  extensions: ["cbx", "cbz", "cbxl"],
  importFile,
  pickFile: (filters) => pick(filters?.flatMap((f) => f.extensions) || ["cbx", "cbz", "cbxl"]),

  async startup() {
    const q = new URLSearchParams(location.search);
    const url = q.get("abrir");
    return url ? [new URL(url, location.href).href] : [];
  },

  async openTab(path) {
    let record = await get(path);
    if (/^https?:/.test(path)) record = await download(path);
    if (!record?.blob) throw new Error(diagnostic("notOnDevice"));
    let pkg;
    try {
      pkg = await ComicPackage.open(record.blob, record.name);
    } catch (err) {
      if (record.pending) await this.remove(path);
      throw err;
    }
    await bundledLocales(record, pkg);
    const m = pkg.manifest, workKey = workKeyFor(m), tabId = `web${++serial}`;
    open.set(tabId, pkg);
    delete record.pending;
    record.titles = Object.fromEntries([...pkg.packs].map(([lang, pack]) => [lang, pack.metadata?.title]));
    Object.assign(record, { title: m.metadata.title, comicId: m.id, workKey, opened: Date.now() });
    const cover = pkg.blobs.get(m.metadata.coverAsset || pkg.timeline.pages[0].panels[0]?.panel.layers[0]?.src);
    if (cover && cover.size < 4e6) record.cover = cover;
    await put(record);
    const saved = progress(workKey);
    return structuredClone({
      tabId, path, workKey, isLiveDir: false, isLegacyCbz: pkg.isCbz, manifest: m, timeline: pkg.timeline,
      locales: pkg.locales, savedProgress: saved, progressRevision: saved?.revision || 0,
    });
  },

  closeTab(tabId) {
    open.get(tabId)?.close();
    open.delete(tabId);
  },
  assetUrl: (tabId, path) => open.get(tabId)?.url(path) || "",
  widgetHtml: (tabId, entry) => open.get(tabId)?.widgetHtml(entry) ?? null,
  loadLocale: (tabId, locale) => {
    const pack = open.get(tabId)?.packs.get(locale);
    if (!pack) throw new Error(diagnostic("noLanguage", locale));
    return structuredClone(pack);
  },
  async importLocale(tabId, path) {
    const record = await get(path);
    if (!record) throw new Error(diagnostic("unreadableLocale"));
    return open.get(tabId).addLocale(record.blob, path);
  },

  async recents() {
    const stored = (await books("readonly", (s) => s.getAll()).catch(() => [])) || [];
    return [...stored, ...memory.values()]
      .filter((r) => r.workKey)
      .sort((a, b) => (b.opened || 0) - (a.opened || 0))
      .map((r) => ({ title: r.title, titles: r.titles, path: r.path, comicId: r.comicId, workKey: r.workKey, cover: r.cover || null, progress: progress(r.workKey) }));
  },
  async remove(path) {
    memory.delete(path);
    await books("readwrite", (s) => s.delete(path)).catch(() => {});
  },
  async catalogue() {
    try {
      const res = await fetch("./comics/catalogo.json");
      return res.ok ? await res.json() : [];
    } catch {
      return [];
    }
  },
};
