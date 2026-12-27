// Copia del lector para leer sin conexión. Los cómics los guarda la biblioteca (IndexedDB).
const CACHE = "cbx-c81014dfbfd3";
const FILES = ["./app.webmanifest", "./comics/capitana-cometa.jpg", "./comics/catalogo.json", "./comics/el-mar-de-arriba.jpg", "./comics/frecuencia-cero.jpg", "./comics/gato-y-cactus.jpg", "./comics/las-diez-y-diez.jpg", "./comics/luz-de-noche.jpg", "./comics/pdf-arena.jpg", "./comics/planta-menos-siete.jpg", "./comics/ramen-relampago.jpg", "./comics/ultimo-asalto.jpg", "./comics/una-bala-de-agua.jpg", "./iconos/180.png", "./iconos/192.png", "./iconos/512.png", "./", "./pliegue-entero.svg", "./pliegue.svg", "./src/app.js", "./src/appearance.js", "./src/atmosphere.js", "./src/audio-engine.js", "./src/backend.js", "./src/balloon-svg.js", "./src/cbx-package.js", "./src/cinema.js", "./src/diagnostics.js", "./src/exporter.js", "./src/inspector.js", "./src/language.js", "./src/lettering.js", "./src/navigation.js", "./src/page-renderer.js", "./src/panel-renderer.js", "./src/popup-mechanics.js", "./src/reading-controls.js", "./src/search.js", "./src/stage-renderer.js", "./src/store.js", "./src/strings.js", "./src/video-layer.js", "./src/web-library.js", "./src/widget-bridge.js", "./styles/balloons.css", "./styles/choices.css", "./styles/main.css", "./styles/stage.css"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(
  caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith("cbx-") && n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim())
));
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || !url.href.startsWith(self.registration.scope) || url.pathname.endsWith(".cbx")) return;
  // Cloudflare redirige index.html al directorio. Una navegación no admite
  // la respuesta redirigida de la caché, así que guardamos y usamos la raíz.
  const key = e.request.mode === "navigate" ? self.registration.scope : e.request;
  e.respondWith(caches.open(CACHE).then((c) => c.match(key, { ignoreSearch: true })).then((hit) => hit || fetch(e.request)));
});
