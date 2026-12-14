import { ASPECT_RATIOS, STUDIO_PRESETS } from '@/lib/i18n';
import {
  frameGeneratedImageWithBrand,
  loadImageElement,
  renderStudioScene,
} from '@/lib/studio-canvas';
import {
  AspectRatioKey,
  BrandConfig,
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
  geminiApiKey: string;
  presetId: PresetId;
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

function colorDistance(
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
  return Math.sqrt(dr * dr * 0.299 + dg * dg * 0.587 + db * db * 0.114);
}

function sampleBorderBackgroundColor(
  data: Uint8ClampedArray,
  width: number,
  height: number
): { r: number; g: number; b: number } {
  const samples: Array<{ r: number; g: number; b: number }> = [];
  const stepX = Math.max(1, Math.floor(width / 24));
  const stepY = Math.max(1, Math.floor(height / 24));

  for (let x = 0; x < width; x += stepX) {
    const topIdx = x * 4;
    const botIdx = ((height - 1) * width + x) * 4;
    samples.push({ r: data[topIdx], g: data[topIdx + 1], b: data[topIdx + 2] });
    samples.push({ r: data[botIdx], g: data[botIdx + 1], b: data[botIdx + 2] });
  }

  for (let y = 0; y < height; y += stepY) {
    const leftIdx = (y * width) * 4;
    const rightIdx = (y * width + (width - 1)) * 4;
    samples.push({
      r: data[leftIdx],
      g: data[leftIdx + 1],
      b: data[leftIdx + 2],
    });
    samples.push({
      r: data[rightIdx],
      g: data[rightIdx + 1],
      b: data[rightIdx + 2],
    });
  }

  if (samples.length === 0) {
    return { r: 240, g: 240, b: 240 };
  }

  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  for (const s of samples) {
    sumR += s.r;
    sumG += s.g;
    sumB += s.b;
  }

  return {
    r: sumR / samples.length,
    g: sumG / samples.length,
    b: sumB / samples.length,
  };
}

function smartLocalMattingFallback(img: HTMLImageElement): HTMLCanvasElement {
  const maxDim = 1024;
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

  const bg = sampleBorderBackgroundColor(data, w, h);
  const totalPixels = w * h;
  const visited = new Uint8Array(totalPixels);
  const bgMask = new Uint8Array(totalPixels);
  const queue = new Int32Array(totalPixels);
  let head = 0;
  let tail = 0;

  const isBgCandidate = (idx: number): boolean => {
    const p = idx * 4;
    const dist = colorDistance(
      data[p],
      data[p + 1],
      data[p + 2],
      bg.r,
      bg.g,
      bg.b
    );
    return dist < 58;
  };

  for (let x = 0; x < w; x++) {
    const topIdx = x;
    const botIdx = (h - 1) * w + x;
    if (!visited[topIdx] && isBgCandidate(topIdx)) {
      visited[topIdx] = 1;
      bgMask[topIdx] = 1;
      queue[tail++] = topIdx;
    }
    if (!visited[botIdx] && isBgCandidate(botIdx)) {
      visited[botIdx] = 1;
      bgMask[botIdx] = 1;
      queue[tail++] = botIdx;
    }
  }

  for (let y = 0; y < h; y++) {
    const leftIdx = y * w;
    const rightIdx = y * w + (w - 1);
    if (!visited[leftIdx] && isBgCandidate(leftIdx)) {
      visited[leftIdx] = 1;
      bgMask[leftIdx] = 1;
      queue[tail++] = leftIdx;
    }
    if (!visited[rightIdx] && isBgCandidate(rightIdx)) {
      visited[rightIdx] = 1;
      bgMask[rightIdx] = 1;
      queue[tail++] = rightIdx;
    }
  }

  while (head < tail) {
    const curr = queue[head++];
    const cx = curr % w;
    const cy = (curr - cx) / w;

    const neighbors = [
      cy > 0 ? curr - w : -1,
      cy < h - 1 ? curr + w : -1,
      cx > 0 ? curr - 1 : -1,
      cx < w - 1 ? curr + 1 : -1,
    ];

    for (let i = 0; i < neighbors.length; i++) {
      const nIdx = neighbors[i];
      if (nIdx >= 0 && !visited[nIdx]) {
        visited[nIdx] = 1;
        if (isBgCandidate(nIdx)) {
          bgMask[nIdx] = 1;
          queue[tail++] = nIdx;
        }
      }
    }
  }

  const rawAlpha = new Float32Array(totalPixels);
  for (let i = 0; i < totalPixels; i++) {
    if (bgMask[i]) {
      rawAlpha[i] = 0;
      continue;
    }
    const p = i * 4;
    const dist = colorDistance(
      data[p],
      data[p + 1],
      data[p + 2],
      bg.r,
      bg.g,
      bg.b
    );
    if (dist < 22) {
      rawAlpha[i] = 0;
    } else if (dist < 54) {
      rawAlpha[i] = (dist - 22) / 32;
    } else {
      rawAlpha[i] = 1;
    }
  }

  const smoothAlpha = new Float32Array(totalPixels);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      let sum = 0;
      let count = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= w) continue;
          sum += rawAlpha[ny * w + nx];
          count++;
        }
      }
      const avg = sum / Math.max(1, count);
      smoothAlpha[idx] = avg < 0.14 ? 0 : avg;
    }
  }

  for (let i = 0; i < totalPixels; i++) {
    const p = i * 4;
    const a = smoothAlpha[i];
    data[p] = clampByte(data[p] * 1.03);
    data[p + 1] = clampByte(data[p + 1] * 1.03);
    data[p + 2] = clampByte(data[p + 2] * 1.03);
    data[p + 3] = clampByte(a * 255);
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

async function isolateProductLocally(
  sourceDataUrl: string,
  onProgress: (progress: ProcessingProgress) => void
): Promise<{ cutoutCanvas: HTMLCanvasElement; usedFallback: boolean }> {
  onProgress({
    stage: 'isolating',
    percent: 24,
    messageAr: 'جاري قص المنتج وعزل الخلفية بدقة على الهاتف...',
    messageEn: 'Isolating product subject locally on device...',
  });

  const img = await loadImageElement(sourceDataUrl);

  try {
    const imglyModule = await import('@imgly/background-removal');
    const removeBackground = imglyModule.removeBackground;

    onProgress({
      stage: 'isolating',
      percent: 45,
      messageAr: 'جاري تحليل حواف المنتج بدقة...',
      messageEn: 'Refining product edges...',
    });

    const cutoutBlob = await removeBackground(sourceDataUrl, {
      progress: (_key: string, current: number, total: number) => {
        if (total > 0) {
          const ratio = Math.max(0, Math.min(1, current / total));
          const pct = 28 + Math.round(ratio * 28);
          onProgress({
            stage: 'isolating',
            percent: pct,
            messageAr: 'جاري عزل المنتج بدون إرسال الصورة للخادم...',
            messageEn: 'Segmenting product offline...',
          });
        }
      },
    });

    const blobUrl = URL.createObjectURL(cutoutBlob);
    try {
      const cutoutImg = await loadImageElement(blobUrl);
      const canvas = document.createElement('canvas');
      canvas.width = cutoutImg.width;
      canvas.height = cutoutImg.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Failed to create cutout canvas context.');
      }
      ctx.drawImage(cutoutImg, 0, 0);
      return { cutoutCanvas: canvas, usedFallback: false };
    } finally {
      URL.revokeObjectURL(blobUrl);
    }
  } catch {
    onProgress({
      stage: 'isolating',
      percent: 52,
      messageAr: 'جاري تطبيق العزل المحلي السريع وتنعيم الحواف...',
      messageEn: 'Applying fast local edge matting...',
    });
    const fallbackCanvas = smartLocalMattingFallback(img);
    return { cutoutCanvas: fallbackCanvas, usedFallback: true };
  }
}

function buildGeminiScenePrompt(params: {
  presetId: PresetId;
  customPrompt: string;
  aspectRatio: AspectRatioKey;
  lang: Language;
}): string {
  const { presetId, customPrompt, aspectRatio, lang } = params;
  const spec = ASPECT_RATIOS[aspectRatio];
  const preset = STUDIO_PRESETS.find((p) => p.id === presetId);

  const moodDescription =
    presetId === 'custom'
      ? customPrompt.trim()
      : lang === 'ar'
        ? `${preset?.titleAr ?? ''} - ${preset?.subtitleAr ?? ''}`
        : `${preset?.titleEn ?? ''} - ${preset?.subtitleEn ?? ''}`;

  return [
    'You are an elite commercial product photographer and studio retoucher.',
    'Keep the uploaded product 100% faithful in shape, label, color, texture, and proportions.',
    'Do not alter, distort, or hallucinate branding on the product itself.',
    `Place the product naturally into a high-end commercial studio scene (${moodDescription}).`,
    `Target framing aspect ratio: ${aspectRatio} (${spec.width}x${spec.height}).`,
    'Add realistic contact shadows, subtle surface reflections, and balanced studio key/rim lighting.',
    'Output a clean, sharp, advertisement-ready photograph with no text overlays or watermarks.',
  ].join(' ');
}

function parseDataUrl(dataUrl: string): { mimeType: string; base64Data: string } {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) {
    throw new Error('Invalid image data format for Gemini request.');
  }
  return {
    mimeType: match[1],
    base64Data: match[2],
  };
}

async function generateWithGeminiByok(params: {
  apiKey: string;
  sourceDataUrl: string;
  presetId: PresetId;
  customPrompt: string;
  aspectRatio: AspectRatioKey;
  lang: Language;
  onProgress: (progress: ProcessingProgress) => void;
}): Promise<string> {
  const {
    apiKey,
    sourceDataUrl,
    presetId,
    customPrompt,
    aspectRatio,
    lang,
    onProgress,
  } = params;

  onProgress({
    stage: 'generating_scene',
    percent: 48,
    messageAr: 'جاري إرسال الصورة إلى Gemini AI لبناء مشهد إعلاني واقعي...',
    messageEn: 'Generating studio scene with Gemini AI...',
  });

  const { mimeType, base64Data } = parseDataUrl(sourceDataUrl);
  const promptText = buildGeminiScenePrompt({
    presetId,
    customPrompt,
    aspectRatio,
    lang,
  });

  const endpoint =
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent';

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey.trim(),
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
      // Keep HTTP status fallback
    }
    throw new Error(`Gemini API Error: ${detail}`);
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

  throw new Error(
    'Gemini did not return an image in the response. Try another preset or check your API quota.'
  );
}

export async function runHybridStudioPipeline(
  params: RunPipelineParams
): Promise<StudioRenderResult> {
  const {
    sourceDataUrl,
    cachedCutoutDataUrl,
    engineMode,
    geminiApiKey,
    presetId,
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
      customPrompt,
      aspectRatio,
      lang,
      onProgress,
    });

    onProgress({
      stage: 'compositing',
      percent: 84,
      messageAr: 'جاري ضبط المقاس وإضافة هوية المتجر...',
      messageEn: 'Framing output and applying brand identity...',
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
      messageAr: 'اكتمل تجهيز الصورة الإعلانية بنجاح',
      messageEn: 'Studio advertisement ready',
    });

    return {
      finalDataUrl: framed.dataUrl,
      isolatedCutoutDataUrl: cachedCutoutDataUrl,
      engineUsed: 'gemini',
      usedFallbackMatting: false,
      width: framed.width,
      height: framed.height,
    };
  }

  let cutoutCanvas: HTMLCanvasElement;
  let cutoutDataUrl: string;
  let usedFallback = false;

  if (cachedCutoutDataUrl) {
    onProgress({
      stage: 'isolating',
      percent: 45,
      messageAr: 'جاري استخدام قص المنتج المحفوظ لتسريع النتيجة...',
      messageEn: 'Reusing cached product cutout...',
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
    const isolated = await isolateProductLocally(sourceDataUrl, onProgress);
    cutoutCanvas = isolated.cutoutCanvas;
    usedFallback = isolated.usedFallback;
    cutoutDataUrl = cutoutCanvas.toDataURL('image/png');
  }

  onProgress({
    stage: 'generating_scene',
    percent: 72,
    messageAr: 'جاري تركيب المنتج في مشهد الاستوديو والإضاءة...',
    messageEn: 'Compositing studio backdrop and lighting...',
  });

  const scene = await renderStudioScene({
    cutoutCanvas,
    presetId,
    customPrompt,
    aspectRatio,
    brand,
    lang,
  });

  onProgress({
    stage: 'done',
    percent: 100,
    messageAr: 'تم توليد الصورة الإعلانية جاهزة للتحميل',
    messageEn: 'Studio render complete',
  });

  return {
    finalDataUrl: scene.dataUrl,
    isolatedCutoutDataUrl: cutoutDataUrl,
    engineUsed: 'local',
    usedFallbackMatting: usedFallback,
    width: scene.width || spec.width,
    height: scene.height || spec.height,
  };
}
