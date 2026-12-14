import { ASPECT_RATIOS, STUDIO_PRESETS } from '@/lib/i18n';
import {
  AspectRatioKey,
  BrandConfig,
  Language,
  PresetId,
} from '@/types/studio';

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image element.'));
    img.src = src;
  });
}

interface TrimBounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Erodes semi-transparent fringe pixels by 1-2px and removes white/grey background halo bleed
 * so cutouts never show fuzzy outlines against dark or colored studio backdrops.
 */
export function cleanCutoutHalo(source: HTMLCanvasElement): HTMLCanvasElement {
  const w = source.width;
  const h = source.height;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d');
  if (!ctx || w <= 4 || h <= 4) return source;

  ctx.drawImage(source, 0, 0);
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;
  const origAlpha = new Uint8ClampedArray(w * h);

  for (let i = 0; i < w * h; i++) {
    origAlpha[i] = data[i * 4 + 3];
  }

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      const a = origAlpha[idx];
      if (a === 0) continue;

      let minNeighbor = 255;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const na = origAlpha[(y + dy) * w + (x + dx)];
          if (na < minNeighbor) minNeighbor = na;
        }
      }

      const p = idx * 4;
      if (minNeighbor < 90) {
        // Fringe pixel bordering transparency: tighten alpha to eliminate halo
        const tightened = Math.max(0, Math.round(a * 0.35 - 30));
        data[p + 3] = tightened;
      } else if (minNeighbor < 220) {
        data[p + 3] = Math.round((a + minNeighbor) * 0.5);
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return out;
}

function getTrimmedBounds(canvas: HTMLCanvasElement): TrimBounds {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  if (!ctx || w <= 2 || h <= 2) {
    return { x: 0, y: 0, w: Math.max(1, w), h: Math.max(1, h) };
  }

  const data = ctx.getImageData(0, 0, w, h).data;
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  let opaquePixels = 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const alpha = data[(y * w + x) * 4 + 3];
      if (alpha > 60) {
        opaquePixels++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX <= minX || maxY <= minY || opaquePixels < w * h * 0.02) {
    return { x: 0, y: 0, w, h };
  }

  const padX = Math.round((maxX - minX) * 0.015);
  const padY = Math.round((maxY - minY) * 0.015);
  const fx = Math.max(0, minX - padX);
  const fy = Math.max(0, minY - padY);
  const fw = Math.min(w - fx, maxX - minX + 1 + padX * 2);
  const fh = Math.min(h - fy, maxY - minY + 1 + padY * 2);

  return { x: fx, y: fy, w: Math.max(1, fw), h: Math.max(1, fh) };
}

function createTrimmedCutout(source: HTMLCanvasElement): HTMLCanvasElement {
  const cleaned = cleanCutoutHalo(source);
  const b = getTrimmedBounds(cleaned);
  const out = document.createElement('canvas');
  out.width = b.w;
  out.height = b.h;
  const ctx = out.getContext('2d');
  if (ctx) {
    ctx.drawImage(cleaned, b.x, b.y, b.w, b.h, 0, 0, b.w, b.h);
  }
  return out;
}

/**
 * Generates a realistic floor contact shadow directly from the product's actual alpha silhouette
 * instead of drawing a fake geometric ellipse.
 */
function buildSilhouetteShadowCanvas(
  trimmedCutout: HTMLCanvasElement,
  drawW: number,
  drawH: number
): HTMLCanvasElement {
  const pad = 40;
  const shadowH = Math.max(24, Math.round(drawH * 0.16));
  const out = document.createElement('canvas');
  out.width = Math.round(drawW + pad * 2);
  out.height = shadowH + pad * 2;
  const ctx = out.getContext('2d');
  if (!ctx) return out;

  // Create pure black silhouette of the product
  const sil = document.createElement('canvas');
  sil.width = Math.round(drawW);
  sil.height = Math.round(drawH);
  const sCtx = sil.getContext('2d');
  if (!sCtx) return out;

  sCtx.drawImage(trimmedCutout, 0, 0, sil.width, sil.height);
  sCtx.globalCompositeOperation = 'source-in';
  sCtx.fillStyle = '#000000';
  sCtx.fillRect(0, 0, sil.width, sil.height);

  // Project compressed bottom footprint onto the floor plane with soft blur
  ctx.save();
  ctx.filter = 'blur(14px)';
  ctx.globalAlpha = 0.55;
  ctx.drawImage(
    sil,
    0,
    Math.round(sil.height * 0.55),
    sil.width,
    Math.round(sil.height * 0.45),
    pad,
    pad,
    Math.round(drawW),
    shadowH
  );
  ctx.restore();

  // Tighter dark core contact shadow right where product touches floor
  ctx.save();
  ctx.filter = 'blur(5px)';
  ctx.globalAlpha = 0.65;
  ctx.drawImage(
    sil,
    0,
    Math.round(sil.height * 0.82),
    sil.width,
    Math.round(sil.height * 0.18),
    pad + Math.round(drawW * 0.04),
    pad + Math.round(shadowH * 0.28),
    Math.round(drawW * 0.92),
    Math.max(8, Math.round(shadowH * 0.45))
  );
  ctx.restore();

  return out;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

async function applyBrandOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  brand: BrandConfig,
  lang: Language
) {
  if (!brand.enabled) return;
  const name = brand.storeName.trim();
  const tagline = brand.tagline.trim();
  if (!name && !tagline && !brand.logoDataUrl) return;

  const pad = Math.round(w * 0.04);
  const pillH = Math.round(h * 0.054);
  const pillW = Math.round(w * 0.4);

  let bx = pad;
  let by = h - pillH - pad;

  if (brand.position === 'bottom-end') {
    bx = lang === 'ar' ? pad : w - pillW - pad;
  } else if (brand.position === 'bottom-start') {
    bx = lang === 'ar' ? w - pillW - pad : pad;
  } else if (brand.position === 'top-start') {
    bx = lang === 'ar' ? w - pillW - pad : pad;
    by = pad;
  }

  ctx.save();
  drawRoundedRectPath(ctx, bx, by, pillW, pillH, 12);
  ctx.fillStyle = 'rgba(11, 13, 19, 0.85)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.45)';
  ctx.stroke();

  let textStartX = bx + pillW / 2;
  if (brand.logoDataUrl) {
    try {
      const logoImg = await loadImageElement(brand.logoDataUrl);
      const logoSize = Math.round(pillH * 0.68);
      const lx = lang === 'ar' ? bx + pillW - logoSize - 10 : bx + 10;
      const ly = by + (pillH - logoSize) / 2;
      ctx.save();
      drawRoundedRectPath(ctx, lx, ly, logoSize, logoSize, 8);
      ctx.clip();
      ctx.drawImage(logoImg, lx, ly, logoSize, logoSize);
      ctx.restore();
      textStartX =
        lang === 'ar'
          ? bx + (pillW - logoSize) / 2
          : bx + logoSize + (pillW - logoSize) / 2;
    } catch {
      // Ignore logo load error
    }
  }

  ctx.fillStyle = '#F8FAFC';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const titleSize = Math.max(15, Math.round(pillH * 0.34));
  ctx.font = `700 ${titleSize}px ${lang === 'ar' ? 'Cairo, sans-serif' : '"Plus Jakarta Sans", sans-serif'}`;
  ctx.fillText(
    name || tagline,
    textStartX,
    tagline && name ? by + pillH * 0.38 : by + pillH * 0.5,
    pillW * 0.76
  );

  if (name && tagline) {
    ctx.fillStyle = '#D4AF37';
    const subSize = Math.max(11, Math.round(pillH * 0.24));
    ctx.font = `500 ${subSize}px ${lang === 'ar' ? 'Cairo, sans-serif' : '"Plus Jakarta Sans", sans-serif'}`;
    ctx.fillText(tagline, textStartX, by + pillH * 0.72, pillW * 0.76);
  }

  ctx.restore();
}

/**
 * Renders a pure, zero-clutter studio packshot with halo-free cutout,
 * silhouette-matched contact shadow, and studio softbox lighting sweep.
 * Zero cheesy text or fake geometric clip-art.
 */
export async function renderCleanStudioPackshot(params: {
  cutoutCanvas: HTMLCanvasElement;
  presetId: PresetId;
  aspectRatio: AspectRatioKey;
  brand: BrandConfig;
  lang: Language;
}): Promise<{ dataUrl: string; width: number; height: number }> {
  const { cutoutCanvas, presetId, aspectRatio, brand, lang } = params;

  const spec = ASPECT_RATIOS[aspectRatio];
  const w = spec.width;
  const h = spec.height;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to create studio render canvas.');
  }

  const preset =
    STUDIO_PRESETS.find((p) => p.id === presetId) ?? STUDIO_PRESETS[0];

  // 1. Studio Cyclorama Backdrop
  ctx.fillStyle = preset.studioBgHex;
  ctx.fillRect(0, 0, w, h);

  // Soft overhead studio softbox glow
  const softbox = ctx.createRadialGradient(
    w * 0.5,
    h * 0.42,
    w * 0.04,
    w * 0.5,
    h * 0.48,
    w * 0.74
  );
  if (preset.isDarkStudio) {
    softbox.addColorStop(0, 'rgba(255, 255, 255, 0.13)');
    softbox.addColorStop(0.55, 'rgba(255, 255, 255, 0.03)');
    softbox.addColorStop(1, 'rgba(0, 0, 0, 0.35)');
  } else {
    softbox.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
    softbox.addColorStop(0.6, 'rgba(255, 255, 255, 0.25)');
    softbox.addColorStop(1, 'rgba(15, 23, 42, 0.08)');
  }
  ctx.fillStyle = softbox;
  ctx.fillRect(0, 0, w, h);

  // Subtle floor horizon gradient
  const horizonY = Math.round(h * 0.72);
  const floorGrad = ctx.createLinearGradient(0, horizonY, 0, h);
  floorGrad.addColorStop(
    0,
    preset.isDarkStudio ? 'rgba(255,255,255,0.03)' : 'rgba(15,23,42,0.04)'
  );
  floorGrad.addColorStop(
    1,
    preset.isDarkStudio ? 'rgba(0,0,0,0.45)' : 'rgba(15,23,42,0.11)'
  );
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, horizonY, w, h - horizonY);

  // 2. Halo-Cleaned Product & Silhouette Contact Shadow
  const trimmedCutout = createTrimmedCutout(cutoutCanvas);
  const aspect = trimmedCutout.width / Math.max(1, trimmedCutout.height);
  const maxW = w * 0.68;
  const maxH = h * 0.64;

  let drawW = maxW;
  let drawH = drawW / aspect;
  if (drawH > maxH) {
    drawH = maxH;
    drawW = drawH * aspect;
  }

  const centerX = w * 0.5;
  const centerY = h * 0.49;
  const bottomY = centerY + drawH * 0.5;

  const shadowCanvas = buildSilhouetteShadowCanvas(
    trimmedCutout,
    drawW,
    drawH
  );
  ctx.drawImage(
    shadowCanvas,
    centerX - shadowCanvas.width / 2,
    bottomY - shadowCanvas.height * 0.44
  );

  // Crisp studio subject with subtle tonal enhancement
  ctx.save();
  ctx.filter = 'contrast(1.05) saturate(1.06)';
  ctx.drawImage(
    trimmedCutout,
    centerX - drawW / 2,
    centerY - drawH / 2,
    drawW,
    drawH
  );
  ctx.restore();

  await applyBrandOverlay(ctx, w, h, brand, lang);

  return {
    dataUrl: canvas.toDataURL('image/png'),
    width: w,
    height: h,
  };
}

export async function frameGeneratedImageWithBrand(params: {
  generatedImageDataUrl: string;
  aspectRatio: AspectRatioKey;
  brand: BrandConfig;
  lang: Language;
}): Promise<{ dataUrl: string; width: number; height: number }> {
  const { generatedImageDataUrl, aspectRatio, brand, lang } = params;
  const spec = ASPECT_RATIOS[aspectRatio];
  const img = await loadImageElement(generatedImageDataUrl);

  const canvas = document.createElement('canvas');
  canvas.width = spec.width;
  canvas.height = spec.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to create framing canvas.');
  }

  const imgRatio = img.width / Math.max(1, img.height);
  const targetRatio = spec.width / spec.height;
  let drawW = spec.width;
  let drawH = spec.height;
  let offsetX = 0;
  let offsetY = 0;

  if (imgRatio > targetRatio) {
    drawH = spec.height;
    drawW = drawH * imgRatio;
    offsetX = (spec.width - drawW) / 2;
  } else {
    drawW = spec.width;
    drawH = drawW / imgRatio;
    offsetY = (spec.height - drawH) / 2;
  }

  ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
  await applyBrandOverlay(ctx, spec.width, spec.height, brand, lang);

  return {
    dataUrl: canvas.toDataURL('image/png'),
    width: spec.width,
    height: spec.height,
  };
}
