/** Una preferencia por lector. El progreso de una obra no decide el idioma de la siguiente. */
export const LANGUAGE_KEY = "cbx.language";
export const languages = {
  es: "Español", en: "English", fr: "Français", de: "Deutsch",
  it: "Italiano", pt: "Português", ja: "日本語", zh: "简体中文",
};

export function supportedLanguage(tag) {
  const base = String(tag || "").toLowerCase().split(/[-_]/)[0];
  return Object.prototype.hasOwnProperty.call(languages, base) ? base : null;
}

export function browserLanguage(tags) {
  return tags?.map(supportedLanguage).find(Boolean) || "es";
}

export function localeForBook(book, preferred) {
  const choices = book.locales.map(l => l.locale);
  const tag = preferred.toLowerCase();
  const base = tag.split("-")[0];
  return choices.find(c => c.toLowerCase() === tag)
    || choices.find(c => c.toLowerCase() === base)
    || choices.find(c => c.toLowerCase().split("-")[0] === base)
    || book.manifest.reading.defaultLocale;
}

function readPreference() {
  try { return localStorage.getItem(LANGUAGE_KEY); } catch { return null; }
}

let preferred;
export function getLanguage() {
  if (!preferred) {
    preferred = supportedLanguage(readPreference()) ||
      browserLanguage(globalThis.navigator?.languages || [globalThis.navigator?.language]);
  }
  return preferred;
}

export function setLanguage(code, persist = true) {
  const language = supportedLanguage(code);
  if (!language) return;
  preferred = language;
  if (persist) {
    try { localStorage.setItem(LANGUAGE_KEY, language); } catch { /* Lectura privada. */ }
  }
}

export function initLanguage() {
  const url = new URL(location.href);
  const tag = url.searchParams.get("lang") || url.searchParams.get("locale");
  if (supportedLanguage(tag)) {
    setLanguage(tag);
    // Al recargar debe prevalecer una elección posterior en el selector.
    url.searchParams.delete("lang");
    url.searchParams.delete("locale");
    try { history.replaceState(history.state, "", url); } catch { /* file:// */ }
  }
  document.documentElement.lang = getLanguage();
}

export function catalogEntry(item, code = getLanguage()) {
  return { ...item, ...item.textos?.[code], titulo: item.titulos?.[code] || item.titulo };
}
