const sala = document.querySelector("#sala");
const app = document.querySelector("#app");
const books = JSON.parse(document.getElementById("coleccion").textContent);
const shared = JSON.parse(document.getElementById("laminas").textContent);
const urls = new Map();

function assetUrl(book, path) {
  const key = book.slug + "/" + path;
  const item = book.assets[path];
  if (!item) return "";
  if (!urls.has(key)) {
    const bytes = item.xml
      ? item.xml.replaceAll(/CBX_SHARED_(\d+)/g, (_, i) => shared[Number(i)])
      : Uint8Array.from(atob(item.b64), c => c.charCodeAt(0));
    urls.set(key, URL.createObjectURL(new Blob([bytes], {type:item.mime})));
  }
  return urls.get(key);
}

async function start(book, resume) {
  if (window.cbxDemo) return;
  remember();
  window.cbxDemo = {
    session: book.session, locales: book.locales, resume,
    assetUrl: path => assetUrl(book, path),
    home: () => location.reload()
  };
  document.title = book.session.manifest.metadata.title + " · CBX";
  app.hidden = false;
  sala.hidden = true;
  try {
    await import("cbx-reader/app.js");
  } catch (e) {
    delete window.cbxDemo;
    sala.hidden = false;
    app.hidden = true;
    document.querySelector("#aviso-inicio").textContent = "No se pudo iniciar el lector. " + e.message;
    console.error(e);
  }
}

function button(label, cls, click) {
  const el = document.createElement("button");
  el.type = "button";
  el.className = cls;
  el.textContent = label;
  el.addEventListener("click", click);
  return el;
}
const search = document.getElementById("buscar-obra");
const shelf = document.getElementById("ejemplares");
const filters = document.getElementById("filtros");
const empty = document.getElementById("sin-obras");
const fold = value => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
let filter = "Todos";
let anchor = 0;
const storageKey = "cbx_shelf_" + location.pathname;
try {
  const saved = JSON.parse(sessionStorage.getItem(storageKey));
  if (saved) {
    filter = saved.filter;
    search.value = saved.query;
    anchor = saved.top;
  }
} catch {}
function remember() {
  try {
    sessionStorage.setItem(storageKey, JSON.stringify({ filter, query: search.value, top: sala.scrollTop }));
  } catch {}
}
for (const book of books) {
  const article = document.createElement("article");
  const {metadata} = book.session.manifest;
  const {pages,beats} = book.session.timeline;
  let saved;
  try {
    const raw = JSON.parse(localStorage.getItem("cbx_progress_" + book.session.workKey));
    if (Number.isInteger(raw?.beatIndex) && raw.beatIndex >= 0) saved = raw;
  } catch {}
  const open = () => start(book, Boolean(saved));
  const cover = button("", "portada", open);
  cover.setAttribute("aria-label", (saved ? "Continuar " : "Abrir ") + metadata.title);
  const img = document.createElement("img");
  img.alt = "";
  img.decoding = "async";
  img.loading = "lazy";
  img.src = assetUrl(book, metadata.coverAsset || pages[0].panels[0].panel.layers[0].src);
  img.style.objectPosition = book.position;
  cover.append(img);
  const edition = document.createElement("span");
  edition.className = "idiomas";
  edition.textContent = Object.keys(book.locales).sort().join(" · ").toUpperCase();
  cover.append(edition);
  const panels = pages.flatMap(p => p.panels.map(rp => rp.panel));
  const categories = ["Todos"];
  if (saved) categories.push("Empezados");
  if (panels.some(p => p.choices?.options?.length)) categories.push("Decisiones");
  if (panels.some(p => p.layers.some(l => l.type === "widget"))) categories.push("Puzles");
  if (book.session.manifest.reading.defaultView === "scroll") categories.push("Vertical");
  if (book.session.manifest.reading.defaultView === "double" ||
      (book.session.manifest.reading.direction === "rtl" && pages.length > 1)) categories.push("Doble página");
  if (book.session.manifest.reading.defaultView === "stage" &&
      !panels.some(p => p.hotspots?.length || p.choices?.options?.length) &&
      panels.some(p => p.sfx?.length)) categories.push("Viñetas con sonido");
  article.dataset.categories = JSON.stringify(categories);
  article.dataset.search = fold([metadata.title, book.guide, book.mode, ...categories,
    ...Object.values(book.locales).map(l => l.label), ...panels.flatMap(p => p.layers.map(l => l.mechanic || l.type))
  ].join(" "));
  const info = document.createElement("div");
  info.className = "ficha";
  info.textContent = book.mode;
  const count = document.createElement("b");
  count.textContent = pages.length + (pages.length === 1 ? " pág." : " págs.") + " · " + beats.length + " pasos";
  info.append(count);
  const title = document.createElement("h2");
  title.textContent = metadata.title;
  const guide = document.createElement("p");
  guide.textContent = book.guide;
  const actions = document.createElement("div");
  actions.className = "acciones";
  if (saved) {
    const index = beats.findIndex(b => b.id === saved.beatId);
    const pos = Math.min(beats.length - 1, index < 0 ? saved.beatIndex : index);
    const at = saved.viewMode === "stage" ? "Paso " + (pos + 1) : "Pág. " + (beats[pos].pageIndex + 1);
    actions.append(button("Continuar · " + at + " →", "leer", open));
    actions.append(button("Desde el inicio", "", () => start(book, false)));
  } else actions.append(button("Leer →", "leer", open));
  article.append(cover, info, title, guide, actions);
  shelf.appendChild(article);
}
function refresh() {
  const query = fold(search.value.trim());
  let matches = 0;
  for (const article of shelf.children) {
    article.hidden = !JSON.parse(article.dataset.categories).includes(filter) || !article.dataset.search.includes(query);
    if (!article.hidden) matches++;
  }
  for (const el of filters.children) el.setAttribute("aria-pressed", String(el.textContent === filter));
  empty.hidden = matches > 0;
  document.getElementById("cuenta").textContent = matches + " de " + books.length + " historias";
}
for (const name of ["Todos", "Empezados", "Viñetas con sonido", "Decisiones", "Puzles", "Vertical", "Doble página"]) {
  filters.append(button(name, "", () => { filter = name; refresh(); }));
}
empty.querySelector("button").addEventListener("click", () => {
  filter = "Todos";
  search.value = "";
  refresh();
  search.focus();
});
search.addEventListener("input", refresh);
refresh();
sala.scrollTop = anchor;
