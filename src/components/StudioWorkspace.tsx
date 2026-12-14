'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  Cpu,
  Download,
  Globe,
  KeyRound,
  Layers,
  RefreshCw,
  Share2,
  Sparkles,
  Store,
  Upload,
  Wand2,
} from 'lucide-react';
import ApiKeyModal from '@/components/ApiKeyModal';
import BeforeAfterSlider from '@/components/BeforeAfterSlider';
import TrojanDemoModal from '@/components/TrojanDemoModal';
import { runHybridStudioPipeline } from '@/lib/ai-engine';
import { ASPECT_RATIOS, STUDIO_PRESETS, UI_COPY } from '@/lib/i18n';
import {
  AspectRatioKey,
  BrandConfig,
  EngineMode,
  Language,
  PresetId,
  ProcessingProgress,
  StudioRenderResult,
} from '@/types/studio';

const STORAGE_KEYS = {
  apiKey: 'pocket_studio_gemini_key_v1',
  brand: 'pocket_studio_brand_config_v1',
  lang: 'pocket_studio_lang_v1',
};

const DEFAULT_BRAND: BrandConfig = {
  enabled: false,
  storeName: '',
  tagline: '',
  logoDataUrl: null,
  position: 'bottom-start',
};

export default function StudioWorkspace() {
  const [lang, setLang] = useState<Language>('ar');
  const [engineMode, setEngineMode] = useState<EngineMode>('local');
  const [geminiApiKey, setGeminiApiKey] = useState<string>('');
  const [brand, setBrand] = useState<BrandConfig>(DEFAULT_BRAND);

  const [sourceDataUrl, setSourceDataUrl] = useState<string | null>(null);
  const [cachedCutoutDataUrl, setCachedCutoutDataUrl] = useState<string | null>(
    null
  );
  const [aspectRatio, setAspectRatio] = useState<AspectRatioKey>('1:1');
  const [presetId, setPresetId] = useState<PresetId>('marble-gold');
  const [customPrompt, setCustomPrompt] = useState<string>('');

  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [progress, setProgress] = useState<ProcessingProgress>({
    stage: 'idle',
    percent: 0,
    messageAr: '',
    messageEn: '',
  });
  const [result, setResult] = useState<StudioRenderResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [isTrojanOpen, setIsTrojanOpen] = useState<boolean>(false);
  const [isApiModalOpen, setIsApiModalOpen] = useState<boolean>(false);

  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const resultSectionRef = useRef<HTMLDivElement | null>(null);

  const copy = UI_COPY[lang];

  useEffect(() => {
    try {
      const savedKey = window.localStorage.getItem(STORAGE_KEYS.apiKey);
      if (savedKey) {
        setGeminiApiKey(savedKey);
      }
      const savedBrand = window.localStorage.getItem(STORAGE_KEYS.brand);
      if (savedBrand) {
        const parsed = JSON.parse(savedBrand) as BrandConfig;
        setBrand({ ...DEFAULT_BRAND, ...parsed });
      }
      const savedLang = window.localStorage.getItem(STORAGE_KEYS.lang);
      if (savedLang === 'ar' || savedLang === 'en') {
        setLang(savedLang);
      }
    } catch {
      // Ignore storage access errors in restricted modes
    }
  }, []);

  useEffect(() => {
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
    try {
      window.localStorage.setItem(STORAGE_KEYS.lang, lang);
    } catch {
      // Ignore storage errors
    }
  }, [lang]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((current) => (current === msg ? null : current));
    }, 3200);
  }, []);

  const handleSaveApiKey = (nextKey: string) => {
    setGeminiApiKey(nextKey);
    if (nextKey) {
      setEngineMode('gemini');
    } else if (engineMode === 'gemini') {
      setEngineMode('local');
    }
    try {
      if (nextKey) {
        window.localStorage.setItem(STORAGE_KEYS.apiKey, nextKey);
      } else {
        window.localStorage.removeItem(STORAGE_KEYS.apiKey);
      }
    } catch {
      // Ignore storage errors
    }
  };

  const handleSaveBrand = (nextBrand: BrandConfig) => {
    setBrand(nextBrand);
    try {
      window.localStorage.setItem(STORAGE_KEYS.brand, JSON.stringify(nextBrand));
    } catch {
      // Ignore storage errors
    }
  };

  const executeStudioRender = useCallback(
    async (options?: {
      overrideSource?: string;
      overrideCutout?: string | null;
      overrideEngine?: EngineMode;
    }) => {
      const activeSource = options?.overrideSource ?? sourceDataUrl;
      const activeCutout =
        options?.overrideCutout !== undefined
          ? options.overrideCutout
          : cachedCutoutDataUrl;
      const activeEngine = options?.overrideEngine ?? engineMode;

      setErrorMsg(null);

      if (!activeSource) {
        setErrorMsg(copy.errorNoImage);
        return;
      }

      if (presetId === 'custom' && !customPrompt.trim()) {
        setErrorMsg(copy.errorNoCustomPrompt);
        return;
      }

      if (activeEngine === 'gemini' && !geminiApiKey.trim()) {
        setErrorMsg(copy.errorNoApiKey);
        setIsApiModalOpen(true);
        return;
      }

      setIsProcessing(true);
      setProgress({
        stage: 'isolating',
        percent: 12,
        messageAr: 'جاري تهيئة الاستوديو ومعالجة المنتج...',
        messageEn: 'Initializing studio pipeline...',
      });

      try {
        const rendered = await runHybridStudioPipeline({
          sourceDataUrl: activeSource,
          cachedCutoutDataUrl: activeCutout,
          engineMode: activeEngine,
          geminiApiKey,
          presetId,
          customPrompt,
          aspectRatio,
          brand,
          lang,
          onProgress: setProgress,
        });

        setResult(rendered);
        if (rendered.isolatedCutoutDataUrl) {
          setCachedCutoutDataUrl(rendered.isolatedCutoutDataUrl);
        }

        window.setTimeout(() => {
          resultSectionRef.current?.scrollIntoView({
            behavior: 'smooth',
            block: 'nearest',
          });
        }, 120);
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : lang === 'ar'
            ? 'حدث خطأ أثناء معالجة الصورة.'
            : 'Failed to render studio advertisement.';
        setErrorMsg(message);
      } finally {
        setIsProcessing(false);
      }
    },
    [
      aspectRatio,
      brand,
      cachedCutoutDataUrl,
      copy.errorNoApiKey,
      copy.errorNoCustomPrompt,
      copy.errorNoImage,
      customPrompt,
      engineMode,
      geminiApiKey,
      lang,
      presetId,
      sourceDataUrl,
    ]
  );

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      setSourceDataUrl(dataUrl);
      setCachedCutoutDataUrl(null);
      setResult(null);
      setErrorMsg(null);

      if (engineMode === 'local') {
        void executeStudioRender({
          overrideSource: dataUrl,
          overrideCutout: null,
          overrideEngine: 'local',
        });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSelectEngine = (mode: EngineMode) => {
    if (mode === 'gemini' && !geminiApiKey.trim()) {
      setEngineMode('gemini');
      setIsApiModalOpen(true);
      return;
    }
    setEngineMode(mode);
    setErrorMsg(null);
  };

  const buildOutputFilename = (): string => {
    const storeSlug =
      brand.enabled && brand.storeName.trim()
        ? brand.storeName
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9\u0600-\u06FF]+/g, '-')
        : 'pocket-studio';
    const ratioSlug = aspectRatio.replace(':', 'x');
    return `${storeSlug}-${presetId}-${ratioSlug}.png`;
  };

  const handleDownloadPng = () => {
    if (!result) return;
    const link = document.createElement('a');
    link.href = result.finalDataUrl;
    link.download = buildOutputFilename();
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleShareAd = async () => {
    if (!result) return;
    const filename = buildOutputFilename();

    try {
      const res = await fetch(result.finalDataUrl);
      const blob = await res.blob();
      const file = new File([blob], filename, { type: 'image/png' });

      if (
        typeof navigator !== 'undefined' &&
        navigator.canShare &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          files: [file],
          title:
            brand.enabled && brand.storeName.trim()
              ? brand.storeName.trim()
              : copy.brandDefaultName,
          text:
            lang === 'ar'
              ? 'عينة إعلانية احترافية تم تصميمها عبر استوديو المنتجات الذكي'
              : 'Commercial studio visual crafted with Pocket AI Product Studio',
        });
        showToast(copy.shareSuccess);
        return;
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return;
      }
    }

    handleDownloadPng();
    showToast(copy.shareSuccess);
  };

  const isClientBranded =
    brand.enabled &&
    (brand.storeName.trim().length > 0 || Boolean(brand.logoDataUrl));

  const headerLogoSrc =
    isClientBranded && brand.logoDataUrl ? brand.logoDataUrl : '/icon.png';

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col pb-32">
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileChange}
        className="hidden"
      />

      <header className="sticky top-0 z-30 border-b border-ivory-100/10 bg-obsidian-950/90 px-4 py-3 backdrop-blur-xl">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <img
              src={headerLogoSrc}
              alt={
                isClientBranded && brand.storeName.trim()
                  ? brand.storeName.trim()
                  : copy.brandDefaultName
              }
              className="h-10 w-10 shrink-0 rounded-xl border border-champagne-500/40 object-cover shadow-goldGlow"
            />

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="font-heading truncate text-sm font-bold text-ivory-100 sm:text-base">
                  {isClientBranded && brand.storeName.trim()
                    ? brand.storeName.trim()
                    : copy.brandDefaultName}
                </h1>
                {isClientBranded && (
                  <span className="shrink-0 rounded-full border border-champagne-500/40 bg-champagne-500/15 px-2 py-0.5 text-[10px] font-semibold text-champagne-300">
                    PRO
                  </span>
                )}
              </div>
              <p className="truncate text-[11px] text-ivory-400">
                {isClientBranded
                  ? brand.tagline.trim() || copy.demoBadgeActive
                  : copy.brandDefaultSub}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsTrojanOpen(true)}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition ${
                isClientBranded
                  ? 'border-champagne-400 bg-champagne-500/20 text-champagne-300'
                  : 'border-ivory-100/15 bg-obsidian-900 text-ivory-200 hover:border-champagne-500/40'
              }`}
              title={copy.trojanBtn}
            >
              <Store className="h-3.5 w-3.5 text-champagne-400" />
              <span className="hidden xs:inline sm:inline">
                {copy.trojanBtn}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setIsApiModalOpen(true)}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition ${
                geminiApiKey
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                  : 'border-ivory-100/15 bg-obsidian-900 text-ivory-300 hover:border-champagne-500/40'
              }`}
              title={copy.apiKeyBtn}
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {geminiApiKey ? copy.apiKeyConnected : copy.apiKeyBtn}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setLang((prev) => (prev === 'ar' ? 'en' : 'ar'))}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-ivory-100/15 bg-obsidian-900 px-2.5 py-1.5 text-xs font-bold text-champagne-300 transition hover:border-champagne-500/40"
              aria-label="Switch Language"
            >
              <Globe className="h-3.5 w-3.5" />
              <span>{copy.langSwitch}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 space-y-5 px-4 pt-4">
        <section className="grid grid-cols-2 gap-2.5 rounded-2xl hairline-subtle bg-obsidian-900/90 p-1.5">
          <button
            type="button"
            onClick={() => handleSelectEngine('local')}
            className={`flex flex-col items-start rounded-xl px-3 py-2.5 text-start transition ${
              engineMode === 'local'
                ? 'border border-champagne-500/45 bg-gradient-to-br from-champagne-500/20 to-obsidian-800 shadow-sm'
                : 'border border-transparent hover:bg-obsidian-850'
            }`}
          >
            <div className="flex items-center gap-1.5 text-xs font-bold text-ivory-100">
              <Cpu className="h-3.5 w-3.5 text-champagne-400" />
              <span>{copy.engineLocalTitle}</span>
            </div>
            <span className="mt-0.5 text-[11px] text-champagne-300/90">
              {copy.engineLocalBadge}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectEngine('gemini')}
            className={`flex flex-col items-start rounded-xl px-3 py-2.5 text-start transition ${
              engineMode === 'gemini'
                ? 'border border-champagne-500/45 bg-gradient-to-br from-champagne-500/20 to-obsidian-800 shadow-sm'
                : 'border border-transparent hover:bg-obsidian-850'
            }`}
          >
            <div className="flex items-center gap-1.5 text-xs font-bold text-ivory-100">
              <Sparkles className="h-3.5 w-3.5 text-champagne-400" />
              <span>{copy.engineGeminiTitle}</span>
            </div>
            <span className="mt-0.5 text-[11px] text-ivory-400">
              {copy.engineGeminiBadge}
            </span>
          </button>
        </section>

        <section className="rounded-3xl hairline-gold bg-obsidian-900/80 p-4 shadow-studio">
          {!sourceDataUrl ? (
            <div className="flex flex-col items-center rounded-2xl border border-dashed border-champagne-500/35 bg-obsidian-950/70 px-5 py-8 text-center">
              <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-champagne-500/30 bg-champagne-500/10 text-champagne-400">
                <Upload className="h-6 w-6" />
              </div>
              <h2 className="font-heading text-lg font-bold text-ivory-100">
                {copy.uploadTitle}
              </h2>
              <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-ivory-400">
                {copy.uploadSubtitle}
              </p>

              <div className="mt-5 grid w-full max-w-sm grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-champagne-400 to-champagne-500 px-4 text-xs font-bold text-obsidian-950 shadow-goldGlow transition hover:brightness-105"
                >
                  <Upload className="h-4 w-4" />
                  {copy.btnGallery}
                </button>
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-champagne-500/40 bg-obsidian-850 px-4 text-xs font-semibold text-ivory-100 transition hover:bg-obsidian-800"
                >
                  <Camera className="h-4 w-4 text-champagne-400" />
                  {copy.btnCamera}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-champagne-300">
                  <Layers className="h-3.5 w-3.5" />
                  {
                    ASPECT_RATIOS[aspectRatio][
                      lang === 'ar' ? 'platformAr' : 'platformEn'
                    ]
                  }
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-ivory-100/15 bg-obsidian-850 px-2.5 text-xs text-ivory-200 hover:border-champagne-500/40"
                  >
                    <Camera className="h-3.5 w-3.5 text-champagne-400" />
                    <span className="hidden sm:inline">{copy.btnCamera}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => galleryInputRef.current?.click()}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-ivory-100/15 bg-obsidian-850 px-3 text-xs font-medium text-ivory-200 hover:border-champagne-500/40"
                  >
                    <RefreshCw className="h-3.5 w-3.5 text-champagne-400" />
                    {copy.btnChangePhoto}
                  </button>
                </div>
              </div>

              {isProcessing && (
                <div className="rounded-2xl border border-champagne-500/35 bg-obsidian-950/90 p-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-champagne-300">
                      {lang === 'ar' ? progress.messageAr : progress.messageEn}
                    </span>
                    <span className="font-mono text-ivory-300">
                      {progress.percent}%
                    </span>
                  </div>
                  <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-obsidian-800">
                    <div
                      style={{ width: `${Math.max(8, progress.percent)}%` }}
                      className="h-full rounded-full bg-gradient-to-r from-champagne-500 to-champagne-300 transition-all duration-300"
                    />
                  </div>
                </div>
              )}

              {result && !isProcessing ? (
                <div ref={resultSectionRef} className="space-y-3">
                  <BeforeAfterSlider
                    beforeSrc={sourceDataUrl}
                    afterSrc={result.finalDataUrl}
                    aspectRatio={aspectRatio}
                    beforeLabel={copy.beforeLabel}
                    afterLabel={copy.afterLabel}
                    hintText={copy.sliderHint}
                  />

                  {result.usedFallbackMatting && (
                    <p className="rounded-xl border border-champagne-500/25 bg-champagne-500/10 px-3 py-2 text-center text-[11px] text-champagne-300">
                      {copy.fallbackNotice}
                    </p>
                  )}

                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={handleDownloadPng}
                      className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-champagne-500/45 bg-obsidian-850 px-3 text-xs font-bold text-ivory-100 transition hover:bg-obsidian-800"
                    >
                      <Download className="h-4 w-4 text-champagne-400" />
                      {copy.downloadPng}
                    </button>
                    <button
                      type="button"
                      onClick={handleShareAd}
                      className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-champagne-400 to-champagne-500 px-3 text-xs font-bold text-obsidian-950 shadow-goldGlow transition hover:brightness-105"
                    >
                      <Share2 className="h-4 w-4" />
                      {copy.shareQuick}
                    </button>
                  </div>
                </div>
              ) : (
                !isProcessing && (
                  <div className="relative mx-auto flex max-h-[340px] items-center justify-center overflow-hidden rounded-2xl border border-ivory-100/10 bg-obsidian-950 p-4">
                    <img
                      src={sourceDataUrl}
                      alt="Uploaded product"
                      className="max-h-[300px] w-auto rounded-xl object-contain"
                    />
                  </div>
                )
              )}
            </div>
          )}
        </section>

        {errorMsg && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-xs text-red-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <p className="leading-relaxed">{errorMsg}</p>
          </div>
        )}

        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="font-heading text-sm font-bold text-ivory-100">
              {copy.step1Label}
            </h2>
            <span className="text-[11px] text-ivory-400">
              {ASPECT_RATIOS[aspectRatio].width} ×{' '}
              {ASPECT_RATIOS[aspectRatio].height} px
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            {(Object.keys(ASPECT_RATIOS) as AspectRatioKey[]).map((key) => {
              const spec = ASPECT_RATIOS[key];
              const active = aspectRatio === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setAspectRatio(key)}
                  className={`flex min-h-[62px] flex-col items-center justify-center rounded-2xl border px-2 py-2.5 text-center transition ${
                    active
                      ? 'border-champagne-400 bg-champagne-500/15 text-ivory-100 shadow-goldGlow'
                      : 'border-ivory-100/10 bg-obsidian-900 text-ivory-300 hover:border-ivory-100/25'
                  }`}
                >
                  <span className="text-xs font-bold text-champagne-300">
                    {lang === 'ar' ? spec.labelAr : spec.labelEn}
                  </span>
                  <span className="mt-0.5 line-clamp-1 text-[10px] text-ivory-400">
                    {lang === 'ar' ? spec.platformAr : spec.platformEn}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="space-y-2.5">
          <h2 className="font-heading text-sm font-bold text-ivory-100">
            {copy.step2Label}
          </h2>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {STUDIO_PRESETS.map((preset) => {
              const active = presetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setPresetId(preset.id)}
                  className={`flex items-center gap-3 rounded-2xl border p-3 text-start transition ${
                    active
                      ? 'border-champagne-400 bg-gradient-to-r from-champagne-500/20 to-obsidian-900 shadow-goldGlow'
                      : 'border-ivory-100/10 bg-obsidian-900/90 hover:border-ivory-100/25'
                  }`}
                >
                  <div
                    style={{
                      background: `linear-gradient(135deg, ${preset.swatchColors[0]} 0%, ${preset.swatchColors[1]} 55%, ${preset.swatchColors[2]} 100%)`,
                    }}
                    className="h-11 w-11 shrink-0 rounded-xl border border-white/15 shadow-inner"
                  />

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="truncate text-xs font-bold text-ivory-100">
                        {lang === 'ar' ? preset.titleAr : preset.titleEn}
                      </span>
                      <span className="shrink-0 rounded-md bg-obsidian-950/90 px-1.5 py-0.5 text-[10px] font-medium text-champagne-300">
                        {lang === 'ar' ? preset.tagAr : preset.tagEn}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-1 text-[11px] text-ivory-400">
                      {lang === 'ar' ? preset.subtitleAr : preset.subtitleEn}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {presetId === 'custom' && (
            <div className="pt-1">
              <label className="mb-1.5 block text-xs font-medium text-champagne-300">
                {copy.customPromptLabel}
              </label>
              <textarea
                rows={3}
                value={customPrompt}
                onChange={(e) => setCustomPrompt(e.target.value)}
                placeholder={copy.customPromptPlaceholder}
                className="w-full rounded-2xl border border-champagne-500/40 bg-obsidian-900 p-3.5 text-sm text-ivory-100 placeholder:text-ivory-400/50 focus:border-champagne-400 focus:outline-none"
              />
            </div>
          )}
        </section>
      </main>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-ivory-100/10 bg-obsidian-950/95 px-4 py-3 backdrop-blur-xl">
        <div className="mx-auto flex max-w-2xl items-center gap-2.5">
          <button
            type="button"
            disabled={isProcessing}
            onClick={() => void executeStudioRender()}
            className="inline-flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-champagne-300 via-champagne-400 to-champagne-500 px-5 text-sm font-bold text-obsidian-950 shadow-goldGlow transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Wand2 className={`h-5 w-5 ${isProcessing ? 'animate-spin' : ''}`} />
            <span>
              {isProcessing
                ? copy.processingTitle
                : result
                ? copy.regenerateBtn
                : copy.generateBtn}
            </span>
          </button>
        </div>
      </div>

      {toastMsg && (
        <div className="fixed bottom-20 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-full border border-champagne-400/50 bg-obsidian-900/95 px-4 py-2 text-xs font-semibold text-champagne-300 shadow-studio backdrop-blur-md">
          <Check className="h-4 w-4" />
          <span>{toastMsg}</span>
        </div>
      )}

      <TrojanDemoModal
        isOpen={isTrojanOpen}
        onClose={() => setIsTrojanOpen(false)}
        brand={brand}
        onSave={handleSaveBrand}
        lang={lang}
      />

      <ApiKeyModal
        isOpen={isApiModalOpen}
        onClose={() => setIsApiModalOpen(false)}
        apiKey={geminiApiKey}
        onSaveKey={handleSaveApiKey}
        lang={lang}
      />
    </div>
  );
}
