/**
 * Biblioteca del lector web: guarda los cómics en el dispositivo y los abre sin servidor.
 * Al importarse registra `window.cbxWeb`, que backend.js usa en lugar de Tauri.
 */
import { diagnostic } from "./diagnostics.js";
import { ComicPackage } from "./cbx-package.js";

const open = new Map(); // tabId -> ComicPackage
const memory = new Map(); // respaldo si el navegador no permite IndexedDB (modo privado)
let serial = 0;

// Algunas WebView dejan pendiente la apertura de IndexedDB al volver del
// segundo plano. En ese caso mantenemos el lector operativo en memoria.
const db = new Promise((resolve) => {
  let settled = false;
  const finish = value => {
    if (settled) return value?.close();
    settled = true;
    clearTimeout(timer);
    resolve(value);
  };
  const timer = setTimeout(() => finish(null), 3000);
  try {
    const rq = indexedDB.open("cbx-library", 1);
    rq.onupgradeneeded = () => rq.result.createObjectStore("books", { keyPath: "path" });
    rq.onsuccess = () => finish(rq.result);
    rq.onerror = rq.onblocked = () => finish(null);
  } catch {
    finish(null);
  }
});

async function books(mode, action) {
  const d = await db;
  if (!d) return undefined;
  return new Promise((resolve, reject) => {
    const tx = d.transaction("books", mode);
    const rq = action(tx.objectStore("books"));
    const timer = setTimeout(() => {
      try { tx.abort(); } catch { /* La transacción ya terminó. */ }
      reject(new Error(diagnostic("saveFailed")));
    }, 5000);
    tx.oncomplete = () => { clearTimeout(timer); resolve(rq?.result); };
    tx.onerror = tx.onabort = () => {
      clearTimeout(timer);
      reject(tx.error || new Error(diagnostic("saveFailed")));
    };
  });
}

async function put(record) {
  try {
    if (await db) {
      await books("readwrite", (s) => s.put(record));
      memory.delete(record.path);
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

// El límite incluye la lectura del cuerpo, no solo las cabeceras.
async function fetchFile(url, timeout, format = "blob") {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    // Los libros vigentes ya se leen de IndexedDB. Al cambiar una edición,
    // evitar que la caché HTTP devuelva el archivo anterior con el mismo nombre.
    const res = await fetch(url, { signal: controller.signal, cache: "reload" });
    if (!res.ok) throw new Error(diagnostic("httpError", res.status));
    return await res[format]();
  } finally {
    clearTimeout(timer);
  }
}

async function libraryEntry(path) {
  const base = new URL("./comics/", location.href);
  if (!path.startsWith(base.href)) return null;
  const items = await window.cbxWeb.catalogue();
  return items.find(item => new URL(item.archivo, base).href === path);
}

// Primero la copia ya comprobada si el catálogo sigue ofreciendo la misma
// edición. Una actualización interrumpida nunca sustituye a la última válida.
async function openRemote(path, saved, entry) {
  const url = new URL(path);
  if (url.protocol !== location.protocol && url.protocol !== "https:") throw new Error(diagnostic("invalidUrl"));
  const current = entry?.version && entry.version === saved?.version;
  const unavailable = !entry && path.startsWith(new URL("./comics/", location.href).href);
  let failedLocal = false;
  if (saved?.blob && (current || unavailable)) {
    try {
      return [saved, await ComicPackage.open(saved.blob, saved.name)];
    } catch { failedLocal = true; }
  }
  try {
    const blob = await fetchFile(path, saved?.blob && !failedLocal ? 5000 : 45000);
    const name = decodeURIComponent(url.pathname.split("/").pop());
    const pkg = await ComicPackage.open(blob, name);
    return [{ ...saved, path, name, blob, version: entry?.version, added: saved?.added || Date.now() }, pkg];
  } catch (err) {
    if (saved?.blob && !failedLocal) return [saved, await ComicPackage.open(saved.blob, saved.name)];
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
async function bundledLocales(record, pkg, entry) {
  const base = new URL("./comics/", location.href);
  if (!record.path.startsWith(base.href) || pkg.isCbz) return;
  const files = entry?.traducciones || Object.keys(record.translations || {});
  record.translations ||= {};
  for (const name of files) {
    if (!/^[\w.-]+\.cbxl$/i.test(name)) continue;
    try {
      const blob = await fetchFile(new URL(name, base), 5000);
      await pkg.addLocale(blob, name);
      record.translations[name] = blob;
    } catch {
      const saved = record.translations[name];
      if (saved) await pkg.addLocale(saved, name).catch(() => {});
    }
  }
}

let lastKey;
try { lastKey = localStorage.getItem("cbx.lastRead"); } catch {}
let activePath;
let sessionBook;

// Conservar Adelante y recarga también para un archivo importado. En la
// dirección y en el historial del navegador nunca se escribe su nombre.
function localBook() {
  if (!history.state?.cbxLocal) return;
  try { sessionBook ||= sessionStorage.getItem("cbx.localBook"); } catch {}
  return sessionBook?.startsWith("local/") ? sessionBook : undefined;
}

// Una sola entrada por sesión de lectura. El navegador ya conserva la
// portada cuando llegamos a través de un enlace directo desde la web.
function updateReaderUrl(previous, path, href) {
  const inside = history.state?.cbxReader;
  const fromLibrary = previous === null && path && inside !== "book";
  const state = { ...history.state, cbxReader: path ? "book" : "library", cbxLocal: Boolean(path?.startsWith("local/")) };
  if (state.cbxLocal) {
    sessionBook = path;
    try { sessionStorage.setItem("cbx.localBook", path); } catch {}
  }
  if (fromLibrary && typeof history.pushState === "function" && window.top === window) {
    history.pushState({ ...state, cbxFromLibrary: true }, "", href);
  } else if (previous && !path && inside === "book" && history.state?.cbxFromLibrary) {
    // También al usar el botón de la casita: no dejar dos bibliotecas seguidas.
    history.back();
  } else if (href !== location.href || inside !== state.cbxReader || state.cbxLocal !== history.state?.cbxLocal) {
    history.replaceState(state, "", href);
  }
}

window.cbxWeb = {
  // Si la biblioteca se abrió con un enlace directo, actualizarlo al cambiar
  // de libro. No publicar nunca en la URL nombres de archivos del dispositivo.
  setCurrent(tab) {
    const path = tab?.path || null;
    if (path === activePath) return;
    const previous = activePath;
    activePath = path;
    if (tab) {
      lastKey = tab.workKey;
      try { localStorage.setItem("cbx.lastRead", lastKey); } catch {}
    }
    if (location.hostname === "cbx.local") return;
    const url = new URL(location.href);
    const base = new URL("./comics/", url).href;
    if (path?.startsWith(base) && /^[\w.-]+\.cbx$/i.test(path.slice(base.length))) {
      url.searchParams.set("abrir", "comics/" + path.slice(base.length));
    } else if (previous !== undefined || !path) {
      url.searchParams.delete("abrir");
    }
    if (previous !== undefined) {
      for (const k of ["beat", "step", "view", "showAll", "hotspot", "unlock", "inspector", "sketch"]) url.searchParams.delete(k);
    }
    try { updateReaderUrl(previous, path, url.href.replace("abrir=comics%2F", "abrir=comics/")); }
    catch { /* Un iframe restringido puede impedir cambiar la URL. */ }
  },

  listenForNavigation(home, open) {
    if (location.hostname === "cbx.local" || window.top !== window) return;
    window.addEventListener("popstate", event => {
      if (event.state?.cbxReader === "library") {
        // También invalida una apertura pendiente si Adelante y Atrás
        // llegan antes de que IndexedDB haya entregado la obra.
        home();
      } else if (event.state?.cbxReader === "book") {
        const url = new URL(location.href);
        const target = url.searchParams.get("abrir");
        if (target && /^comics\/[\w.-]+\.cbx$/i.test(target)) open(new URL(target, url).href);
        else if (localBook()) open(localBook());
      }
    });
  },

  extensions: ["cbx", "cbz", "cbxl"],
  importFile,
  pickFile: (filters) => pick(filters?.flatMap((f) => f.extensions) || ["cbx", "cbz", "cbxl"]),

  canReload() {
    // Los archivos que solo existen en memoria no sobrevivirían a una recarga.
    if ([...memory.values()].some(book => book.path.startsWith("local/"))) return false;
    if (activePath?.startsWith("local/")) {
      try { return history.state?.cbxLocal && sessionStorage.getItem("cbx.localBook") === activePath; }
      catch { return false; }
    }
    return true;
  },

  async startup() {
    const q = new URLSearchParams(location.search);
    const url = q.get("abrir");
    if (url) return [new URL(url, location.href).href];
    const local = localBook();
    return local ? [local] : [];
  },

  async openTab(path) {
    const [saved, entry] = await Promise.all([get(path), libraryEntry(path)]);
    let record = saved, pkg;
    if (/^https?:/.test(path)) {
      [record, pkg] = await openRemote(path, saved, entry);
    } else {
      if (!record?.blob) throw new Error(diagnostic("notOnDevice"));
      try {
        pkg = await ComicPackage.open(record.blob, record.name);
      } catch (err) {
        if (record.pending) await this.remove(path);
        throw err;
      }
    }
    await bundledLocales(record, pkg, entry);
    const m = pkg.manifest, workKey = workKeyFor(m), tabId = `web${++serial}`;
    open.set(tabId, pkg);
    delete record.pending;
    record.titles = Object.fromEntries([...pkg.packs].map(([lang, pack]) => [lang, pack.metadata?.title]));
    Object.assign(record, { title: m.metadata.title, comicId: m.id, workKey, opened: Date.now(),
      totalBeats: pkg.timeline.beats.length });
    const cover = pkg.blobs.get(m.metadata.coverAsset || pkg.timeline.pages[0].panels[0]?.panel.layers[0]?.src);
    if (cover && cover.size < 4e6) record.cover = cover;
    await put(record);
    const savedProgress = progress(workKey);
    return structuredClone({
      tabId, path, workKey, isLiveDir: false, isLegacyCbz: pkg.isCbz, manifest: m, timeline: pkg.timeline,
      locales: pkg.locales, savedProgress, progressRevision: savedProgress?.revision || 0,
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
    return [...stored.filter(r => !memory.has(r.path)), ...memory.values()]
      .filter((r) => r.workKey)
      .sort((a, b) => Number(b.workKey === lastKey) - Number(a.workKey === lastKey) || (b.opened || 0) - (a.opened || 0))
      .map((r) => ({ title: r.title, titles: r.titles, totalBeats: r.totalBeats, path: r.path, comicId: r.comicId, workKey: r.workKey, cover: r.cover || null, progress: progress(r.workKey) }));
  },
  async remove(path) {
    memory.delete(path);
    await books("readwrite", (s) => s.delete(path)).catch(() => {});
  },
  async catalogue() {
    try {
      const items = await fetchFile("./comics/catalogo.json", 2500, "json");
      return Array.isArray(items) ? items : [];
    } catch {
      return [];
    }
  },
};
