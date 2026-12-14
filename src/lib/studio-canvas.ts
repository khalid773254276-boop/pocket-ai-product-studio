import { ASPECT_RATIOS } from '@/lib/i18n';
import {
  AspectRatioKey,
  BrandConfig,
  Language,
  PresetId,
} from '@/types/studio';

interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

async function decodeBlobViaCanvas(blob: Blob): Promise<HTMLImageElement> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(blob);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Failed to get 2D context for bitmap.');
      }
      ctx.drawImage(bitmap, 0, 0);
      const pngDataUrl = canvas.toDataURL('image/png');
      return await new Promise<HTMLImageElement>((resolve, reject) => {
        const outImg = new Image();
        outImg.onload = () => resolve(outImg);
        outImg.onerror = () => reject(new Error('Failed to load converted PNG.'));
        outImg.src = pngDataUrl;
      });
    } finally {
      bitmap.close();
    }
  }

  const objectUrl = URL.createObjectURL(blob);
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const outImg = new Image();
      outImg.onload = () => resolve(outImg);
      outImg.onerror = () => reject(new Error('Failed to load object URL image.'));
      outImg.src = objectUrl;
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function loadImageElement(src: string): Promise<HTMLImageElement> {
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      if (!src.startsWith('data:') && !src.startsWith('blob:')) {
        img.crossOrigin = 'anonymous';
      }
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Primary image decode failed.'));
      img.src = src;
    });
  } catch {
    try {
      const res = await fetch(src);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const blob = await res.blob();
      return await decodeBlobViaCanvas(blob);
    } catch {
      throw new Error(
        'صيغة الصورة غير مدعومة في المتصفح (جرّب صورة JPG أو PNG أو لقطة شاشة).'
      );
    }
  }
}

function getOpaqueBoundingBox(
  canvas: HTMLCanvasElement,
  alphaThreshold = 20
): BoundingBox {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { x: 0, y: 0, width: canvas.width, height: canvas.height };
  }

  const { width, height } = canvas;
  const imageData = ctx.getImageData(0, 0, width, height).data;

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    const rowOffset = y * width * 4;
    for (let x = 0; x < width; x++) {
      const alpha = imageData[rowOffset + x * 4 + 3];
      if (alpha > alphaThreshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return { x: 0, y: 0, width, height };
  }

  const padX = Math.round((maxX - minX) * 0.02);
  const padY = Math.round((maxY - minY) * 0.02);
  const safeX = Math.max(0, minX - padX);
  const safeY = Math.max(0, minY - padY);
  const safeW = Math.min(width - safeX, maxX - minX + 1 + padX * 2);
  const safeH = Math.min(height - safeY, maxY - minY + 1 + padY * 2);

  return {
    x: safeX,
    y: safeY,
    width: Math.max(1, safeW),
    height: Math.max(1, safeH),
  };
}

function resolveCustomPalette(customPrompt: string): {
  topBg: string;
  bottomBg: string;
  surface: string;
  accent: string;
} {
  const text = customPrompt.toLowerCase();
  if (
    text.includes('sea') ||
    text.includes('water') ||
    text.includes('ocean') ||
    text.includes('بحر') ||
    text.includes('ماء') ||
    text.includes('أزرق')
  ) {
    return {
      topBg: '#0C1E2C',
      bottomBg: '#163547',
      surface: '#1D465C',
      accent: '#7CD4E8',
    };
  }
  if (
    text.includes('rose') ||
    text.includes('pink') ||
    text.includes('floral') ||
    text.includes('ورد') ||
    text.includes('زهري')
  ) {
    return {
      topBg: '#26171D',
      bottomBg: '#3D252E',
      surface: '#543540',
      accent: '#F0B6C5',
    };
  }
  if (
    text.includes('desert') ||
    text.includes('sand') ||
    text.includes('gold') ||
    text.includes('رمال') ||
    text.includes('صحراء') ||
    text.includes('ذهب')
  ) {
    return {
      topBg: '#2A1F14',
      bottomBg: '#573F26',
      surface: '#7A5936',
      accent: '#E9C46A',
    };
  }
  if (
    text.includes('green') ||
    text.includes('forest') ||
    text.includes('nature') ||
    text.includes('أخضر') ||
    text.includes('طبيعة') ||
    text.includes('شجر')
  ) {
    return {
      topBg: '#121E17',
      bottomBg: '#223629',
      surface: '#2F4A38',
      accent: '#A9C98E',
    };
  }
  return {
    topBg: '#16141C',
    bottomBg: '#272230',
    surface: '#342E40',
    accent: '#D8B467',
  };
}

function drawMarbleGoldBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  horizonY: number
): void {
  const wallGrad = ctx.createLinearGradient(0, 0, w, horizonY);
  wallGrad.addColorStop(0, '#EFE8DA');
  wallGrad.addColorStop(0.55, '#E4D8C3');
  wallGrad.addColorStop(1, '#D3C1A3');
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, 0, w, horizonY);

  ctx.save();
  const beamGrad = ctx.createLinearGradient(w * 0.1, 0, w * 0.85, horizonY);
  beamGrad.addColorStop(0, 'rgba(255, 244, 214, 0.58)');
  beamGrad.addColorStop(0.5, 'rgba(218, 179, 92, 0.24)');
  beamGrad.addColorStop(1, 'rgba(218, 179, 92, 0)');
  ctx.fillStyle = beamGrad;
  ctx.beginPath();
  ctx.moveTo(w * 0.05, 0);
  ctx.lineTo(w * 0.62, 0);
  ctx.lineTo(w * 0.95, horizonY);
  ctx.lineTo(w * 0.25, horizonY);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  const floorGrad = ctx.createLinearGradient(0, horizonY, 0, h);
  floorGrad.addColorStop(0, '#F7F3EB');
  floorGrad.addColorStop(0.35, '#EAE1D0');
  floorGrad.addColorStop(1, '#CFC0A6');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, horizonY, w, h - horizonY);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, horizonY, w, h - horizonY);
  ctx.clip();

  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    const startX = (w / 6) * i - w * 0.1;
    ctx.moveTo(startX, horizonY);
    ctx.bezierCurveTo(
      startX + w * 0.14,
      horizonY + (h - horizonY) * 0.32,
      startX - w * 0.08,
      horizonY + (h - horizonY) * 0.68,
      startX + w * 0.18,
      h
    );
    ctx.strokeStyle =
      i % 2 === 0
        ? 'rgba(196, 155, 72, 0.22)'
        : 'rgba(148, 134, 114, 0.18)';
    ctx.lineWidth = i % 2 === 0 ? 2.5 : 4;
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(255, 252, 245, 0.75)';
  ctx.fillRect(0, horizonY - 2, w, 4);
  ctx.restore();
}

function drawMinimalPodiumBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  horizonY: number
): void {
  const bgGrad = ctx.createRadialGradient(
    w * 0.5,
    h * 0.35,
    w * 0.08,
    w * 0.5,
    h * 0.45,
    w * 0.85
  );
  bgGrad.addColorStop(0, '#F4F3F0');
  bgGrad.addColorStop(0.65, '#E2E0DB');
  bgGrad.addColorStop(1, '#C9C6BE');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  const archW = w * 0.56;
  const archH = h * 0.54;
  const archX = (w - archW) / 2;
  const archY = horizonY - archH * 0.82;
  const archGrad = ctx.createLinearGradient(archX, archY, archX + archW, horizonY);
  archGrad.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
  archGrad.addColorStop(1, 'rgba(195, 191, 182, 0.35)');
  ctx.fillStyle = archGrad;
  ctx.beginPath();
  ctx.arc(w / 2, archY + archW / 2, archW / 2, Math.PI, 0, false);
  ctx.lineTo(archX + archW, horizonY);
  ctx.lineTo(archX, horizonY);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  const floorGrad = ctx.createLinearGradient(0, horizonY, 0, h);
  floorGrad.addColorStop(0, '#D8D5CE');
  floorGrad.addColorStop(1, '#BDB9B0');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, horizonY, w, h - horizonY);

  const podW = w * 0.64;
  const podH = (h - horizonY) * 0.58;
  const podX = (w - podW) / 2;
  const podTopY = horizonY - podH * 0.14;
  const ellipseRy = podW * 0.11;

  const bodyGrad = ctx.createLinearGradient(podX, podTopY, podX + podW, podTopY);
  bodyGrad.addColorStop(0, '#CFCBC2');
  bodyGrad.addColorStop(0.35, '#F6F5F2');
  bodyGrad.addColorStop(0.75, '#DFDCD4');
  bodyGrad.addColorStop(1, '#B8B4AA');
  ctx.fillStyle = bodyGrad;
  ctx.fillRect(podX, podTopY, podW, podH);

  ctx.beginPath();
  ctx.ellipse(w / 2, podTopY, podW / 2, ellipseRy, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#FAF9F6';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawDarkLuxuryBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  horizonY: number
): void {
  const bgGrad = ctx.createRadialGradient(
    w * 0.5,
    h * 0.34,
    w * 0.04,
    w * 0.5,
    h * 0.42,
    w * 0.85
  );
  bgGrad.addColorStop(0, '#332A1D');
  bgGrad.addColorStop(0.38, '#171518');
  bgGrad.addColorStop(1, '#070709');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  const haloGrad = ctx.createRadialGradient(
    w * 0.5,
    horizonY - h * 0.18,
    w * 0.12,
    w * 0.5,
    horizonY - h * 0.18,
    w * 0.36
  );
  haloGrad.addColorStop(0, 'rgba(212, 175, 55, 0.24)');
  haloGrad.addColorStop(0.6, 'rgba(212, 175, 55, 0.07)');
  haloGrad.addColorStop(1, 'rgba(212, 175, 55, 0)');
  ctx.fillStyle = haloGrad;
  ctx.fillRect(0, 0, w, horizonY);
  ctx.restore();

  const floorGrad = ctx.createLinearGradient(0, horizonY, 0, h);
  floorGrad.addColorStop(0, '#1B1A1E');
  floorGrad.addColorStop(0.3, '#101013');
  floorGrad.addColorStop(1, '#060608');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, horizonY, w, h - horizonY);

  const lineGrad = ctx.createLinearGradient(w * 0.1, horizonY, w * 0.9, horizonY);
  lineGrad.addColorStop(0, 'rgba(212, 175, 55, 0)');
  lineGrad.addColorStop(0.5, 'rgba(212, 175, 55, 0.55)');
  lineGrad.addColorStop(1, 'rgba(212, 175, 55, 0)');
  ctx.fillStyle = lineGrad;
  ctx.fillRect(0, horizonY - 1, w, 3);
}

function drawBotanicalWoodBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  horizonY: number
): void {
  const wallGrad = ctx.createLinearGradient(0, 0, w, horizonY);
  wallGrad.addColorStop(0, '#F5EFE4');
  wallGrad.addColorStop(1, '#DFD2BC');
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, 0, w, horizonY);

  ctx.save();
  ctx.fillStyle = 'rgba(72, 84, 58, 0.11)';
  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.translate(w * (0.12 + i * 0.14), horizonY * 0.25);
    ctx.rotate((-28 + i * 11) * (Math.PI / 180));
    ctx.beginPath();
    ctx.ellipse(0, 0, w * 0.045, w * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  const woodGrad = ctx.createLinearGradient(0, horizonY, 0, h);
  woodGrad.addColorStop(0, '#6E4B32');
  woodGrad.addColorStop(0.45, '#543723');
  woodGrad.addColorStop(1, '#362214');
  ctx.fillStyle = woodGrad;
  ctx.fillRect(0, horizonY, w, h - horizonY);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, horizonY, w, h - horizonY);
  ctx.clip();
  for (let y = horizonY + 12; y < h; y += 18) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(w * 0.33, y + 4, w * 0.66, y - 4, w, y + 2);
    ctx.strokeStyle = 'rgba(28, 16, 8, 0.22)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(245, 224, 185, 0.45)';
  ctx.fillRect(0, horizonY, w, 3);
  ctx.restore();
}

function drawCustomMoodBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  horizonY: number,
  customPrompt: string
): void {
  const palette = resolveCustomPalette(customPrompt);
  const wallGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
  wallGrad.addColorStop(0, palette.topBg);
  wallGrad.addColorStop(1, palette.bottomBg);
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, 0, w, horizonY);

  const glow = ctx.createRadialGradient(
    w * 0.5,
    horizonY * 0.65,
    w * 0.05,
    w * 0.5,
    horizonY * 0.65,
    w * 0.55
  );
  glow.addColorStop(0, `${palette.accent}44`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, horizonY);

  const floorGrad = ctx.createLinearGradient(0, horizonY, 0, h);
  floorGrad.addColorStop(0, palette.surface);
  floorGrad.addColorStop(1, palette.topBg);
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, horizonY, w, h - horizonY);

  ctx.fillStyle = `${palette.accent}66`;
  ctx.fillRect(0, horizonY - 1, w, 2);
}

export async function drawBrandWatermark(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  brand: BrandConfig,
  lang: Language
): Promise<void> {
  if (!brand.enabled) return;
  const cleanName = brand.storeName.trim();
  const cleanTagline = brand.tagline.trim();
  if (!cleanName && !brand.logoDataUrl) return;

  const scale = canvasWidth / 1080;
  const margin = Math.round(44 * scale);
  const padX = Math.round(24 * scale);
  const padY = Math.round(16 * scale);
  const logoSize = brand.logoDataUrl ? Math.round(54 * scale) : 0;
  const gap = brand.logoDataUrl && cleanName ? Math.round(16 * scale) : 0;

  let logoImg: HTMLImageElement | null = null;
  if (brand.logoDataUrl) {
    try {
      logoImg = await loadImageElement(brand.logoDataUrl);
    } catch {
      logoImg = null;
    }
  }

  ctx.save();
  const titleFontSize = Math.round(26 * scale);
  const tagFontSize = Math.round(17 * scale);
  const titleFont =
    lang === 'ar'
      ? `700 ${titleFontSize}px "Readex Pro", "IBM Plex Sans Arabic", sans-serif`
      : `700 ${titleFontSize}px "Plus Jakarta Sans", sans-serif`;
  const tagFont =
    lang === 'ar'
      ? `400 ${tagFontSize}px "IBM Plex Sans Arabic", sans-serif`
      : `400 ${tagFontSize}px "Plus Jakarta Sans", sans-serif`;

  ctx.font = titleFont;
  const nameWidth = cleanName ? ctx.measureText(cleanName).width : 0;
  ctx.font = tagFont;
  const tagWidth = cleanTagline ? ctx.measureText(cleanTagline).width : 0;

  const textBlockWidth = Math.max(nameWidth, tagWidth);
  const effectiveLogoSize = logoImg ? logoSize : 0;
  const effectiveGap = logoImg && textBlockWidth > 0 ? gap : 0;

  const pillWidth = Math.min(
    canvasWidth - margin * 2,
    padX * 2 + effectiveLogoSize + effectiveGap + textBlockWidth
  );
  const pillHeight = Math.max(
    effectiveLogoSize + padY * 2,
    (cleanTagline ? titleFontSize + tagFontSize + 10 : titleFontSize + 6) +
      padY * 2
  );

  let boxX = margin;
  let boxY = canvasHeight - margin - pillHeight;

  if (brand.position === 'bottom-end') {
    boxX = canvasWidth - margin - pillWidth;
    boxY = canvasHeight - margin - pillHeight;
  } else if (brand.position === 'top-end') {
    boxX = canvasWidth - margin - pillWidth;
    boxY = margin;
  }

  const radius = Math.round(18 * scale);
  ctx.beginPath();
  ctx.roundRect(boxX, boxY, pillWidth, pillHeight, radius);
  ctx.fillStyle = 'rgba(11, 11, 14, 0.78)';
  ctx.fill();
  ctx.lineWidth = Math.max(1.5, 2 * scale);
  ctx.strokeStyle = 'rgba(201, 164, 76, 0.55)';
  ctx.stroke();

  let cursorX = boxX + padX;
  if (logoImg) {
    const logoY = boxY + (pillHeight - effectiveLogoSize) / 2;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(
      cursorX,
      logoY,
      effectiveLogoSize,
      effectiveLogoSize,
      Math.round(10 * scale)
    );
    ctx.clip();
    ctx.drawImage(
      logoImg,
      cursorX,
      logoY,
      effectiveLogoSize,
      effectiveLogoSize
    );
    ctx.restore();
    cursorX += effectiveLogoSize + effectiveGap;
  }

  if (cleanName) {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FAF7F0';
    ctx.font = titleFont;

    if (cleanTagline) {
      const centerY = boxY + pillHeight / 2;
      ctx.fillText(
        cleanName,
        cursorX,
        centerY - tagFontSize * 0.62,
        pillWidth - (cursorX - boxX) - padX
      );
      ctx.fillStyle = '#DEC06A';
      ctx.font = tagFont;
      ctx.fillText(
        cleanTagline,
        cursorX,
        centerY + titleFontSize * 0.68,
        pillWidth - (cursorX - boxX) - padX
      );
    } else {
      ctx.fillText(
        cleanName,
        cursorX,
        boxY + pillHeight / 2,
        pillWidth - (cursorX - boxX) - padX
      );
    }
  }

  ctx.restore();
}

export async function renderStudioScene(params: {
  cutoutCanvas: HTMLCanvasElement;
  presetId: PresetId;
  customPrompt: string;
  aspectRatio: AspectRatioKey;
  brand: BrandConfig;
  lang: Language;
}): Promise<{ dataUrl: string; width: number; height: number }> {
  const { cutoutCanvas, presetId, customPrompt, aspectRatio, brand, lang } =
    params;
  const spec = ASPECT_RATIOS[aspectRatio];
  const { width: w, height: h } = spec;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const ctx = outCanvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to initialize 2D studio canvas.');
  }

  const horizonY = Math.round(h * 0.67);

  switch (presetId) {
    case 'marble-gold':
      drawMarbleGoldBackdrop(ctx, w, h, horizonY);
      break;
    case 'minimal-podium':
      drawMinimalPodiumBackdrop(ctx, w, h, horizonY);
      break;
    case 'dark-luxury':
      drawDarkLuxuryBackdrop(ctx, w, h, horizonY);
      break;
    case 'botanical-wood':
      drawBotanicalWoodBackdrop(ctx, w, h, horizonY);
      break;
    case 'custom':
      drawCustomMoodBackdrop(ctx, w, h, horizonY, customPrompt);
      break;
  }

  const bbox = getOpaqueBoundingBox(cutoutCanvas);
  const maxProdW = w * 0.66;
  const maxProdH = h * (aspectRatio === '9:16' ? 0.52 : 0.62);
  const scaleFactor = Math.min(maxProdW / bbox.width, maxProdH / bbox.height);

  const drawW = Math.round(bbox.width * scaleFactor);
  const drawH = Math.round(bbox.height * scaleFactor);
  const drawX = Math.round((w - drawW) / 2);
  const baseLineY =
    presetId === 'minimal-podium'
      ? Math.round(horizonY + (h - horizonY) * 0.02)
      : Math.round(horizonY + (h - horizonY) * 0.24);
  const drawY = Math.max(Math.round(h * 0.08), baseLineY - drawH);
  const contactY = drawY + drawH;

  ctx.save();
  const ambientShadow = ctx.createRadialGradient(
    w / 2,
    contactY,
    drawW * 0.06,
    w / 2,
    contactY,
    drawW * 0.62
  );
  ambientShadow.addColorStop(0, 'rgba(0, 0, 0, 0.44)');
  ambientShadow.addColorStop(0.55, 'rgba(0, 0, 0, 0.18)');
  ambientShadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = ambientShadow;
  ctx.beginPath();
  ctx.ellipse(w / 2, contactY, drawW * 0.62, drawW * 0.13, 0, 0, Math.PI * 2);
  ctx.fill();

  const tightShadow = ctx.createRadialGradient(
    w / 2,
    contactY,
    drawW * 0.02,
    w / 2,
    contactY,
    drawW * 0.36
  );
  tightShadow.addColorStop(0, 'rgba(0, 0, 0, 0.68)');
  tightShadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = tightShadow;
  ctx.beginPath();
  ctx.ellipse(w / 2, contactY, drawW * 0.36, drawW * 0.055, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  if (presetId === 'marble-gold' || presetId === 'dark-luxury') {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, contactY, w, h - contactY);
    ctx.clip();
    ctx.globalAlpha = presetId === 'dark-luxury' ? 0.2 : 0.14;
    ctx.translate(0, contactY * 2 + 4);
    ctx.scale(1, -1);
    ctx.drawImage(
      cutoutCanvas,
      bbox.x,
      bbox.y,
      bbox.width,
      bbox.height,
      drawX,
      drawY,
      drawW,
      drawH
    );
    ctx.restore();

    const fadeGrad = ctx.createLinearGradient(
      0,
      contactY,
      0,
      Math.min(h, contactY + drawH * 0.45)
    );
    fadeGrad.addColorStop(0, 'rgba(0,0,0,0)');
    fadeGrad.addColorStop(
      1,
      presetId === 'dark-luxury' ? '#0C0C0F' : '#DDD0B8'
    );
    ctx.fillStyle = fadeGrad;
    ctx.fillRect(0, contactY, w, Math.min(h - contactY, drawH * 0.45));
  }

  ctx.save();
  ctx.shadowColor =
    presetId === 'dark-luxury' || presetId === 'marble-gold'
      ? 'rgba(235, 200, 120, 0.22)'
      : 'rgba(255, 255, 255, 0.18)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetX = -4;
  ctx.shadowOffsetY = -4;
  ctx.drawImage(
    cutoutCanvas,
    bbox.x,
    bbox.y,
    bbox.width,
    bbox.height,
    drawX,
    drawY,
    drawW,
    drawH
  );
  ctx.restore();

  const vignette = ctx.createRadialGradient(
    w / 2,
    h / 2,
    w * 0.35,
    w / 2,
    h / 2,
    Math.max(w, h) * 0.78
  );
  vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vignette.addColorStop(1, 'rgba(0, 0, 0, 0.26)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);

  await drawBrandWatermark(ctx, w, h, brand, lang);

  return {
    dataUrl: outCanvas.toDataURL('image/png', 0.96),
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
  const { width: w, height: h } = spec;

  const img = await loadImageElement(generatedImageDataUrl);
  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const ctx = outCanvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to initialize framing canvas.');
  }

  const imgRatio = img.width / img.height;
  const targetRatio = w / h;

  let sx = 0;
  let sy = 0;
  let sWidth = img.width;
  let sHeight = img.height;

  if (imgRatio > targetRatio) {
    sWidth = Math.round(img.height * targetRatio);
    sx = Math.round((img.width - sWidth) / 2);
  } else {
    sHeight = Math.round(img.width / targetRatio);
    sy = Math.round((img.height - sHeight) / 2);
  }

  ctx.drawImage(img, sx, sy, sWidth, sHeight, 0, 0, w, h);

  await drawBrandWatermark(ctx, w, h, brand, lang);

  return {
    dataUrl: outCanvas.toDataURL('image/png', 0.96),
    width: w,
    height: h,
  };
}
