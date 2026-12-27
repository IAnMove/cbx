// Solo la aplicación y el catálogo. Los libros y las traducciones se guardan en IndexedDB.
const VERSION = "__VERSION__";
const INDEX = __INDEX__;
const FILES = __FILES__;
const SCOPE = self.registration.scope;
const PREFIX = "cbx-reader:" + SCOPE + ":";
const CACHE = PREFIX + VERSION;

async function install() {
  const cache = await caches.open(CACHE);
  const requests = Object.entries(FILES).map(([file, integrity]) => {
    const url = new URL(file, SCOPE);
    url.searchParams.set("cbx", VERSION);
    return new Request(url, { cache: "reload", integrity, redirect: "error" });
  });
  // addAll es atómico. Si falta un módulo, llega un HTML de error o se corta
  // la red, sigue activa la edición anterior con su copia completa.
  try {
    await cache.addAll(requests);
  } catch (error) {
    await caches.delete(CACHE);
    throw error;
  }
  await self.skipWaiting();
}

async function activate() {
  await self.clients.claim();
  for (const name of await caches.keys()) {
    if (name === CACHE) continue;
    // La primera versión no incluía la ruta en el nombre. No retirar la caché
    // de otro lector que esté alojado en un subdirectorio del mismo dominio.
    const legacy = /^cbx-[a-f0-9]{12}$/.test(name) &&
      await caches.match(SCOPE, { cacheName: name, ignoreSearch: true });
    if (legacy || name.startsWith(PREFIX)) await caches.delete(name);
  }
}

self.addEventListener("install", event => event.waitUntil(install()));
self.addEventListener("activate", event => event.waitUntil(activate()));
self.addEventListener("message", event => {
  if (event.data === "cbx-version") event.ports[0]?.postMessage(VERSION);
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || !request.url.startsWith(SCOPE)) return;
  const relative = "./" + request.url.slice(SCOPE.length).split("?")[0];
  // El HTML viaja en el propio servicio. Un alojamiento que modifica el HTML
  // (p. ej. para añadir estadísticas) no puede invalidar su huella ni mezclar
  // versiones. La navegación conserva el enlace a la obra y el idioma.
  if (relative === "./" || relative === "./index.html") {
    event.respondWith(new Response(INDEX, { headers: { "Content-Type": "text/html; charset=utf-8" } }));
    return;
  }
  if (!Object.prototype.hasOwnProperty.call(FILES, relative)) return;
  event.respondWith(caches.match(new URL(relative, SCOPE), { cacheName: CACHE, ignoreSearch: true })
    .then(hit => hit || fetch(request, { cache: "reload" })));
});
