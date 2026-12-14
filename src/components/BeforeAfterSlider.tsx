'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Eye, MoveHorizontal, Sparkles } from 'lucide-react';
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

type ViewMode = 'compare' | 'after' | 'before';

export default function BeforeAfterSlider({
  beforeSrc,
  afterSrc,
  aspectRatio,
  beforeLabel,
  afterLabel,
  hintText,
}: BeforeAfterSliderProps) {
  const [position, setPosition] = useState<number>(35);
  const [viewMode, setViewMode] = useState<ViewMode>('compare');
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setViewMode('compare');
    setPosition(35);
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
  const effectiveAfterClip =
    viewMode === 'after' ? 0 : viewMode === 'before' ? 100 : position;

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-1.5 rounded-2xl border border-ivory-100/10 bg-obsidian-950/90 p-1">
        <button
          type="button"
          onClick={() => {
            setViewMode('after');
            setPosition(0);
          }}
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
            setPosition(35);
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
          onClick={() => {
            setViewMode('before');
            setPosition(100);
          }}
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
        className={`relative mx-auto max-h-[460px] w-full select-none overflow-hidden rounded-2xl border border-champagne-500/35 bg-obsidian-950 shadow-studio ${
          viewMode === 'compare' ? 'touch-none cursor-ew-resize' : ''
        }`}
      >
        <img
          src={beforeSrc}
          alt={beforeLabel}
          draggable={false}
          className="h-full w-full object-cover"
        />

        <div
          style={{
            clipPath: `inset(0 0 0 ${effectiveAfterClip}%)`,
          }}
          className="absolute inset-0 h-full w-full"
        >
          <img
            src={afterSrc}
            alt={afterLabel}
            draggable={false}
            className="h-full w-full object-cover"
          />
        </div>

        <span className="pointer-events-none absolute start-3 top-3 rounded-full border border-ivory-100/15 bg-obsidian-950/80 px-2.5 py-1 text-[11px] font-semibold text-ivory-200 backdrop-blur-sm">
          {beforeLabel}
        </span>
        <span className="pointer-events-none absolute end-3 top-3 rounded-full border border-champagne-400/40 bg-obsidian-950/80 px-2.5 py-1 text-[11px] font-bold text-champagne-300 backdrop-blur-sm">
          {afterLabel}
        </span>

        {viewMode === 'compare' && (
          <div
            style={{ left: `${position}%` }}
            className="pointer-events-none absolute inset-y-0 z-10 -translate-x-1/2"
          >
            <div className="h-full w-0.5 bg-gradient-to-b from-champagne-300 via-champagne-400 to-champagne-300 shadow-[0_0_12px_rgba(212,175,55,0.85)]" />
            <div className="absolute left-1/2 top-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-champagne-300 bg-obsidian-950/95 text-champagne-300 shadow-goldGlow">
              <MoveHorizontal className="h-4 w-4" />
            </div>
          </div>
        )}
      </div>

      <p className="text-center text-[11px] text-ivory-400">{hintText}</p>
    </div>
  );
}
