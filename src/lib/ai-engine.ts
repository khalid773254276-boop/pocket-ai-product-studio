import { ASPECT_RATIOS } from '@/lib/i18n';
import {
  frameGeneratedImageWithBrand,
  loadImageElement,
  renderCleanStudioPackshot,
} from '@/lib/studio-canvas';
import {
  AspectRatioKey,
  BrandConfig,
  CutoutMode,
  EngineMode,
  Language,
  PresetId,
  ProcessingProgress,
  StudioRenderResult,
} from '@/types/studio';

interface RunPipelineParams {
  sourceDataUrl: string;
  cachedCutoutDataUrl: string | null;
  engineMode: EngineMode;
  cutoutMode: CutoutMode;
  geminiApiKey: string;
  presetId: PresetId;
  productLabel: string;
  customPrompt: string;
  aspectRatio: AspectRatioKey;
  brand: BrandConfig;
  lang: Language;
  onProgress: (progress: ProcessingProgress) => void;
}

function clampByte(value: number): number {
  if (value < 0) return 0;
  if (value > 255) return 255;
  return Math.round(value);
}

function euclideanDistSq(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number
): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return dr * dr + dg * dg + db * db;
}

interface ColorCluster {
  r: number;
  g: number;
  b: number;
}

function buildStrictBorderClusters(
  data: Uint8ClampedArray,
  w: number,
  h: number
): ColorCluster[] {
  const clusters: ColorCluster[] = [];
  const mergeThreshSq = 28 * 28;

  const addSample = (r: number, g: number, b: number) => {
    for (let i = 0; i < clusters.length; i++) {
      const c = clusters[i];
      if (euclideanDistSq(r, g, b, c.r, c.g, c.b) < mergeThreshSq) {
        c.r = (c.r + r) * 0.5;
        c.g = (c.g + g) * 0.5;
        c.b = (c.b + b) * 0.5;
        return;
      }
    }
    if (clusters.length < 12) {
      clusters.push({ r, g, b });
    }
  };

  const stepX = Math.max(1, Math.floor(w / 32));
  const stepY = Math.max(1, Math.floor(h / 32));

  for (let x = 0; x < w; x += stepX) {
    const t = x * 4;
    const b = ((h - 1) * w + x) * 4;
    addSample(data[t], data[t + 1], data[t + 2]);
    addSample(data[b], data[b + 1], data[b + 2]);
  }
  for (let y = 0; y < h; y += stepY) {
    const l = y * w * 4;
    const r = (y * w + (w - 1)) * 4;
    addSample(data[l], data[l + 1], data[l + 2]);
    addSample(data[r], data[r + 1], data[r + 2]);
  }

  return clusters;
}

function minClusterDistSq(
  r: number,
  g: number,
  b: number,
  clusters: ColorCluster[]
): number {
  let best = Number.POSITIVE_INFINITY;
  for (let i = 0; i < clusters.length; i++) {
    const c = clusters[i];
    const d = euclideanDistSq(r, g, b, c.r, c.g, c.b);
    if (d < best) best = d;
  }
  return best;
}

function createSoftFramedFullProduct(img: HTMLImageElement): HTMLCanvasElement {
  const maxDim = 960;
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const r = Math.round(Math.min(w, h) * 0.05);
  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.arcTo(w, 0, w, h, r);
  ctx.arcTo(w, h, 0, h, r);
  ctx.arcTo(0, h, 0, 0, r);
  ctx.arcTo(0, 0, w, 0, r);
  ctx.closePath();
  ctx.clip();

  ctx.drawImage(img, 0, 0, w, h);
  return canvas;
}

function protectedBorderFloodMatting(img: HTMLImageElement): HTMLCanvasElement {
  const maxDim = 960;
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to create matting canvas.');
  }

  ctx.drawImage(img, 0, 0, w, h);
  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;

  const bgClusters = buildStrictBorderClusters(data, w, h);
  const total = w * h;
  const visited = new Uint8Array(total);
  const bgMask = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const isBackgroundPixel = (idx: number): boolean => {
    const cx = idx % w;
    const cy = (idx - cx) / w;
    const nx = (cx - w * 0.5) / (w * 0.5);
    const ny = (cy - h * 0.5) / (h * 0.5);
    const radial = Math.sqrt(nx * nx + ny * ny);
    if (radial < 0.36) return false;

    const p = idx * 4;
    const threshSq = radial < 0.55 ? 24 * 24 : 34 * 34;
    return (
      minClusterDistSq(data[p], data[p + 1], data[p + 2], bgClusters) < threshSq
    );
  };

  for (let x = 0; x < w; x++) {
    const top = x;
    const bot = (h - 1) * w + x;
    if (!visited[top] && isBackgroundPixel(top)) {
      visited[top] = 1;
      bgMask[top] = 1;
      queue[tail++] = top;
    }
    if (!visited[bot] && isBackgroundPixel(bot)) {
      visited[bot] = 1;
      bgMask[bot] = 1;
      queue[tail++] = bot;
    }
  }

  for (let y = 0; y < h; y++) {
    const left = y * w;
    const right = y * w + (w - 1);
    if (!visited[left] && isBackgroundPixel(left)) {
      visited[left] = 1;
      bgMask[left] = 1;
      queue[tail++] = left;
    }
    if (!visited[right] && isBackgroundPixel(right)) {
      visited[right] = 1;
      bgMask[right] = 1;
      queue[tail++] = right;
    }
  }

  while (head < tail) {
    const curr = queue[head++];
    const cx = curr % w;
    const cy = (curr - cx) / w;

    const n0 = cy > 0 ? curr - w : -1;
    const n1 = cy < h - 1 ? curr + w : -1;
    const n2 = cx > 0 ? curr - 1 : -1;
    const n3 = cx < w - 1 ? curr + 1 : -1;

    if (n0 >= 0 && !visited[n0]) {
      visited[n0] = 1;
      if (isBackgroundPixel(n0)) {
        bgMask[n0] = 1;
        queue[tail++] = n0;
      }
    }
    if (n1 >= 0 && !visited[n1]) {
      visited[n1] = 1;
      if (isBackgroundPixel(n1)) {
        bgMask[n1] = 1;
        queue[tail++] = n1;
      }
    }
    if (n2 >= 0 && !visited[n2]) {
      visited[n2] = 1;
      if (isBackgroundPixel(n2)) {
        bgMask[n2] = 1;
        queue[tail++] = n2;
      }
    }
    if (n3 >= 0 && !visited[n3]) {
      visited[n3] = 1;
      if (isBackgroundPixel(n3)) {
        bgMask[n3] = 1;
        queue[tail++] = n3;
      }
    }
  }

  let fgPixels = 0;
  for (let i = 0; i < total; i++) {
    if (!bgMask[i]) fgPixels++;
  }

  const fgRatio = fgPixels / Math.max(1, total);
  if (fgRatio < 0.06 || fgRatio > 0.96) {
    return createSoftFramedFullProduct(img);
  }

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      const p = idx * 4;
      if (bgMask[idx]) {
        data[p + 3] = 0;
        continue;
      }
      let fgNeighbors = 0;
      let count = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= w) continue;
          if (!bgMask[ny * w + nx]) fgNeighbors++;
          count++;
        }
      }
      data[p + 3] = clampByte((fgNeighbors / Math.max(1, count)) * 255);
    }
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

function getOpaquePixelRatio(canvas: HTMLCanvasElement): number {
  const ctx = canvas.getContext('2d');
  if (!ctx) return 0;
  const { width, height } = canvas;
  const data = ctx.getImageData(0, 0, width, height).data;
  let opaque = 0;
  const total = width * height;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] > 64) opaque++;
  }
  return opaque / Math.max(1, total);
}

async function isolateProductLocally(
  sourceDataUrl: string,
  cutoutMode: CutoutMode,
  onProgress: (progress: ProcessingProgress) => void
): Promise<{ cutoutCanvas: HTMLCanvasElement; usedFallback: boolean }> {
  const img = await loadImageElement(sourceDataUrl);

  if (cutoutMode === 'no-cutout') {
    onProgress({
      stage: 'isolating',
      percent: 45,
      messageAr: 'جاري تجهيز إطار المنتج الكامل...',
      messageEn: 'Preparing full product frame...',
    });
    return {
      cutoutCanvas: createSoftFramedFullProduct(img),
      usedFallback: false,
    };
  }

  onProgress({
    stage: 'isolating',
    percent: 22,
    messageAr: 'جاري تشغيل محرك القص العصبي لعزل المنتج...',
    messageEn: 'Running neural segmentation to isolate product...',
  });

  try {
    const imglyModule = await import('@imgly/background-removal');
    const removeBackground = imglyModule.removeBackground;
    const sourceBlob = await (await fetch(sourceDataUrl)).blob();

    const cutoutBlob = await Promise.race([
      removeBackground(sourceBlob, {
        model: 'isnet_fp16',
        output: { format: 'image/png', quality: 0.95 },
        progress: (_key: string, current: number, total: number) => {
          if (total > 0) {
            const pct = 25 + Math.round((current / total) * 35);
            onProgress({
              stage: 'isolating',
              percent: pct,
              messageAr:
                'جاري قص المنتج بدقة على جهازك (يُحفظ في المتصفح للعمل أوفلاين)...',
              messageEn: 'Segmenting product cleanly on device...',
            });
          }
        },
      }),
      new Promise<never>((_, reject) =>
        window.setTimeout(() => reject(new Error('Segmentation timeout')), 45000)
      ),
    ]);

    const blobUrl = URL.createObjectURL(cutoutBlob);
    try {
      const cutoutImg = await loadImageElement(blobUrl);
      const canvas = document.createElement('canvas');
      canvas.width = cutoutImg.width;
      canvas.height = cutoutImg.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Cutout context failed.');
      ctx.drawImage(cutoutImg, 0, 0);

      const ratio = getOpaquePixelRatio(canvas);
      if (ratio < 0.03) {
        throw new Error('Neural cutout area too small');
      }

      return { cutoutCanvas: canvas, usedFallback: false };
    } finally {
      URL.revokeObjectURL(blobUrl);
    }
  } catch {
    onProgress({
      stage: 'isolating',
      percent: 58,
      messageAr: 'جاري تطبيق العزل المحلي النظيف للمنتج...',
      messageEn: 'Applying clean local product isolation...',
    });
    const fallbackCanvas = protectedBorderFloodMatting(img);
    return { cutoutCanvas: fallbackCanvas, usedFallback: true };
  }
}

function buildPhotorealisticStudioPrompt(params: {
  presetId: PresetId;
  productLabel: string;
  customPrompt: string;
  aspectRatio: AspectRatioKey;
}): string {
  const { presetId, productLabel, customPrompt, aspectRatio } = params;
  const spec = ASPECT_RATIOS[aspectRatio];

  const productSubject = productLabel.trim()
    ? `the uploaded ${productLabel.trim()}`
    : 'the exact uploaded product';

  const sceneDirections: Record<PresetId, string> = {
    'dark-architectural-stone': [
      `Place ${productSubject} resting naturally on a chiseled dark charcoal basalt stone pedestal inside a luxury minimalist studio.`,
      'Re-light the product in 3D from a dramatic 3/4 hero camera angle with warm golden-hour rim lighting, crisp specular highlights on textures, and deep natural contact shadows where it meets the stone.',
      'Dark obsidian architectural backdrop with subtle volumetric light falloff.',
    ].join(' '),
    'warm-travertine-sunlight': [
      `Photograph ${productSubject} resting on a sculptural warm beige travertine marble block.`,
      'Natural golden morning sunlight casting soft architectural window louver shadows across the wall and floor, with warm ambient bounce light illuminating the product textures and natural grounded contact shadows.',
    ].join(' '),
    'pure-cyclorama-studio': [
      `Shoot ${productSubject} in an Apple-grade commercial e-commerce cyclorama studio.`,
      'Soft overhead diffused softbox lighting, clean neutral light-grey seamless sweep background, crisp micro-contrast on materials, and realistic soft floor contact shadows.',
    ].join(' '),
    'dramatic-rim-levitation': [
      `Capture ${productSubject} in a dynamic 3/4 floating hero perspective mid-air above a dark matte slate surface.`,
      'Dramatic cyan and warm key rim lights sculpting the silhouette and surface weave, with a soft cast shadow on the floor below.',
    ].join(' '),
    'water-splash-fresh': [
      `Photograph ${productSubject} resting on a dark wet reflective slate surface surrounded by crystal-clear water droplets and a dynamic splash frozen at 1/4000s shutter speed.`,
      'Crisp cool studio rim lighting refracting through the water droplets and reflecting on the wet surface.',
    ].join(' '),
    'editorial-lifestyle': [
      `Place ${productSubject} in an authentic, upscale real-world architectural setting matching the product category.`,
      'Shot on an 85mm f/1.4 prime lens with creamy natural background bokeh, warm natural daylight, and true-to-life surface shadows.',
    ].join(' '),
    custom: customPrompt.trim(),
  };

  return [
    'You are a world-class commercial product photographer shooting on a Hasselblad medium-format camera.',
    'CRITICAL RULE: Keep the exact design, colors, materials, stitching/labels, and proportions of the uploaded product 100% faithful and recognizable, while completely replacing the flat phone lighting and background with true 3D studio lighting, natural perspective, reflections, and grounded contact shadows.',
    'Do NOT add any text, watermarks, badges, borders, or split panels — output a single, pure, full-bleed commercial photograph.',
    sceneDirections[presetId],
    `Aspect ratio: ${aspectRatio} (${spec.width}x${spec.height}).`,
  ].join(' ');
}

/**
 * Converts any blob: URL or data: URL into a clean, optimized JPEG base64 payload (max 1024px)
 * so Gemini API accepts 100% of mobile camera & gallery uploads reliably.
 */
async function sourceToGeminiBase64(
  sourceUrl: string
): Promise<{ mimeType: string; base64Data: string }> {
  const img = await loadImageElement(sourceUrl);
  const maxDim = 1024;
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to prepare image canvas for Gemini.');
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);

  const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.92);
  const commaIdx = jpegDataUrl.indexOf(',');
  if (commaIdx === -1) {
    throw new Error('Failed to encode JPEG base64 payload.');
  }

  return {
    mimeType: 'image/jpeg',
    base64Data: jpegDataUrl.slice(commaIdx + 1),
  };
}

async function generateWithGeminiByok(params: {
  apiKey: string;
  sourceDataUrl: string;
  presetId: PresetId;
  productLabel: string;
  customPrompt: string;
  aspectRatio: AspectRatioKey;
  onProgress: (progress: ProcessingProgress) => void;
}): Promise<string> {
  const {
    apiKey,
    sourceDataUrl,
    presetId,
    productLabel,
    customPrompt,
    aspectRatio,
    onProgress,
  } = params;

  onProgress({
    stage: 'generating_scene',
    percent: 42,
    messageAr: 'جاري إعادة إضاءة المنتج وتصويره في الاستوديو عبر Gemini 3D...',
    messageEn: 'Re-lighting and rendering 3D studio scene with Gemini...',
  });

  const { mimeType, base64Data } = await sourceToGeminiBase64(sourceDataUrl);
  const promptText = buildPhotorealisticStudioPrompt({
    presetId,
    productLabel,
    customPrompt,
    aspectRatio,
  });

  const candidateModels = [
    'gemini-2.0-flash-exp-image-generation',
    'gemini-2.5-flash-image',
    'gemini-2.0-flash-exp',
  ];

  let lastError = 'Gemini image generation failed.';

  for (let i = 0; i < candidateModels.length; i++) {
    const model = candidateModels[i];
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: promptText },
              {
                inlineData: {
                  mimeType,
                  data: base64Data,
                },
              },
            ],
          },
        ],
        generationConfig: {
          responseModalities: ['IMAGE', 'TEXT'],
        },
      }),
    });

    if (!response.ok) {
      let detail = `HTTP ${response.status}`;
      try {
        const errJson = (await response.json()) as {
          error?: { message?: string };
        };
        if (errJson.error?.message) {
          detail = errJson.error.message;
        }
      } catch {
        // Keep status
      }
      lastError = `Gemini (${model}): ${detail}`;
      if (response.status === 404 || response.status === 400) {
        continue;
      }
      throw new Error(lastError);
    }

    const data = (await response.json()) as {
      candidates?: Array<{
        content?: {
          parts?: Array<{
            inlineData?: { mimeType?: string; data?: string };
            inline_data?: { mime_type?: string; data?: string };
          }>;
        };
      }>;
    };

    const parts = data.candidates?.[0]?.content?.parts ?? [];
    for (const part of parts) {
      const inline = part.inlineData ?? part.inline_data;
      if (inline?.data) {
        const outMime =
          (inline as { mimeType?: string; mime_type?: string }).mimeType ??
          (inline as { mimeType?: string; mime_type?: string }).mime_type ??
          'image/png';
        return `data:${outMime};base64,${inline.data}`;
      }
    }

    lastError = `Model ${model} returned no image.`;
  }

  throw new Error(lastError);
}

export async function runHybridStudioPipeline(
  params: RunPipelineParams
): Promise<StudioRenderResult> {
  const {
    sourceDataUrl,
    cachedCutoutDataUrl,
    engineMode,
    cutoutMode,
    geminiApiKey,
    presetId,
    productLabel,
    customPrompt,
    aspectRatio,
    brand,
    lang,
    onProgress,
  } = params;

  const spec = ASPECT_RATIOS[aspectRatio];

  if (engineMode === 'gemini') {
    const generatedRawUrl = await generateWithGeminiByok({
      apiKey: geminiApiKey,
      sourceDataUrl,
      presetId,
      productLabel,
      customPrompt,
      aspectRatio,
      onProgress,
    });

    onProgress({
      stage: 'compositing',
      percent: 86,
      messageAr: 'جاري ضبط المقاس النهائي بجودة HD...',
      messageEn: 'Finalizing HD studio framing...',
    });

    const framed = await frameGeneratedImageWithBrand({
      generatedImageDataUrl: generatedRawUrl,
      aspectRatio,
      brand,
      lang,
    });

    onProgress({
      stage: 'done',
      percent: 100,
      messageAr: 'اكتملت لقطة الاستوديو بنجاح',
      messageEn: 'Studio photograph ready',
    });

    return {
      id: `render-${Date.now()}`,
      finalDataUrl: framed.dataUrl,
      isolatedCutoutDataUrl: cachedCutoutDataUrl,
      engineUsed: 'gemini',
      usedFallbackMatting: false,
      presetUsed: presetId,
      width: framed.width,
      height: framed.height,
      createdAt: Date.now(),
    };
  }

  let cutoutCanvas: HTMLCanvasElement;
  let cutoutDataUrl: string;
  let usedFallback = false;

  if (cachedCutoutDataUrl) {
    onProgress({
      stage: 'isolating',
      percent: 45,
      messageAr: 'جاري استخدام قص المنتج النظيف...',
      messageEn: 'Reusing clean product cutout...',
    });
    cutoutCanvas = await loadImageElement(cachedCutoutDataUrl).then((img) => {
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext('2d');
      ctx?.drawImage(img, 0, 0);
      return c;
    });
    cutoutDataUrl = cachedCutoutDataUrl;
  } else {
    const isolated = await isolateProductLocally(
      sourceDataUrl,
      cutoutMode,
      onProgress
    );
    cutoutCanvas = isolated.cutoutCanvas;
    usedFallback = isolated.usedFallback;
    cutoutDataUrl = cutoutCanvas.toDataURL('image/png');
  }

  onProgress({
    stage: 'generating_scene',
    percent: 78,
    messageAr: 'جاري تنظيف الحواف وبناء الظل الواقعي...',
    messageEn: 'Refining edges and building silhouette shadow...',
  });

  const scene = await renderCleanStudioPackshot({
    cutoutCanvas,
    presetId,
    aspectRatio,
    brand,
    lang,
  });

  onProgress({
    stage: 'done',
    percent: 100,
    messageAr: 'تم إخراج اللقطة النظيفة بنجاح',
    messageEn: 'Clean packshot ready',
  });

  return {
    id: `render-${Date.now()}`,
    finalDataUrl: scene.dataUrl,
    isolatedCutoutDataUrl: cutoutDataUrl,
    engineUsed: 'local',
    usedFallbackMatting: usedFallback,
    presetUsed: presetId,
    width: scene.width || spec.width,
    height: scene.height || spec.height,
    createdAt: Date.now(),
  };
}
