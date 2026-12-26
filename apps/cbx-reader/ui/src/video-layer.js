import { label } from "./reading-controls.js";
import { assetUrl } from "./backend.js";

/**
 * Renders a CBX VideoLayer supporting:
 * - loop (cinemagraph)
 * - once (plays on focus and holds last frame)
 * - pingpong (oscillates forward/backward)
 * - scrub (pointer/touch drag scrubs currentTime frame-by-frame!)
 * - battery-saver static poster fallback
 */
export function createVideoLayerElement(layer, tabId, options = {}) {
  const { batterySaver = false, staticExport = false, isFocused = true } = options;
  const { locale, reducedMotion, initialValue, onPopupStateChange } = options;
  const wrap = document.createElement("div");
  wrap.className = `cbx-layer fit-${layer.fit || "cover"}`;
  if (layer.rect) {
    wrap.style.left = `${layer.rect.x}%`;
    wrap.style.top = `${layer.rect.y}%`;
    wrap.style.width = `${layer.rect.w}%`;
    wrap.style.height = `${layer.rect.h}%`;
  }

  const posterSrc = assetUrl(tabId, layer.poster);
  const showPoster = () => {
    const img = document.createElement("img");
    img.src = posterSrc;
    img.alt = layer.id;
    wrap.appendChild(img);
  };
  if (batterySaver || staticExport || (reducedMotion && layer.playback !== "scrub")) {
    showPoster();
    return wrap;
  }

  const video = document.createElement("video");
  video.src = assetUrl(tabId, layer.src);
  video.poster = posterSrc;
  video.playsInline = true;
  video.preload = "metadata";
  video.muted = layer.muted !== false;
  video.volume = layer.volume ?? 0.8;

  const playback = layer.playback || "loop";
  wrap.appendChild(video);

  const onVideoError = () => {
    wrap._cleanup?.();
    wrap.replaceChildren();
    showPoster();
    if (playback === "scrub") {
      const note = document.createElement("span");
      note.className = "scrub-badge video-unavailable";
      note.textContent = label(locale, "noVideo");
      wrap.appendChild(note);
    }
  };
  video.addEventListener("error", onVideoError, { once: true });
  const releaseVideo = () => {
    video.removeEventListener("error", onVideoError);
    try {
      video.pause();
      video.removeAttribute("src");
      video.load();
    } catch {}
  };

  if (playback === "scrub") {
    const overlay = document.createElement("div");
    overlay.className = "scrub-overlay";
    overlay.tabIndex = 0;
    overlay.setAttribute("role", "slider");
    overlay.setAttribute("aria-label", label(locale, "scrub"));
    overlay.setAttribute("aria-orientation", layer.scrubAxis === "y" ? "vertical" : "horizontal");
    overlay.setAttribute("aria-valuemin", "0");
    overlay.setAttribute("aria-valuemax", "100");
    overlay.setAttribute("aria-valuenow", "0");
    overlay.innerHTML = `
      <div class="scrub-badge">${layer.scrubAxis === "y" ? "↕" : "⇄"} ${label(locale, "scrub")}</div>
      <div class="scrub-bar-track"><div class="scrub-bar-fill"></div></div>
    `;
    const fill = overlay.querySelector(".scrub-bar-fill");
    const axis = layer.scrubAxis || "x";
    let dragging = false;
    let progress = 0;
    let rafId = 0;

    const commitTime = () => {
      rafId = 0;
      if (Number.isFinite(video.duration) && video.duration > 0) {
        video.currentTime = progress * video.duration;
      }
    };

    const setProgress = (tRaw) => {
      const t = Math.max(0, Math.min(1, tRaw));
      progress = t;
      const pct = (t * 100).toFixed(1);
      fill.style.width = `${pct}%`;
      overlay.setAttribute("aria-valuenow", String(Math.round(t * 100)));
      if (Number.isFinite(video.duration) && video.duration > 0) {
        if (!rafId) rafId = requestAnimationFrame(commitTime);
      }
    };

    const save = () => onPopupStateChange?.(layer.id, progress);
    const restore = () => setProgress(progress);
    setProgress(Number.isFinite(initialValue) ? initialValue : 0);
    video.addEventListener("loadedmetadata", restore);
    const updateFromPointer = (ev) => {
      const rect = overlay.getBoundingClientRect();
      const raw =
        axis === "y"
          ? (ev.clientY - rect.top) / Math.max(1, rect.height)
          : (ev.clientX - rect.left) / Math.max(1, rect.width);
      setProgress(raw);
    };

    overlay.addEventListener("pointerdown", (ev) => {
      ev.stopPropagation();
      dragging = true;
      overlay.setPointerCapture(ev.pointerId);
      updateFromPointer(ev);
    });
    overlay.addEventListener("pointermove", (ev) => {
      if (!dragging) return;
      ev.stopPropagation();
      updateFromPointer(ev);
    });
    overlay.addEventListener("touchstart", (ev) => ev.stopPropagation(), { passive: true });
    overlay.addEventListener("touchend", (ev) => ev.stopPropagation(), { passive: true });
    overlay.addEventListener("keydown", (ev) => {
      const steps = { ArrowRight: 0.1, ArrowLeft: -0.1, ArrowUp: 0.1, ArrowDown: -0.1 };
      if (!Object.hasOwn(steps, ev.key) && ev.key !== "Home" && ev.key !== "End") return;
      ev.preventDefault();
      ev.stopPropagation();
      setProgress(ev.key === "Home" ? 0 : ev.key === "End" ? 1 : progress + steps[ev.key]);
      save();
    });
    const endDrag = () => {
      if (dragging) save();
      dragging = false;
    };
    overlay.addEventListener("pointerup", endDrag);
    overlay.addEventListener("pointercancel", endDrag);
    overlay.addEventListener("lostpointercapture", endDrag);
    overlay.addEventListener("wheel", ev => {
      if (ev.ctrlKey || !ev.deltaY) return;
      ev.preventDefault();
      ev.stopPropagation();
      setProgress(progress + Math.sign(ev.deltaY) * 0.08);
      save();
    }, { passive: false });

    wrap.appendChild(overlay);
    wrap._cleanup = () => {
      video.removeEventListener("loadedmetadata", restore);
      if (rafId) cancelAnimationFrame(rafId);
      releaseVideo();
    };
    return wrap;
  }

  // Pause motion and sound when its panel leaves the viewport, including scroll mode.
  let visible = isFocused;
  let observer;
  const observe = (resume, pause = () => video.pause()) => {
    if (!isFocused) return;
    if (typeof IntersectionObserver === "undefined") return resume();
    visible = false;
    observer = new IntersectionObserver(([entry]) => {
      if (visible === entry.isIntersecting) return;
      visible = entry.isIntersecting;
      if (visible) resume();
      else pause();
    });
    observer.observe(wrap);
  };
  const play = () => video.play().catch(() => {});
  if (playback === "loop") {
    video.loop = true;
    observe(play);
    wrap._cleanup = releaseVideo;
  } else if (playback === "once") {
    video.loop = false;
    observe(() => { if (!video.ended) play(); });
    wrap._cleanup = releaseVideo;
  } else if (playback === "pingpong") {
    let reverse = false;
    let raf = 0;
    let lastTs = 0;
    const step = (ts) => {
      if (!visible) return;
      if (!lastTs) lastTs = ts;
      const dt = (ts - lastTs) / 1000;
      lastTs = ts;
      if (Number.isFinite(video.duration) && video.duration > 0) {
        if (reverse) {
          video.currentTime = Math.max(0, video.currentTime - dt);
          if (video.currentTime <= 0.02) {
            reverse = false;
            video.play().catch(() => {});
            return;
          }
        }
      }
      raf = requestAnimationFrame(step);
    };
    video.addEventListener("ended", () => {
      reverse = true;
      lastTs = 0;
      raf = requestAnimationFrame(step);
    });
    observe(() => {
      if (reverse) {
        lastTs = 0;
        raf = requestAnimationFrame(step);
      } else play();
    }, () => {
      video.pause();
      cancelAnimationFrame(raf);
    });
    wrap._cleanup = () => {
      cancelAnimationFrame(raf);
      releaseVideo();
    };
  }

  const cleanup = wrap._cleanup || releaseVideo;
  wrap._cleanup = () => {
    observer?.disconnect();
    visible = false;
    cleanup();
  };
  return wrap;
}
