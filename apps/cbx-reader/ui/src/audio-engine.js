import { assetUrl, playBasicEffect } from "./backend.js";
import { evaluateCondition } from "./store.js";

/**
 * Pure range selector exported for unit testing (`node --test`).
 */
export function selectActiveAudioTracks(tracks = [], beatIndex = 0, narrativeState = {}) {
  return tracks.filter(
    (tr) =>
      beatIndex >= tr.startBeat &&
      beatIndex <= tr.endBeat &&
      evaluateCondition(tr.condition, narrativeState)
  );
}

/**
 * Computes a unique session-scoped key so two tabs with the same track ID and different
 * audio sources never collide or reuse stale audio elements (E2).
 */
export function computeTrackInstanceKey(tabId, track) {
  return `${tabId}::${track.id}::${track.src}`;
}

// La transición y su golpe arrancan en el mismo fotograma. No esperamos
// indefinidamente una descarga lenta, un formato incompatible o un WebView sin audio.
export function onStageReady(stage, sounds, play) {
  const images = Array.from(stage.querySelectorAll(".cbx-layer img"), img => img.decode?.());
  const animations = (stage.getAnimations?.({ subtree: true }) || []).filter(a => a.playState === "running");
  animations.forEach(a => a.pause());
  stage.style.visibility = "hidden";
  let cancelled = false, frame;
  const reveal = () => {
    stage.style.visibility = "";
    animations.forEach(a => { if (a.playState === "paused") a.play(); });
  };
  // El límite desbloquea la vista, nunca dispara el golpe antes de la imagen.
  const deadline = setTimeout(reveal, 200);
  Promise.allSettled([...images, ...sounds]).then(() => {
    if (cancelled) return;
    clearTimeout(deadline);
    frame = requestAnimationFrame(() => {
      if (cancelled) return;
      reveal();
      play();
    });
  });
  return () => {
    cancelled = true;
    clearTimeout(deadline);
    if (frame != null) cancelAnimationFrame(frame);
  };
}

/**
 * Web Audio API 3-bus engine (Master, Ambient, SFX) with seamless continuity
 * across pages/panels and smooth linear crossfades when entering/leaving ranges.
 */
export class CbxAudioEngine {
  constructor(onError = () => {}) {
    this.output = "web";
    this.onError = onError;
    this.ctx = null;
    this.masterGain = null;
    this.ambientGain = null;
    this.sfxGain = null;
    // Keyed by `${tabId}::${track.id}::${track.src}`
    this.activeTracks = new Map();
    this.effects = new Map();
    this.volumes = { master: 0.85, ambient: 0.8, sfx: 0.9, muted: false };
    this.lastSyncArgs = null;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.ambientGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();

      this.ambientGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.applyVolumes();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlockFromGesture() {
    if (this.output !== "web") return;
    if (this.ctx?.state === "suspended") this.ctx.resume().catch(() => {});
    if (this.lastSyncArgs) {
      const { tabId, tracks, beatIndex, narrativeState } = this.lastSyncArgs;
      this.syncTracks(tabId, tracks, beatIndex, narrativeState);
    }
  }

  setVolumes(vols) {
    this.volumes = { ...this.volumes, ...vols };
    this.applyVolumes();
  }

  applyVolumes() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const m = this.volumes.muted ? 0 : this.volumes.master;
    this.masterGain.gain.setTargetAtTime(m, now, 0.04);
    this.ambientGain.gain.setTargetAtTime(this.volumes.ambient, now, 0.04);
    this.sfxGain.gain.setTargetAtTime(this.volumes.sfx, now, 0.04);
  }

  syncTracks(tabId, tracks = [], beatIndex = 0, narrativeState = {}) {
    if (this.output !== "web") return [];
    this.lastSyncArgs = { tabId, tracks, beatIndex, narrativeState };
    const desired = selectActiveAudioTracks(tracks, beatIndex, narrativeState);
    if (!desired.length && !this.activeTracks.size) return [];
    try {
      return this.syncActiveTracks(tabId, desired);
    } catch (error) {
      this.stopAll();
      this.output = "silent";
      this.onError(error);
      return [];
    }
  }

  syncActiveTracks(tabId, desired) {
    const desiredKeys = new Set(desired.map((t) => computeTrackInstanceKey(tabId, t)));
    const ctx = this.ensureContext();

    // Fade out tracks that left range or belong to another tab/source
    for (const [key, entry] of this.activeTracks.entries()) {
      if (!desiredKeys.has(key)) {
        const fadeSec = Math.max(0.12, (entry.track.fadeOutMs ?? 1500) / 1000);
        if (ctx && entry.gainNode) {
          const now = ctx.currentTime;
          entry.gainNode.gain.cancelScheduledValues(now);
          entry.gainNode.gain.setValueAtTime(entry.gainNode.gain.value, now);
          entry.gainNode.gain.linearRampToValueAtTime(0, now + fadeSec);
        }
        clearTimeout(entry.fadeTimer);
        entry.fadeTimer = setTimeout(() => {
          entry.audioEl.pause();
          entry.audioEl.src = "";
          try {
            entry.sourceNode?.disconnect();
            entry.gainNode?.disconnect();
          } catch {}
          this.activeTracks.delete(key);
        }, fadeSec * 1000 + 80);
      }
    }

    // Start new tracks smoothly; keep matching session+id+src tracks uninterrupted!
    for (const track of desired) {
      const key = computeTrackInstanceKey(tabId, track);
      const existing = this.activeTracks.get(key);
      if (existing) {
        if (existing.fadeTimer) {
          clearTimeout(existing.fadeTimer);
          existing.fadeTimer = null;
          if (ctx && existing.gainNode) {
            const now = ctx.currentTime;
            existing.gainNode.gain.cancelScheduledValues(now);
            existing.gainNode.gain.linearRampToValueAtTime(
              track.volume ?? 0.7,
              now + (track.fadeInMs ?? 1000) / 1000
            );
          }
        }
        if (existing.audioEl.paused) {
          existing.audioEl.play().catch(() => {});
        }
        continue;
      }

      const audioEl = new Audio(assetUrl(tabId, track.src));
      audioEl.crossOrigin = "anonymous";
      audioEl.loop = track.loop !== false;

      let sourceNode = null;
      let gainNode = null;
      if (ctx) {
        sourceNode = ctx.createMediaElementSource(audioEl);
        gainNode = ctx.createGain();
        const now = ctx.currentTime;
        const fadeSec = Math.max(0.1, (track.fadeInMs ?? 1500) / 1000);
        gainNode.gain.setValueAtTime(0.0001, now);
        gainNode.gain.linearRampToValueAtTime(track.volume ?? 0.7, now + fadeSec);
        sourceNode.connect(gainNode);
        gainNode.connect(this.ambientGain);
      } else {
        audioEl.volume = track.volume ?? 0.7;
      }

      audioEl.play().catch(() => {});
      this.activeTracks.set(key, {
        audioEl,
        sourceNode,
        gainNode,
        track,
        tabId,
        fadeTimer: null,
      });
    }

    return desired.map((t) => t.id);
  }

  stopTab(tabId) {
    this.clearEffects(tabId);
    for (const [key, entry] of this.activeTracks.entries()) {
      if (entry.tabId === tabId) {
        clearTimeout(entry.fadeTimer);
        entry.audioEl.pause();
        entry.audioEl.src = "";
        try {
          entry.sourceNode?.disconnect();
          entry.gainNode?.disconnect();
        } catch {}
        this.activeTracks.delete(key);
      }
    }
    if (this.lastSyncArgs?.tabId === tabId) {
      this.lastSyncArgs = null;
    }
  }

  clearEffects(tabId) {
    for (const [key, effect] of this.effects) {
      if (effect.tabId === tabId) this.effects.delete(key);
    }
  }

  // Sólo efectos cortos y cercanos. Compartir la decodificación entre precarga
  // y entrada evita abrir un reproductor por golpe en el instante de la acción.
  prepareEffect(tabId, relSrc) {
    if (!relSrc || this.output !== "web" || this.volumes.muted) return;
    const key = JSON.stringify([tabId, relSrc]);
    if (this.effects.has(key)) return this.effects.get(key).ready;
    let ctx;
    try { ctx = this.ensureContext(); } catch { return; }
    if (!ctx?.decodeAudioData || !ctx.createBufferSource) return;
    if (this.effects.size >= 6) this.effects.delete(this.effects.keys().next().value);
    const entry = { tabId };
    entry.ready = Promise.resolve().then(async () => {
      const url = assetUrl(tabId, relSrc);
      if (!url) return;
      const response = await fetch(url);
      // Si no conocemos el tamaño o es grande, conservamos la reproducción en streaming.
      const size = Number(response.headers.get("content-length"));
      if (!response.ok || !(size > 0 && size <= 256 * 1024)) return response.body?.cancel();
      entry.buffer = await ctx.decodeAudioData(await response.arrayBuffer());
    }).catch(() => {}); // Algunos protocolos nativos sólo funcionan con <audio>.
    this.effects.set(key, entry);
    return entry.ready;
  }

  playSpotSfx(tabId, relSrc, volume = 0.85) {
    if (!relSrc || this.volumes.muted || this.output === "silent") return;
    const level = Math.min(1, Math.max(0, volume * this.volumes.master * this.volumes.sfx));
    if (!level) return;
    if (this.output === "effects") {
      playBasicEffect(tabId, relSrc, level).catch(this.onError);
      return;
    }
    try {
      this.playWebEffect(tabId, relSrc, volume);
    } catch (error) {
      this.onError(error);
    }
  }

  playWebEffect(tabId, relSrc, volume) {
    const ctx = this.ensureContext();
    const buffer = this.effects.get(JSON.stringify([tabId, relSrc]))?.buffer;
    if (ctx && buffer) {
      const src = ctx.createBufferSource();
      const gain = ctx.createGain();
      src.buffer = buffer;
      gain.gain.value = volume;
      src.connect(gain);
      gain.connect(this.sfxGain);
      src.onended = () => { src.disconnect(); gain.disconnect(); };
      src.start();
      return;
    }
    const audio = new Audio(assetUrl(tabId, relSrc));
    audio.crossOrigin = "anonymous";
    if (ctx) {
      const src = ctx.createMediaElementSource(audio);
      const g = ctx.createGain();
      g.gain.value = volume;
      src.connect(g);
      g.connect(this.sfxGain);
      audio.addEventListener("ended", () => {
        try {
          src.disconnect();
          g.disconnect();
        } catch {}
      });
    } else {
      audio.volume = volume * this.volumes.sfx * this.volumes.master;
    }
    audio.play().catch(this.onError);
  }

  stopAll() {
    this.effects.clear();
    for (const entry of this.activeTracks.values()) {
      clearTimeout(entry.fadeTimer);
      entry.audioEl.pause();
      entry.audioEl.src = "";
      try {
        entry.sourceNode?.disconnect();
        entry.gainNode?.disconnect();
      } catch {}
    }
    this.activeTracks.clear();
    this.lastSyncArgs = null;
  }
}
