/**
 * Universal backend adapter: works seamlessly under Tauri v2 (withGlobalTauri)
 * AND under `cbx serve` local HTTP preview server for browser testing.
 */

export function isTauriEnv() {
  return typeof window !== "undefined" && Boolean(window.__TAURI__?.core?.invoke);
}

/** Biblioteca del lector web (web-library.js). Nula en Tauri, `cbx serve` y la galería. */
function web() {
  return globalThis.window?.cbxWeb || null;
}

/** ¿Puede este lector abrir archivos del usuario? */
export function canPickFiles() {
  return isTauriEnv() || Boolean(web());
}

export function widgetHtml(tabId, entry) {
  return web()?.widgetHtml(tabId, entry) ?? null;
}

export async function removeFromLibrary(path) {
  await web()?.remove(path);
}

export async function listCatalogue() {
  return web() ? web().catalogue() : [];
}

function tauriInvoke(cmd, args = {}) {
  return window.__TAURI__.core.invoke(cmd, args);
}

export async function getAudioOutput() {
  if (!isTauriEnv() || !/Linux/.test(navigator.userAgent) || /Android/.test(navigator.userAgent)) {
    return "web";
  }
  return tauriInvoke("audio_output");
}

export async function playBasicEffect(tabId, asset, volume) {
  return tauriInvoke("play_basic_effect", { tabId, asset, volume });
}

export function assetUrl(tabId, relPath) {
  if (!relPath) return "";
  const clean = relPath.replace(/^\/+/, "");
  if (globalThis.window?.cbxDemo) return window.cbxDemo.assetUrl(clean);
  if (web()) return web().assetUrl(tabId, clean);
  const encoded = clean
    .split("/")
    .map((seg) => encodeURIComponent(seg))
    .join("/");
  if (isTauriEnv()) {
    // WebKitGTK (Linux) and macOS use cbx://localhost/...; Windows/Android map http://cbx.localhost/...
    const isWindows = navigator.userAgent.includes("Windows");
    const isAndroid = navigator.userAgent.includes("Android");
    if (isWindows || isAndroid) {
      return `http://cbx.localhost/session/${encodeURIComponent(tabId)}/${encoded}`;
    }
    return `cbx://localhost/session/${encodeURIComponent(tabId)}/${encoded}`;
  }
  return `/cbx-asset/${encoded}`;
}

export async function getStartupFiles() {
  if (isTauriEnv()) {
    return tauriInvoke("get_startup_files");
  }
  return web() ? web().startup() : ["__local_serve__"];
}

export function isCbxlPath(path) {
  return typeof path === "string" && path.toLowerCase().endsWith(".cbxl");
}

export async function openComicTab(path) {
  if (isTauriEnv()) {
    return tauriInvoke("open_comic_tab", { path });
  }
  if (web()) return web().openTab(path);
  const demo = globalThis.window?.cbxDemo;
  const res = demo ? null : await fetch("/api/session");
  if (res && !res.ok) throw new Error(await res.text());
  const dto = demo ? structuredClone(demo.session) : await res.json();
  // Restore web localStorage progress on open (C4)
  const workKey = dto.workKey || `cbx::${dto.manifest?.id || "local"}`;
  dto.workKey = workKey;
  try {
    const raw = localStorage.getItem(`cbx_progress_${workKey}`);
    const stored = raw ? JSON.parse(raw) : null;
    dto.progressRevision = stored?.revision || 0;
    if (stored && (!demo || demo.resume)) {
      dto.savedProgress = stored;
    }
  } catch {
    // Ignore invalid localStorage payload
  }
  return dto;
}

export async function reloadLiveTab(tabId) {
  if (isTauriEnv()) {
    return tauriInvoke("reload_live_tab", { tabId });
  }
  return openComicTab("__local_serve__");
}

export async function closeComicTab(tabId) {
  if (isTauriEnv()) {
    return tauriInvoke("close_comic_tab", { tabId });
  }
  web()?.closeTab(tabId);
}

export async function loadTabLocale(tabId, locale) {
  if (globalThis.window?.cbxDemo) return window.cbxDemo.locales[locale];
  if (isTauriEnv()) {
    return tauriInvoke("load_tab_locale", { tabId, locale });
  }
  if (web()) return web().loadLocale(tabId, locale);
  const res = await fetch(`/api/locale/${encodeURIComponent(locale)}`);
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function importExternalCbxl(tabId, cbxlPath) {
  if (isTauriEnv()) {
    return tauriInvoke("import_external_cbxl", { tabId, cbxlPath });
  }
  if (web()) return web().importLocale(tabId, cbxlPath);
  throw new Error("External .cbxl picker requires the desktop/mobile CBX Reader app.");
}

export async function saveReadingProgress(
  workKey,
  comicId,
  title,
  path,
  isLiveDir,
  isLegacyCbz,
  progress,
  force = false
) {
  if (isTauriEnv()) {
    return tauriInvoke("save_reading_progress", {
      workKey,
      comicId,
      title,
      path,
      isLiveDir,
      isLegacyCbz,
      progress,
      force,
    });
  }
  const key = `cbx_progress_${workKey || comicId}`;
  let stored = 0;
  try {
    stored = JSON.parse(localStorage.getItem(key) || "null")?.revision || 0;
  } catch {
    // Un guardado ilegible se sustituye.
  }
  if (!Number.isSafeInteger(stored) || stored < 0) stored = 0;
  const current = Number.isSafeInteger(progress.revision) ? progress.revision : 0;
  if (!force && stored > current) throw new Error(`CONFLICT:${stored}`);
  const revision = Math.max(stored, current) + 1;
  localStorage.setItem(key, JSON.stringify({ ...progress, revision }));
  return revision;
}

export async function resolveEditorialCollision(
  comicId,
  title,
  path,
  isLiveDir,
  separate,
  progress
) {
  if (isTauriEnv()) {
    return tauriInvoke("resolve_editorial_collision", {
      comicId,
      title,
      path,
      isLiveDir,
      separate,
      progress,
    });
  }
  const workKey = separate ? `cbx::${comicId}::${path}` : `cbx::${comicId}`;
  return { workKey, revision: (progress?.revision || 0) + 1, savedProgress: progress || null };
}

export async function listRecentComics() {
  if (isTauriEnv()) {
    return tauriInvoke("list_recent_comics");
  }
  return web() ? web().recents() : [];
}

export async function toggleBookmark(workKey, comicId, beatIndex, beatId, label) {
  if (isTauriEnv()) {
    return tauriInvoke("toggle_bookmark", { workKey, comicId, beatIndex, beatId, label });
  }
  return null;
}

export async function exportComicStatic(tabId, format, outputPath, renderedPages) {
  if (isTauriEnv()) {
    return tauriInvoke("export_comic_static", {
      tabId,
      format,
      outputPath,
      renderedPages,
    });
  }
  throw new Error("Static PDF/CBZ export requires the CBX Reader app.");
}

export async function pickFileDialog(filters) {
  if (isTauriEnv()) {
    const res = await tauriInvoke("plugin:dialog|open", {
      options: { multiple: false, directory: false, filters: filters || [] },
    });
    return typeof res === "string" ? res : null;
  }
  return web() ? web().pickFile(filters) : null;
}

export async function pickFolderDialog() {
  if (isTauriEnv()) {
    const res = await tauriInvoke("plugin:dialog|open", {
      options: { multiple: false, directory: true },
    });
    return typeof res === "string" ? res : null;
  }
  return null;
}

export async function saveFileDialog(defaultPath, filters) {
  if (isTauriEnv()) {
    const res = await tauriInvoke("plugin:dialog|save", {
      options: { defaultPath, filters: filters || [] },
    });
    return typeof res === "string" ? res : null;
  }
  return null;
}

export function onHotReload(callback) {
  if (isTauriEnv() && window.__TAURI__?.event?.listen) {
    return window.__TAURI__.event.listen("cbx:hot-reload", (ev) => callback(ev.payload));
  }
  return Promise.resolve(() => {});
}
