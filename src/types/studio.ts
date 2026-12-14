export type Language = 'ar' | 'en';
export type EngineMode = 'gemini' | 'local';
export type CutoutMode = 'auto' | 'no-cutout';
export type AspectRatioKey = '1:1' | '9:16' | '4:5';

export type PresetId =
  | 'dark-architectural-stone'
  | 'warm-travertine-sunlight'
  | 'pure-cyclorama-studio'
  | 'dramatic-rim-levitation'
  | 'water-splash-fresh'
  | 'editorial-lifestyle'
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
  studioBgHex: string;
  studioAccentHex: string;
  isDarkStudio: boolean;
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
  presetUsed: PresetId;
  width: number;
  height: number;
  createdAt: number;
}
