/**
 * Environmental Atmosphere Engine:
 * - Ambilight radial background glow
 * - Lightweight 60fps Canvas particles (rain, snow, embers, fog)
 * - 2.5D Parallax depth driver (mouse + mobile gyroscope)
 * - Narrative Haptics (Web Vibration API / Android)
 */

const HAPTIC_PRESETS = {
  none: null,
  light_tap: [18],
  heavy_impact: [70, 30, 110],
  heartbeat: [35, 90, 45, 380, 35, 90, 45],
  rumble: [60, 25, 60, 25, 90],
};

export function triggerHaptics(hapticsConfig) {
  if (!hapticsConfig || typeof navigator === "undefined" || !navigator.vibrate) return;
  if (Array.isArray(hapticsConfig)) {
    navigator.vibrate(hapticsConfig);
    return;
  }
  const pat = HAPTIC_PRESETS[hapticsConfig];
  if (pat) navigator.vibrate(pat);
}

export function applyAmbilight(el, atmosphere) {
  if (!el) return;
  const ambi = atmosphere?.ambilight;
  if (ambi === false) {
    el.style.background = "transparent";
    return;
  }
  const color = typeof ambi === "string" ? ambi : "#0f2942";
  el.style.background = `radial-gradient(circle at 50% 45%, ${color} 0%, rgba(5, 7, 14, 0.94) 72%, #05070e 100%)`;
}

export class ParticleController {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.mode = "none";
    this.particles = [];
    this.raf = 0;
  }

  setMode(mode = "none") {
    if (this.mode === mode && this.raf) return;
    this.mode = mode || "none";
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    if (!this.ctx) return;

    this.resize();
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (this.mode === "none") return;

    const count = this.mode === "rain" ? 95 : this.mode === "fog" ? 18 : 55;
    this.particles = Array.from({ length: count }, () => this.spawn(true));
    const loop = () => {
      this.step();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  spawn(randomY = false) {
    const w = this.canvas.width || 1280;
    const h = this.canvas.height || 720;
    return {
      x: Math.random() * w,
      y: randomY ? Math.random() * h : this.mode === "embers" ? h + 10 : -15,
      vx: this.mode === "rain" ? -2.2 : this.mode === "fog" ? 0.35 : (Math.random() - 0.5) * 0.8,
      vy:
        this.mode === "rain"
          ? 12 + Math.random() * 8
          : this.mode === "embers"
            ? -(1 + Math.random() * 1.8)
            : this.mode === "fog"
              ? 0.08
              : 1.2 + Math.random() * 1.4,
      size:
        this.mode === "rain"
          ? 14 + Math.random() * 12
          : this.mode === "fog"
            ? 90 + Math.random() * 120
            : 2 + Math.random() * 2.5,
      alpha: this.mode === "fog" ? 0.06 + Math.random() * 0.06 : 0.25 + Math.random() * 0.45,
    };
  }

  step() {
    this.resize();
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.clearRect(0, 0, w, h);

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;

      if (p.y > h + 30 || p.y < -40 || p.x < -140 || p.x > w + 140) {
        this.particles[i] = this.spawn(false);
        continue;
      }

      if (this.mode === "rain") {
        ctx.strokeStyle = `rgba(125, 211, 252, ${p.alpha})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + p.vx * 1.3, p.y + p.size);
        ctx.stroke();
      } else if (this.mode === "snow") {
        ctx.fillStyle = `rgba(241, 245, 249, ${p.alpha})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (this.mode === "embers") {
        ctx.fillStyle = `rgba(251, 146, 60, ${p.alpha})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (this.mode === "fog") {
        const grad = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, p.size);
        grad.addColorStop(0, `rgba(148, 163, 184, ${p.alpha})`);
        grad.addColorStop(1, "rgba(148, 163, 184, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }
}

export function attachParallax(container) {
  const onMove = (ev) => {
    const layers = container.querySelectorAll("[data-parallax]");
    if (layers.length === 0) return;
    const rect = container.getBoundingClientRect();
    const nx = ((ev.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
    const ny = ((ev.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
    for (const el of layers) {
      const depth = Number(el.dataset.parallax || 0);
      const tx = nx * depth * 18;
      const ty = ny * depth * 14;
      el.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${1 + Math.abs(depth) * 0.08})`;
    }
  };
  container.addEventListener("pointermove", onMove);
  return () => container.removeEventListener("pointermove", onMove);
}
