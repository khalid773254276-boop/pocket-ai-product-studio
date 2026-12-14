import { STUDIO_PRESETS } from '@/lib/i18n';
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

function downscaleForProcessing(
  img: HTMLImageElement,
  maxDimension = 1400
): HTMLCanvasElement {
  const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to create processing canvas.');
  }
  ctx.drawImage(img, 0, 0, w, h);
  return canvas;
}

function smartLocalMattingFallback(
  sourceCanvas: HTMLCanvasElement
): HTMLCanvasElement {
  const { width: w, height: h } = sourceCanvas;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d');
  if (!ctx) return sourceCanvas;

  ctx.drawImage(sourceCanvas, 0, 0);
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  const patch = Math.max(4, Math.min(16, Math.floor(Math.min(w, h) * 0.04)));
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  let count = 0;

  const corners = [
    [0, 0],
    [w - patch, 0],
    [0, h - patch],
    [w - patch, h - patch],
  ];

  for (const [cx, cy] of corners) {
    for (let y = cy; y < cy + patch; y++) {
      for (let x = cx; x < cx + patch; x++) {
        const idx = (y * w + x) * 4;
        rSum += data[idx];
        gSum += data[idx + 1];
        bSum += data[idx + 2];
        count++;
      }
    }
  }

  const bgR = rSum / Math.max(1, count);
  const bgG = gSum / Math.max(1, count);
  const bgB = bSum / Math.max(1, count);

  const centerX = w / 2;
  const centerY = h / 2;
  const maxDist = Math.hypot(centerX, centerY);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const dr = data[idx] - bgR;
      const dg = data[idx + 1] - bgG;
      const db = data[idx + 2] - bgB;
      const colorDist = Math.sqrt(dr * dr + dg * dg + db * db);

      const radialRatio = Math.hypot(x - centerX, y - centerY) / maxDist;
      const threshold = radialRatio < 0.35 ? 34 : 52;
      const feather = 24;

      if (colorDist < threshold) {
        data[idx + 3] = 0;
      } else if (colorDist < threshold + feather) {
        const alphaRatio = (colorDist - threshold) / feather;
        data[idx + 3] = Math.round(data[idx + 3] * alphaRatio);
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return out;
}

async function isolateProductLocally(
  sourceDataUrl: string,
  onProgress?: (progress: ProcessingProgress) => void
): Promise<{ cutoutCanvas: HTMLCanvasElement; usedFallback: boolean }> {
  const img = await loadImageElement(sourceDataUrl);
  const scaledCanvas = downscaleForProcessing(img, 1400);

  onProgress?.({
    stage: 'isolating',
    percent: 25,
    messageAr: 'جاري عزل المنتج بدقة عالية داخل المتصفح...',
    messageEn: 'Isolating product locally in your browser...',
  });

  try {
    const blob = await new Promise<Blob>((resolve, reject) => {
      scaledCanvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Canvas blob failed'))),
        'image/png'
      );
    });

    const { removeBackground } = await import('@imgly/background-removal');
    const resultBlob = await removeBackground(blob, {
      progress: (_key: string, current: number, total: number) => {
        if (total > 0) {
          const ratio = Math.min(1, current / total);
          const pct = Math.round(25 + ratio * 50);
          onProgress?.({
            stage: 'isolating',
            percent: pct,
            messageAr: 'جاري قص الحواف وتفريغ الخلفية تلقائياً...',
            messageEn: 'Refining product edges & alpha mask...',
          });
        }
      },
    });

    const cutoutUrl = URL.createObjectURL(resultBlob);
    try {
      const cutoutImg = await loadImageElement(cutoutUrl);
      const cutoutCanvas = document.createElement('canvas');
      cutoutCanvas.width = cutoutImg.width;
      cutoutCanvas.height = cutoutImg.height;
      const ctx = cutoutCanvas.getContext('2d');
      if (!ctx) {
        throw new Error('Failed to create cutout context.');
      }
      ctx.drawImage(cutoutImg, 0, 0);
      return { cutoutCanvas, usedFallback: false };
    } finally {
      URL.revokeObjectURL(cutoutUrl);
    }
  } catch {
    onProgress?.({
      stage: 'isolating',
      percent: 65,
      messageAr: 'تفعيل العزل الذكي الفوري دون اتصال...',
      messageEn: 'Engaging offline smart edge matting...',
    });
    const fallbackCanvas = smartLocalMattingFallback(scaledCanvas);
    return { cutoutCanvas: fallbackCanvas, usedFallback: true };
  }
}

function parseDataUrlParts(dataUrl: string): {
  mimeType: string;
  base64: string;
} {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) {
    throw new Error('Invalid image Data URL format.');
  }
  return {
    mimeType: match[1],
    base64: match[2],
  };
}

async function generateWithGeminiByok(params: {
  sourceDataUrl: string;
  apiKey: string;
  scenePrompt: string;
  aspectRatio: AspectRatioKey;
}): Promise<string> {
  const { sourceDataUrl, apiKey, scenePrompt, aspectRatio } = params;
  const img = await loadImageElement(sourceDataUrl);
  const scaled = downscaleForProcessing(img, 1280);
  const jpegDataUrl = scaled.toDataURL('image/jpeg', 0.92);
  const { mimeType, base64 } = parseDataUrlParts(jpegDataUrl);

  const fullPrompt = [
    'You are an award-winning commercial product photographer and studio retoucher.',
    'Keep the main product from the input photo 100% faithful in shape, label typography, proportions, and brand details, while seamlessly placing it into a luxury studio advertisement scene.',
    `Target aspect ratio composition: ${aspectRatio}.`,
    `Studio environment & lighting direction: ${scenePrompt}`,
    'Ensure natural contact shadows, realistic specular reflections, clean studio depth of field, and zero distorted text on the product.',
  ].join(' ');

  const candidateModels = [
    'gemini-2.5-flash-image',
    'gemini-2.0-flash-exp-image-generation',
  ];

  let lastErrorMessage = 'Gemini image generation failed.';

  for (const model of candidateModels) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
      apiKey.trim()
    )}`;

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: fullPrompt },
              {
                inlineData: {
                  mimeType,
                  data: base64,
                },
              },
            ],
          },
        ],
        generationConfig: {
          responseModalities: ['TEXT', 'IMAGE'],
        },
      }),
    });

    if (!response.ok) {
      const errorPayload = await response.json().catch(() => null);
      const apiMsg =
        errorPayload?.error?.message ||
        `HTTP ${response.status} from Gemini API`;
      lastErrorMessage = apiMsg;
      if (response.status === 400 || response.status === 403) {
        throw new Error(apiMsg);
      }
      continue;
    }

    const payload = await response.json();
    const parts: Array<{
      inlineData?: { mimeType?: string; data?: string };
      inline_data?: { mime_type?: string; data?: string };
    }> = payload?.candidates?.[0]?.content?.parts ?? [];

    for (const part of parts) {
      const inline = part.inlineData || part.inline_data;
      if (inline?.data) {
        const outMime =
          ('mimeType' in inline && inline.mimeType) ||
          ('mime_type' in inline && inline.mime_type) ||
          'image/png';
        return `data:${outMime};base64,${inline.data}`;
      }
    }
  }

  throw new Error(lastErrorMessage);
}

export async function runHybridStudioPipeline(params: {
  sourceDataUrl: string;
  cachedCutoutDataUrl: string | null;
  engineMode: EngineMode;
  geminiApiKey: string;
  presetId: PresetId;
  customPrompt: string;
  aspectRatio: AspectRatioKey;
  brand: BrandConfig;
  lang: Language;
  onProgress?: (progress: ProcessingProgress) => void;
}): Promise<StudioRenderResult> {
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

  const preset = STUDIO_PRESETS.find((p) => p.id === presetId);
  const effectiveScenePrompt =
    presetId === 'custom'
      ? customPrompt.trim()
      : preset?.aiScenePrompt || customPrompt.trim();

  if (engineMode === 'gemini') {
    onProgress?.({
      stage: 'gemini',
      percent: 35,
      messageAr: 'جاري توليد مشهد الاستوديو الاحترافي عبر Gemini AI...',
      messageEn: 'Generating photorealistic studio scene via Gemini AI...',
    });

    const rawGeneratedUrl = await generateWithGeminiByok({
      sourceDataUrl,
      apiKey: geminiApiKey,
      scenePrompt: effectiveScenePrompt,
      aspectRatio,
    });

    onProgress?.({
      stage: 'compositing',
      percent: 85,
      messageAr: 'ضبط مقاس الإعلان وإضافة الهوية التجارية...',
      messageEn: 'Framing ad dimensions & applying brand badge...',
    });

    const framed = await frameGeneratedImageWithBrand({
      generatedImageDataUrl: rawGeneratedUrl,
      aspectRatio,
      brand,
      lang,
    });

    onProgress?.({
      stage: 'done',
      percent: 100,
      messageAr: 'اكتملت الصورة الإعلانية بنجاح',
      messageEn: 'Studio ad ready',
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
  let usedFallback = false;
  let nextCachedCutout = cachedCutoutDataUrl;

  if (cachedCutoutDataUrl) {
    const cachedImg = await loadImageElement(cachedCutoutDataUrl);
    cutoutCanvas = document.createElement('canvas');
    cutoutCanvas.width = cachedImg.width;
    cutoutCanvas.height = cachedImg.height;
    const ctx = cutoutCanvas.getContext('2d');
    if (!ctx) throw new Error('Failed to load cached cutout.');
    ctx.drawImage(cachedImg, 0, 0);
  } else {
    const isolated = await isolateProductLocally(sourceDataUrl, onProgress);
    cutoutCanvas = isolated.cutoutCanvas;
    usedFallback = isolated.usedFallback;
    nextCachedCutout = cutoutCanvas.toDataURL('image/png');
  }

  onProgress?.({
    stage: 'compositing',
    percent: 84,
    messageAr: 'بناء الإضاءة والظلال الواقعية ودمج الخلفية...',
    messageEn: 'Compositing studio lighting, shadows & backdrop...',
  });

  const rendered = await renderStudioScene({
    cutoutCanvas,
    presetId,
    customPrompt,
    aspectRatio,
    brand,
    lang,
  });

  onProgress?.({
    stage: 'done',
    percent: 100,
    messageAr: 'اكتملت الصورة الإعلانية بنجاح',
    messageEn: 'Studio ad ready',
  });

  return {
    finalDataUrl: rendered.dataUrl,
    isolatedCutoutDataUrl: nextCachedCutout,
    engineUsed: 'local',
    usedFallbackMatting: usedFallback,
    width: rendered.width,
    height: rendered.height,
  };
}
