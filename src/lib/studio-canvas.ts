import { ASPECT_RATIOS, PRODUCT_CATEGORIES } from '@/lib/i18n';
import {
  AspectRatioKey,
  BrandConfig,
  Language,
  PresetId,
  ProductCategory,
  ShowcaseLayout,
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

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const alpha = data[(y * w + x) * 4 + 3];
      if (alpha > 28) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX <= minX || maxY <= minY) {
    return { x: 0, y: 0, w, h };
  }

  const padX = Math.round((maxX - minX) * 0.03);
  const padY = Math.round((maxY - minY) * 0.03);
  const fx = Math.max(0, minX - padX);
  const fy = Math.max(0, minY - padY);
  const fw = Math.min(w - fx, maxX - minX + 1 + padX * 2);
  const fh = Math.min(h - fy, maxY - minY + 1 + padY * 2);

  return { x: fx, y: fy, w: Math.max(1, fw), h: Math.max(1, fh) };
}

function createTrimmedCutout(source: HTMLCanvasElement): HTMLCanvasElement {
  const b = getTrimmedBounds(source);
  const out = document.createElement('canvas');
  out.width = b.w;
  out.height = b.h;
  const ctx = out.getContext('2d');
  if (ctx) {
    ctx.drawImage(source, b.x, b.y, b.w, b.h, 0, 0, b.w, b.h);
  }
  return out;
}

function extractMacroZoomCanvas(
  trimmedCutout: HTMLCanvasElement,
  size: number
): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = size;
  out.height = size;
  const ctx = out.getContext('2d');
  if (!ctx) return out;

  const sw = trimmedCutout.width;
  const sh = trimmedCutout.height;
  const cropW = Math.max(16, Math.round(sw * 0.38));
  const cropH = Math.max(16, Math.round(sh * 0.38));
  const sx = Math.max(0, Math.min(sw - cropW, Math.round(sw * 0.34)));
  const sy = Math.max(0, Math.min(sh - cropH, Math.round(sh * 0.36)));

  ctx.fillStyle = '#0b1018';
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.filter = 'contrast(1.14) saturate(1.12)';
  ctx.drawImage(trimmedCutout, sx, sy, cropW, cropH, 0, 0, size, size);
  ctx.restore();

  const grad = ctx.createRadialGradient(
    size * 0.5,
    size * 0.5,
    size * 0.18,
    size * 0.5,
    size * 0.5,
    size * 0.72
  );
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(5,8,14,0.68)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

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

function drawSceneEnvironment(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  presetId: PresetId
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  if (presetId === 'podium-daylight') {
    const wallGrad = ctx.createLinearGradient(x, y, x + w, y + h);
    wallGrad.addColorStop(0, '#cfd6df');
    wallGrad.addColorStop(0.55, '#b6bfc9');
    wallGrad.addColorStop(1, '#98a3b0');
    ctx.fillStyle = wallGrad;
    ctx.fillRect(x, y, w, h);

    // Soft diagonal window sunlight shafts
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.moveTo(x + w * 0.25, y);
    ctx.lineTo(x + w * 0.65, y);
    ctx.lineTo(x + w, y + h * 0.45);
    ctx.lineTo(x + w * 0.6, y + h * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Subtle botanical foliage silhouette top-left
    ctx.save();
    ctx.fillStyle = 'rgba(42, 74, 34, 0.34)';
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.ellipse(
        x + w * (0.06 + i * 0.035),
        y + h * (0.1 + (i % 2) * 0.06),
        w * 0.08,
        h * 0.025,
        -0.45 + i * 0.22,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
    ctx.restore();

    // Floor plane
    const floorY = y + h * 0.72;
    const floorGrad = ctx.createLinearGradient(x, floorY, x, y + h);
    floorGrad.addColorStop(0, '#aeb7c2');
    floorGrad.addColorStop(1, '#8c96a4');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(x, floorY, w, y + h - floorY);

    // Architectural white podium block
    const pedW = w * 0.68;
    const pedH = h * 0.16;
    const pedX = x + (w - pedW) / 2;
    const pedY = floorY - pedH * 0.42;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
    ctx.fillRect(pedX + w * 0.02, pedY + pedH * 0.88, pedW, pedH * 0.24);

    ctx.fillStyle = '#f8fafc';
    drawRoundedRectPath(ctx, pedX, pedY, pedW, pedH * 0.28, 6);
    ctx.fill();

    const frontGrad = ctx.createLinearGradient(pedX, pedY, pedX + pedW, pedY + pedH);
    frontGrad.addColorStop(0, '#eef2f6');
    frontGrad.addColorStop(1, '#cbd5e1');
    ctx.fillStyle = frontGrad;
    ctx.fillRect(pedX, pedY + pedH * 0.22, pedW, pedH * 0.78);
  } else if (presetId === 'slate-gold-led') {
    const bgGrad = ctx.createLinearGradient(x, y, x + w, y + h);
    bgGrad.addColorStop(0, '#191c22');
    bgGrad.addColorStop(0.55, '#0f1116');
    bgGrad.addColorStop(1, '#08090c');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(x, y, w, h);

    // Warm diagonal golden architectural light beam
    ctx.save();
    ctx.strokeStyle = 'rgba(245, 185, 66, 0.75)';
    ctx.lineWidth = Math.max(3, w * 0.008);
    ctx.shadowColor = '#f59e0b';
    ctx.shadowBlur = 28;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.05, y + h * 0.42);
    ctx.lineTo(x + w * 0.42, y + h * 0.04);
    ctx.stroke();
    ctx.restore();

    // Dark slate pedestal slab
    const slabY = y + h * 0.72;
    const slabGrad = ctx.createLinearGradient(x, slabY, x + w, y + h);
    slabGrad.addColorStop(0, '#272b33');
    slabGrad.addColorStop(0.5, '#181b20');
    slabGrad.addColorStop(1, '#0c0e12');
    ctx.fillStyle = slabGrad;
    ctx.fillRect(x, slabY, w, y + h - slabY);

    // Under-slab golden LED strip
    ctx.save();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = Math.max(2, h * 0.005);
    ctx.shadowColor = '#f59e0b';
    ctx.shadowBlur = 22;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.08, slabY + h * 0.14);
    ctx.lineTo(x + w * 0.92, slabY + h * 0.11);
    ctx.stroke();
    ctx.restore();

    // Metallic chrome sphere accent on right
    const sphereR = Math.min(w, h) * 0.075;
    const sx = x + w * 0.82;
    const sy = slabY - sphereR * 0.45;
    const sphereGrad = ctx.createRadialGradient(
      sx - sphereR * 0.35,
      sy - sphereR * 0.35,
      sphereR * 0.1,
      sx,
      sy,
      sphereR
    );
    sphereGrad.addColorStop(0, '#f8fafc');
    sphereGrad.addColorStop(0.45, '#64748b');
    sphereGrad.addColorStop(0.85, '#1e293b');
    sphereGrad.addColorStop(1, '#94a3b8');
    ctx.fillStyle = sphereGrad;
    ctx.beginPath();
    ctx.arc(sx, sy, sphereR, 0, Math.PI * 2);
    ctx.fill();
  } else if (presetId === 'neon-reflection') {
    const bgGrad = ctx.createRadialGradient(
      x + w * 0.5,
      y + h * 0.42,
      w * 0.05,
      x + w * 0.5,
      y + h * 0.5,
      w * 0.78
    );
    bgGrad.addColorStop(0, '#0f2942');
    bgGrad.addColorStop(0.55, '#07111e');
    bgGrad.addColorStop(1, '#03060c');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(x, y, w, h);

    // Glowing cyan neon ring behind product
    const ringR = Math.min(w, h) * 0.29;
    ctx.save();
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = Math.max(4, w * 0.011);
    ctx.shadowColor = '#0ea5e9';
    ctx.shadowBlur = 36;
    ctx.beginPath();
    ctx.arc(x + w * 0.5, y + h * 0.46, ringR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Wet reflective floor
    const floorY = y + h * 0.73;
    const floorGrad = ctx.createLinearGradient(x, floorY, x, y + h);
    floorGrad.addColorStop(0, 'rgba(14, 165, 233, 0.22)');
    floorGrad.addColorStop(0.25, '#060c16');
    floorGrad.addColorStop(1, '#020408');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(x, floorY, w, y + h - floorY);
  } else if (presetId === 'water-splash') {
    const bgGrad = ctx.createRadialGradient(
      x + w * 0.5,
      y + h * 0.4,
      w * 0.06,
      x + w * 0.5,
      y + h * 0.5,
      w * 0.8
    );
    bgGrad.addColorStop(0, '#103547');
    bgGrad.addColorStop(0.55, '#07151f');
    bgGrad.addColorStop(1, '#03070b');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(x, y, w, h);

    // Wet dark rock floor
    const floorY = y + h * 0.74;
    ctx.fillStyle = '#091118';
    ctx.fillRect(x, floorY, w, y + h - floorY);

    // Procedural crystal water splash droplets & arc
    ctx.save();
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
    ctx.lineWidth = Math.max(2, w * 0.005);
    ctx.beginPath();
    ctx.arc(
      x + w * 0.48,
      y + h * 0.66,
      w * 0.34,
      Math.PI * 0.92,
      Math.PI * 1.85
    );
    ctx.stroke();

    for (let i = 0; i < 42; i++) {
      const angle = Math.PI * 0.85 + (i / 42) * Math.PI * 1.25;
      const dist = w * (0.24 + ((i * 37) % 18) * 0.011);
      const dx = x + w * 0.5 + Math.cos(angle) * dist;
      const dy = y + h * 0.62 + Math.sin(angle) * dist * 0.75;
      const r = Math.max(1.5, ((i * 19) % 6) * (w / 420));
      ctx.fillStyle =
        i % 3 === 0 ? 'rgba(224,242,254,0.85)' : 'rgba(125,211,252,0.55)';
      ctx.beginPath();
      ctx.arc(dx, dy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (presetId === 'urban-lifestyle') {
    const skyGrad = ctx.createLinearGradient(x, y, x, y + h * 0.75);
    skyGrad.addColorStop(0, '#1e293b');
    skyGrad.addColorStop(0.5, '#7c3f1d');
    skyGrad.addColorStop(1, '#f59e0b');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(x, y, w, h);

    // Golden sunset bokeh circles
    for (let i = 0; i < 14; i++) {
      const bx = x + w * (((i * 29) % 90) / 100 + 0.05);
      const by = y + h * (((i * 17) % 55) / 100 + 0.08);
      const br = w * (0.025 + (i % 4) * 0.015);
      ctx.fillStyle = 'rgba(253, 224, 71, 0.14)';
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
    }

    const streetY = y + h * 0.7;
    const streetGrad = ctx.createLinearGradient(x, streetY, x, y + h);
    streetGrad.addColorStop(0, '#47362b');
    streetGrad.addColorStop(0.4, '#1e242b');
    streetGrad.addColorStop(1, '#0f1318');
    ctx.fillStyle = streetGrad;
    ctx.fillRect(x, streetY, w, y + h - streetY);
  } else {
    const bgGrad = ctx.createRadialGradient(
      x + w * 0.5,
      y + h * 0.42,
      w * 0.06,
      x + w * 0.5,
      y + h * 0.5,
      w * 0.82
    );
    bgGrad.addColorStop(0, '#2a2216');
    bgGrad.addColorStop(0.55, '#12100e');
    bgGrad.addColorStop(1, '#070709');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(x, y, w, h);

    const floorY = y + h * 0.73;
    ctx.fillStyle = '#09090b';
    ctx.fillRect(x, floorY, w, y + h - floorY);
  }

  ctx.restore();
}

function drawProductHeroSubject(
  ctx: CanvasRenderingContext2D,
  trimmedCutout: HTMLCanvasElement,
  centerX: number,
  floorY: number,
  maxW: number,
  maxH: number,
  tiltDeg: number
) {
  const aspect = trimmedCutout.width / Math.max(1, trimmedCutout.height);
  let drawW = maxW;
  let drawH = drawW / aspect;
  if (drawH > maxH) {
    drawH = maxH;
    drawW = drawH * aspect;
  }

  // Ground contact shadow
  ctx.save();
  const shadowGrad = ctx.createRadialGradient(
    centerX,
    floorY,
    drawW * 0.05,
    centerX,
    floorY,
    drawW * 0.56
  );
  shadowGrad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  shadowGrad.addColorStop(0.55, 'rgba(0, 0, 0, 0.34)');
  shadowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = shadowGrad;
  ctx.beginPath();
  ctx.ellipse(centerX, floorY, drawW * 0.54, drawH * 0.08, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Subtle floor reflection
  ctx.save();
  ctx.globalAlpha = 0.2;
  ctx.translate(centerX, floorY + drawH * 0.46);
  ctx.scale(1, -0.45);
  ctx.drawImage(
    trimmedCutout,
    -drawW / 2,
    -drawH / 2,
    drawW,
    drawH
  );
  ctx.restore();

  // Main product with crisp studio contrast
  ctx.save();
  ctx.translate(centerX, floorY - drawH * 0.47);
  ctx.rotate((tiltDeg * Math.PI) / 180);
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 12;
  ctx.filter = 'contrast(1.06) saturate(1.08)';
  ctx.drawImage(trimmedCutout, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();
}

function drawFeatureShieldBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  text: string,
  lang: Language
) {
  ctx.save();
  drawRoundedRectPath(ctx, cx - w / 2, cy - h / 2, w, h, 24);
  const grad = ctx.createLinearGradient(cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2);
  grad.addColorStop(0, 'rgba(14, 116, 144, 0.92)');
  grad.addColorStop(1, 'rgba(3, 105, 161, 0.94)');
  ctx.fillStyle = grad;
  ctx.shadowColor = '#38bdf8';
  ctx.shadowBlur = 24;
  ctx.fill();

  ctx.lineWidth = 3;
  ctx.strokeStyle = '#7dd3fc';
  ctx.stroke();

  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const fontSize = Math.max(20, Math.round(w * 0.13));
  ctx.font = `700 ${fontSize}px ${lang === 'ar' ? 'Cairo, sans-serif' : 'Plus Jakarta Sans, sans-serif'}`;
  ctx.fillText(text, cx, cy, w * 0.88);
  ctx.restore();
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

  const pad = Math.round(w * 0.036);
  const pillH = Math.round(h * 0.062);
  const pillW = Math.round(w * 0.44);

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
  drawRoundedRectPath(ctx, bx, by, pillW, pillH, pillH / 2);
  ctx.fillStyle = 'rgba(9, 11, 16, 0.82)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.55)';
  ctx.stroke();

  let textStartX = bx + pillW / 2;
  if (brand.logoDataUrl) {
    try {
      const logoImg = await loadImageElement(brand.logoDataUrl);
      const logoSize = Math.round(pillH * 0.72);
      const lx = lang === 'ar' ? bx + pillW - logoSize - 12 : bx + 12;
      const ly = by + (pillH - logoSize) / 2;
      ctx.save();
      drawRoundedRectPath(ctx, lx, ly, logoSize, logoSize, logoSize / 2);
      ctx.clip();
      ctx.drawImage(logoImg, lx, ly, logoSize, logoSize);
      ctx.restore();
      textStartX = lang === 'ar' ? bx + (pillW - logoSize) / 2 : bx + logoSize + (pillW - logoSize) / 2;
    } catch {
      // Ignore logo load error
    }
  }

  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const titleSize = Math.max(16, Math.round(pillH * 0.34));
  ctx.font = `700 ${titleSize}px ${lang === 'ar' ? 'Cairo, sans-serif' : 'Plus Jakarta Sans, sans-serif'}`;
  ctx.fillText(
    name || tagline,
    textStartX,
    tagline && name ? by + pillH * 0.38 : by + pillH * 0.5,
    pillW * 0.76
  );

  if (name && tagline) {
    ctx.fillStyle = '#f5d061';
    const subSize = Math.max(12, Math.round(pillH * 0.24));
    ctx.font = `500 ${subSize}px ${lang === 'ar' ? 'Cairo, sans-serif' : 'Plus Jakarta Sans, sans-serif'}`;
    ctx.fillText(tagline, textStartX, by + pillH * 0.72, pillW * 0.76);
  }

  ctx.restore();
}

export async function renderStudioScene(params: {
  cutoutCanvas: HTMLCanvasElement;
  presetId: PresetId;
  layout: ShowcaseLayout;
  category: ProductCategory;
  badgeText: string;
  customPrompt: string;
  aspectRatio: AspectRatioKey;
  brand: BrandConfig;
  lang: Language;
}): Promise<{ dataUrl: string; width: number; height: number }> {
  const {
    cutoutCanvas,
    presetId,
    layout,
    category,
    badgeText,
    aspectRatio,
    brand,
    lang,
  } = params;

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

  const trimmedCutout = createTrimmedCutout(cutoutCanvas);
  const catSpec =
    PRODUCT_CATEGORIES.find((c) => c.id === category) ?? PRODUCT_CATEGORIES[0];
  const resolvedBadge =
    badgeText.trim() ||
    (lang === 'ar' ? catSpec.defaultBadgeAr : catSpec.defaultBadgeEn);

  if (layout === 'bento') {
    // 5-Panel E-Commerce Bento Poster (inspired by reference images)
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);

    const gap = Math.round(w * 0.008);
    const topH = Math.round(h * 0.55);
    const botH = h - topH - gap;
    const topLeftW = Math.round(w * 0.52);
    const topRightW = w - topLeftW - gap;

    // Panel 1 (Top-Left): Action Water/Neon Hero
    const p1Preset: PresetId =
      presetId === 'custom' ? 'water-splash' : presetId;
    drawSceneEnvironment(ctx, 0, 0, topLeftW, topH, p1Preset);
    drawProductHeroSubject(
      ctx,
      trimmedCutout,
      topLeftW * 0.5,
      topH * 0.77,
      topLeftW * 0.76,
      topH * 0.66,
      -12
    );

    // Panel 2 (Top-Right): Architectural Podium / Slate Luxury Hero
    const p2X = topLeftW + gap;
    const p2Preset: PresetId =
      p1Preset === 'podium-daylight' ? 'slate-gold-led' : 'podium-daylight';
    drawSceneEnvironment(ctx, p2X, 0, topRightW, topH, p2Preset);
    drawProductHeroSubject(
      ctx,
      trimmedCutout,
      p2X + topRightW * 0.5,
      topH * 0.75,
      topRightW * 0.74,
      topH * 0.64,
      8
    );

    const botY = topH + gap;
    const colW = Math.floor((w - gap * 2) / 3);

    // Panel 3 (Bottom-Left): Zoomed Macro Texture Close-Up
    const macroCanvas = extractMacroZoomCanvas(
      trimmedCutout,
      Math.max(colW, botH)
    );
    ctx.drawImage(macroCanvas, 0, botY, colW, botH);
    ctx.save();
    ctx.fillStyle = 'rgba(9, 11, 16, 0.74)';
    drawRoundedRectPath(ctx, 14, botY + botH - 46, colW - 28, 32, 16);
    ctx.fill();
    ctx.fillStyle = '#f5d061';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 15px ${lang === 'ar' ? 'Cairo, sans-serif' : 'Plus Jakarta Sans, sans-serif'}`;
    ctx.fillText(
      lang === 'ar' ? 'تفاصيل الخامة عن قرب' : 'Macro Texture Detail',
      colW / 2,
      botY + botH - 30
    );
    ctx.restore();

    // Panel 4 (Bottom-Center): Feature Spotlight Card
    const p4X = colW + gap;
    drawSceneEnvironment(ctx, p4X, botY, colW, botH, 'neon-reflection');
    drawProductHeroSubject(
      ctx,
      trimmedCutout,
      p4X + colW * 0.5,
      botY + botH * 0.68,
      colW * 0.7,
      botH * 0.52,
      -6
    );
    drawFeatureShieldBadge(
      ctx,
      p4X + colW * 0.5,
      botY + botH * 0.84,
      colW * 0.84,
      44,
      resolvedBadge,
      lang
    );

    // Panel 5 (Bottom-Right): Lifestyle / Gold LED Studio Angle
    const p5X = (colW + gap) * 2;
    const p5W = w - p5X;
    drawSceneEnvironment(ctx, p5X, botY, p5W, botH, 'urban-lifestyle');
    drawProductHeroSubject(
      ctx,
      trimmedCutout,
      p5X + p5W * 0.5,
      botY + botH * 0.76,
      p5W * 0.74,
      botH * 0.62,
      5
    );
  } else if (layout === 'loupe') {
    // Hero Action Scene + Circular Macro Loupe + Glowing Feature Shield
    drawSceneEnvironment(ctx, 0, 0, w, h, presetId);
    drawProductHeroSubject(
      ctx,
      trimmedCutout,
      w * 0.46,
      h * 0.78,
      w * 0.74,
      h * 0.66,
      -10
    );

    // Circular Macro Loupe at top-right
    const loupeR = Math.round(w * 0.145);
    const loupeCx = w - loupeR - Math.round(w * 0.055);
    const loupeCy = loupeR + Math.round(h * 0.055);
    const macroZoom = extractMacroZoomCanvas(trimmedCutout, loupeR * 2);

    ctx.save();
    ctx.beginPath();
    ctx.arc(loupeCx, loupeCy, loupeR, 0, Math.PI * 2);
    ctx.closePath();
    ctx.save();
    ctx.clip();
    ctx.drawImage(
      macroZoom,
      loupeCx - loupeR,
      loupeCy - loupeR,
      loupeR * 2,
      loupeR * 2
    );
    ctx.restore();

    ctx.lineWidth = 5;
    ctx.strokeStyle = '#7dd3fc';
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 24;
    ctx.stroke();
    ctx.restore();

    // Glowing Feature Shield below Loupe
    drawFeatureShieldBadge(
      ctx,
      loupeCx,
      loupeCy + loupeR + Math.round(h * 0.075),
      Math.round(w * 0.31),
      Math.round(h * 0.068),
      resolvedBadge,
      lang
    );
  } else {
    // Single Hero Studio Shot
    drawSceneEnvironment(ctx, 0, 0, w, h, presetId);
    drawProductHeroSubject(
      ctx,
      trimmedCutout,
      w * 0.5,
      h * 0.77,
      w * 0.74,
      h * 0.66,
      presetId === 'water-splash' ? -10 : 0
    );
  }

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

  // Cover-fit generated image cleanly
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
