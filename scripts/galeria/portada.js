import { LANGUAGE_KEY, getLanguage, initLanguage, languages, setLanguage } from "cbx-reader/language.js";
import { t } from "cbx-reader/strings.js";

// Textos propios de la galería. Las columnas siguen el orden de languages.
const codes = Object.keys(languages);
const labels = {
  heading: ["Elige una historia", "Choose a story", "Choisis une histoire", "Wähle eine Geschichte", "Scegli una storia", "Escolha uma história", "物語を選ぼう", "选个故事吧"],
  hint: [
    "Toca las zonas iluminadas para investigar. Pulsa un bocadillo para ampliar el texto y ver su nota si la hay.",
    "Tap the glowing areas to explore. Tap a speech bubble to enlarge the text and see any notes.",
    "Touche les zones éclairées pour explorer la scène. Appuie sur une bulle pour agrandir le texte et lire la note s’il y en a une.",
    "Tippe auf leuchtende Stellen, um sie zu erkunden. Tippe auf eine Sprechblase, um den Text zu vergrößern und mögliche Anmerkungen zu lesen.",
    "Tocca le zone illuminate per esplorare la scena. Tocca un fumetto per ingrandire il testo e leggere eventuali note.",
    "Toque nas áreas iluminadas para investigar. Toque em um balão para ampliar o texto e ler a nota, se houver.",
    "光っているところをタップして調べよう。吹き出しをタップすると文字が大きくなり、注があれば一緒に表示されます。",
    "轻触发光区域探索场景。点按对话气泡可以放大文字，若有注释也会一并显示。"
  ],
  help: [
    "En «Más» puedes cambiar de vista o de idioma. Toca una portada para retomar la lectura.",
    "Change the view or language under More. Tap a cover to pick up where you left off.",
    "Dans « Plus », tu peux changer de vue ou de langue. Touche une couverture pour reprendre ta lecture.",
    "Unter „Mehr“ kannst du Ansicht und Sprache ändern. Tippe auf ein Cover, um weiterzulesen.",
    "In «Altro» puoi cambiare vista o lingua. Tocca una copertina per riprendere la lettura.",
    "Em “Mais”, mude a visualização ou o idioma. Toque na capa para continuar de onde parou.",
    "「その他」で表示や言語を変更できます。表紙をタップすると続きから読めます。",
    "在“更多”中切换阅读模式或语言。点按封面即可继续上次的阅读。"
  ],
  filter: ["Filtrar por tipo de lectura", "Filter by reading mode", "Filtrer par type de lecture", "Nach Leseart filtern", "Filtra per tipo di lettura", "Filtrar por tipo de leitura", "読み方で絞り込む", "按阅读方式筛选"],
  all: ["Todos", "All", "Tout", "Alle", "Tutti", "Todos", "すべて", "全部"],
  started: ["Empezados", "In progress", "En cours", "Angefangen", "In corso", "Em leitura", "読みかけ", "正在读"],
  sound: ["Viñetas con sonido", "Panels with sound", "Cases sonores", "Bilder mit Ton", "Vignette sonore", "Quadros com som", "音声付きのコマ", "有声分格"],
  choices: ["Decisiones", "Choices", "Choix", "Entscheidungen", "Scelte", "Escolhas", "選択肢あり", "剧情选择"],
  puzzles: ["Puzles", "Puzzles", "Énigmes", "Rätsel", "Rompicapi", "Quebra-cabeças", "パズル", "解谜"],
  vertical: ["Vertical", "Vertical", "Vertical", "Hochformat", "Verticale", "Vertical", "縦読み", "竖屏"],
  spread: ["Doble página", "Two-page spreads", "Doubles pages", "Doppelseiten", "Doppia pagina", "Página dupla", "見開き", "双页"],
  search: ["Buscar en la biblioteca", "Search the library", "Chercher dans la bibliothèque", "Bibliothek durchsuchen", "Cerca in biblioteca", "Buscar na biblioteca", "ライブラリ内を検索", "搜索书架"],
  query: ["Buscar título, género o detalle", "Search by title, genre or detail", "Titre, genre ou détail", "Titel, Genre oder Stichwort", "Cerca titolo, genere o dettaglio", "Buscar título, gênero ou detalhe", "タイトル・ジャンル・キーワード", "搜索标题、类型或关键词"],
  empty: ["No hay historias que coincidan.", "No stories match your search.", "Aucune histoire ne correspond.", "Keine passenden Geschichten.", "Nessuna storia trovata.", "Nenhuma história encontrada.", "該当する作品はありません。", "找不到匹配的故事。"],
  reset: ["Ver todas", "Show all", "Tout afficher", "Alle anzeigen", "Mostra tutte", "Ver todas", "すべて表示", "显示全部"],
  read: ["Leer", "Read", "Lire", "Lesen", "Leggi", "Ler", "読む", "阅读"],
  restart: ["Desde el inicio", "From the start", "Depuis le début", "Von vorn", "Dall’inizio", "Do início", "最初から", "从头开始"],
  page: ["{0} pág.", "{0} p.", "{0} p.", "{0} S.", "{0} pag.", "{0} pág.", "{0}ページ", "{0}页"],
  pages: ["{0} págs.", "{0} pp.", "{0} p.", "{0} S.", "{0} pagg.", "{0} págs.", "{0}ページ", "{0}页"],
  steps: ["{0} pasos", "{0} steps", "{0} étapes", "{0} Schritte", "{0} passaggi", "{0} etapas", "{0}ステップ", "{0}步"],
  atPage: ["Pág. {0}", "Page {0}", "Page {0}", "Seite {0}", "Pag. {0}", "Pág. {0}", "{0}ページ目", "第{0}页"],
  atStep: ["Paso {0}", "Step {0}", "Étape {0}", "Schritt {0}", "Passo {0}", "Etapa {0}", "ステップ{0}", "第{0}步"],
  count: ["{0} de {1} historias", "{0} of {1} stories", "{0} sur {1} histoires", "{0} von {1} Geschichten", "{0} su {1} storie", "{0} de {1} histórias", "{1}作品中{0}作品", "共{1}部，显示{0}部"]
};
function label(key, ...args) {
  return labels[key][codes.indexOf(getLanguage())].replace(/\{(\d+)\}/g, (_, i) => args[i]);
}
function bookTitle(book) {
  return book.locales[getLanguage()]?.metadata?.title || book.session.manifest.metadata.title;
}

initLanguage();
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
  document.title = bookTitle(book) + " · CBX";
  app.hidden = false;
  sala.hidden = true;
  try {
    await import("cbx-reader/app.js");
  } catch (e) {
    delete window.cbxDemo;
    sala.hidden = false;
    app.hidden = true;
    document.querySelector("#aviso-inicio").textContent = t("openError") + " " + e.message;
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
const fold = value => value.normalize("NFKC").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const categories = ["all", "started", "sound", "choices", "puzzles", "vertical", "spread"];
let filter = "all";
let anchor = 0;
const storageKey = "cbx_shelf_" + location.pathname;
try {
  const saved = JSON.parse(sessionStorage.getItem(storageKey));
  if (saved) {
    if (categories.includes(saved.filter)) filter = saved.filter;
    search.value = saved.query || "";
    anchor = saved.top;
  }
} catch {}
function remember() {
  try {
    sessionStorage.setItem(storageKey, JSON.stringify({ filter, query: search.value, top: sala.scrollTop }));
  } catch {}
}

function bookCard(book) {
  const article = document.createElement("article");
  const {metadata, reading} = book.session.manifest;
  const {pages, beats} = book.session.timeline;
  let saved;
  try {
    const raw = JSON.parse(localStorage.getItem("cbx_progress_" + book.session.workKey));
    if (Number.isInteger(raw?.beatIndex) && raw.beatIndex >= 0) saved = raw;
  } catch {}
  const open = () => start(book, Boolean(saved));
  const cover = button("", "portada", open);
  const img = document.createElement("img");
  img.alt = "";
  img.decoding = "async";
  img.loading = "lazy";
  img.src = assetUrl(book, metadata.coverAsset || pages[0].panels[0].panel.layers[0].src);
  img.style.objectPosition = book.position;
  cover.append(img);

  const panels = pages.flatMap(p => p.panels.map(rp => rp.panel));
  const tags = ["all"];
  if (saved) tags.push("started");
  if (panels.some(p => p.choices?.options?.length)) tags.push("choices");
  if (panels.some(p => p.layers.some(l => l.type === "widget"))) tags.push("puzzles");
  if (reading.defaultView === "scroll") tags.push("vertical");
  if (reading.defaultView === "double" || (reading.direction === "rtl" && pages.length > 1)) tags.push("spread");
  if (reading.defaultView === "stage" &&
      !panels.some(p => p.hotspots?.length || p.choices?.options?.length) &&
      panels.some(p => p.sfx?.length)) tags.push("sound");
  article.dataset.categories = JSON.stringify(tags);
  // Conserva también los términos de la búsqueda al cambiar el idioma de la galería.
  article.dataset.search = fold([metadata.title, metadata.summary, book.guide, book.mode,
    ...tags.flatMap(tag => labels[tag]),
    ...Object.values(book.textos || {}).flatMap(l => [l.genero, l.guia, l.resumen]),
    ...Object.values(book.locales).flatMap(l => [l.label, l.metadata?.title]),
    ...panels.flatMap(p => p.layers.map(l => l.mechanic || l.type))
  ].join(" "));

  const info = document.createElement("div");
  info.className = "ficha";
  const genre = document.createElement("span");
  const count = document.createElement("b");
  info.append(genre, count);
  const title = document.createElement("h2");
  const guide = document.createElement("p");
  const actions = document.createElement("div");
  actions.className = "acciones";
  const read = button("", "leer", open);
  actions.append(read);
  if (saved) actions.append(button("", "", () => start(book, false)));
  article.append(cover, info, title, guide, actions);
  shelf.append(article);

  // Mantener las portadas cargadas y el foco al cambiar de idioma.
  return () => {
    const translated = book.textos?.[getLanguage()];
    genre.textContent = translated?.genero || book.mode;
    count.textContent = label(pages.length === 1 ? "page" : "pages", pages.length) + " · "
      + (beats.length === 1 ? label("atStep", 1) : label("steps", beats.length));
    title.textContent = bookTitle(book);
    guide.textContent = translated?.guia || book.guide;
    cover.setAttribute("aria-label", (saved ? t("resume") : label("read")) + " · " + title.textContent);
    if (saved) {
      const index = beats.findIndex(b => b.id === saved.beatId);
      const pos = Math.min(beats.length - 1, index < 0 ? saved.beatIndex : index);
      const at = saved.viewMode === "stage" ? label("atStep", pos + 1) : label("atPage", beats[pos].pageIndex + 1);
      read.textContent = t("resume") + " · " + at + " →";
      actions.lastElementChild.textContent = label("restart");
    } else read.textContent = label("read") + " →";
  };
}

function refresh() {
  const query = fold(search.value.trim());
  let matches = 0;
  for (const article of shelf.children) {
    article.hidden = !JSON.parse(article.dataset.categories).includes(filter) || !article.dataset.search.includes(query);
    if (!article.hidden) matches++;
  }
  for (const el of filters.children) el.setAttribute("aria-pressed", String(el.dataset.filter === filter));
  empty.hidden = matches > 0;
  document.getElementById("cuenta").textContent = label("count", matches, books.length);
}

const language = document.getElementById("idioma-sala");
const updateCards = books.map(bookCard);
for (const [code, name] of Object.entries(languages)) {
  const option = new Option(name, code);
  option.lang = code;
  language.add(option);
}
for (const name of categories) {
  const item = button("", "", () => { filter = name; refresh(); });
  item.dataset.filter = name;
  filters.append(item);
}
function displayShelf() {
  document.documentElement.lang = language.value = getLanguage();
  document.title = label("heading") + " · CBX Reader";
  language.title = t("apply");
  sala.querySelector(".idioma-lectura span").textContent = t("language");
  document.getElementById("nombre-sala").textContent = label("heading");
  sala.querySelector(".titular p").textContent = label("hint");
  document.getElementById("ayuda-sala").textContent = label("help");
  search.setAttribute("aria-label", label("search"));
  search.placeholder = label("query");
  empty.querySelector("span").textContent = label("empty");
  empty.querySelector("button").textContent = label("reset");
  filters.setAttribute("aria-label", label("filter"));
  for (const item of filters.children) item.textContent = label(item.dataset.filter);
  for (const update of updateCards) update();
  refresh();
}
language.addEventListener("change", () => {
  setLanguage(language.value);
  displayShelf();
});
window.addEventListener("storage", event => {
  if (sala.hidden || event.key !== LANGUAGE_KEY || !codes.includes(event.newValue)) return;
  setLanguage(event.newValue, false);
  displayShelf();
});
empty.querySelector("button").addEventListener("click", () => {
  filter = "all";
  search.value = "";
  refresh();
  search.focus();
});
search.addEventListener("input", refresh);
displayShelf();
sala.scrollTop = anchor;
