/** Lengua común de la portada, la página técnica y CBX Reader. */
(() => {
  "use strict";
  const key = "cbx.language";
  const select = document.getElementById("language");
  const languages = new Set(Array.from(select.options, o => o.value));
  const books = JSON.parse(document.getElementById("catalogo")?.textContent || "{}");
  const messages = window.cbxMessages;
  let lang;
  let temporary = false;

  function supported(tag) {
    const base = tag?.toLowerCase().split(/[-_]/)[0];
    return languages.has(base) ? base : null;
  }

  function stored() {
    try { return supported(localStorage.getItem(key)); } catch { return null; }
  }

  function save(code) {
    try { localStorage.setItem(key, code); } catch { temporary = true; }
  }

  const t = (id, original) => messages[id]?.[lang] ?? original;
  const title = slug => books[slug]?.titulos[lang] || books[slug]?.titulos.es || t(slug, slug);
  // Solo las traducciones estáticas incluyen etiquetas. Escapa los títulos de autor.
  function format(pattern, node) {
    return pattern.replace(/\{([\w-]+)\}/g, (_, id) => {
      if (id === "count") return Object.keys(books).length;
      if (id === "size") return node.dataset.size;
      const span = document.createElement("span");
      span.textContent = title(id);
      return span.innerHTML;
    });
  }

  // El HTML inicial es también la versión española completa sin JavaScript.
  const bindings = [];
  for (const attr of ["", "aria-label", "alt", "title", "content"]) {
    const data = attr ? "data-i18n-" + attr : "data-i18n";
    for (const el of document.querySelectorAll("[" + data + "]")) {
      const id = el.getAttribute(data);
      const original = attr ? el.getAttribute(attr) : el.innerHTML;
      bindings.push(() => {
        const value = t(id, original);
        if (attr) el.setAttribute(attr, value);
        else el.innerHTML = format(value, el);
      });
    }
  }

  function render(code) {
    select.value = code;
    if (lang === code) return;
    lang = code;
    document.documentElement.lang = lang;
    for (const update of bindings) update();
    for (const card of document.querySelectorAll("[data-book]")) {
      const slug = card.dataset.book;
      const book = books[slug];
      const [genre, summary] = book.textos[lang] || book.textos.es;
      card.querySelector("h3").textContent = title(slug);
      card.querySelector(".genero").textContent = genre;
      card.querySelector("p").textContent = summary;
      const label = t("downloadLabel", "Descargar {title} en formato CBX");
      card.querySelector(".descarga").setAttribute("aria-label", label.replace("{title}", () => title(slug)));
    }
    for (const img of document.querySelectorAll("[data-cover]")) img.alt = title(img.dataset.cover);
    // Sin almacenamiento, lleva la elección en los enlaces internos y la demo.
    if (temporary) {
      for (const link of document.querySelectorAll("a[href]:not([download])")) {
        const href = link.getAttribute("href");
        if (!/^(?:\.\.?\/|leer\/|formato\/|actualizar\/)($|\?)/.test(href)) continue;
        const [path, query] = href.split("?");
        const params = new URLSearchParams(query);
        params.set("lang", lang);
        link.setAttribute("href", path + "?" + params);
      }
    }
    document.dispatchEvent(new Event("cbx-language"));
  }

  const url = new URL(location.href);
  const requested = supported(url.searchParams.get("lang"));
  if (requested) {
    save(requested);
    url.searchParams.delete("lang");
    try { history.replaceState(history.state, "", url); } catch { /* file:// */ }
  }
  window.cbxSite = { t, get lang() { return lang; }, get temporary() { return temporary; } };
  render(requested || stored() || (navigator.languages || [navigator.language]).map(supported).find(Boolean) || "es");
  select.addEventListener("change", () => {
    save(select.value);
    render(select.value);
  });
  window.addEventListener("storage", event => {
    if (event.key === key && supported(event.newValue)) render(supported(event.newValue));
  });
  window.addEventListener("pageshow", () => render(temporary ? lang : stored() || lang));

  // La portada está fuera del alcance del antiguo lector instalado. Adelanta
  // la actualización para que el primer enlace ya encuentre la copia nueva.
  if (document.getElementById("update-reader") && "serviceWorker" in navigator) {
    const reader = new URL("leer/", location.href);
    navigator.serviceWorker.getRegistration(reader).then(registration => {
      if (registration?.scope === reader.href && !registration.installing) return registration.update();
    }).catch(() => {});
  }
})();
