import { label } from "./reading-controls.js";
import { assetUrl, widgetHtml } from "./backend.js";

/**
 * Pure allowlist validator exported for unit testing (`node --test`).
 */
export function filterAllowedWidgetState(narrativeState, allowedStateKeys = []) {
  const allowed = new Set(allowedStateKeys);
  const filtered = {};
  for (const key of allowed) {
    if (Object.prototype.hasOwnProperty.call(narrativeState, key)) {
      filtered[key] = narrativeState[key];
    }
  }
  return filtered;
}

export function isWidgetStateMutationAllowed(key, allowedStateKeys = []) {
  return Array.isArray(allowedStateKeys) && allowedStateKeys.includes(key);
}

/**
 * Zero-Trust CBXBridge sandbox host for HTML/JS mini-experiences (`<iframe sandbox="allow-scripts">`).
 */
export function createWidgetLayerElement(layer, tabId, ctx) {
  const {
    locale,
    localePack,
    narrativeState,
    staticExport = false,
    onSetState,
    onPlaySfx,
    onHaptic,
    onComplete,
  } = ctx;

  if (staticExport) {
    const fallback = document.createElement("div");
    fallback.className = "cbx-layer fit-cover";
    if (layer.rect) {
      fallback.style.left = `${layer.rect.x}%`;
      fallback.style.top = `${layer.rect.y}%`;
      fallback.style.width = `${layer.rect.w}%`;
      fallback.style.height = `${layer.rect.h}%`;
    }
    const img = document.createElement("img");
    img.src = assetUrl(tabId, layer.poster);
    img.alt = layer.id;
    fallback.appendChild(img);
    return fallback;
  }

  const iframe = document.createElement("iframe");
  iframe.className = "widget-frame";
  iframe.title = label(locale, "widget") + " · " + layer.id;
  iframe.setAttribute("sandbox", "allow-scripts");
  iframe.setAttribute("referrerpolicy", "no-referrer");
  // El lector web incrusta el documento con su propia política de red.
  const sealed = widgetHtml(tabId, layer.entry);
  if (sealed !== null) iframe.srcdoc = sealed;
  else iframe.src = assetUrl(tabId, layer.entry);

  if (layer.rect) {
    iframe.style.left = `${layer.rect.x}%`;
    iframe.style.top = `${layer.rect.y}%`;
    iframe.style.width = `${layer.rect.w}%`;
    iframe.style.height = `${layer.rect.h}%`;
  } else {
    iframe.style.inset = "0";
    iframe.style.width = "100%";
    iframe.style.height = "100%";
  }

  const sendInit = () => {
    const widgetStrings = {};
    for (const [k, v] of Object.entries(localePack?.strings || {})) {
      if (k.startsWith("widget.")) {
        widgetStrings[k] = typeof v === "string" ? v : v.text;
      }
    }
    iframe.contentWindow?.postMessage(
      {
        cbxBridge: "1.0",
        type: "cbx:init",
        payload: {
          locale,
          theme: "dark",
          params: layer.params || {},
          state: filterAllowedWidgetState(narrativeState, layer.allowedStateKeys),
          strings: widgetStrings,
        },
      },
      "*"
    );
  };

  iframe.addEventListener("load", sendInit);

  const onMessage = (ev) => {
    if (ev.source !== iframe.contentWindow) return;
    const msg = ev.data;
    if (!msg || msg.cbxBridge !== "1.0") return;
    const payload = msg.payload || {};

    switch (msg.type) {
      case "cbx:set_state":
        if (isWidgetStateMutationAllowed(payload.key, layer.allowedStateKeys)) {
          // El estado guardado solo admite escalares; otro tipo impediría guardar la partida.
          const v = payload.value;
          if (typeof v === "boolean" || typeof v === "string" || Number.isFinite(v)) onSetState?.(payload.key, v);
        }
        break;
      case "cbx:play_sfx":
        if (typeof payload.src === "string") {
          onPlaySfx?.(payload.src, Math.max(0, Math.min(1, Number(payload.volume ?? 0.85) || 0)));
        }
        break;
      case "cbx:haptic":
        onHaptic?.(payload.pattern);
        break;
      case "cbx:complete":
        onComplete?.(payload);
        break;
    }
  };

  window.addEventListener("message", onMessage);
  iframe._cleanup = () => window.removeEventListener("message", onMessage);
  return iframe;
}
