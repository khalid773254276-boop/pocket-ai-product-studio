import { ASPECT_RATIOS, STUDIO_PRESETS } from '@/lib/i18n';
import {
  frameGeneratedImageWithBrand,
  loadImageElement,
  renderStudioScene,
} from '@/lib/studio-canvas';
import {
  AspectRatioKey,
  BrandConfig,
  CutoutMode,
  EngineMode,
  Language,
  PresetId,
  ProcessingProgress,
  ShowcaseLayout,
  StudioRenderResult,
} from '@/types/studio';

interface RunPipelineParams {
  sourceDataUrl: string;
  cachedCutoutDataUrl: string | null;
  engineMode: EngineMode;
  cutoutMode: CutoutMode;
  geminiApiKey: string;
  presetId: PresetId;
  layout: ShowcaseLayout;
  productLabel: string;
  badgeText: string;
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

  const r = Math.round(Math.min(w, h) * 0.08);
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

  // Protected center ellipse: flood-fill cannot erase inside core product zone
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

  // Only pixels reached by outer flood-fill are removed; interior never punctured
  let fgPixels = 0;
  for (let i = 0; i < total; i++) {
    if (!bgMask[i]) fgPixels++;
  }

  const fgRatio = fgPixels / Math.max(1, total);
  // Safety Guardrail: if cutout is too small (<6%) or barely removed (>96%), use clean rounded full card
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
      // 3x3 edge antialiasing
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
      messageAr: 'جاري تجهيز إطار المنتج الكامل داخل الاستوديو...',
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

      // Verify neural cutout actually preserved the product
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
      messageAr: 'جاري تطبيق العزل المحلي المحمي للمنتج...',
      messageEn: 'Applying protected local product isolation...',
    });
    const fallbackCanvas = protectedBorderFloodMatting(img);
    return { cutoutCanvas: fallbackCanvas, usedFallback: true };
  }
}

function buildGeminiScenePrompt(params: {
  presetId: PresetId;
  layout: ShowcaseLayout;
  productLabel: string;
  badgeText: string;
  customPrompt: string;
  aspectRatio: AspectRatioKey;
  lang: Language;
}): string {
  const {
    presetId,
    layout,
    productLabel,
    badgeText,
    customPrompt,
    aspectRatio,
    lang,
  } = params;

  const spec = ASPECT_RATIOS[aspectRatio];
  const preset = STUDIO_PRESETS.find((p) => p.id === presetId);

  const sceneMood =
    presetId === 'custom'
      ? customPrompt.trim()
      : `${preset?.titleEn ?? ''} (${preset?.subtitleEn ?? ''})`;

  const productContext = productLabel.trim()
    ? `The uploaded item is: ${productLabel.trim()}.`
    : 'Automatically inspect the uploaded image to identify the exact product type, material, and industry, and tailor every scene element to fit it naturally.';

  const resolvedBadge =
    badgeText.trim() ||
    (lang === 'ar' ? 'جودة أصلية عالية' : 'Premium Original Quality');

  const layoutInstructions =
    layout === 'bento'
      ? [
          'Create a modern 5-panel commercial e-commerce Bento collage poster separated by crisp thin white borders.',
          'Panel 1 (Top-Left): Dramatic studio hero shot of the exact product in a matching high-impact setting.',
          'Panel 2 (Top-Right): Architectural studio podium or natural daylight presentation of the exact product.',
          'Panel 3 (Bottom-Left): Extreme macro close-up photography highlighting the product material texture, finish, or craftsmanship.',
          'Panel 4 (Bottom-Center): Dynamic performance/benefit showcase shot with sleek modern visual cues.',
          'Panel 5 (Bottom-Right): Authentic real-world lifestyle shot showing the exact product in natural use.',
        ].join(' ')
      : layout === 'split-editorial'
        ? [
            `Create a modern editorial split-layout commercial poster featuring the exact product in a ${sceneMood} setting on the main stage,`,
            'paired with a sleek dark luxury lower specification bar containing a circular macro material zoom inset and clean commercial typography.',
          ].join(' ')
        : layout === 'loupe'
          ? [
              `Create a dramatic single-frame commercial advertisement poster in a ${sceneMood} environment.`,
              'Include a clean circular zoomed-in macro detail loupe inset in the upper corner highlighting the material texture.',
              `Include a sleek glowing modern shield badge reading "${resolvedBadge}".`,
            ].join(' ')
          : layout === 'triptych'
            ? [
                `Create a modern 3-panel commercial triptych poster (one wide hero shot on top, two detail/angle cards below) in a ${sceneMood} aesthetic.`,
              ].join(' ')
            : [
                `Place the exact uploaded product as the hero centerpiece in a high-end commercial ${sceneMood} studio scene.`,
                'Add realistic floor contact shadows, surface reflections, and balanced commercial rim lighting. No text overlays.',
              ].join(' ');

  return [
    'You are an elite commercial e-commerce photographer and art director.',
    'Keep the uploaded product 100% faithful in shape, colors, texture, logo/label, and proportions.',
    productContext,
    layoutInstructions,
    `Target aspect ratio: ${aspectRatio} (${spec.width}x${spec.height}).`,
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
  layout: ShowcaseLayout;
  productLabel: string;
  badgeText: string;
  customPrompt: string;
  aspectRatio: AspectRatioKey;
  lang: Language;
  onProgress: (progress: ProcessingProgress) => void;
}): Promise<string> {
  const {
    apiKey,
    sourceDataUrl,
    presetId,
    layout,
    productLabel,
    badgeText,
    customPrompt,
    aspectRatio,
    lang,
    onProgress,
  } = params;

  onProgress({
    stage: 'generating_scene',
    percent: 48,
    messageAr: 'جاري إخراج التصميم الإعلاني الاحترافي عبر Gemini AI...',
    messageEn: 'Generating studio scene with Gemini AI...',
  });

  const { mimeType, base64Data } = parseDataUrl(sourceDataUrl);
  const promptText = buildGeminiScenePrompt({
    presetId,
    layout,
    productLabel,
    badgeText,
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
      // Keep status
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
    cutoutMode,
    geminiApiKey,
    presetId,
    layout,
    productLabel,
    badgeText,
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
      layout,
      productLabel,
      badgeText,
      customPrompt,
      aspectRatio,
      lang,
      onProgress,
    });

    onProgress({
      stage: 'compositing',
      percent: 86,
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
      messageAr: 'اكتمل التصميم الإعلاني بنجاح',
      messageEn: 'Studio advertisement ready',
    });

    return {
      id: `render-${Date.now()}`,
      finalDataUrl: framed.dataUrl,
      isolatedCutoutDataUrl: cachedCutoutDataUrl,
      engineUsed: 'gemini',
      usedFallbackMatting: false,
      layoutUsed: layout,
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
      messageAr: 'جاري استخدام قص المنتج المحفوظ لإخراج التصميم...',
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
    percent: 76,
    messageAr: 'جاري بناء اللوحات الإعلانية والإضاءة الاحترافية...',
    messageEn: 'Building commercial layout and lighting...',
  });

  const scene = await renderStudioScene({
    cutoutCanvas,
    presetId,
    layout,
    productLabel,
    badgeText,
    customPrompt,
    aspectRatio,
    brand,
    lang,
  });

  onProgress({
    stage: 'done',
    percent: 100,
    messageAr: 'تم إخراج التصميم الإعلاني بنجاح',
    messageEn: 'Studio render complete',
  });

  return {
    id: `render-${Date.now()}`,
    finalDataUrl: scene.dataUrl,
    isolatedCutoutDataUrl: cutoutDataUrl,
    engineUsed: 'local',
    usedFallbackMatting: usedFallback,
    layoutUsed: layout,
    presetUsed: presetId,
    width: scene.width || spec.width,
    height: scene.height || spec.height,
    createdAt: Date.now(),
  };
}
