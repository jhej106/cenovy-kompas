import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { BaseUnit } from '../types';
import { formatUnitCzk, type FormatLang } from '../utils/formatters';
import { prefersReducedMotion, triggerHaptic } from '../utils/tactile';

export interface ToastItem {
  id: number;
  message: string;
  exiting?: boolean;
}

interface SquishToggleProps {
  id?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  ariaLabel: string;
  size?: 'sm' | 'md';
}

/**
 * #1 Toggle Squish – viditelné roztažení (scaleX 1.36 / scaleY 0.76) a pružný doskok (320 ms).
 */
export function SquishToggle({
  id,
  checked,
  onChange,
  disabled = false,
  ariaLabel,
  size = 'md',
}: SquishToggleProps) {
  const trackCls = size === 'sm' ? 'h-5 w-9' : 'h-6 w-11';
  const thumbCls = size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4';
  const distPx = size === 'sm' ? 16 : 20;
  const shiftPx = checked ? distPx : 0;

  const mountedRef = useRef(false);
  const [animClass, setAnimClass] = useState('');

  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      return;
    }
    if (prefersReducedMotion()) return;
    setAnimClass(checked ? 'v2-squish-anim-on' : 'v2-squish-anim-off');
    const timer = window.setTimeout(() => setAnimClass(''), 340);
    return () => window.clearTimeout(timer);
  }, [checked]);

  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        if (disabled) return;
        triggerHaptic(8);
        onChange(!checked);
      }}
      className="tactile-press relative inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-end rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 disabled:cursor-not-allowed disabled:opacity-50"
      style={
        {
          '--squish-x': `${shiftPx}px`,
          '--squish-dist': `${distPx}px`,
        } as CSSProperties
      }
    >
      <span
        className={`relative inline-flex shrink-0 items-center rounded-full border p-0.5 transition-colors duration-200 ${trackCls} ${
          checked
            ? 'border-emerald-600 bg-emerald-600 dark:border-emerald-500 dark:bg-emerald-500'
            : 'border-neutral-300 bg-neutral-200/90 dark:border-neutral-700 dark:bg-neutral-800'
        }`}
      >
        <span
          className={`v2-squish-thumb pointer-events-none block rounded-full bg-white shadow-sm ${thumbCls} ${animClass}`}
          style={{ transform: `translateX(${shiftPx}px)` }}
        />
      </span>
    </button>
  );
}

export interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
  ariaLabel?: string;
  id?: string;
}

interface SlidingSegmentedControlProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  className?: string;
  size?: 'xs' | 'sm';
  tone?: 'surface' | 'contrast';
  wallImpact?: boolean;
}

export function SlidingSegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className = '',
  size = 'xs',
  tone = 'surface',
  wallImpact = false,
}: SlidingSegmentedControlProps<T>) {
  const activeIndex = Math.max(
    0,
    options.findIndex((opt) => opt.value === value)
  );
  const count = Math.max(1, options.length);
  const prevIndexRef = useRef(activeIndex);
  const [impactState, setImpactState] = useState<{
    kind: 'none' | 'left' | 'right' | 'center';
    seq: number;
  }>({ kind: 'none', seq: 0 });

  useEffect(() => {
    if (!wallImpact) {
      prevIndexRef.current = activeIndex;
      return;
    }
    if (prevIndexRef.current === activeIndex) return;
    prevIndexRef.current = activeIndex;

    if (prefersReducedMotion()) {
      setImpactState({ kind: 'none', seq: 0 });
      return;
    }
    const kind: 'left' | 'right' | 'center' =
      activeIndex === 0 ? 'left' : activeIndex === count - 1 ? 'right' : 'center';
    setImpactState((prev) => ({ kind, seq: prev.seq + 1 }));
  }, [activeIndex, count, wallImpact]);

  const pillColor =
    tone === 'contrast'
      ? 'bg-emerald-600 shadow-sm dark:bg-emerald-500'
      : 'bg-white shadow-sm ring-1 ring-black/5 dark:bg-neutral-700 dark:ring-1 dark:ring-white/15';

  const padCls =
    size === 'sm' ? 'min-h-[40px] px-2.5 py-1.5 text-xs' : 'min-h-[36px] px-2 py-1 text-xs';

  const isOuterWall = activeIndex === 0 || activeIndex === count - 1;
  const wallJellyAnimCls =
    impactState.kind === 'left' || impactState.kind === 'right'
      ? impactState.seq % 2 === 1
        ? 'v2-pill-wall-a'
        : 'v2-pill-wall-b'
      : impactState.kind === 'center'
        ? impactState.seq % 2 === 1
          ? 'v2-pill-center-a'
          : 'v2-pill-center-b'
        : '';

  const wallTransformOrigin =
    impactState.kind === 'left'
      ? 'left center'
      : impactState.kind === 'right'
        ? 'right center'
        : 'center center';

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={`relative inline-grid max-w-full shrink-0 overflow-hidden rounded-lg border border-neutral-200 bg-neutral-100/85 dark:border-neutral-800 dark:bg-[#0E0E0E] ${
        wallImpact ? 'p-1' : 'p-0.5'
      } ${className}`}
      style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
    >
      {wallImpact ? (
        <span
          data-pill-track="true"
          aria-hidden="true"
          className="pointer-events-none absolute bottom-1 left-1 top-1"
          style={{
            width: `calc((100% - 8px) / ${count})`,
            transform: `translateX(${activeIndex * 100}%)`,
            transition: isOuterWall
              ? 'transform 155ms cubic-bezier(0.22, 0.92, 0.36, 1)'
              : 'transform 340ms cubic-bezier(0.34, 1.28, 0.64, 1)',
            willChange: 'transform',
          }}
        >
          <span
            data-pill-jelly="true"
            data-wall-impact={impactState.kind}
            className={`block h-full w-full rounded-md ${pillColor} ${wallJellyAnimCls}`}
            style={{
              transformOrigin: wallTransformOrigin,
              willChange: 'transform',
            }}
          />
        </span>
      ) : (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute bottom-0.5 left-0.5 top-0.5 rounded-md ${pillColor}`}
          style={{
            width: `calc((100% - 4px) / ${count})`,
            transform: `translateX(${activeIndex * 100}%)`,
            transition: 'transform 320ms cubic-bezier(0.34, 1.56, 0.64, 1)',
          }}
        />
      )}
      {options.map((opt) => {
        const active = opt.value === value;
        const activeText =
          tone === 'contrast'
            ? 'text-white dark:text-neutral-950'
            : 'text-neutral-950 dark:text-white';
        const inactiveText =
          tone === 'contrast'
            ? 'text-neutral-600 hover:text-neutral-950 dark:text-neutral-300 dark:hover:text-white'
            : 'text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-neutral-100';

        return (
          <button
            key={opt.value}
            id={opt.id}
            type="button"
            aria-pressed={active}
            aria-label={opt.ariaLabel}
            onClick={() => {
              if (opt.value !== value) {
                triggerHaptic(6);
              }
              onChange(opt.value);
            }}
            className={`relative z-10 inline-flex min-w-0 items-center justify-center gap-1 overflow-hidden whitespace-nowrap rounded-md font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 ${padCls} ${
              active ? activeText : inactiveText
            }`}
          >
            <span className="inline-flex min-w-0 max-w-full items-center justify-center gap-1 truncate">
              {opt.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

interface SlingshotSliderProps {
  id?: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  onChange: (value: number) => void;
  label: string;
  valueDisplay: string;
  minLabel?: string;
  maxLabel?: string;
  disabled?: boolean;
}

/**
 * #5 Elastic Slider – výrazné pružinové propružení (±14 px), deformace palce a plovoucí bubble tooltip.
 */
export function SlingshotSlider({
  id,
  min,
  max,
  step = 1,
  value,
  onChange,
  label,
  valueDisplay,
  minLabel,
  maxLabel,
  disabled = false,
}: SlingshotSliderProps) {
  const [overshootPx, setOvershootPx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [focused, setFocused] = useState(false);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const lastValueRef = useRef<number>(value);

  useEffect(() => {
    lastValueRef.current = value;
  }, [value]);

  const safeMax = max > min ? max : min + 1;
  const clampedValue = Math.min(safeMax, Math.max(min, value));
  const pct = ((clampedValue - min) / (safeMax - min)) * 100;

  const updateOvershoot = (clientX: number) => {
    const track = trackRef.current;
    if (!track || prefersReducedMotion()) return;
    const rect = track.getBoundingClientRect();
    if (clientX < rect.left) {
      const over = rect.left - clientX;
      setOvershootPx(-Math.tanh(over / 28) * 14);
    } else if (clientX > rect.right) {
      const over = clientX - rect.right;
      setOvershootPx(Math.tanh(over / 28) * 14);
    } else {
      setOvershootPx(0);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLInputElement>) => {
    if (disabled) return;
    setDragging(true);
    updateOvershoot(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLInputElement>) => {
    if (!dragging || disabled) return;
    updateOvershoot(e.clientX);
  };

  const handlePointerRelease = () => {
    setDragging(false);
    setOvershootPx(0);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = Number(e.target.value);
    if (!Number.isFinite(next)) return;
    if (next !== lastValueRef.current) {
      triggerHaptic(4);
      lastValueRef.current = next;
    }
    onChange(next);
  };

  const showBubble = dragging || focused;
  const springStyle: CSSProperties = {
    transform: `translateX(${overshootPx.toFixed(1)}px) scale(${
      dragging ? '1.26, 1.14' : '1, 1'
    })`,
    transition: dragging
      ? 'transform 70ms ease-out'
      : 'transform 360ms cubic-bezier(0.34, 1.56, 0.64, 1)',
  };

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2 text-xs">
        <label
          htmlFor={id}
          className="font-medium text-neutral-700 dark:text-neutral-300"
        >
          {label}
        </label>
        <span className="font-mono text-[11px] font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
          {valueDisplay}
        </span>
      </div>

      {/* Vnitřní padding px-3.5 chrání proti dočasnému přetečení při ±14px elastic overshootu */}
      <div className="overflow-hidden px-3.5 pt-6">
        <div
          ref={trackRef}
          className="relative flex h-11 select-none items-center"
          style={{ touchAction: 'pan-y' }}
        >
          {/* Plovoucí bubble tooltip s pružinovým vyskočením */}
          <span
            aria-hidden="true"
            style={{
              left: `clamp(26px, ${pct}%, calc(100% - 26px))`,
              transform: `translate(-50%, ${showBubble ? '-30px' : '-18px'}) scale(${
                showBubble ? 1 : 0.72
              })`,
              opacity: showBubble ? 1 : 0,
              transition:
                'transform 260ms cubic-bezier(0.34, 1.56, 0.64, 1), opacity 160ms ease',
            }}
            className="pointer-events-none absolute top-1 z-20 whitespace-nowrap rounded-md bg-emerald-600 px-2 py-0.5 font-mono text-[10px] font-bold text-white shadow-md dark:bg-emerald-500 dark:text-neutral-950"
          >
            {valueDisplay}
          </span>

          <div className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-200/90 dark:bg-neutral-800">
            <div
              className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500"
              style={{ width: `${pct}%` }}
            />
          </div>

          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 -ml-2.5 -mt-2.5 h-5 w-5 rounded-full border-2 border-emerald-600 bg-white shadow-md dark:border-emerald-400 dark:bg-[#141414]"
            style={{ left: `${pct}%`, ...springStyle }}
          />

          <input
            id={id}
            type="range"
            min={min}
            max={safeMax}
            step={step}
            value={clampedValue}
            disabled={disabled}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onChange={handleInputChange}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerRelease}
            onPointerCancel={handlePointerRelease}
            onPointerLeave={handlePointerRelease}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
          />
        </div>
      </div>

      {(minLabel || maxLabel) && (
        <div className="flex items-center justify-between font-mono text-[10px] tabular-nums text-neutral-600 dark:text-neutral-400">
          <span>{minLabel ?? ''}</span>
          <span>{maxLabel ?? ''}</span>
        </div>
      )}
    </div>
  );
}

interface PriceRangeBarProps {
  currentUnitPrice: number;
  minUnitPrice: number | null | undefined;
  maxUnitPrice: number | null | undefined;
  medianUnitPrice: number | null | undefined;
  baseUnit: BaseUnit;
  isYearlyLow?: boolean;
  lang: FormatLang;
  compact?: boolean;
  tooltipTemplate?: string;
}

export function PriceRangeBar({
  currentUnitPrice,
  minUnitPrice,
  maxUnitPrice,
  medianUnitPrice,
  baseUnit,
  isYearlyLow = false,
  lang,
  compact = false,
  tooltipTemplate,
}: PriceRangeBarProps) {
  if (
    !Number.isFinite(currentUnitPrice) ||
    minUnitPrice === null ||
    minUnitPrice === undefined ||
    !Number.isFinite(minUnitPrice) ||
    maxUnitPrice === null ||
    maxUnitPrice === undefined ||
    !Number.isFinite(maxUnitPrice) ||
    maxUnitPrice <= minUnitPrice * 1.02
  ) {
    return null;
  }

  const span = maxUnitPrice - minUnitPrice;
  const clampPct = (val: number) =>
    Math.max(0, Math.min(100, ((val - minUnitPrice) / span) * 100));

  const currentPct = clampPct(currentUnitPrice);
  const medianPct =
    medianUnitPrice && Number.isFinite(medianUnitPrice) && medianUnitPrice > 0
      ? clampPct(medianUnitPrice)
      : null;
  const isFavorable =
    isYearlyLow ||
    (medianUnitPrice !== null &&
      medianUnitPrice !== undefined &&
      currentUnitPrice <= medianUnitPrice);

  const minTxt = formatUnitCzk(minUnitPrice, baseUnit, lang);
  const maxTxt = formatUnitCzk(maxUnitPrice, baseUnit, lang);
  const medTxt =
    medianUnitPrice && Number.isFinite(medianUnitPrice) && medianUnitPrice > 0
      ? formatUnitCzk(medianUnitPrice, baseUnit, lang)
      : '—';
  const titleText = tooltipTemplate
    ? tooltipTemplate
        .replace('{min}', minTxt)
        .replace('{median}', medTxt)
        .replace('{max}', maxTxt)
    : `6M: ${minTxt} · ${medTxt} · ${maxTxt}`;

  return (
    <div className={compact ? 'space-y-1' : 'space-y-1.5'} title={titleText}>
      <div className="relative h-1.5 w-full rounded-full bg-neutral-100 dark:bg-neutral-800">
        <div
          className={`h-full rounded-full ${
            isFavorable
              ? 'bg-emerald-500/40 dark:bg-emerald-400/35'
              : 'bg-neutral-300/80 dark:bg-neutral-600/60'
          }`}
          style={{ width: `${currentPct}%` }}
        />

        {medianPct !== null && (
          <span
            aria-hidden="true"
            className="absolute top-[-2px] h-2.5 w-[1.5px] -translate-x-1/2 rounded-full bg-neutral-500 dark:bg-neutral-400"
            style={{ left: `clamp(2px, ${medianPct}%, calc(100% - 2px))` }}
          />
        )}

        <span
          aria-hidden="true"
          className={`absolute top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-white dark:ring-[#141414] ${
            isFavorable
              ? 'bg-emerald-600 dark:bg-emerald-400'
              : 'bg-neutral-900 dark:bg-neutral-100'
          }`}
          style={{ left: `clamp(5px, ${currentPct}%, calc(100% - 5px))` }}
        />
      </div>

      <div className="flex items-center justify-between gap-2 font-mono text-[10px] tabular-nums leading-none text-neutral-600 dark:text-neutral-400">
        <span className="truncate">{minTxt}</span>
        <span className="truncate text-right">{maxTxt}</span>
      </div>
    </div>
  );
}

interface OfferCardSkeletonProps {
  viewMode: 'cards' | 'rows';
  count?: number;
}

/**
 * #10 Skeleton Shimmer – GPU světelný odlesk odpovídající skutečné geometrii V2 karet/řádků.
 */
export function OfferCardSkeleton({ viewMode, count }: OfferCardSkeletonProps) {
  const itemCount = count ?? (viewMode === 'rows' ? 8 : 6);

  if (viewMode === 'rows') {
    return (
      <div
        aria-hidden="true"
        className="divide-y divide-neutral-200/80 overflow-hidden rounded-xl border border-neutral-200 bg-white dark:divide-neutral-800 dark:border-neutral-800 dark:bg-[#141414]"
      >
        {Array.from({ length: itemCount }).map((_, idx) => (
          <div key={idx} className="flex items-center justify-between gap-3 px-4 py-3">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <div className="skeleton-shimmer h-6 w-6 shrink-0 rounded-full bg-neutral-200 dark:bg-neutral-800" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="skeleton-shimmer h-3.5 w-3/5 rounded bg-neutral-200 dark:bg-neutral-800" />
                <div className="skeleton-shimmer h-2.5 w-2/5 rounded bg-neutral-100 dark:bg-neutral-900" />
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <div className="space-y-1 text-right">
                <div className="skeleton-shimmer ml-auto h-3.5 w-14 rounded bg-neutral-200 dark:bg-neutral-800" />
                <div className="skeleton-shimmer ml-auto h-2.5 w-12 rounded bg-neutral-100 dark:bg-neutral-900" />
              </div>
              <div className="skeleton-shimmer h-7 w-7 rounded-md bg-neutral-200 dark:bg-neutral-800" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div aria-hidden="true" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: itemCount }).map((_, idx) => (
        <div
          key={idx}
          className="flex min-h-[214px] flex-col justify-between rounded-xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#141414]"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="skeleton-shimmer h-2.5 w-20 rounded bg-neutral-100 dark:bg-neutral-900" />
              <div className="skeleton-shimmer h-2.5 w-12 rounded bg-neutral-100 dark:bg-neutral-900" />
            </div>
            <div className="space-y-1.5">
              <div className="skeleton-shimmer h-4 w-4/5 rounded bg-neutral-200 dark:bg-neutral-800" />
              <div className="skeleton-shimmer h-4 w-1/2 rounded bg-neutral-100 dark:bg-neutral-900" />
            </div>
            <div className="flex items-end justify-between pt-2">
              <div className="space-y-1.5">
                <div className="skeleton-shimmer h-6 w-24 rounded bg-neutral-200 dark:bg-neutral-800" />
                <div className="skeleton-shimmer h-3 w-16 rounded bg-neutral-100 dark:bg-neutral-900" />
              </div>
              <div className="skeleton-shimmer h-7 w-7 rounded-md bg-neutral-200 dark:bg-neutral-800" />
            </div>
          </div>
          <div className="mt-4 space-y-2 border-t border-neutral-100 pt-2.5 dark:border-neutral-800/80">
            <div className="skeleton-shimmer h-1.5 w-full rounded-full bg-neutral-100 dark:bg-neutral-900" />
            <div className="flex items-center justify-between">
              <div className="flex gap-1">
                <div className="skeleton-shimmer h-5 w-5 rounded-full bg-neutral-200 dark:bg-neutral-800" />
                <div className="skeleton-shimmer h-5 w-5 rounded-full bg-neutral-100 dark:bg-neutral-900" />
              </div>
              <div className="skeleton-shimmer h-2.5 w-16 rounded bg-neutral-100 dark:bg-neutral-900" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function ToastStack({ toasts }: { toasts: ToastItem[] }) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="pointer-events-none fixed bottom-[calc(1.25rem+env(safe-area-inset-bottom,0px))] left-1/2 z-[60] flex w-full max-w-sm -translate-x-1/2 flex-col items-center gap-2 px-4"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          className={`rounded-full border border-neutral-800 bg-neutral-950 px-4 py-2 text-xs font-medium text-white shadow-lg dark:border-neutral-200 dark:bg-neutral-100 dark:text-neutral-950 ${
            toast.exiting ? 'toast-spring-exit' : 'toast-spring'
          }`}
        >
          {toast.message}
        </div>
      ))}
    </div>
  );
}
