export type Language = 'ar' | 'en';

export type AspectRatioKey = '1:1' | '9:16' | '4:5';

export type PresetId =
  | 'marble-gold'
  | 'minimal-podium'
  | 'dark-luxury'
  | 'botanical-wood'
  | 'custom';

export type EngineMode = 'local' | 'gemini';

export type BadgePosition = 'bottom-start' | 'bottom-end' | 'top-end';

export interface AspectRatioSpec {
  key: AspectRatioKey;
  width: number;
  height: number;
  labelAr: string;
  labelEn: string;
  platformAr: string;
  platformEn: string;
}

export interface StudioPreset {
  id: PresetId;
  titleAr: string;
  titleEn: string;
  subtitleAr: string;
  subtitleEn: string;
  tagAr: string;
  tagEn: string;
  swatchColors: [string, string, string];
  aiScenePrompt: string;
}

export interface BrandConfig {
  enabled: boolean;
  storeName: string;
  tagline: string;
  logoDataUrl: string | null;
  position: BadgePosition;
}

export interface ProcessingProgress {
  stage: 'idle' | 'isolating' | 'compositing' | 'gemini' | 'done' | 'error';
  percent: number;
  messageAr: string;
  messageEn: string;
}

export interface StudioRenderResult {
  finalDataUrl: string;
  isolatedCutoutDataUrl: string | null;
  engineUsed: EngineMode;
  usedFallbackMatting: boolean;
  width: number;
  height: number;
}
