import React, { useEffect, useRef } from 'react';

export interface SegmentOption<T extends string | number> {
  value: T;
  label: React.ReactNode;
  ariaLabel?: string;
}

interface SlidingSegmentProps<T extends string | number> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  variant?: 'glass' | 'cyan';
  size?: 'xs' | 'sm' | 'md' | 'lg';
  fullWidth?: boolean;
  className?: string;
  ariaLabel?: string;
}

/**
 * Pure GPU-composited liquid stretch animation for sliding pill indicators.
 * Expands smoothly toward the target slot, squishes slightly on arrival, and settles cleanly.
 */
export function runLiquidStretchAnimation(
  el: HTMLElement | null,
  prevIndex: number,
  nextIndex: number,
  verticalStretch = true
) {
  if (!el || prevIndex === nextIndex) return;

  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  if (prefersReduced || typeof el.animate !== 'function') {
    el.style.transform = `translate3d(${nextIndex * 100}%, 0, 0) scaleX(1) scaleY(1)`;
    return;
  }

  // Cancel any in-flight glide so rapid tapping stays ultra-responsive
  el.getAnimations().forEach((a) => a.cancel());

  const span = Math.abs(nextIndex - prevIndex);
  const goingRight = nextIndex > prevIndex;
  const peakScaleX = Math.min(1 + span * 0.52, 2.25);
  const peakScaleY = verticalStretch ? Math.max(0.86, 1 - Math.min(span, 3) * 0.04) : 1;
  const settleScaleX = 0.94;
  const settleScaleY = verticalStretch ? 1.05 : 1;

  const startX = prevIndex * 100;
  const endX = nextIndex * 100;
  const midX = goingRight ? (nextIndex + 1 - peakScaleX) * 100 : endX;
  const overX = endX + (goingRight ? 4.5 : -4.5);

  const duration = Math.min(340 + span * 38, 460);

  // Set final resting state immediately so post-animation position never snaps back
  el.style.transform = `translate3d(${endX}%, 0, 0) scaleX(1) scaleY(1)`;

  el.animate(
    [
      {
        offset: 0,
        transform: `translate3d(${startX}%, 0, 0) scaleX(1) scaleY(1)`,
      },
      {
        offset: 0.36,
        transform: `translate3d(${midX}%, 0, 0) scaleX(${peakScaleX}) scaleY(${peakScaleY})`,
      },
      {
        offset: 0.78,
        transform: `translate3d(${overX}%, 0, 0) scaleX(${settleScaleX}) scaleY(${settleScaleY})`,
      },
      {
        offset: 1,
        transform: `translate3d(${endX}%, 0, 0) scaleX(1) scaleY(1)`,
      },
    ],
    {
      duration,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
    }
  );
}

const SIZE_STYLES: Record<
  NonNullable<SlidingSegmentProps<string>['size']>,
  { track: string; inset: string; btn: string; radius: string; pillRadius: string }
> = {
  xs: {
    track: 'p-0.5',
    inset: 'inset-0.5',
    btn: 'min-h-[30px] px-2.5 text-xs font-medium font-mono',
    radius: 'rounded-lg',
    pillRadius: 'rounded-[6px]',
  },
  sm: {
    track: 'p-1',
    inset: 'inset-1',
    btn: 'min-h-[34px] px-3 text-xs font-semibold',
    radius: 'rounded-xl',
    pillRadius: 'rounded-lg',
  },
  md: {
    track: 'p-1',
    inset: 'inset-1',
    btn: 'min-h-[38px] px-3 text-xs font-semibold',
    radius: 'rounded-xl',
    pillRadius: 'rounded-lg',
  },
  lg: {
    track: 'p-1',
    inset: 'inset-1',
    btn: 'min-h-[46px] px-4 text-sm font-semibold',
    radius: 'rounded-2xl',
    pillRadius: 'rounded-xl',
  },
};

export function SlidingSegment<T extends string | number>({
  options,
  value,
  onChange,
  variant = 'glass',
  size = 'sm',
  fullWidth = true,
  className = '',
  ariaLabel,
}: SlidingSegmentProps<T>) {
  const activeIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value)
  );
  const pillRef = useRef<HTMLDivElement | null>(null);
  const prevIndexRef = useRef<number>(activeIndex);
  const prevCountRef = useRef<number>(options.length);

  useEffect(() => {
    const countChanged = prevCountRef.current !== options.length;
    if (countChanged) {
      prevCountRef.current = options.length;
      prevIndexRef.current = activeIndex;
      if (pillRef.current) {
        pillRef.current.getAnimations().forEach((a) => a.cancel());
        pillRef.current.style.transform = `translate3d(${activeIndex * 100}%, 0, 0) scaleX(1) scaleY(1)`;
      }
      return;
    }

    if (prevIndexRef.current !== activeIndex) {
      runLiquidStretchAnimation(pillRef.current, prevIndexRef.current, activeIndex, true);
      prevIndexRef.current = activeIndex;
    }
  }, [activeIndex, options.length]);

  const s = SIZE_STYLES[size];
  const count = Math.max(1, options.length);
  const pillClass = variant === 'cyan' ? 'glass-cyan-pill' : 'glass-active-segment';

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
      className={`glass-subtle relative grid ${fullWidth ? 'w-full' : 'inline-grid'} ${s.track} ${s.radius} select-none ${className}`}
    >
      {/* Stretching liquid glass capsule */}
      <div className={`pointer-events-none absolute ${s.inset}`} aria-hidden="true">
        <div
          ref={pillRef}
          style={{
            width: `${100 / count}%`,
            transform: `translate3d(${activeIndex * 100}%, 0, 0) scaleX(1) scaleY(1)`,
            transformOrigin: 'left center',
            willChange: 'transform',
          }}
          className={`h-full ${s.pillRadius} ${pillClass}`}
        />
      </div>

      {options.map((opt) => {
        const active = opt.value === value;
        const textColor =
          variant === 'cyan'
            ? active
              ? 'text-white'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            : active
            ? 'text-[#0891B2] dark:text-[#67E8F9]'
            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]';

        return (
          <button
            key={String(opt.value)}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={opt.ariaLabel}
            onClick={() => onChange(opt.value)}
            className={`relative z-10 flex items-center justify-center whitespace-nowrap ${s.btn} ${s.pillRadius} transition-colors duration-200 active:scale-[0.97] cursor-pointer ${textColor}`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
