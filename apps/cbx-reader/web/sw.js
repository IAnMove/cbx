// Copia del lector para leer sin conexión. Los cómics los guarda la biblioteca (IndexedDB).
const CACHE = "cbx-__VERSION__";
const FILES = __FILES__;
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(
  caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith("cbx-") && n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim())
));
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || !url.href.startsWith(self.registration.scope) || url.pathname.endsWith(".cbx")) return;
  const key = e.request.mode === "navigate" ? new URL("./index.html", self.registration.scope).href : e.request;
  e.respondWith(caches.open(CACHE).then((c) => c.match(key, { ignoreSearch: true })).then((hit) => hit || fetch(e.request)));
});
