'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Check, ImagePlus, RotateCcw, Store, Trash2, X } from 'lucide-react';
import { getDirectionalBadgeLabel, UI_COPY } from '@/lib/i18n';
import { BadgePosition, BrandConfig, Language } from '@/types/studio';

interface TrojanDemoModalProps {
  isOpen: boolean;
  onClose: () => void;
  brand: BrandConfig;
  onSave: (nextBrand: BrandConfig) => void;
  lang: Language;
}

function resizeLogoToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const rawUrl = reader.result as string;
      const img = new Image();
      img.onload = () => {
        const maxSide = 256;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = () => reject(new Error('Invalid logo image'));
      img.src = rawUrl;
    };
    reader.onerror = () => reject(new Error('Failed to read logo file'));
    reader.readAsDataURL(file);
  });
}

export default function TrojanDemoModal({
  isOpen,
  onClose,
  brand,
  onSave,
  lang,
}: TrojanDemoModalProps) {
  const copy = UI_COPY[lang];
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [draft, setDraft] = useState<BrandConfig>(brand);

  useEffect(() => {
    if (isOpen) {
      setDraft(brand);
    }
  }, [isOpen, brand]);

  if (!isOpen) return null;

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compactLogo = await resizeLogoToDataUrl(file);
      setDraft((prev) => ({
        ...prev,
        enabled: true,
        logoDataUrl: compactLogo,
      }));
    } catch {
      // Ignore unreadable logo
    } finally {
      e.target.value = '';
    }
  };

  const handleReset = () => {
    const resetConfig: BrandConfig = {
      enabled: false,
      storeName: '',
      tagline: '',
      logoDataUrl: null,
      position: 'bottom-start',
    };
    setDraft(resetConfig);
    onSave(resetConfig);
    onClose();
  };

  const handleApply = (e: React.FormEvent) => {
    e.preventDefault();
    const hasContent =
      draft.storeName.trim().length > 0 || Boolean(draft.logoDataUrl);
    onSave({
      ...draft,
      enabled: hasContent ? draft.enabled : false,
    });
    onClose();
  };

  const positions: BadgePosition[] = [
    'bottom-start',
    'bottom-end',
    'top-end',
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="w-full max-w-md rounded-t-3xl hairline-gold bg-obsidian-900 p-5 shadow-studio sm:rounded-3xl sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-ivory-100/10 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-champagne-500/35 bg-champagne-500/10 text-champagne-400">
              <Store className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-heading text-base font-bold text-ivory-100">
                {copy.trojanTitle}
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-ivory-400">
                {copy.trojanDesc}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-ivory-100/10 bg-obsidian-800 text-ivory-300 transition hover:border-champagne-500/40 hover:text-ivory-100"
            aria-label={copy.closeBtn}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleApply} className="mt-4 space-y-4">
          <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-ivory-100/10 bg-obsidian-850 px-4 py-3">
            <span className="text-sm font-medium text-ivory-100">
              {copy.trojanEnableLabel}
            </span>
            <input
              type="checkbox"
              checked={draft.enabled}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, enabled: e.target.checked }))
              }
              className="h-5 w-5 accent-[#C9A44C]"
            />
          </label>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-ivory-300">
              {copy.trojanStoreNameLabel}
            </label>
            <input
              type="text"
              value={draft.storeName}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  enabled: true,
                  storeName: e.target.value,
                }))
              }
              placeholder={copy.trojanStoreNamePlaceholder}
              className="w-full rounded-xl border border-ivory-100/15 bg-obsidian-950 px-3.5 py-2.5 text-sm text-ivory-100 placeholder:text-ivory-400/50 focus:border-champagne-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-ivory-300">
              {copy.trojanTaglineLabel}
            </label>
            <input
              type="text"
              value={draft.tagline}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  enabled: true,
                  tagline: e.target.value,
                }))
              }
              placeholder={copy.trojanTaglinePlaceholder}
              className="w-full rounded-xl border border-ivory-100/15 bg-obsidian-950 px-3.5 py-2.5 text-sm text-ivory-100 placeholder:text-ivory-400/50 focus:border-champagne-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-ivory-300">
              {copy.trojanLogoLabel}
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleLogoUpload}
              className="hidden"
            />
            <div className="flex items-center gap-3">
              {draft.logoDataUrl ? (
                <div className="flex flex-1 items-center justify-between rounded-xl border border-champagne-500/35 bg-obsidian-950 px-3 py-2">
                  <div className="flex items-center gap-2.5">
                    <img
                      src={draft.logoDataUrl}
                      alt="Store logo preview"
                      className="h-9 w-9 rounded-lg object-cover"
                    />
                    <span className="text-xs text-champagne-300">
                      Logo Ready
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({ ...prev, logoDataUrl: null }))
                    }
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-red-400 hover:bg-red-500/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {copy.trojanRemoveLogo}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-dashed border-champagne-500/40 bg-obsidian-950 px-4 py-2.5 text-xs font-medium text-champagne-300 transition hover:bg-champagne-500/10"
                >
                  <ImagePlus className="h-4 w-4" />
                  {copy.trojanUploadLogo}
                </button>
              )}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-ivory-300">
              {copy.trojanPositionLabel}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {positions.map((pos) => {
                const active = draft.position === pos;
                return (
                  <button
                    key={pos}
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({ ...prev, position: pos }))
                    }
                    className={`min-h-[40px] rounded-xl border px-2 py-2 text-xs font-medium transition ${
                      active
                        ? 'border-champagne-400 bg-champagne-500/15 text-champagne-300'
                        : 'border-ivory-100/10 bg-obsidian-950 text-ivory-300 hover:border-ivory-100/25'
                    }`}
                  >
                    {getDirectionalBadgeLabel(pos, lang)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-ivory-100/15 bg-obsidian-800 px-3.5 text-xs font-medium text-ivory-300 transition hover:text-ivory-100"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {copy.trojanResetBtn}
            </button>
            <button
              type="submit"
              className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-champagne-400 to-champagne-500 px-4 text-sm font-bold text-obsidian-950 shadow-goldGlow transition hover:brightness-105"
            >
              <Check className="h-4 w-4" />
              {copy.trojanSaveBtn}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
