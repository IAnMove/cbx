import { diagnostic } from "./diagnostics.js";
import { COLUMN_RATIO, TEXT_AREA, anchorBox, balloonShape, letterSize, sfxColors } from "./lettering.js";
import { assetUrl, exportComicStatic, saveFileDialog } from "./backend.js";
import { evaluateCondition, resolveLocalizedEntry } from "./store.js";

function loadImageStrict(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(diagnostic("assetError", url)));
    img.src = url;
  });
}

/**
 * Pure geometry helper preserving `cover`, `contain`, or `fill` aspect ratio (E3).
 */
export function computeFittedDrawRect(imgW, imgH, destX, destY, destW, destH, fit = "cover") {
  if (!imgW || !imgH || fit === "fill") {
    return { sx: 0, sy: 0, sw: imgW, sh: imgH, dx: destX, dy: destY, dw: destW, dh: destH };
  }
  const imgRatio = imgW / imgH;
  const boxRatio = destW / destH;
  if (fit === "contain") {
    if (imgRatio > boxRatio) {
      const dh = destW / imgRatio;
      return {
        sx: 0,
        sy: 0,
        sw: imgW,
        sh: imgH,
        dx: destX,
        dy: destY + (destH - dh) / 2,
        dw: destW,
        dh,
      };
    }
    const dw = destH * imgRatio;
    return {
      sx: 0,
      sy: 0,
      sw: imgW,
      sh: imgH,
      dx: destX + (destW - dw) / 2,
      dy: destY,
      dw,
      dh: destH,
    };
  }
  // cover: crop source cleanly without stretching
  if (imgRatio > boxRatio) {
    const sw = imgH * boxRatio;
    return {
      sx: (imgW - sw) / 2,
      sy: 0,
      sw,
      sh: imgH,
      dx: destX,
      dy: destY,
      dw: destW,
      dh: destH,
    };
  }
  const sh = imgW / boxRatio;
  return {
    sx: 0,
    sy: (imgH - sh) / 2,
    sw: imgW,
    sh,
    dx: destX,
    dy: destY,
    dw: destW,
    dh: destH,
  };
}

function parseAspectSize(ratioStr, baseWidth) {
  const parts = String(ratioStr || "2:3").split(":").map(Number);
  if (parts.length === 2 && parts[0] > 0 && parts[1] > 0) {
    return { width: baseWidth, height: Math.round((baseWidth * parts[1]) / parts[0]) };
  }
  return { width: baseWidth, height: Math.round(baseWidth * 1.5) };
}

function fontFamilyFor(tab, b) {
  const font = (tab.manifest.fonts || []).find((f) => f.id === b.fontId);
  return [font && `"cbx-${tab.tabId}-${b.fontId}"`, font && JSON.stringify(font.family), '"Comic Neue", sans-serif'].filter(Boolean).join(", ");
}

const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}、。！？：；，．「」『』（）【】《》]/u;
const OPENING = /^[「『（【《〈［“‘(]/u;
const CLOSING = /^[、。！？：；，．」』）】》〉］”’…ーぁぃぅぇぉっゃゅょァィゥェォッャュョヵヶ・々,.!?)]/u;

// Canvas no aplica las reglas de salto de línea del navegador. Separamos los
// caracteres CJK sin introducir espacios ni partir los números y palabras latinas.
function letteringUnits(text) {
  const units = [];
  for (const word of text.split(/[ \t\r\n]+/).filter(Boolean)) {
    let unit = units.length ? " " : "";
    if (!CJK.test(word)) {
      units.push(unit + word);
      continue;
    }
    let previous = "";
    for (const ch of word) {
      if (previous && (CJK.test(previous) || CJK.test(ch)) &&
          !OPENING.test(previous) && !CLOSING.test(ch) && !/\p{Mark}/u.test(ch)) {
        units.push(unit);
        unit = "";
      }
      unit += ch;
      previous = ch;
    }
    units.push(unit);
  }
  return units;
}

function wrapLines(ctx, units, maxW) {
  const lines = [];
  for (const unit of units) {
    const joined = (lines.at(-1) || "") + unit;
    if (lines.length && ctx.measureText(joined).width <= maxW) lines[lines.length - 1] = joined;
    else lines.push(unit.trimStart());
  }
  return lines;
}

/** La misma rotulación del lector, dibujada en la lámina que se exporta. */
export function drawLettering(ctx, b, entry, panel, [sheetW, sheetH], family) {
  const kind = b.kind || "speech", style = b.style || {};
  const boxW = (panel.w * b.rect.w) / 100, boxH = (panel.h * b.rect.h) / 100;
  const [kx, ky] = TEXT_AREA[kind] || TEXT_AREA.speech;
  // El lienzo se mide en píxeles de impresión: el cuerpo se calcula como en una pantalla de 700 px.
  const unit = sheetW / 700;
  const letter = letterSize(700, sheetH / unit, kind) * unit;
  const padX = kind === "caption" ? letter * 1.1 : 0, padY = kind === "caption" ? letter * 0.72 : 0;
  const innerW = boxW * kx - padX, innerH = boxH * ky - padY;
  const leading = kind === "sfx" ? 1 : 1.18;
  const text = kind === "sfx" ? entry.text.toUpperCase() : entry.text;
  const units = letteringUnits(text);
  const layout = (size, column = innerW) => {
    ctx.font = `${kind === "whisper" ? "italic " : ""}700 ${size}px ${family}`;
    const lines = wrapLines(ctx, units, column);
    const w = Math.max(...lines.map((l) => ctx.measureText(l).width));
    return { size, lines, w, h: lines.length * size * leading, ok: w <= innerW && lines.length * size * leading <= innerH };
  };
  let fit = layout((kind === "sfx" ? innerH : letter) * (entry.fontSizeScale || 1));
  while (!fit.ok && fit.size > 8) fit = layout(fit.size * 0.95);
  const loose = kind !== "sfx" && kind !== "art_region";
  // Como en pantalla: mejor dos o tres líneas que una tira.
  for (let column = fit.w; loose && fit.ok && fit.w / fit.h > COLUMN_RATIO[kind] && column > fit.size * 3; column *= 0.93) {
    const taller = layout(fit.size, column);
    if (!taller.ok) break;
    if (taller.w < fit.w && taller.w <= column + 1) fit = taller;
  }
  let w = loose ? Math.min(boxW, (fit.w + padX) / kx) : boxW;
  const h = loose ? Math.min(boxH, (fit.h + padY) / ky) : boxH;
  if (loose && kind !== "caption") w = Math.min(boxW, Math.max(w, h * 1.3));
  const at = anchorBox(b.rect, panel.w, panel.h, w, h);

  ctx.save();
  ctx.translate(panel.x + at.x + w / 2, panel.y + at.y + h / 2);
  ctx.rotate(((style.rotation || 0) * Math.PI) / 180);
  ctx.translate(-w / 2, -h / 2);
  ctx.lineJoin = "round";
  if (loose) {
    const tip = Array.isArray(b.tailTip)
      ? [(panel.w * b.tailTip[0]) / 100 - at.x, (panel.h * b.tailTip[1]) / 100 - at.y] : null;
    const { d, dots } = balloonShape(kind, w, h, tip);
    const shapes = [new Path2D(d), ...dots.map((dot) => {
      const circle = new Path2D();
      circle.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
      return circle;
    })];
    ctx.fillStyle = style.bgColor || { caption: "#fef3c7", shout: "#fef08a" }[kind] || "#ffffff";
    ctx.strokeStyle = style.borderColor || "#0f172a";
    ctx.lineWidth = (style.borderWidth ?? 2.5) * unit;
    if (kind === "whisper") ctx.setLineDash([7 * unit, 5 * unit]);
    for (const shape of shapes) {
      ctx.fill(shape);
      ctx.stroke(shape);
    }
    ctx.setLineDash([]);
  }
  ctx.font = `${kind === "whisper" ? "italic " : ""}700 ${fit.size}px ${family}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = style.align || (kind === "caption" ? "left" : "center");
  const x = ctx.textAlign === "left" ? (w - fit.w) / 2 : ctx.textAlign === "right" ? (w + fit.w) / 2 : w / 2;
  fit.lines.forEach((line, i) => {
    const y = h / 2 + (i - (fit.lines.length - 1) / 2) * fit.size * leading;
    if (kind === "sfx") {
      const { fill, outline, depth } = sfxColors(style);
      ctx.lineWidth = fit.size * 0.17;
      for (const [color, off] of [[depth, 0.055], [outline, 0]]) {
        ctx.strokeStyle = color;
        ctx.strokeText(line, x + fit.size * off, y + fit.size * off);
      }
      ctx.fillStyle = fill;
    } else ctx.fillStyle = style.textColor || "#0f172a";
    ctx.fillText(line, x, y);
  });
  ctx.restore();
}

/**
 * Composes every page of the active comic onto an offscreen canvas using:
 * - Exact page/panel aspect ratios and `cover` / `contain` / `fill` image fitting
 * - Video & Widget static `poster` images
 * - Strict asset load failure reporting: aborts before replacing the destination file if
 *   any mandatory image fails to load (E3).
 */
export async function exportActiveComic(tab, format, onToast) {
  const ext = format === "pdf" ? "pdf" : "cbz";
  const defaultName = `${tab.manifest.metadata.title.replace(/[^a-zA-Z0-9_-]/g, "_")}_${tab.locale}.${ext}`;
  const outPath = await saveFileDialog(defaultName, [
    { name: ext.toUpperCase(), extensions: [ext] },
  ]);
  if (!outPath) return;

  onToast?.(diagnostic("rendering", tab.timeline.pages.length, tab.locale.toUpperCase()));

  const renderedPages = [];
  const failedAssets = [];
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");

  for (let i = 0; i < tab.timeline.pages.length; i++) {
    const pg = tab.timeline.pages[i];
    const dims = pg.synthetic
      ? parseAspectSize(pg.panels?.[0]?.panel?.aspectRatio || "16:9", 1600)
      : parseAspectSize(tab.manifest.reading?.pageAspectRatio || "2:3", 1200);
    const { width, height } = dims;
    canvas.width = width;
    canvas.height = height;

    ctx.fillStyle = pg.background || "#090d16";
    ctx.fillRect(0, 0, width, height);

    for (const rp of pg.panels) {
      if (!evaluateCondition(rp.panel.condition, tab.narrativeState)) continue;
      const frame = rp.frame;
      const fx = (frame.rect.x / 100) * width;
      const fy = (frame.rect.y / 100) * height;
      const fw = (frame.rect.w / 100) * width;
      const fh = (frame.rect.h / 100) * height;

      ctx.save();
      if (frame.points?.length >= 3) {
        ctx.beginPath();
        frame.points.forEach(([px, py], idx) => {
          const ax = (px / 100) * width;
          const ay = (py / 100) * height;
          if (idx === 0) ctx.moveTo(ax, ay);
          else ctx.lineTo(ax, ay);
        });
        ctx.closePath();
        ctx.clip();
      } else {
        ctx.beginPath();
        ctx.rect(fx, fy, fw, fh);
        ctx.clip();
      }

      for (const layer of rp.panel.layers || []) {
        if (!evaluateCondition(layer.condition, tab.narrativeState)) continue;
        let rel = layer.type === "video" || layer.type === "widget" ? layer.poster : layer.src;
        if (layer.type === "interactive_popup" && layer.mechanic === "flap") {
          const isOpen = Boolean(tab.popupState?.get(layer.id));
          if (isOpen && layer.openSrc) rel = layer.openSrc;
        }
        if (!rel) continue;
        try {
          const img = await loadImageStrict(assetUrl(tab.tabId, rel));
          const lr = layer.rect || { x: 0, y: 0, w: 100, h: 100 };
          const dx = fx + (lr.x / 100) * fw;
          const dy = fy + (lr.y / 100) * fh;
          const dw = (lr.w / 100) * fw;
          const dh = (lr.h / 100) * fh;
          const draw = computeFittedDrawRect(
            img.naturalWidth || img.width,
            img.naturalHeight || img.height,
            dx,
            dy,
            dw,
            dh,
            layer.fit || "cover"
          );
          ctx.drawImage(
            img,
            draw.sx,
            draw.sy,
            draw.sw,
            draw.sh,
            draw.dx,
            draw.dy,
            draw.dw,
            draw.dh
          );
        } catch {
          failedAssets.push(diagnostic("pageAsset", i + 1, rp.panel.id, rel));
        }
      }

      for (const b of rp.panel.balloons || []) {
        if (!evaluateCondition(b.condition, tab.narrativeState)) continue;
        if (b.trigger === "hotspot" && (!b.hotspotId || !tab.revealedHotspotIds?.has(b.hotspotId))) {
          continue;
        }
        const entry = resolveLocalizedEntry(tab.localePack, b.textKey, tab.fallbackLocalePack);
        const bx = fx + (b.rect.x / 100) * fw;
        const by = fy + (b.rect.y / 100) * fh;
        const bw = (b.rect.w / 100) * fw;
        const bh = (b.rect.h / 100) * fh;

        if (entry.altAsset) {
          try {
            const altImg = await loadImageStrict(assetUrl(tab.tabId, entry.altAsset));
            const draw = computeFittedDrawRect(
              altImg.naturalWidth || altImg.width,
              altImg.naturalHeight || altImg.height,
              bx,
              by,
              bw,
              bh,
              "contain"
            );
            ctx.drawImage(
              altImg,
              draw.sx,
              draw.sy,
              draw.sw,
              draw.sh,
              draw.dx,
              draw.dy,
              draw.dw,
              draw.dh
            );
          } catch {
            failedAssets.push(diagnostic("pageAsset", i + 1, rp.panel.id, entry.altAsset));
          }
          continue;
        }

drawLettering(ctx, b, entry, { x: fx, y: fy, w: fw, h: fh }, [width, height], fontFamilyFor(tab, b));
      }

      ctx.restore();
    }

    const dataUrl = canvas.toDataURL("image/jpeg", 0.92);
    const jpegBase64 = dataUrl.split(",")[1];
    renderedPages.push({
      filename: `page_${String(i + 1).padStart(3, "0")}.jpg`,
      width,
      height,
      jpegBase64,
    });
  }

  if (failedAssets.length > 0) {
    throw new Error(
      diagnostic("exportFailed", failedAssets.length, failedAssets.slice(0, 3).join(" · "))
    );
  }

  await exportComicStatic(tab.tabId, format, outPath, renderedPages);
  onToast?.(diagnostic("exported", outPath));
}
