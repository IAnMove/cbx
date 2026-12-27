// Solo la aplicación y el catálogo. Los libros y las traducciones se guardan en IndexedDB.
const VERSION = "680a5fbdbf1d7958";
const INDEX = "<!DOCTYPE html>\n<html lang=\"es\">\n<head>\n  <meta charset=\"utf-8\" />\n  <meta name=\"viewport\" content=\"width=device-width, initial-scale=1, viewport-fit=cover\" />\n  <title>CBX Reader</title>\n  <meta name=\"description\" content=\"Lector de c\u00f3mics interactivos .cbx y .cbz. Funciona en el navegador y sin conexi\u00f3n.\" />\n  <!-- Los minijuegos van en marcos sandbox con su propia pol\u00edtica, m\u00e1s estricta. -->\n  <meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; font-src 'self' data: blob:; connect-src 'self' https: blob:; frame-src 'self' blob: data:; object-src 'none'; base-uri 'self'\" />\n  <meta name=\"theme-color\" content=\"#101011\" />\n  <meta name=\"cbx-version\" content=\"680a5fbdbf1d7958\" />\n  <meta name=\"apple-mobile-web-app-capable\" content=\"yes\" />\n  <meta name=\"mobile-web-app-capable\" content=\"yes\" />\n  <meta name=\"apple-mobile-web-app-title\" content=\"CBX Reader\" />\n  <meta name=\"apple-mobile-web-app-status-bar-style\" content=\"black-translucent\" />\n  <link rel=\"manifest\" href=\"./app.webmanifest\" />\n  <link rel=\"icon\" href=\"./iconos/192.png\" />\n  <link rel=\"icon\" type=\"image/svg+xml\" sizes=\"any\" href=\"./pliegue.svg\" />\n  <link rel=\"apple-touch-icon\" href=\"./iconos/180.png\" />\n  <link rel=\"stylesheet\" href=\"./styles/main.css\" />\n  <link rel=\"stylesheet\" href=\"./styles/stage.css\" />\n  <link rel=\"stylesheet\" href=\"./styles/balloons.css\" />\n  <link rel=\"stylesheet\" href=\"./styles/choices.css\" />\n  <style>\n    #reader-update { flex-wrap: wrap; gap: 6px 12px; }\n    #reader-update .status-banner-actions { margin-inline-start: auto; }\n    #reader-update .btn { min-height: 42px; }\n    .cinema #reader-update, #app:has(#modal-overlay:not(.hidden)) #reader-update { display: none; }\n  </style>\n</head>\n<body>\n  <div id=\"app\">\n    <nav id=\"tabbar\" class=\"tabbar\" aria-label=\"Pesta\u00f1as de c\u00f3mics\"></nav>\n    <aside id=\"reader-update\" class=\"status-banner info\" role=\"status\" hidden>\n      <span></span>\n      <div class=\"status-banner-actions\">\n        <button type=\"button\" class=\"btn\" id=\"update-later\"></button>\n        <button type=\"button\" class=\"btn primary\" id=\"update-now\"></button>\n      </div>\n    </aside>\n    <header id=\"toolbar\" class=\"toolbar hidden\"></header>\n    <div id=\"status-banner\" class=\"status-banner hidden\" role=\"alert\"></div>\n    <main class=\"workspace\">\n      <section id=\"viewport\" class=\"viewport\"></section>\n      <aside id=\"inspector\" class=\"inspector-sidebar hidden\"></aside>\n      <div id=\"popover\" class=\"popover hidden\"></div>\n    </main>\n    <footer id=\"timeline\" class=\"timeline-strip hidden\"></footer>\n    <div id=\"modal-overlay\" class=\"modal-overlay hidden\" role=\"dialog\" aria-modal=\"true\"></div>\n    <div id=\"toast\" class=\"toast\" role=\"status\" aria-live=\"polite\"></div>\n  </div>\n  <noscript>El lector necesita JavaScript.</noscript>\n  <script type=\"module\" src=\"./src/web-library.js\"></script>\n  <script type=\"module\" src=\"./src/app.js\"></script>\n  <script type=\"module\" src=\"./updates.js\"></script>\n</body>\n</html>\n";
const FILES = {"./app.webmanifest": "sha256-5mz48GLGp0ozIx1ZpZukgbjxVyvyZmCXK0j2ZoAN7sE=", "./comics/capitana-cometa.jpg": "sha256-moHIF2y4+5t8/srDd6PYlCwWMRLpSeDWMjJweiZbd7g=", "./comics/catalogo.json": "sha256-rkafrC3AtUF/jrtgkf3jEkEoo/u45vJVYZ21F8Aa1D4=", "./comics/el-mar-de-arriba.jpg": "sha256-OsHIWE9f6bHh7romkyNc6Zh9a+DnCxAuv6aFYbi8mDU=", "./comics/frecuencia-cero.jpg": "sha256-Ye65u+PTdjSLiUYi5oSiylfSX+q/lwOypNUGv++3TBo=", "./comics/gato-y-cactus.jpg": "sha256-YA5RWdA8wU7kaXtoBaHDJb7LvLS7gnonw/5FlBtrEt4=", "./comics/las-diez-y-diez.jpg": "sha256-1sc1qZWFJ/LcKiIDZ7uItf23kpTeh3ajy1nmRtzBYeA=", "./comics/luz-de-noche.jpg": "sha256-aCA/aIOcqaFxWuwBMLmLWnM3mQJOrHainTDmeOOJfYo=", "./comics/pdf-arena.jpg": "sha256-bvBQa07eseh/3ZKteSjqg8Qj7xj1LTVqlKg3L6FyXRU=", "./comics/planta-menos-siete.jpg": "sha256-1dvC4LWbCIPI4f1Xsm2nz/S0xaVa3fJgNJclPgWdR8Q=", "./comics/ramen-relampago.jpg": "sha256-bE0E+LK5unejaojEAq70FpEXUz7Yawonk5Q8HRpethQ=", "./comics/ultimo-asalto.jpg": "sha256-44juafpeR9FzHofDWt9hvkhwup2EyH0mP+KXiosYGtQ=", "./comics/una-bala-de-agua.jpg": "sha256-kfBig7fj3gf/0IuOmai4PClxzLkZshpfPSEaDBX88dE=", "./iconos/180.png": "sha256-/mQOK0gJt7Bsyvq1ZPVnw7TKffFVGt2qDYdTZLKoh54=", "./iconos/192.png": "sha256-d78XUOp6vyUBXQHVKUhdCgxYlBwysCB9pmZv+wxEj6s=", "./iconos/512.png": "sha256-BwwwLiwYAbAoSgJFVbx94iDXd5YG31PQ/2lQVsEiFh4=", "./pliegue-entero.svg": "sha256-jGqDQPqWslUT4GQyQpvkB5SotxCm8EP+vsl69cxhUmE=", "./pliegue.svg": "sha256-SVzNARbduTycP6ndfxbNfk3DpAqNaNBeJ3XnOOvsjBg=", "./src/app.js": "sha256-DPfWoPJxUcBNs6SfFfQAftg6H/MKGSiI5ymRjd/P6Fc=", "./src/appearance.js": "sha256-iQU9gIPZAEQHii5zqJvca8loyvC3SrpBWviKkSoclEI=", "./src/atmosphere.js": "sha256-QVTRfJHJdnOqzi9ayGQ37q0SteNAZjyraf432z2YHQE=", "./src/audio-engine.js": "sha256-GWEvX65dGDXdUSiQKkQAyGqV+jJUs7ETbOe2fY63CrU=", "./src/backend.js": "sha256-PQV/DxfrpeMbWq48NhX/JxB/0QKnAwbfk2KRBGJ18Rs=", "./src/balloon-svg.js": "sha256-df12ACZ+0qdP5M98+uExKwotlNYJ8xgunn+bv4FwMfQ=", "./src/cbx-package.js": "sha256-wbXlUFJ6+gf2aWqbKQePNIEH8fNqJ3FeKykygh2Omec=", "./src/cinema.js": "sha256-aKhLMHGA+7Tk14IwmDLtXZ7/02e9o4qQ2AlASTIFpXI=", "./src/diagnostics.js": "sha256-WqkG3Bzrh6kd9YlbkpFnQ7JOpBlNaQsF7YlD8XOScs0=", "./src/exporter.js": "sha256-8brV+28BckGMWpoK2uDadL/gyxKa5kPZdurNv61DQwg=", "./src/inspector.js": "sha256-VZKwtP/A0wSGiCDRa2nKKtqS9VUy25Ca1nd75G4MiJ8=", "./src/language.js": "sha256-NKzhqu4P4tjDEDmMgQIKDaZY1/a8ObBe0Ro2SlQF7bE=", "./src/lettering.js": "sha256-Z/tme+yvW7fcgj2pxNMAY8bSvKM0fG1AdXF4bbDPfDg=", "./src/navigation.js": "sha256-zuVDZoWD2KpDil5TmIr9xc6A28pIeFue61r9e8j/hYM=", "./src/page-renderer.js": "sha256-lZx4KGbsIySMBPLRF0dvhYdyjDC2Olkkattl6zlrIAM=", "./src/panel-renderer.js": "sha256-6SnsIj2R5bD270fC/tPDeZLcXXDhcc6we32HKHIjGN0=", "./src/popup-mechanics.js": "sha256-X+GeYV7fijXvygpN2HcPeWzW4CCDbXfimE6ZwbpPdIQ=", "./src/reading-controls.js": "sha256-T39XmLlOUFqQcDBTDlg4Uq+lVpwuboOI3AffZZVwru8=", "./src/search.js": "sha256-VNAwTJxax0f3lBMsZ0nfiHTVM3JjtpcCtuwGrRXuGrQ=", "./src/stage-renderer.js": "sha256-f3u6e6jdwYDQS7dNswomtYnHfDCHGbBaHE6xcJz3VEI=", "./src/store.js": "sha256-rOWeFP/iDTtzm92rFmFj6qxQN0VwwVzCjSNkZqp08Cg=", "./src/strings.js": "sha256-A2O+Q14vvbs0gP+JoJmHy8L8BAzeMR0c4kSCmtIQWXQ=", "./src/video-layer.js": "sha256-N+fQm15w51cnkZOH2etlFBK30wqf9mM9uHIzx+LaZOQ=", "./src/viewport-fit.js": "sha256-HuFCFT+vo3GV/IIcXZFL20ndjWDuZ4mt/a3usmm0wMU=", "./src/web-library.js": "sha256-8u91fPSRCQ61566S+kZlnPlk42rYMCVFAAz8EwnVwUI=", "./src/widget-bridge.js": "sha256-9uWX7K7PnfXMtLnLcDOmoedDFPTgkR3EElqRbpJRFoA=", "./styles/balloons.css": "sha256-s6SQjR/7kJ1meOWPe92aSptMyjt6XJiR2fVSt2c61jw=", "./styles/choices.css": "sha256-gwZi8KLfMYAaq5tFXHZ0UefJavaYLZWF3vtX8vH+HiU=", "./styles/main.css": "sha256-8GJri9xHscVyfMwi0faMcy20kzrq8nkRAuFur6JZOaQ=", "./styles/stage.css": "sha256-kNW75Qiawk3grAtqfLV+Vk8DBeFweQmimBBGde+ZC4s=", "./updates.js": "sha256-3Clhal39D8WKh4gABZXGouk6JRnyCz8mn19fO2wBjx8="};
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
