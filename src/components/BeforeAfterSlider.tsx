'use client';

import React, { useCallback, useRef, useState } from 'react';
import { MoveHorizontal } from 'lucide-react';
import { AspectRatioKey } from '@/types/studio';

interface BeforeAfterSliderProps {
  beforeSrc: string;
  afterSrc: string;
  aspectRatio: AspectRatioKey;
  beforeLabel: string;
  afterLabel: string;
  hintText: string;
}

export default function BeforeAfterSlider({
  beforeSrc,
  afterSrc,
  aspectRatio,
  beforeLabel,
  afterLabel,
  hintText,
}: BeforeAfterSliderProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [sliderPercent, setSliderPercent] = useState<number>(52);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const updateSliderFromClientX = useCallback((clientX: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const rawPct = ((clientX - rect.left) / rect.width) * 100;
    const clamped = Math.max(4, Math.min(96, rawPct));
    setSliderPercent(clamped);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    updateSliderFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    updateSliderFromClientX(e.clientX);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setIsDragging(false);
  };

  const aspectClass =
    aspectRatio === '9:16'
      ? 'aspect-[9/16] max-h-[540px]'
      : aspectRatio === '4:5'
      ? 'aspect-[4/5] max-h-[480px]'
      : 'aspect-square max-h-[440px]';

  return (
    <div className="flex flex-col items-center gap-2.5">
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        role="slider"
        aria-label={hintText}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(sliderPercent)}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') {
            setSliderPercent((p) => Math.max(4, p - 4));
          } else if (e.key === 'ArrowRight') {
            setSliderPercent((p) => Math.min(96, p + 4));
          }
        }}
        className={`relative w-full ${aspectClass} mx-auto cursor-ew-resize touch-none select-none overflow-hidden rounded-2xl hairline-gold bg-obsidian-900 shadow-studio`}
      >
        <img
          src={afterSrc}
          alt={afterLabel}
          draggable={false}
          className="h-full w-full object-cover"
        />

        <div
          style={{
            clipPath: `inset(0 ${100 - sliderPercent}% 0 0)`,
          }}
          className="absolute inset-0 overflow-hidden bg-obsidian-950/90"
        >
          <img
            src={beforeSrc}
            alt={beforeLabel}
            draggable={false}
            className="h-full w-full object-contain p-4"
          />
        </div>

        <span className="pointer-events-none absolute left-3 top-3 rounded-full border border-ivory-100/15 bg-obsidian-950/80 px-3 py-1 text-[11px] font-medium text-ivory-200 backdrop-blur-md">
          {beforeLabel}
        </span>
        <span className="pointer-events-none absolute right-3 top-3 rounded-full border border-champagne-500/40 bg-obsidian-950/85 px-3 py-1 text-[11px] font-semibold text-champagne-300 backdrop-blur-md">
          {afterLabel}
        </span>

        <div
          style={{ left: `${sliderPercent}%` }}
          className="pointer-events-none absolute inset-y-0 -translate-x-1/2"
        >
          <div className="h-full w-[2px] bg-gradient-to-b from-champagne-300/60 via-champagne-400 to-champagne-300/60 shadow-[0_0_12px_rgba(201,164,76,0.85)]" />
          <div
            className={`absolute left-1/2 top-1/2 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-champagne-300 bg-obsidian-950/95 text-champagne-300 shadow-goldGlow transition-transform duration-150 ${
              isDragging ? 'scale-110' : 'scale-100'
            }`}
          >
            <MoveHorizontal className="h-4 w-4" />
          </div>
        </div>
      </div>

      <p className="text-center text-xs text-ivory-400">{hintText}</p>
    </div>
  );
}
