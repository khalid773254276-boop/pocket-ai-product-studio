'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Eye,
  Maximize2,
  MoveHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { ASPECT_RATIOS } from '@/lib/i18n';
import { AspectRatioKey } from '@/types/studio';

interface BeforeAfterSliderProps {
  beforeSrc: string;
  afterSrc: string;
  aspectRatio: AspectRatioKey;
  beforeLabel: string;
  afterLabel: string;
  hintText: string;
}

type ViewMode = 'after' | 'compare' | 'before';

export default function BeforeAfterSlider({
  beforeSrc,
  afterSrc,
  aspectRatio,
  beforeLabel,
  afterLabel,
  hintText,
}: BeforeAfterSliderProps) {
  const [position, setPosition] = useState<number>(38);
  const [viewMode, setViewMode] = useState<ViewMode>('after');
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setViewMode('after');
    setPosition(38);
  }, [afterSrc]);

  const updatePositionFromClientX = useCallback((clientX: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const rawPercent = ((clientX - rect.left) / rect.width) * 100;
    const clamped = Math.max(2, Math.min(98, rawPercent));
    setPosition(clamped);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (viewMode !== 'compare') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    updatePositionFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || viewMode !== 'compare') return;
    updatePositionFromClientX(e.clientX);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    setIsDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const ratioCss = ASPECT_RATIOS[aspectRatio].cssRatio;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-1.5 rounded-2xl border border-ivory-100/10 bg-obsidian-950/90 p-1">
        <button
          type="button"
          onClick={() => setViewMode('after')}
          className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-bold transition ${
            viewMode === 'after'
              ? 'bg-gradient-to-r from-champagne-400 to-champagne-500 text-obsidian-950 shadow-goldGlow'
              : 'text-ivory-300 hover:bg-obsidian-850 hover:text-ivory-100'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>{afterLabel}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setViewMode('compare');
            setPosition(38);
          }}
          className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-bold transition ${
            viewMode === 'compare'
              ? 'bg-champagne-500/20 text-champagne-300 ring-1 ring-champagne-400/50'
              : 'text-ivory-300 hover:bg-obsidian-850 hover:text-ivory-100'
          }`}
        >
          <MoveHorizontal className="h-3.5 w-3.5" />
          <span>مقارنة</span>
        </button>

        <button
          type="button"
          onClick={() => setViewMode('before')}
          className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-bold transition ${
            viewMode === 'before'
              ? 'bg-ivory-100/15 text-ivory-100 ring-1 ring-ivory-100/30'
              : 'text-ivory-300 hover:bg-obsidian-850 hover:text-ivory-100'
          }`}
        >
          <Eye className="h-3.5 w-3.5" />
          <span>{beforeLabel}</span>
        </button>
      </div>

      <div
        ref={containerRef}
        style={{ aspectRatio: ratioCss }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`relative mx-auto max-h-[500px] w-full select-none overflow-hidden rounded-2xl border border-champagne-500/40 bg-obsidian-950 shadow-studio ${
          viewMode === 'compare' ? 'touch-none cursor-ew-resize' : ''
        }`}
      >
        {viewMode === 'after' && (
          <img
            src={afterSrc}
            alt={afterLabel}
            draggable={false}
            className="h-full w-full object-contain"
          />
        )}

        {viewMode === 'before' && (
          <img
            src={beforeSrc}
            alt={beforeLabel}
            draggable={false}
            className="h-full w-full object-contain"
          />
        )}

        {viewMode === 'compare' && (
          <>
            <img
              src={beforeSrc}
              alt={beforeLabel}
              draggable={false}
              className="h-full w-full object-cover"
            />
            <div
              style={{ clipPath: `inset(0 0 0 ${position}%)` }}
              className="absolute inset-0 h-full w-full"
            >
              <img
                src={afterSrc}
                alt={afterLabel}
                draggable={false}
                className="h-full w-full object-cover"
              />
            </div>

            <span className="pointer-events-none absolute start-3 top-3 rounded-full border border-ivory-100/15 bg-obsidian-950/85 px-2.5 py-1 text-[11px] font-semibold text-ivory-200 backdrop-blur-sm">
              {beforeLabel}
            </span>
            <span className="pointer-events-none absolute end-3 top-3 rounded-full border border-champagne-400/40 bg-obsidian-950/85 px-2.5 py-1 text-[11px] font-bold text-champagne-300 backdrop-blur-sm">
              {afterLabel}
            </span>

            <div
              style={{ left: `${position}%` }}
              className="pointer-events-none absolute inset-y-0 z-10 -translate-x-1/2"
            >
              <div className="h-full w-0.5 bg-gradient-to-b from-champagne-300 via-champagne-400 to-champagne-300 shadow-[0_0_12px_rgba(212,175,55,0.85)]" />
              <div className="absolute left-1/2 top-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-champagne-300 bg-obsidian-950/95 text-champagne-300 shadow-goldGlow">
                <MoveHorizontal className="h-4 w-4" />
              </div>
            </div>
          </>
        )}

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setIsFullscreen(true);
          }}
          aria-label="Fullscreen preview"
          className="absolute bottom-3 end-3 z-20 flex h-9 w-9 items-center justify-center rounded-xl border border-ivory-100/20 bg-obsidian-950/80 text-ivory-100 backdrop-blur-md transition hover:border-champagne-400 hover:text-champagne-300"
        >
          <Maximize2 className="h-4 w-4" />
        </button>
      </div>

      <p className="text-center text-[11px] text-ivory-400">{hintText}</p>

      {isFullscreen && (
        <div
          onClick={() => setIsFullscreen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 p-4 backdrop-blur-md"
        >
          <button
            type="button"
            onClick={() => setIsFullscreen(false)}
            aria-label="Close fullscreen"
            className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full border border-ivory-100/20 bg-obsidian-900 text-ivory-100"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={viewMode === 'before' ? beforeSrc : afterSrc}
            alt={afterLabel}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90dvh] max-w-full rounded-2xl object-contain shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}
