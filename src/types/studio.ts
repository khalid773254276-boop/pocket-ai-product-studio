export type Language = 'ar' | 'en';
export type EngineMode = 'local' | 'gemini';
export type AspectRatioKey = '1:1' | '9:16' | '4:5';

export type ProductCategory =
  | 'auto'
  | 'footwear'
  | 'perfume'
  | 'cosmetics'
  | 'electronics'
  | 'fashion';

export type ShowcaseLayout = 'hero' | 'bento' | 'loupe';

export type PresetId =
  | 'podium-daylight'
  | 'slate-gold-led'
  | 'neon-reflection'
  | 'water-splash'
  | 'urban-lifestyle'
  | 'custom';

export interface StudioPreset {
  id: PresetId;
  titleAr: string;
  titleEn: string;
  subtitleAr: string;
  subtitleEn: string;
  tagAr: string;
  tagEn: string;
  swatchColors: [string, string, string];
}

export interface AspectRatioSpec {
  key: AspectRatioKey;
  labelAr: string;
  labelEn: string;
  platformAr: string;
  platformEn: string;
  width: number;
  height: number;
  cssRatio: string;
}

export interface BrandConfig {
  enabled: boolean;
  storeName: string;
  tagline: string;
  logoDataUrl: string | null;
  position: 'bottom-start' | 'bottom-end' | 'top-start';
}

export interface ProcessingProgress {
  stage: 'idle' | 'isolating' | 'generating_scene' | 'compositing' | 'done';
  percent: number;
  messageAr: string;
  messageEn: string;
}

export interface StudioRenderResult {
  id: string;
  finalDataUrl: string;
  isolatedCutoutDataUrl: string | null;
  engineUsed: EngineMode;
  usedFallbackMatting: boolean;
  layoutUsed: ShowcaseLayout;
  presetUsed: PresetId;
  width: number;
  height: number;
  createdAt: number;
}
