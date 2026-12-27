import { t } from "./src/strings.js";

const current = document.querySelector('meta[name="cbx-version"]').content;

// En la app Android los archivos ya son locales.
if ("serviceWorker" in navigator && location.hostname !== "cbx.local" && /^[a-f0-9]{16}$/.test(current)) {
  const service = navigator.serviceWorker;
  const notice = document.getElementById("reader-update");
  const later = document.getElementById("update-later");
  const now = document.getElementById("update-now");
  let offered, dismissed, checking, registration;
  let message = "updateReady";

  function translate() {
    notice.querySelector("span").textContent = t(message);
    later.textContent = t("updateLater");
    now.textContent = t("updateNow");
  }
  new MutationObserver(translate).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  later.onclick = () => {
    dismissed = offered;
    notice.hidden = true;
  };
  now.onclick = async () => {
    now.disabled = true;
    if (await window.cbxWeb?.prepareUpdate?.().catch(() => false)) {
      location.reload();
    } else {
      message = "updateDeferred";
      translate();
      now.disabled = false;
    }
  };

  function checkController() {
    const worker = service.controller;
    if (!worker) return;
    const channel = new MessageChannel();
    const timeout = setTimeout(() => channel.port1.close(), 3000);
    channel.port1.onmessage = ({ data: version }) => {
      clearTimeout(timeout);
      channel.port1.close();
      if (worker !== service.controller || !/^[a-f0-9]{16}$/.test(version)) return;
      offered = version;
      translate();
      notice.hidden = version === current || version === dismissed;
    };
    worker.postMessage("cbx-version", [channel.port2]);
  }

  // También si otra pestaña instaló la nueva copia mientras esta dormía.
  service.addEventListener("controllerchange", checkController);
  async function check() {
    if (document.hidden) return;
    checkController();
    if (checking || !navigator.onLine) return;
    checking = true;
    try {
      if (!registration) {
        registration = await service.register("./sw.js", { updateViaCache: "none" });
      }
      if (!registration.installing) await registration.update();
    } catch { /* Sin conexión: no interrumpir la copia que ya funciona. */ }
    finally { checking = false; }
  }
  addEventListener("pageshow", check);
  addEventListener("online", check);
  addEventListener("focus", check);
  document.addEventListener("visibilitychange", check);
  if (document.readyState === "complete") check();
}
