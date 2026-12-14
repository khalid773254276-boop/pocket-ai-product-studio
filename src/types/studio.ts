export type Language = 'ar' | 'en';
export type EngineMode = 'local' | 'gemini';
export type CutoutMode = 'auto' | 'no-cutout';
export type AspectRatioKey = '1:1' | '9:16' | '4:5';

export type ShowcaseLayout =
  | 'editorial-poster'
  | 'bento-brand-board'
  | 'split-magazine'
  | 'obsidian-spotlight'
  | 'duotone-pop'
  | 'clean-packshot';

export type PresetId =
  | 'product-dna'
  | 'swiss-alabaster'
  | 'obsidian-velvet'
  | 'editorial-sand'
  | 'cobalt-blueprint'
  | 'monochrome-noir'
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

export interface ShowcaseLayoutSpec {
  id: ShowcaseLayout;
  titleAr: string;
  titleEn: string;
  descAr: string;
  descEn: string;
  badgeAr: string;
  badgeEn: string;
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
