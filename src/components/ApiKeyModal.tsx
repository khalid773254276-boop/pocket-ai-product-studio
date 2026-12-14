'use client';

import React, { useEffect, useState } from 'react';
import {
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Trash2,
  X,
} from 'lucide-react';
import { UI_COPY } from '@/lib/i18n';
import { Language } from '@/types/studio';

interface ApiKeyModalProps {
  isOpen: boolean;
  onClose: () => void;
  apiKey: string;
  onSaveKey: (nextKey: string) => void;
  lang: Language;
}

export default function ApiKeyModal({
  isOpen,
  onClose,
  apiKey,
  onSaveKey,
  lang,
}: ApiKeyModalProps) {
  const copy = UI_COPY[lang];
  const [inputKey, setInputKey] = useState<string>(apiKey);
  const [showKey, setShowKey] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      setInputKey(apiKey);
      setShowKey(false);
    }
  }, [isOpen, apiKey]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveKey(inputKey.trim());
    onClose();
  };

  const handleClear = () => {
    setInputKey('');
    onSaveKey('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="w-full max-w-md rounded-t-3xl hairline-gold bg-obsidian-900 p-5 shadow-studio sm:rounded-3xl sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-ivory-100/10 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-champagne-500/35 bg-champagne-500/10 text-champagne-400">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-heading text-base font-bold text-ivory-100">
                {copy.apiModalTitle}
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-ivory-400">
                {copy.apiModalDesc}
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

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-ivory-300">
              {copy.apiKeyInputLabel}
            </label>
            <div className="relative">
              <input
                type={showKey ? 'text' : 'password'}
                dir="ltr"
                value={inputKey}
                onChange={(e) => setInputKey(e.target.value)}
                placeholder={copy.apiKeyPlaceholder}
                className="w-full rounded-xl border border-ivory-100/15 bg-obsidian-950 py-3 pl-3.5 pr-11 text-sm text-ivory-100 placeholder:text-ivory-400/50 focus:border-champagne-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowKey((s) => !s)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-ivory-400 hover:text-ivory-100"
                aria-label="Toggle API Key visibility"
              >
                {showKey ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <a
            href="https://aistudio.google.com/apikey"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-champagne-400 underline-offset-4 hover:underline"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            {copy.apiGetKeyLink}
          </a>

          <div className="flex items-center gap-2.5 pt-2">
            {apiKey && (
              <button
                type="button"
                onClick={handleClear}
                className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 text-xs font-medium text-red-300 transition hover:bg-red-500/20"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {copy.apiClearBtn}
              </button>
            )}
            <button
              type="submit"
              className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-champagne-400 to-champagne-500 px-4 text-sm font-bold text-obsidian-950 shadow-goldGlow transition hover:brightness-105"
            >
              <Check className="h-4 w-4" />
              {copy.apiSaveBtn}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
