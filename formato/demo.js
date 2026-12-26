(function () {
  "use strict";

  const GALLERY_ITEMS = [
    ["escenario", "Modo Escenario", "Una viñeta a tamaño completo, con lluvia animada, sonido ambiente y globos que se ciñen a cada idioma."],
    ["luz-negra", "Linterna de luz negra", "Mueve la luz sobre el reloj para descubrir las huellas. También se maneja con el teclado."],
    ["caja-fuerte", "Minijuegos aislados", "Un puzle HTML dentro de la viñeta, sin acceso a la red. Su resultado cambia la historia."],
    ["manga", "Doble página manga", "Diagonales y lectura de derecha a izquierda, con las mismas decisiones que en Escenario."],
    ["onomatopeya", "Onomatopeyas vectoriales", "El rótulo es texto: se traduce, se anima y siempre contrasta con el dibujo."],
    ["tira", "Tira de prensa", "Tres viñetas y un remate. En Escenario cada pausa llega a su tiempo."],
    ["faro", "Marcos y globos pintados", "El autor puede dibujar sus propios marcos y globos. El texto sigue siendo traducible."],
  ].map(([file, title, desc]) => ({ src: `./capturas/${file}.webp`, title, desc }));

  const CODE_SNIPPETS = {
    yaml: `cbxVersion: "1.0"
id: "org.ejemplo.mi-comic"
metadata:
  title: "Mi cómic"
reading:
  defaultView: stage
  defaultLocale: es
  locales: ["es", "en"]
pages:
  - id: "p1"
    panels:
      - id: "calle"
        transition: fade
        camera:
          from: { x: 38, y: 45, zoom: 1.7 }
          durationMs: 7000
        layers:
          - { id: "fondo", type: image, src: "assets/images/calle.webp" }
        balloons:
          - id: "b1"
            kind: speech
            textKey: "calle.hola"
            rect: { x: 5, y: 5, w: 40, h: 22 }
            tailTip: [48, 40]`,
    cbxl: `{
  "$schema": "https://cbx-format.org/schemas/v1/cbxl.schema.json",
  "cbxLocaleVersion": "1.0",
  "comicId": "org.ejemplo.mi-comic",
  "locale": "fr",
  "label": "Français (Pack .cbxl)",
  "strings": {
    "s01.p01.witness_line": "« Le code est écrit à l'encre UV sur le mur... »",
    "s01.p02.thunder_sfx": {
      "text": "BROUUM !",
      "fontSizeScale": 1.15
    }
  }
}`,
    cli: `# Crear, validar y publicar un cómic CBX v1.0
cbx init mi-comic --mode stage --title "Mi cómic"
cbx validate mi-comic
cbx pack mi-comic -o dist/mi-comic.cbx

# Empaquetar una traducción comunitaria externa (.cbxl)
cbx pack-locale fr/locale.json -o dist/mi-comic.fr.cbxl

# Abrir en el lector nativo o servir por HTTP 206 Range
cbx-reader dist/mi-comic.cbx
cbx serve dist/mi-comic.cbx --port 7700`,
  };

  function initGallery() {
    const tabsWrap = document.getElementById("gallery-tabs");
    const imgEl = document.getElementById("gallery-img");
    const capEl = document.getElementById("gallery-caption");
    if (!tabsWrap || !imgEl || !capEl) return;

    const selectIdx = (idx) => {
      const item = GALLERY_ITEMS[idx];
      imgEl.src = item.src;
      imgEl.alt = item.title;
      capEl.textContent = item.desc;
      tabsWrap.querySelectorAll(".gallery-tab").forEach((b, i) => {
        b.classList.toggle("active", i === idx);
      });
    };

    GALLERY_ITEMS.forEach((item, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `gallery-tab${idx === 0 ? " active" : ""}`;
      btn.textContent = item.title;
      btn.addEventListener("click", () => selectIdx(idx));
      tabsWrap.appendChild(btn);
    });
    selectIdx(0);
  }

  function initCodeTabs() {
    const pre = document.getElementById("anatomy-code");
    const copyBtn = document.getElementById("btn-copy-code");
    let currentKey = "yaml";
    if (!pre) return;

    const selectCode = (key) => {
      currentKey = key;
      pre.textContent = CODE_SNIPPETS[key];
      document.querySelectorAll("[data-code-tab]").forEach((b) => {
        b.classList.toggle("active", b.dataset.codeTab === key);
      });
    };

    document.querySelectorAll("[data-code-tab]").forEach((btn) => {
      btn.addEventListener("click", () => selectCode(btn.dataset.codeTab));
    });

    copyBtn?.addEventListener("click", () => {
      navigator.clipboard?.writeText(CODE_SNIPPETS[currentKey]).then(() => {
        const orig = copyBtn.textContent;
        copyBtn.textContent = "✓ Copiado";
        setTimeout(() => {
          copyBtn.textContent = orig;
        }, 1600);
      });
    });

    selectCode("yaml");
  }

  function initReader() {
    const frame = document.getElementById("live-reader");
    const buttons = document.querySelectorAll("[data-comic]");
    buttons.forEach((btn) => btn.addEventListener("click", () => {
      buttons.forEach((b) => b.classList.toggle("active", b === btn));
      frame.src = frame.src.replace(/comics\/[\w-]+\.cbx/, `comics/${btn.dataset.comic}.cbx`);
    }));
  }

  document.addEventListener("DOMContentLoaded", () => {
    initReader();
    initGallery();
    initCodeTabs();
  });
})();
