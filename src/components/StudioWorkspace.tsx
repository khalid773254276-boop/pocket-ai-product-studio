'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  Columns,
  Cpu,
  Download,
  Frame,
  Globe,
  KeyRound,
  Layers,
  LayoutGrid,
  Palette,
  RefreshCw,
  ScanSearch,
  Scissors,
  Share2,
  ShieldCheck,
  Sparkles,
  Square,
  Store,
  Tag,
  Upload,
  Wand2,
} from 'lucide-react';
import ApiKeyModal from '@/components/ApiKeyModal';
import BeforeAfterSlider from '@/components/BeforeAfterSlider';
import TrojanDemoModal from '@/components/TrojanDemoModal';
import { runHybridStudioPipeline } from '@/lib/ai-engine';
import { normalizeUploadFileForBrowser } from '@/lib/heic-converter';
import {
  ASPECT_RATIOS,
  PRODUCT_INSPIRATION_CHIPS,
  SHOWCASE_LAYOUTS,
  STUDIO_PRESETS,
  UI_COPY,
} from '@/lib/i18n';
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
  const [cutoutMode, setCutoutMode] = useState<CutoutMode>('auto');
  const [geminiApiKey, setGeminiApiKey] = useState<string>('');
  const [brand, setBrand] = useState<BrandConfig>(DEFAULT_BRAND);

  const [sourceDataUrl, setSourceDataUrl] = useState<string | null>(null);
  const [cachedCutoutDataUrl, setCachedCutoutDataUrl] = useState<string | null>(
    null
  );

  const [productLabel, setProductLabel] = useState<string>('');
  const [layout, setLayout] = useState<ShowcaseLayout>('editorial-poster');
  const [aspectRatio, setAspectRatio] = useState<AspectRatioKey>('1:1');
  const [presetId, setPresetId] = useState<PresetId>('product-dna');
  const [badgeText, setBadgeText] = useState<string>('');
  const [customPrompt, setCustomPrompt] = useState<string>('');

  const [isPreparingFile, setIsPreparingFile] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [progress, setProgress] = useState<ProcessingProgress>({
    stage: 'idle',
    percent: 0,
    messageAr: '',
    messageEn: '',
  });
  const [result, setResult] = useState<StudioRenderResult | null>(null);
  const [historyItems, setHistoryItems] = useState<StudioRenderResult[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [isTrojanOpen, setIsTrojanOpen] = useState<boolean>(false);
  const [isApiModalOpen, setIsApiModalOpen] = useState<boolean>(false);

  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const resultSectionRef = useRef<HTMLDivElement | null>(null);
  const activeObjectUrlRef = useRef<string | null>(null);

  const copy = UI_COPY[lang];
  const isBusy = isProcessing || isPreparingFile;

  const replaceSourceUrl = useCallback((nextUrl: string | null) => {
    if (
      activeObjectUrlRef.current &&
      activeObjectUrlRef.current.startsWith('blob:')
    ) {
      URL.revokeObjectURL(activeObjectUrlRef.current);
      activeObjectUrlRef.current = null;
    }
    if (nextUrl && nextUrl.startsWith('blob:')) {
      activeObjectUrlRef.current = nextUrl;
    }
    setSourceDataUrl(nextUrl);
  }, []);

  useEffect(() => {
    return () => {
      if (
        activeObjectUrlRef.current &&
        activeObjectUrlRef.current.startsWith('blob:')
      ) {
        URL.revokeObjectURL(activeObjectUrlRef.current);
        activeObjectUrlRef.current = null;
      }
    };
  }, []);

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
      // Ignore storage access errors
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
      overrideLayout?: ShowcaseLayout;
      overridePreset?: PresetId;
      overrideEngine?: EngineMode;
      overrideCutoutMode?: CutoutMode;
    }) => {
      const activeLayout = options?.overrideLayout ?? layout;
      const activePreset = options?.overridePreset ?? presetId;
      const activeEngine = options?.overrideEngine ?? engineMode;
      const activeCutoutMode = options?.overrideCutoutMode ?? cutoutMode;
      const effectiveCachedCutout =
        options?.overrideCutoutMode && options.overrideCutoutMode !== cutoutMode
          ? null
          : cachedCutoutDataUrl;

      if (options?.overrideLayout) setLayout(options.overrideLayout);
      if (options?.overridePreset) setPresetId(options.overridePreset);
      if (options?.overrideEngine) setEngineMode(options.overrideEngine);
      if (options?.overrideCutoutMode) {
        setCutoutMode(options.overrideCutoutMode);
        setCachedCutoutDataUrl(null);
      }

      setErrorMsg(null);

      if (!sourceDataUrl) {
        setErrorMsg(copy.errorNoImage);
        return;
      }

      if (activePreset === 'custom' && !customPrompt.trim()) {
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
        messageAr: 'جاري تحليل ألوان المنتج وتهيئة الاستوديو...',
        messageEn: 'Analyzing product color DNA...',
      });

      try {
        const rendered = await runHybridStudioPipeline({
          sourceDataUrl,
          cachedCutoutDataUrl: effectiveCachedCutout,
          engineMode: activeEngine,
          cutoutMode: activeCutoutMode,
          geminiApiKey,
          presetId: activePreset,
          layout: activeLayout,
          productLabel,
          badgeText,
          customPrompt,
          aspectRatio,
          brand,
          lang,
          onProgress: setProgress,
        });

        setResult(rendered);
        setHistoryItems((prev) => [rendered, ...prev.slice(0, 7)]);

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
      badgeText,
      brand,
      cachedCutoutDataUrl,
      copy.errorNoApiKey,
      copy.errorNoCustomPrompt,
      copy.errorNoImage,
      customPrompt,
      cutoutMode,
      engineMode,
      geminiApiKey,
      lang,
      layout,
      presetId,
      productLabel,
      sourceDataUrl,
    ]
  );

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (
      file.type &&
      !file.type.startsWith('image/') &&
      !file.name.toLowerCase().endsWith('.heic') &&
      !file.name.toLowerCase().endsWith('.heif')
    ) {
      setErrorMsg(
        lang === 'ar'
          ? 'الملف المختار ليس صورة مدعومة.'
          : 'Selected file is not a supported image.'
      );
      return;
    }

    setErrorMsg(null);
    setIsPreparingFile(true);

    try {
      const normalized = await normalizeUploadFileForBrowser(file);
      const objectUrl = URL.createObjectURL(normalized.blob);
      replaceSourceUrl(objectUrl);
      setCachedCutoutDataUrl(null);
      setResult(null);
      setHistoryItems([]);
    } catch (err) {
      replaceSourceUrl(null);
      setCachedCutoutDataUrl(null);
      setResult(null);
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'ar'
            ? 'تعذّر تحميل هذه الصورة في المتصفح؛ جرّب صورة JPG أو PNG.'
            : 'Unable to load this image in browser; try JPG or PNG.'
      );
    } finally {
      setIsPreparingFile(false);
    }
  };

  const handleDownload = () => {
    if (!result?.finalDataUrl) return;
    const link = document.createElement('a');
    link.href = result.finalDataUrl;
    link.download = `pocket-studio-${layout}-${presetId}-${aspectRatio.replace(':', 'x')}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(copy.toastDownloaded);
  };

  const handleShare = async () => {
    if (!result?.finalDataUrl) return;
    try {
      const res = await fetch(result.finalDataUrl);
      const blob = await res.blob();
      const file = new File(
        [blob],
        `pocket-studio-${layout}-${aspectRatio.replace(':', 'x')}.png`,
        { type: 'image/png' }
      );

      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        navigator.canShare?.({ files: [file] })
      ) {
        await navigator.share({
          files: [file],
          title: copy.brandDefaultName,
        });
        return;
      }
    } catch {
      // Fallback to download
    }
    handleDownload();
  };

  const renderLayoutIcon = (id: ShowcaseLayout) => {
    switch (id) {
      case 'editorial-poster':
        return <ScanSearch className="h-4 w-4 text-champagne-400" />;
      case 'bento-brand-board':
        return <LayoutGrid className="h-4 w-4 text-champagne-400" />;
      case 'split-magazine':
        return <Columns className="h-4 w-4 text-champagne-400" />;
      case 'duotone-pop':
        return <Palette className="h-4 w-4 text-champagne-400" />;
      case 'clean-packshot':
        return <Square className="h-4 w-4 text-champagne-400" />;
      default:
        return <Sparkles className="h-4 w-4 text-champagne-400" />;
    }
  };

  const progressText =
    lang === 'ar' ? progress.messageAr : progress.messageEn;

  return (
    <main className="mx-auto min-h-dvh w-full max-w-xl px-4 pb-16 pt-4 sm:px-6 sm:pt-6">
      {toastMsg && (
        <div className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-full border border-champagne-400/50 bg-obsidian-900/95 px-4 py-2.5 text-xs font-semibold text-champagne-300 shadow-goldGlow backdrop-blur-md">
          {toastMsg}
        </div>
      )}

      <header className="flex items-center justify-between gap-2 rounded-3xl hairline-gold bg-obsidian-900/90 p-3.5 shadow-studio backdrop-blur-md">
        <div className="flex min-w-0 items-center gap-3">
          <img
            src="/icon.png"
            alt={copy.brandDefaultName}
            className="h-11 w-11 shrink-0 rounded-2xl border border-champagne-500/40 object-cover shadow-goldGlow"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="font-heading truncate text-sm font-bold text-ivory-100 sm:text-base">
                {brand.enabled && brand.storeName.trim()
                  ? brand.storeName.trim()
                  : copy.brandDefaultName}
              </h1>
              {brand.enabled && (
                <span className="shrink-0 rounded-full border border-champagne-400/40 bg-champagne-500/15 px-2 py-0.5 text-[10px] font-semibold text-champagne-300">
                  {copy.demoBadgeActive}
                </span>
              )}
            </div>
            <p className="truncate text-[11px] text-ivory-400">
              {brand.enabled && brand.tagline.trim()
                ? brand.tagline.trim()
                : copy.brandDefaultSub}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setIsTrojanOpen(true)}
            title={copy.trojanBtn}
            aria-label={copy.trojanBtn}
            className={`flex h-10 w-10 items-center justify-center rounded-xl border transition ${
              brand.enabled
                ? 'border-champagne-400 bg-champagne-500/20 text-champagne-300'
                : 'border-ivory-100/10 bg-obsidian-850 text-ivory-300 hover:border-champagne-500/40 hover:text-champagne-300'
            }`}
          >
            <Store className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setIsApiModalOpen(true)}
            title={geminiApiKey ? copy.apiKeyConnected : copy.apiKeyBtn}
            aria-label={copy.apiKeyBtn}
            className={`relative flex h-10 w-10 items-center justify-center rounded-xl border transition ${
              geminiApiKey
                ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                : 'border-ivory-100/10 bg-obsidian-850 text-ivory-300 hover:border-champagne-500/40 hover:text-champagne-300'
            }`}
          >
            <KeyRound className="h-4 w-4" />
            {geminiApiKey && (
              <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-emerald-400" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setLang((prev) => (prev === 'ar' ? 'en' : 'ar'))}
            className="inline-flex h-10 items-center gap-1 rounded-xl border border-ivory-100/10 bg-obsidian-850 px-2.5 text-xs font-bold text-ivory-200 transition hover:border-champagne-500/40 hover:text-champagne-300"
          >
            <Globe className="h-3.5 w-3.5 text-champagne-400" />
            <span>{copy.langSwitch}</span>
          </button>
        </div>
      </header>

      <section className="mt-4">
        <div className="grid grid-cols-2 gap-2.5 rounded-2xl hairline-subtle bg-obsidian-900/80 p-1.5">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => setEngineMode('local')}
            className={`flex flex-col items-start rounded-xl px-3.5 py-2.5 text-start transition ${
              engineMode === 'local'
                ? 'border border-champagne-500/50 bg-gradient-to-br from-champagne-500/20 to-obsidian-800 text-ivory-100 shadow-goldGlow'
                : 'border border-transparent text-ivory-400 hover:bg-obsidian-850 hover:text-ivory-200'
            }`}
          >
            <span className="flex w-full items-center justify-between gap-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold sm:text-sm">
                <Cpu className="h-4 w-4 text-champagne-400" />
                {copy.engineLocalTitle}
              </span>
              {engineMode === 'local' && (
                <Check className="h-3.5 w-3.5 text-champagne-400" />
              )}
            </span>
            <span className="mt-1 text-[11px] text-champagne-300/90">
              {copy.engineLocalBadge}
            </span>
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => {
              setEngineMode('gemini');
              if (!geminiApiKey.trim()) {
                setIsApiModalOpen(true);
              }
            }}
            className={`flex flex-col items-start rounded-xl px-3.5 py-2.5 text-start transition ${
              engineMode === 'gemini'
                ? 'border border-champagne-500/50 bg-gradient-to-br from-champagne-500/20 to-obsidian-800 text-ivory-100 shadow-goldGlow'
                : 'border border-transparent text-ivory-400 hover:bg-obsidian-850 hover:text-ivory-200'
            }`}
          >
            <span className="flex w-full items-center justify-between gap-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold sm:text-sm">
                <Sparkles className="h-4 w-4 text-champagne-400" />
                {copy.engineGeminiTitle}
              </span>
              {engineMode === 'gemini' && (
                <Check className="h-3.5 w-3.5 text-champagne-400" />
              )}
            </span>
            <span className="mt-1 text-[11px] text-ivory-400">
              {geminiApiKey ? copy.apiKeyConnected : copy.engineGeminiBadge}
            </span>
          </button>
        </div>
      </section>

      <section className="mt-4 rounded-3xl hairline-subtle bg-obsidian-900/85 p-4 shadow-studio sm:p-5">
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

        {isPreparingFile ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-champagne-500/30 bg-obsidian-950/80 px-4 py-10 text-center">
            <RefreshCw className="h-6 w-6 animate-spin text-champagne-400" />
            <p className="mt-3 text-xs font-semibold text-champagne-300">
              {lang === 'ar' ? 'جاري تجهيز الصورة...' : 'Preparing image...'}
            </p>
          </div>
        ) : !sourceDataUrl ? (
          <div className="flex flex-col items-center rounded-2xl border border-dashed border-champagne-500/35 bg-obsidian-950/70 px-4 py-8 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-champagne-500/30 bg-champagne-500/10 text-champagne-400">
              <Upload className="h-6 w-6" />
            </div>
            <h2 className="font-heading mt-3.5 text-base font-bold text-ivory-100">
              {copy.uploadTitle}
            </h2>
            <p className="mt-1 max-w-sm text-xs leading-relaxed text-ivory-400">
              {copy.uploadSubtitle}
            </p>

            <div className="mt-5 flex w-full max-w-sm flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => galleryInputRef.current?.click()}
                className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-champagne-400 to-champagne-500 px-4 text-xs font-bold text-obsidian-950 shadow-goldGlow transition hover:brightness-105 sm:text-sm"
              >
                <Upload className="h-4 w-4" />
                {copy.uploadFromGallery}
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => cameraInputRef.current?.click()}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-champagne-500/35 bg-obsidian-850 px-4 text-xs font-semibold text-champagne-300 transition hover:bg-obsidian-800 sm:text-sm"
              >
                <Camera className="h-4 w-4" />
                {copy.uploadFromCamera}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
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
                  disabled={isBusy}
                  onClick={() => cameraInputRef.current?.click()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-ivory-100/10 bg-obsidian-850 px-3 text-xs font-medium text-ivory-200 transition hover:border-champagne-500/40"
                >
                  <Camera className="h-3.5 w-3.5 text-champagne-400" />
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => galleryInputRef.current?.click()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-champagne-500/35 bg-obsidian-850 px-3 text-xs font-semibold text-champagne-300 transition hover:bg-obsidian-800"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {copy.changePhotoBtn}
                </button>
              </div>
            </div>

            <div className="relative flex max-h-[280px] w-full items-center justify-center overflow-hidden rounded-2xl border border-ivory-100/10 bg-obsidian-950 p-3">
              <img
                src={sourceDataUrl}
                alt="Uploaded product"
                className="max-h-[250px] w-auto max-w-full rounded-xl object-contain"
              />
            </div>

            {engineMode === 'local' && (
              <div className="grid grid-cols-2 gap-2 rounded-xl border border-ivory-100/10 bg-obsidian-950/90 p-1">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => {
                    setCutoutMode('auto');
                    setCachedCutoutDataUrl(null);
                  }}
                  className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-lg text-[11px] font-bold transition ${
                    cutoutMode === 'auto'
                      ? 'bg-champagne-500/20 text-champagne-300'
                      : 'text-ivory-400 hover:text-ivory-200'
                  }`}
                >
                  <Scissors className="h-3.5 w-3.5" />
                  {copy.cutoutAutoLabel}
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => {
                    setCutoutMode('no-cutout');
                    setCachedCutoutDataUrl(null);
                  }}
                  className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-lg text-[11px] font-bold transition ${
                    cutoutMode === 'no-cutout'
                      ? 'bg-champagne-500/20 text-champagne-300'
                      : 'text-ivory-400 hover:text-ivory-200'
                  }`}
                >
                  <Frame className="h-3.5 w-3.5" />
                  {copy.cutoutNoneLabel}
                </button>
              </div>
            )}
          </div>
        )}

        {errorMsg && (
          <div className="mt-3.5 flex items-start gap-2.5 rounded-2xl border border-red-500/35 bg-red-950/40 p-3.5 text-xs leading-relaxed text-red-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="mt-5">
          <h2 className="font-heading mb-2.5 text-xs font-bold tracking-wide text-ivory-200 sm:text-sm">
            {copy.stepLayoutTitle}
          </h2>

          <div className="space-y-2">
            <div className="relative flex items-center">
              <Tag className="pointer-events-none absolute start-3 h-4 w-4 text-champagne-400" />
              <input
                type="text"
                value={productLabel}
                disabled={isBusy}
                onChange={(e) => setProductLabel(e.target.value)}
                placeholder={copy.productLabelPlaceholder}
                className="h-10 w-full rounded-xl border border-ivory-100/10 bg-obsidian-950 pe-3 ps-9 text-xs text-ivory-100 placeholder:text-ivory-400/50 focus:border-champagne-400 focus:outline-none"
              />
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {PRODUCT_INSPIRATION_CHIPS.map((chip) => {
                const label = lang === 'ar' ? chip.labelAr : chip.labelEn;
                const active = productLabel === label;
                return (
                  <button
                    key={chip.labelEn}
                    type="button"
                    disabled={isBusy}
                    onClick={() => {
                      setProductLabel(active ? '' : label);
                      if (!badgeText.trim() && !active) {
                        setBadgeText(lang === 'ar' ? chip.badgeAr : chip.badgeEn);
                      }
                    }}
                    className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                      active
                        ? 'border-champagne-400 bg-champagne-500/20 text-champagne-300'
                        : 'border-ivory-100/10 bg-obsidian-850/90 text-ivory-400 hover:border-champagne-500/35 hover:text-ivory-200'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {SHOWCASE_LAYOUTS.map((item) => {
              const active = layout === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={isBusy}
                  onClick={() => setLayout(item.id)}
                  className={`flex flex-col items-start rounded-2xl border p-3 text-start transition ${
                    active
                      ? 'border-champagne-400 bg-gradient-to-br from-champagne-500/20 to-obsidian-800 shadow-goldGlow'
                      : 'border-ivory-100/10 bg-obsidian-850/80 hover:border-champagne-500/35'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-1">
                    {renderLayoutIcon(item.id)}
                    <span className="rounded-md bg-obsidian-950/90 px-1.5 py-0.5 text-[9px] font-semibold text-champagne-300">
                      {lang === 'ar' ? item.badgeAr : item.badgeEn}
                    </span>
                  </div>
                  <span className="mt-2 text-xs font-bold text-ivory-100">
                    {lang === 'ar' ? item.titleAr : item.titleEn}
                  </span>
                  <span className="mt-0.5 line-clamp-2 text-[10px] leading-relaxed text-ivory-400">
                    {lang === 'ar' ? item.descAr : item.descEn}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-2.5">
            <div className="relative flex items-center">
              <ShieldCheck className="pointer-events-none absolute start-3 h-4 w-4 text-champagne-400" />
              <input
                type="text"
                value={badgeText}
                disabled={isBusy}
                onChange={(e) => setBadgeText(e.target.value)}
                placeholder={copy.badgeInputPlaceholder}
                className="h-10 w-full rounded-xl border border-ivory-100/10 bg-obsidian-950 pe-3 ps-9 text-xs text-ivory-100 placeholder:text-ivory-400/50 focus:border-champagne-400 focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="mt-5">
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="font-heading text-xs font-bold tracking-wide text-ivory-200 sm:text-sm">
              {copy.stepRatioTitle}
            </h2>
            <span className="text-[11px] font-medium text-champagne-400">
              {ASPECT_RATIOS[aspectRatio].width} ×{' '}
              {ASPECT_RATIOS[aspectRatio].height} px
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(['1:1', '4:5', '9:16'] as AspectRatioKey[]).map((key) => {
              const spec = ASPECT_RATIOS[key];
              const active = aspectRatio === key;
              return (
                <button
                  key={key}
                  type="button"
                  disabled={isBusy}
                  onClick={() => setAspectRatio(key)}
                  className={`flex flex-col items-start rounded-2xl border p-3 text-start transition ${
                    active
                      ? 'border-champagne-400 bg-champagne-500/15 text-ivory-100 shadow-goldGlow'
                      : 'border-ivory-100/10 bg-obsidian-850/80 text-ivory-300 hover:border-champagne-500/30'
                  }`}
                >
                  <span className="text-xs font-bold text-champagne-300 sm:text-sm">
                    {lang === 'ar' ? spec.labelAr : spec.labelEn}
                  </span>
                  <span className="mt-1 line-clamp-1 text-[10px] text-ivory-400">
                    {lang === 'ar' ? spec.platformAr : spec.platformEn}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-5">
          <h2 className="font-heading mb-2.5 text-xs font-bold tracking-wide text-ivory-200 sm:text-sm">
            {copy.stepPresetTitle}
          </h2>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {STUDIO_PRESETS.map((preset) => {
              const active = presetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  disabled={isBusy}
                  onClick={() => {
                    setPresetId(preset.id);
                    if (preset.id === 'custom') {
                      setEngineMode('gemini');
                    }
                  }}
                  className={`flex items-center justify-between gap-3 rounded-2xl border p-3 text-start transition ${
                    active
                      ? 'border-champagne-400 bg-gradient-to-r from-champagne-500/20 to-obsidian-800 shadow-goldGlow'
                      : 'border-ivory-100/10 bg-obsidian-850/75 hover:border-champagne-500/35'
                  }`}
                >
                  <div className="min-w-0">
                    <span className="block truncate text-xs font-bold text-ivory-100 sm:text-sm">
                      {lang === 'ar' ? preset.titleAr : preset.titleEn}
                    </span>
                    <p className="mt-0.5 line-clamp-1 text-[11px] text-ivory-400">
                      {lang === 'ar' ? preset.subtitleAr : preset.subtitleEn}
                    </p>
                    <span className="mt-1.5 inline-block rounded-md bg-obsidian-950/80 px-2 py-0.5 text-[10px] font-medium text-champagne-300">
                      {lang === 'ar' ? preset.tagAr : preset.tagEn}
                    </span>
                  </div>

                  <div className="flex shrink-0 -space-x-1.5 rtl:space-x-reverse">
                    {preset.swatchColors.map((hex, idx) => (
                      <span
                        key={`${preset.id}-${idx}`}
                        style={{ backgroundColor: hex }}
                        className="h-5 w-5 rounded-full border border-ivory-100/25 shadow-sm"
                      />
                    ))}
                  </div>
                </button>
              );
            })}
          </div>

          {presetId === 'custom' && (
            <div className="mt-3">
              <textarea
                rows={3}
                value={customPrompt}
                disabled={isBusy}
                onChange={(e) => setCustomPrompt(e.target.value)}
                placeholder={copy.customPromptPlaceholder}
                className="w-full rounded-2xl border border-champagne-500/35 bg-obsidian-950 p-3.5 text-xs leading-relaxed text-ivory-100 placeholder:text-ivory-400/50 focus:border-champagne-400 focus:outline-none sm:text-sm"
              />
            </div>
          )}
        </div>

        <button
          type="button"
          disabled={isBusy}
          onClick={() => executeStudioRender()}
          className="mt-6 inline-flex min-h-[54px] w-full items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-champagne-400 via-champagne-500 to-champagne-600 px-5 text-sm font-extrabold text-obsidian-950 shadow-goldGlow transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60 sm:text-base"
        >
          <Wand2
            className={`h-5 w-5 ${isProcessing ? 'animate-spin' : ''}`}
          />
          <span>{isProcessing ? copy.generatingBtn : copy.generateBtn}</span>
        </button>

        {isProcessing && (
          <div className="mt-4 rounded-2xl border border-champagne-500/25 bg-obsidian-950/90 p-3.5">
            <div className="flex items-center justify-between text-xs font-medium text-champagne-300">
              <span>{progressText}</span>
              <span>{progress.percent}%</span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-obsidian-800">
              <div
                style={{
                  width: `${Math.max(6, Math.min(100, progress.percent))}%`,
                }}
                className="h-full rounded-full bg-gradient-to-r from-champagne-400 to-champagne-500 transition-all duration-300"
              />
            </div>
          </div>
        )}
      </section>

      {result && (
        <section
          ref={resultSectionRef}
          className="mt-5 rounded-3xl hairline-gold bg-obsidian-900/95 p-4 shadow-studio sm:p-5"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-heading text-sm font-bold text-ivory-100 sm:text-base">
              {copy.resultSectionTitle}
            </h2>
            <span className="rounded-full border border-champagne-500/30 bg-champagne-500/10 px-3 py-1 text-[11px] font-medium text-champagne-300">
              {result.engineUsed === 'gemini'
                ? copy.badgeGemini
                : result.usedFallbackMatting
                  ? copy.badgeFallbackMatting
                  : copy.badgeLocalIsolate}
            </span>
          </div>

          {sourceDataUrl && (
            <BeforeAfterSlider
              beforeSrc={sourceDataUrl}
              afterSrc={result.finalDataUrl}
              aspectRatio={aspectRatio}
              beforeLabel={copy.beforeLabel}
              afterLabel={copy.afterLabel}
              hintText={copy.sliderHint}
            />
          )}

          <div className="mt-4 rounded-2xl border border-ivory-100/10 bg-obsidian-950/80 p-2.5">
            <p className="mb-2 text-[11px] font-semibold text-ivory-300">
              {lang === 'ar'
                ? 'بدّل بين أنماط التصميم العصري بضغطة واحدة:'
                : 'Switch modern editorial layouts in one tap:'}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {SHOWCASE_LAYOUTS.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  disabled={isBusy}
                  onClick={() => executeStudioRender({ overrideLayout: l.id })}
                  className={`rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition ${
                    result.layoutUsed === l.id
                      ? 'border-champagne-400 bg-champagne-500/20 text-champagne-300'
                      : 'border-ivory-100/10 bg-obsidian-850 text-ivory-300 hover:border-champagne-500/40'
                  }`}
                >
                  {lang === 'ar' ? l.titleAr : l.titleEn}
                </button>
              ))}
            </div>
          </div>

          {historyItems.length > 1 && (
            <div className="mt-3.5">
              <p className="mb-2 text-[11px] font-semibold text-ivory-400">
                {lang === 'ar'
                  ? `التصاميم المولّدة في هذه الجلسة (${historyItems.length}):`
                  : `Generated Variations (${historyItems.length}):`}
              </p>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {historyItems.map((item) => {
                  const isCurrent = item.id === result.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setResult(item)}
                      className={`relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border-2 transition ${
                        isCurrent
                          ? 'border-champagne-400 shadow-goldGlow'
                          : 'border-ivory-100/15 opacity-75 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={item.finalDataUrl}
                        alt="Variation"
                        className="h-full w-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-champagne-400 to-champagne-500 px-4 text-xs font-bold text-obsidian-950 shadow-goldGlow transition hover:brightness-105 sm:text-sm"
            >
              <Download className="h-4 w-4" />
              <span>{copy.downloadBtn}</span>
            </button>

            <button
              type="button"
              onClick={handleShare}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-champagne-500/40 bg-obsidian-850 px-4 text-xs font-semibold text-champagne-300 transition hover:bg-obsidian-800 sm:text-sm"
            >
              <Share2 className="h-4 w-4" />
              <span>{copy.shareBtn}</span>
            </button>
          </div>
        </section>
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
    </main>
  );
}
