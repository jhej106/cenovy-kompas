import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { BaseUnit } from '../types';
import { formatUnitCzk, type FormatLang } from '../utils/formatters';
import { triggerHaptic } from '../utils/tactile';

export interface ToastItem {
  id: number;
  message: string;
}

interface SquishToggleProps {
  id?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  ariaLabel: string;
  size?: 'sm' | 'md';
}

export function SquishToggle({
  id,
  checked,
  onChange,
  disabled = false,
  ariaLabel,
  size = 'md',
}: SquishToggleProps) {
  const [hasInteracted, setHasInteracted] = useState(false);

  const trackCls = size === 'sm' ? 'h-5 w-9' : 'h-6 w-11';
  const thumbCls = size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4';
  const dist = size === 'sm' ? '16px' : '20px';

  const thumbTransformClass = hasInteracted
    ? checked
      ? 'squish-thumb-on'
      : 'squish-thumb-off'
    : checked
      ? size === 'sm'
        ? 'translate-x-4'
        : 'translate-x-5'
      : 'translate-x-0';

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
        setHasInteracted(true);
        triggerHaptic(8);
        onChange(!checked);
      }}
      className={`tactile-press relative inline-flex shrink-0 items-center rounded-full border p-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-neutral-400 disabled:cursor-not-allowed disabled:opacity-50 ${trackCls} ${
        checked
          ? 'border-neutral-950 bg-neutral-950 dark:border-neutral-100 dark:bg-neutral-100'
          : 'border-neutral-300 bg-neutral-200/80 dark:border-neutral-700 dark:bg-neutral-800'
      }`}
      style={{ '--squish-dist': dist } as CSSProperties}
    >
      <span
        className={`pointer-events-none block rounded-full shadow-sm ${thumbCls} ${
          checked ? 'bg-white dark:bg-neutral-950' : 'bg-white dark:bg-neutral-300'
        } ${thumbTransformClass}`}
      />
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
}

export function SlidingSegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className = '',
  size = 'xs',
  tone = 'surface',
}: SlidingSegmentedControlProps<T>) {
  const activeIndex = Math.max(
    0,
    options.findIndex((opt) => opt.value === value)
  );
  const count = Math.max(1, options.length);

  const pillColor =
    tone === 'contrast'
      ? 'bg-neutral-950 shadow-sm dark:bg-neutral-100'
      : 'bg-white shadow-sm dark:bg-neutral-800';

  const padCls = size === 'sm' ? 'px-2.5 py-1.5 text-xs' : 'px-2 py-1 text-xs';

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={`relative inline-grid shrink-0 rounded-lg border border-neutral-200 bg-neutral-100/85 p-0.5 dark:border-neutral-800 dark:bg-neutral-900 ${className}`}
      style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute bottom-0.5 left-0.5 top-0.5 rounded-md ${pillColor}`}
        style={{
          width: `calc((100% - 4px) / ${count})`,
          transform: `translateX(${activeIndex * 100}%)`,
          transition: 'transform 260ms cubic-bezier(0.34, 1.35, 0.64, 1)',
        }}
      />
      {options.map((opt) => {
        const active = opt.value === value;
        const activeText =
          tone === 'contrast'
            ? 'text-white dark:text-neutral-950'
            : 'text-neutral-950 dark:text-white';
        const inactiveText =
          'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100';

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
            className={`relative z-10 inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-md font-medium transition-colors duration-150 ${padCls} ${
              active ? activeText : inactiveText
            }`}
          >
            {opt.label}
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
  const lastXRef = useRef<number | null>(null);
  const lastValueRef = useRef<number>(value);

  useEffect(() => {
    lastValueRef.current = value;
  }, [value]);

  const safeMax = max > min ? max : min + 1;
  const clampedValue = Math.min(safeMax, Math.max(min, value));
  const pct = ((clampedValue - min) / (safeMax - min)) * 100;

  const handlePointerDown = (e: React.PointerEvent<HTMLInputElement>) => {
    if (disabled) return;
    setDragging(true);
    lastXRef.current = e.clientX;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLInputElement>) => {
    if (!dragging || lastXRef.current === null || disabled) return;
    const dx = e.clientX - lastXRef.current;
    lastXRef.current = e.clientX;
    // Tlumené pružinové vybočení při rychlém tahu nebo u okrajů stopy
    const isAtEdge =
      (clampedValue <= min && dx < 0) || (clampedValue >= safeMax && dx > 0);
    const factor = isAtEdge ? 0.42 : 0.2;
    setOvershootPx((prev) => Math.max(-10, Math.min(10, prev * 0.72 + dx * factor)));
  };

  const handlePointerRelease = () => {
    setDragging(false);
    lastXRef.current = null;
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

  const springStyle: CSSProperties = {
    transform: `translateX(${overshootPx.toFixed(1)}px) scale(${dragging ? 1.12 : 1})`,
    transition: dragging
      ? 'transform 90ms ease-out'
      : 'transform 340ms cubic-bezier(0.34, 1.56, 0.64, 1)',
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <label
          htmlFor={id}
          className="font-medium text-neutral-700 dark:text-neutral-300"
        >
          {label}
        </label>
        <span className="font-mono text-[11px] font-semibold tabular-nums text-neutral-950 dark:text-neutral-100">
          {valueDisplay}
        </span>
      </div>

      <div
        className="relative flex h-6 select-none items-center"
        style={{ touchAction: 'pan-y' }}
      >
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-200/90 dark:bg-neutral-800">
          <div
            className="h-full rounded-full bg-neutral-950 dark:bg-neutral-100"
            style={{ width: `${pct}%` }}
          />
        </div>

        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 -ml-2 -mt-2 h-4 w-4 rounded-full border-2 border-neutral-950 bg-white shadow-sm dark:border-neutral-100 dark:bg-neutral-950"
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
          onChange={handleInputChange}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerRelease}
          onPointerCancel={handlePointerRelease}
          onPointerLeave={handlePointerRelease}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
        />
      </div>

      {(minLabel || maxLabel) && (
        <div className="flex items-center justify-between font-mono text-[10px] tabular-nums text-neutral-400 dark:text-neutral-500">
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
    minUnitPrice === null ||
    minUnitPrice === undefined ||
    maxUnitPrice === null ||
    maxUnitPrice === undefined ||
    maxUnitPrice <= minUnitPrice * 1.02
  ) {
    return null;
  }

  const span = maxUnitPrice - minUnitPrice;
  const clampPct = (val: number) =>
    Math.max(0, Math.min(100, ((val - minUnitPrice) / span) * 100));

  const currentPct = clampPct(currentUnitPrice);
  const medianPct =
    medianUnitPrice && medianUnitPrice > 0 ? clampPct(medianUnitPrice) : null;
  const isFavorable =
    isYearlyLow ||
    (medianUnitPrice !== null &&
      medianUnitPrice !== undefined &&
      currentUnitPrice <= medianUnitPrice);

  const minTxt = formatUnitCzk(minUnitPrice, baseUnit, lang);
  const maxTxt = formatUnitCzk(maxUnitPrice, baseUnit, lang);
  const medTxt =
    medianUnitPrice && medianUnitPrice > 0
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
              ? 'bg-emerald-500/35 dark:bg-emerald-400/30'
              : 'bg-neutral-300/80 dark:bg-neutral-600/60'
          }`}
          style={{ width: `${currentPct}%` }}
        />

        {medianPct !== null && (
          <span
            aria-hidden="true"
            className="absolute top-[-2px] h-2.5 w-[1.5px] -translate-x-1/2 rounded-full bg-neutral-400 dark:bg-neutral-500"
            style={{ left: `${medianPct}%` }}
          />
        )}

        <span
          aria-hidden="true"
          className={`absolute top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-white dark:ring-[#141414] ${
            isFavorable
              ? 'bg-emerald-600 dark:bg-emerald-400'
              : 'bg-neutral-900 dark:bg-neutral-100'
          }`}
          style={{ left: `${currentPct}%` }}
        />
      </div>

      <div className="flex items-center justify-between font-mono text-[10px] tabular-nums leading-none text-neutral-400 dark:text-neutral-500">
        <span>{minTxt}</span>
        <span>{maxTxt}</span>
      </div>
    </div>
  );
}

interface OfferCardSkeletonProps {
  viewMode: 'cards' | 'rows';
  count?: number;
}

export function OfferCardSkeleton({ viewMode, count }: OfferCardSkeletonProps) {
  const itemCount = count ?? (viewMode === 'rows' ? 8 : 6);

  if (viewMode === 'rows') {
    return (
      <div
        aria-hidden="true"
        className="divide-y divide-neutral-200/80 overflow-hidden rounded-xl border border-neutral-200 bg-white dark:divide-neutral-800 dark:border-neutral-800 dark:bg-[#141414]"
      >
        {Array.from({ length: itemCount }).map((_, idx) => (
          <div key={idx} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <div className="skeleton-pulse h-6 w-6 shrink-0 rounded-full bg-neutral-200 dark:bg-neutral-800" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="skeleton-pulse h-3.5 w-3/5 rounded bg-neutral-200 dark:bg-neutral-800" />
                <div className="skeleton-pulse h-2.5 w-2/5 rounded bg-neutral-100 dark:bg-neutral-900" />
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <div className="space-y-1 text-right">
                <div className="skeleton-pulse ml-auto h-3.5 w-14 rounded bg-neutral-200 dark:bg-neutral-800" />
                <div className="skeleton-pulse ml-auto h-2.5 w-12 rounded bg-neutral-100 dark:bg-neutral-900" />
              </div>
              <div className="skeleton-pulse h-7 w-7 rounded-lg bg-neutral-200 dark:bg-neutral-800" />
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
          className="flex min-h-[196px] flex-col justify-between rounded-xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#141414]"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="skeleton-pulse h-2.5 w-20 rounded bg-neutral-100 dark:bg-neutral-900" />
              <div className="skeleton-pulse h-2.5 w-12 rounded bg-neutral-100 dark:bg-neutral-900" />
            </div>
            <div className="space-y-1.5">
              <div className="skeleton-pulse h-4 w-4/5 rounded bg-neutral-200 dark:bg-neutral-800" />
              <div className="skeleton-pulse h-4 w-1/2 rounded bg-neutral-100 dark:bg-neutral-900" />
            </div>
            <div className="flex items-end justify-between pt-2">
              <div className="space-y-1.5">
                <div className="skeleton-pulse h-6 w-24 rounded bg-neutral-200 dark:bg-neutral-800" />
                <div className="skeleton-pulse h-3 w-16 rounded bg-neutral-100 dark:bg-neutral-900" />
              </div>
              <div className="skeleton-pulse h-8 w-8 rounded-lg bg-neutral-200 dark:bg-neutral-800" />
            </div>
          </div>
          <div className="mt-4 space-y-2 border-t border-neutral-100 pt-2.5 dark:border-neutral-800/80">
            <div className="skeleton-pulse h-1.5 w-full rounded-full bg-neutral-100 dark:bg-neutral-900" />
            <div className="flex items-center justify-between">
              <div className="flex gap-1">
                <div className="skeleton-pulse h-5 w-5 rounded-full bg-neutral-200 dark:bg-neutral-800" />
                <div className="skeleton-pulse h-5 w-5 rounded-full bg-neutral-100 dark:bg-neutral-900" />
              </div>
              <div className="skeleton-pulse h-2.5 w-16 rounded bg-neutral-100 dark:bg-neutral-900" />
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
      className="pointer-events-none fixed bottom-5 left-1/2 z-[60] flex w-full max-w-sm -translate-x-1/2 flex-col items-center gap-2 px-4"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          className="toast-spring rounded-full border border-neutral-800 bg-neutral-950 px-4 py-2 text-xs font-medium text-white shadow-lg dark:border-neutral-200 dark:bg-neutral-100 dark:text-neutral-950"
        >
          {toast.message}
        </div>
      ))}
    </div>
  );
}
