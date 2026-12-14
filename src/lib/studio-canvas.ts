import { ASPECT_RATIOS } from '@/lib/i18n';
import {
  AspectRatioKey,
  BrandConfig,
  Language,
  PresetId,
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
  let opaquePixels = 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const alpha = data[(y * w + x) * 4 + 3];
      if (alpha > 40) {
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

  const padX = Math.round((maxX - minX) * 0.02);
  const padY = Math.round((maxY - minY) * 0.02);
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

interface RGB {
  r: number;
  g: number;
  b: number;
}

interface ProductDNA {
  dominantHex: string;
  accentHex: string;
  secondaryHex: string;
  deepInkHex: string;
  softSurfaceHex: string;
  swatches: [string, string, string];
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function mixRgb(a: RGB, b: RGB, t: number): RGB {
  return {
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t,
  };
}

function getSaturation(r: number, g: number, b: number): number {
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  if (max === 0) return 0;
  return (max - min) / max;
}

function extractProductDNA(trimmed: HTMLCanvasElement): ProductDNA {
  const ctx = trimmed.getContext('2d');
  const fallback: ProductDNA = {
    dominantHex: '#1E293B',
    accentHex: '#D4AF37',
    secondaryHex: '#64748B',
    deepInkHex: '#0F172A',
    softSurfaceHex: '#F3F4F6',
    swatches: ['#1E293B', '#D4AF37', '#94A3B8'],
  };
  if (!ctx) return fallback;

  const w = trimmed.width;
  const h = trimmed.height;
  const data = ctx.getImageData(0, 0, w, h).data;

  interface Bucket {
    r: number;
    g: number;
    b: number;
    count: number;
    sat: number;
  }

  const buckets: Bucket[] = [];
  const step = Math.max(1, Math.floor((w * h) / 6000));

  for (let i = 0; i < w * h; i += step) {
    const p = i * 4;
    if (data[p + 3] < 180) continue;
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    const sat = getSaturation(r, g, b);

    let merged = false;
    for (let j = 0; j < buckets.length; j++) {
      const bk = buckets[j];
      const dr = r - bk.r;
      const dg = g - bk.g;
      const db = b - bk.b;
      if (dr * dr + dg * dg + db * db < 42 * 42) {
        const total = bk.count + 1;
        bk.r = (bk.r * bk.count + r) / total;
        bk.g = (bk.g * bk.count + g) / total;
        bk.b = (bk.b * bk.count + b) / total;
        bk.count = total;
        bk.sat = Math.max(bk.sat, sat);
        merged = true;
        break;
      }
    }
    if (!merged && buckets.length < 24) {
      buckets.push({ r, g, b, count: 1, sat });
    }
  }

  if (buckets.length === 0) return fallback;

  buckets.sort((a, b) => b.count - a.count);
  const dominant = buckets[0];

  // Find highest vibrancy accent distinct from dominant
  let bestAccent = buckets[0];
  let bestAccentScore = -1;
  for (let i = 0; i < buckets.length; i++) {
    const bk = buckets[i];
    const dist = Math.hypot(
      bk.r - dominant.r,
      bk.g - dominant.g,
      bk.b - dominant.b
    );
    const score = bk.sat * 120 + Math.min(dist, 180) * 0.6 + Math.log2(bk.count + 1) * 6;
    if (score > bestAccentScore && dist > 35) {
      bestAccentScore = score;
      bestAccent = bk;
    }
  }

  const third =
    buckets.find(
      (bk) =>
        Math.hypot(bk.r - dominant.r, bk.g - dominant.g, bk.b - dominant.b) > 30 &&
        Math.hypot(bk.r - bestAccent.r, bk.g - bestAccent.g, bk.b - bestAccent.b) > 30
    ) ?? buckets[Math.min(1, buckets.length - 1)];

  const deepInk = mixRgb(dominant, { r: 10, g: 12, b: 18 }, 0.72);
  const softSurface = mixRgb(dominant, { r: 246, g: 245, b: 242 }, 0.91);

  const domHex = rgbToHex(dominant.r, dominant.g, dominant.b);
  const accHex =
    bestAccent.sat > 0.18
      ? rgbToHex(bestAccent.r, bestAccent.g, bestAccent.b)
      : '#D4AF37';
  const secHex = rgbToHex(third.r, third.g, third.b);

  return {
    dominantHex: domHex,
    accentHex: accHex,
    secondaryHex: secHex,
    deepInkHex: rgbToHex(deepInk.r, deepInk.g, deepInk.b),
    softSurfaceHex: rgbToHex(softSurface.r, softSurface.g, softSurface.b),
    swatches: [domHex, accHex, secHex],
  };
}

interface ThemePalette {
  bgPrimary: string;
  bgSecondary: string;
  inkPrimary: string;
  inkMuted: string;
  accent: string;
  hairline: string;
  isDark: boolean;
}

function resolveThemePalette(presetId: PresetId, dna: ProductDNA): ThemePalette {
  switch (presetId) {
    case 'swiss-alabaster':
      return {
        bgPrimary: '#F4F2ED',
        bgSecondary: '#E8E4DC',
        inkPrimary: '#14171F',
        inkMuted: '#525866',
        accent: dna.accentHex,
        hairline: 'rgba(20, 23, 31, 0.14)',
        isDark: false,
      };
    case 'obsidian-velvet':
      return {
        bgPrimary: '#0B0D13',
        bgSecondary: '#141822',
        inkPrimary: '#F8FAFC',
        inkMuted: '#94A3B8',
        accent: '#D4AF37',
        hairline: 'rgba(212, 175, 55, 0.28)',
        isDark: true,
      };
    case 'editorial-sand':
      return {
        bgPrimary: '#EAE3D9',
        bgSecondary: '#DDD3C5',
        inkPrimary: '#231F1D',
        inkMuted: '#635952',
        accent: '#B45309',
        hairline: 'rgba(35, 31, 29, 0.15)',
        isDark: false,
      };
    case 'cobalt-blueprint':
      return {
        bgPrimary: '#0F172A',
        bgSecondary: '#1E293B',
        inkPrimary: '#F8FAFC',
        inkMuted: '#94A3B8',
        accent: '#38BDF8',
        hairline: 'rgba(56, 189, 248, 0.26)',
        isDark: true,
      };
    case 'monochrome-noir':
      return {
        bgPrimary: '#141416',
        bgSecondary: '#202024',
        inkPrimary: '#FAFAFA',
        inkMuted: '#A1A1AA',
        accent: '#E4E4E7',
        hairline: 'rgba(255, 255, 255, 0.14)',
        isDark: true,
      };
    case 'product-dna':
    default:
      return {
        bgPrimary: dna.softSurfaceHex,
        bgSecondary: '#FFFFFF',
        inkPrimary: dna.deepInkHex,
        inkMuted: '#475569',
        accent: dna.accentHex,
        hairline: 'rgba(15, 23, 42, 0.14)',
        isDark: false,
      };
  }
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

function extractMacroTextureCanvas(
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
  const cropW = Math.max(16, Math.round(sw * 0.36));
  const cropH = Math.max(16, Math.round(sh * 0.36));

  let bestSx = Math.max(0, Math.round((sw - cropW) * 0.5));
  let bestSy = Math.max(0, Math.round((sh - cropH) * 0.45));
  const srcCtx = trimmedCutout.getContext('2d');

  if (srcCtx && sw > cropW && sh > cropH) {
    const imgData = srcCtx.getImageData(0, 0, sw, sh).data;
    let bestScore = -1;

    for (let gy = 0; gy <= 3; gy++) {
      for (let gx = 0; gx <= 3; gx++) {
        const cx = Math.round(((sw - cropW) * gx) / 3);
        const cy = Math.round(((sh - cropH) * gy) / 3);
        let opaqueCount = 0;
        let edgeEnergy = 0;

        for (let y = cy; y < cy + cropH - 2; y += 3) {
          for (let x = cx; x < cx + cropW - 2; x += 3) {
            const i = (y * sw + x) * 4;
            if (imgData[i + 3] > 180) {
              opaqueCount++;
              const ir = (y * sw + (x + 2)) * 4;
              const id = ((y + 2) * sw + x) * 4;
              edgeEnergy +=
                Math.abs(imgData[i] - imgData[ir]) +
                Math.abs(imgData[i + 1] - imgData[id]);
            }
          }
        }

        const totalSampled = Math.max(1, (cropW / 3) * (cropH / 3));
        const coverage = opaqueCount / totalSampled;
        if (coverage > 0.45) {
          const score = edgeEnergy * coverage;
          if (score > bestScore) {
            bestScore = score;
            bestSx = cx;
            bestSy = cy;
          }
        }
      }
    }
  }

  ctx.fillStyle = '#11141C';
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.filter = 'contrast(1.1) saturate(1.08)';
  ctx.drawImage(trimmedCutout, bestSx, bestSy, cropW, cropH, 0, 0, size, size);
  ctx.restore();

  return out;
}

function drawGroundedProduct(
  ctx: CanvasRenderingContext2D,
  trimmedCutout: HTMLCanvasElement,
  centerX: number,
  centerY: number,
  maxW: number,
  maxH: number,
  isDarkBg: boolean
) {
  const aspect = trimmedCutout.width / Math.max(1, trimmedCutout.height);
  let drawW = maxW;
  let drawH = drawW / aspect;
  if (drawH > maxH) {
    drawH = maxH;
    drawW = drawH * aspect;
  }

  const bottomY = centerY + drawH * 0.49;

  // Soft studio ambient floor shadow (no hard dark oval)
  ctx.save();
  const wideShadow = ctx.createRadialGradient(
    centerX,
    bottomY,
    drawW * 0.04,
    centerX,
    bottomY,
    drawW * 0.56
  );
  wideShadow.addColorStop(0, isDarkBg ? 'rgba(0,0,0,0.75)' : 'rgba(15,23,42,0.26)');
  wideShadow.addColorStop(0.5, isDarkBg ? 'rgba(0,0,0,0.35)' : 'rgba(15,23,42,0.10)');
  wideShadow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = wideShadow;
  ctx.beginPath();
  ctx.ellipse(centerX, bottomY, drawW * 0.54, drawH * 0.06, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Crisp studio product subject with subtle directional drop shadow
  ctx.save();
  ctx.shadowColor = isDarkBg ? 'rgba(0, 0, 0, 0.65)' : 'rgba(15, 23, 42, 0.22)';
  ctx.shadowBlur = Math.round(drawW * 0.075);
  ctx.shadowOffsetX = Math.round(drawW * 0.015);
  ctx.shadowOffsetY = Math.round(drawH * 0.035);
  ctx.filter = 'contrast(1.04) saturate(1.05)';
  ctx.drawImage(
    trimmedCutout,
    centerX - drawW / 2,
    centerY - drawH / 2,
    drawW,
    drawH
  );
  ctx.restore();
}

function drawWatermarkTypography(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  text: string,
  color: string,
  opacity: number
) {
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const size = Math.round(w * 0.22);
  ctx.font = `900 ${size}px "Plus Jakarta Sans", "Cairo", sans-serif`;
  ctx.fillText(text.toUpperCase(), w * 0.5, h * 0.26, w * 0.94);
  ctx.fillText(text.toUpperCase(), w * 0.5, h * 0.68, w * 0.94);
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

  const pad = Math.round(w * 0.042);
  const pillH = Math.round(h * 0.056);
  const pillW = Math.round(w * 0.42);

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
  ctx.fillStyle = 'rgba(11, 13, 19, 0.88)';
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

export async function renderStudioScene(params: {
  cutoutCanvas: HTMLCanvasElement;
  presetId: PresetId;
  layout: ShowcaseLayout;
  productLabel: string;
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
    productLabel,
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
  const dna = extractProductDNA(trimmedCutout);
  const theme = resolveThemePalette(presetId, dna);

  const resolvedTitle =
    productLabel.trim() ||
    (lang === 'ar' ? 'إصدار استوديو مميز' : 'SIGNATURE EDITION');
  const resolvedBadge =
    badgeText.trim() ||
    (lang === 'ar' ? 'تصميم عصري • خامة أصلية' : 'MODERN CRAFT • AUTHENTIC');

  const fontHeading =
    lang === 'ar'
      ? '"Cairo", sans-serif'
      : '"Plus Jakarta Sans", sans-serif';
  const fontMono = '"Plus Jakarta Sans", monospace';

  if (layout === 'editorial-poster') {
    // 1. Clean Swiss Architectural Poster
    ctx.fillStyle = theme.bgPrimary;
    ctx.fillRect(0, 0, w, h);

    // Subtle radial ambient light behind product
    const ambient = ctx.createRadialGradient(
      w * 0.5,
      h * 0.46,
      w * 0.05,
      w * 0.5,
      h * 0.46,
      w * 0.68
    );
    ambient.addColorStop(
      0,
      theme.isDark ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.85)'
    );
    ambient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = ambient;
    ctx.fillRect(0, 0, w, h);

    drawWatermarkTypography(
      ctx,
      w,
      h,
      productLabel.trim() || 'STUDIO',
      theme.inkPrimary,
      theme.isDark ? 0.045 : 0.04
    );

    // Swiss outer frame & hairline rules
    const margin = Math.round(w * 0.048);
    ctx.strokeStyle = theme.hairline;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(margin, margin, w - margin * 2, h - margin * 2);

    const headerY = margin + Math.round(h * 0.055);
    ctx.beginPath();
    ctx.moveTo(margin, headerY);
    ctx.lineTo(w - margin, headerY);
    ctx.stroke();

    // Header metadata
    ctx.fillStyle = theme.inkMuted;
    ctx.font = `700 ${Math.round(w * 0.02)}px ${fontMono}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('ARCHIVE // 2026', margin + 22, margin + (headerY - margin) / 2);

    ctx.fillStyle = theme.accent;
    ctx.textAlign = 'right';
    ctx.fillText('EDITION 01', w - margin - 22, margin + (headerY - margin) / 2);

    // Center Hero Product
    drawGroundedProduct(
      ctx,
      trimmedCutout,
      w * 0.47,
      h * 0.49,
      w * 0.66,
      h * 0.54,
      theme.isDark
    );

    // Architectural Macro Texture Loupe (Top-Right) with clean pointer line
    const loupeR = Math.round(w * 0.115);
    const lx = w - margin - loupeR - Math.round(w * 0.04);
    const ly = headerY + loupeR + Math.round(h * 0.045);
    const macro = extractMacroTextureCanvas(trimmedCutout, loupeR * 2);

    // Leader line pointing from loupe toward product texture
    ctx.save();
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(lx - loupeR * 0.72, ly + loupeR * 0.72);
    ctx.lineTo(w * 0.56, h * 0.44);
    ctx.stroke();

    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    ctx.arc(w * 0.56, h * 0.44, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.arc(lx, ly, loupeR, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(macro, lx - loupeR, ly - loupeR, loupeR * 2, loupeR * 2);
    ctx.restore();

    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(lx, ly, loupeR, 0, Math.PI * 2);
    ctx.stroke();

    // Footer Editorial Title Bar
    const footerH = Math.round(h * 0.135);
    const footerY = h - margin - footerH;
    ctx.strokeStyle = theme.hairline;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(margin, footerY);
    ctx.lineTo(w - margin, footerY);
    ctx.stroke();

    ctx.fillStyle = theme.inkPrimary;
    ctx.textAlign = lang === 'ar' ? 'right' : 'left';
    const textX = lang === 'ar' ? w - margin - 26 : margin + 26;
    ctx.font = `800 ${Math.round(w * 0.044)}px ${fontHeading}`;
    ctx.fillText(
      resolvedTitle,
      textX,
      footerY + footerH * 0.38,
      w - margin * 2 - 52
    );

    ctx.fillStyle = theme.accent;
    ctx.font = `700 ${Math.round(w * 0.025)}px ${fontHeading}`;
    ctx.fillText(
      resolvedBadge,
      textX,
      footerY + footerH * 0.73,
      w - margin * 2 - 52
    );
  } else if (layout === 'bento-brand-board') {
    // 2. Modern Agency Bento Brand Board (Zero repetitive product copies!)
    ctx.fillStyle = theme.isDark ? '#080A0F' : '#E7E5E0';
    ctx.fillRect(0, 0, w, h);

    const pad = Math.round(w * 0.036);
    const gap = Math.round(w * 0.022);
    const innerW = w - pad * 2;
    const innerH = h - pad * 2;
    const leftW = Math.round(innerW * 0.61);
    const rightW = innerW - leftW - gap;
    const radius = 26;

    // Card 1: Main Hero Stage (Left)
    ctx.save();
    drawRoundedRectPath(ctx, pad, pad, leftW, innerH, radius);
    ctx.fillStyle = theme.bgPrimary;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = theme.hairline;
    ctx.stroke();
    ctx.restore();

    drawGroundedProduct(
      ctx,
      trimmedCutout,
      pad + leftW * 0.5,
      pad + innerH * 0.46,
      leftW * 0.82,
      innerH * 0.64,
      theme.isDark
    );

    ctx.fillStyle = theme.inkPrimary;
    ctx.textAlign = lang === 'ar' ? 'right' : 'left';
    ctx.textBaseline = 'alphabetic';
    const heroTextX = lang === 'ar' ? pad + leftW - 28 : pad + 28;
    ctx.font = `800 ${Math.round(w * 0.038)}px ${fontHeading}`;
    ctx.fillText(resolvedTitle, heroTextX, pad + innerH - 58, leftW - 56);

    ctx.fillStyle = theme.inkMuted;
    ctx.font = `600 ${Math.round(w * 0.022)}px ${fontHeading}`;
    ctx.fillText(resolvedBadge, heroTextX, pad + innerH - 26, leftW - 56);

    // Right Column: 3 distinct purposeful brand cards
    const rx = pad + leftW + gap;
    const c1H = Math.round(innerH * 0.36);
    const c2H = Math.round(innerH * 0.32);
    const c3H = innerH - c1H - c2H - gap * 2;

    // Card 2 (Top-Right): Macro Weave / Material Detail
    const macro = extractMacroTextureCanvas(trimmedCutout, Math.max(rightW, c1H));
    ctx.save();
    drawRoundedRectPath(ctx, rx, pad, rightW, c1H, radius);
    ctx.clip();
    ctx.drawImage(macro, rx, pad, rightW, c1H);

    // Subtle dark gradient at bottom for crisp tag
    const tagGrad = ctx.createLinearGradient(rx, pad + c1H * 0.55, rx, pad + c1H);
    tagGrad.addColorStop(0, 'rgba(0,0,0,0)');
    tagGrad.addColorStop(1, 'rgba(8,10,15,0.82)');
    ctx.fillStyle = tagGrad;
    ctx.fillRect(rx, pad, rightW, c1H);

    ctx.fillStyle = '#F8FAFC';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${Math.round(w * 0.02)}px ${fontHeading}`;
    ctx.fillText(
      lang === 'ar' ? 'نسيج الخامة • 3.5X' : 'MATERIAL WEAVE • 3.5X',
      rx + rightW / 2,
      pad + c1H - 24
    );
    ctx.restore();

    // Card 3 (Middle-Right): Extracted Product Color DNA Swatches
    const c2Y = pad + c1H + gap;
    ctx.save();
    drawRoundedRectPath(ctx, rx, c2Y, rightW, c2H, radius);
    ctx.fillStyle = theme.bgSecondary;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = theme.hairline;
    ctx.stroke();

    ctx.fillStyle = theme.inkMuted;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${Math.round(w * 0.018)}px ${fontMono}`;
    ctx.fillText('PRODUCT COLOR DNA', rx + rightW / 2, c2Y + c2H * 0.2);

    const swatchR = Math.min(Math.round(rightW * 0.115), Math.round(c2H * 0.19));
    dna.swatches.forEach((hex, idx) => {
      const sx = rx + rightW * (0.24 + idx * 0.26);
      const sy = c2Y + c2H * 0.54;
      ctx.fillStyle = hex;
      ctx.beginPath();
      ctx.arc(sx, sy, swatchR, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = theme.isDark ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.12)';
      ctx.stroke();

      ctx.fillStyle = theme.inkPrimary;
      ctx.font = `700 ${Math.round(w * 0.014)}px ${fontMono}`;
      ctx.fillText(hex, sx, sy + swatchR + 18);
    });
    ctx.restore();

    // Card 4 (Bottom-Right): High-Contrast Brand / Feature Card
    const c3Y = c2Y + c2H + gap;
    ctx.save();
    drawRoundedRectPath(ctx, rx, c3Y, rightW, c3H, radius);
    ctx.fillStyle = dna.deepInkHex;
    ctx.fill();

    ctx.fillStyle = dna.accentHex;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${Math.round(w * 0.025)}px ${fontHeading}`;
    ctx.fillText(
      lang === 'ar' ? 'جودة معتمدة' : 'VERIFIED SPEC',
      rx + rightW / 2,
      c3Y + c3H * 0.36,
      rightW - 28
    );

    ctx.fillStyle = '#F8FAFC';
    ctx.font = `600 ${Math.round(w * 0.019)}px ${fontHeading}`;
    ctx.fillText(
      resolvedBadge,
      rx + rightW / 2,
      c3Y + c3H * 0.66,
      rightW - 28
    );
    ctx.restore();
  } else if (layout === 'split-magazine') {
    // 3. Asymmetric Editorial Magazine Split
    const splitX = Math.round(w * 0.56);
    ctx.fillStyle = theme.bgPrimary;
    ctx.fillRect(0, 0, splitX, h);

    ctx.fillStyle = dna.deepInkHex;
    ctx.fillRect(splitX, 0, w - splitX, h);

    // Accent vertical bar along split seam
    ctx.fillStyle = dna.accentHex;
    ctx.fillRect(splitX - 3, 0, 6, h);

    // Vertical oversized editorial typography on the dark panel
    ctx.save();
    ctx.translate(splitX + (w - splitX) * 0.72, h * 0.5);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 ${Math.round(w * 0.13)}px ${fontMono}`;
    ctx.fillText('COLLECTION 26', 0, 0);
    ctx.restore();

    // Product bridges dynamically across the split seam
    drawGroundedProduct(
      ctx,
      trimmedCutout,
      w * 0.48,
      h * 0.48,
      w * 0.68,
      h * 0.62,
      theme.isDark
    );

    // Editorial typography block at bottom-left
    const pad = Math.round(w * 0.055);
    ctx.fillStyle = theme.inkPrimary;
    ctx.textAlign = lang === 'ar' ? 'right' : 'left';
    ctx.textBaseline = 'alphabetic';
    const tx = lang === 'ar' ? splitX - 28 : pad;
    ctx.font = `800 ${Math.round(w * 0.044)}px ${fontHeading}`;
    ctx.fillText(resolvedTitle, tx, h - pad - 44, splitX - pad - 24);

    ctx.fillStyle = theme.inkMuted;
    ctx.font = `600 ${Math.round(w * 0.024)}px ${fontHeading}`;
    ctx.fillText(resolvedBadge, tx, h - pad - 10, splitX - pad - 24);
  } else if (layout === 'obsidian-spotlight') {
    // 4. Luxury Obsidian Spotlight (Pure Apple/Porsche restraint)
    ctx.fillStyle = '#080A0F';
    ctx.fillRect(0, 0, w, h);

    // Soft overhead studio softbox cone
    const cone = ctx.createRadialGradient(
      w * 0.5,
      h * 0.36,
      w * 0.03,
      w * 0.5,
      h * 0.48,
      w * 0.65
    );
    cone.addColorStop(0, 'rgba(255, 255, 255, 0.14)');
    cone.addColorStop(0.55, 'rgba(255, 255, 255, 0.04)');
    cone.addColorStop(1, 'rgba(8, 10, 15, 0)');
    ctx.fillStyle = cone;
    ctx.fillRect(0, 0, w, h);

    // Subtle horizon floor hairline
    const floorY = Math.round(h * 0.74);
    const lineGrad = ctx.createLinearGradient(w * 0.1, floorY, w * 0.9, floorY);
    lineGrad.addColorStop(0, 'rgba(212, 175, 55, 0)');
    lineGrad.addColorStop(0.5, 'rgba(212, 175, 55, 0.42)');
    lineGrad.addColorStop(1, 'rgba(212, 175, 55, 0)');
    ctx.strokeStyle = lineGrad;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(w * 0.1, floorY);
    ctx.lineTo(w * 0.9, floorY);
    ctx.stroke();

    drawGroundedProduct(
      ctx,
      trimmedCutout,
      w * 0.5,
      h * 0.47,
      w * 0.66,
      h * 0.54,
      true
    );

    // Minimalist luxury typography at bottom
    ctx.fillStyle = '#F8FAFC';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${Math.round(w * 0.042)}px ${fontHeading}`;
    ctx.fillText(resolvedTitle, w * 0.5, h * 0.83, w * 0.84);

    ctx.fillStyle = '#D4AF37';
    ctx.font = `600 ${Math.round(w * 0.024)}px ${fontHeading}`;
    ctx.fillText(resolvedBadge, w * 0.5, h * 0.89, w * 0.84);
  } else if (layout === 'duotone-pop') {
    // 5. High-Impact Commercial Drop Poster
    ctx.fillStyle = dna.deepInkHex;
    ctx.fillRect(0, 0, w, h);

    const framePad = Math.round(w * 0.065);
    drawWatermarkTypography(
      ctx,
      w,
      h,
      productLabel.trim() || 'DROP',
      dna.accentHex,
      0.16
    );

    // Crisp inner architectural card
    ctx.save();
    drawRoundedRectPath(
      ctx,
      framePad,
      framePad * 1.4,
      w - framePad * 2,
      h - framePad * 3.1,
      28
    );
    ctx.fillStyle = '#F7F6F2';
    ctx.fill();
    ctx.restore();

    drawGroundedProduct(
      ctx,
      trimmedCutout,
      w * 0.5,
      h * 0.46,
      w * 0.66,
      h * 0.52,
      false
    );

    // Bold bottom typography strip
    ctx.fillStyle = dna.accentHex;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${Math.round(w * 0.042)}px ${fontHeading}`;
    ctx.fillText(resolvedTitle, w * 0.5, h - framePad * 1.05, w * 0.84);

    ctx.fillStyle = '#F8FAFC';
    ctx.font = `600 ${Math.round(w * 0.023)}px ${fontHeading}`;
    ctx.fillText(resolvedBadge, w * 0.5, h - framePad * 0.48, w * 0.84);
  } else {
    // 6. Clean E-Commerce Cyclorama Packshot
    const sweep = ctx.createLinearGradient(0, 0, 0, h);
    sweep.addColorStop(0, theme.bgSecondary);
    sweep.addColorStop(0.7, theme.bgPrimary);
    sweep.addColorStop(1, theme.bgSecondary);
    ctx.fillStyle = sweep;
    ctx.fillRect(0, 0, w, h);

    drawGroundedProduct(
      ctx,
      trimmedCutout,
      w * 0.5,
      h * 0.47,
      w * 0.72,
      h * 0.62,
      theme.isDark
    );

    // Subtle glassmorphic bottom badge
    const pillW = Math.round(w * 0.64);
    const pillH = Math.round(h * 0.056);
    const px = (w - pillW) / 2;
    const py = h - pillH - Math.round(h * 0.055);

    ctx.save();
    drawRoundedRectPath(ctx, px, py, pillW, pillH, pillH / 2);
    ctx.fillStyle = theme.isDark
      ? 'rgba(255, 255, 255, 0.08)'
      : 'rgba(15, 23, 42, 0.06)';
    ctx.fill();
    ctx.strokeStyle = theme.hairline;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = theme.inkPrimary;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${Math.round(w * 0.025)}px ${fontHeading}`;
    ctx.fillText(resolvedBadge, w * 0.5, py + pillH / 2, pillW * 0.88);
    ctx.restore();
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
