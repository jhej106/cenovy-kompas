import { Check, Loader2, Trash2 } from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { MOTION_MS, prefersReducedMotion, triggerHaptic } from '../utils/tactile';

/**
 * #14 Accordion Smooth – plynulé rozbalení/sbalení pomocí GPU/CSS Grid bez skoků výšky.
 */
export function SmoothAccordion({
  open,
  id,
  children,
  className = '',
}: {
  open: boolean;
  id?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      id={id}
      data-open={open ? 'true' : 'false'}
      aria-hidden={!open}
      className={`v2-accordion ${className}`}
    >
      <div className="v2-accordion-inner">{children}</div>
    </div>
  );
}

/**
 * #4 Morphing Icon – plynulá prostorová výměna dvou překrytých SVG ikon.
 */
export function MorphingIcon({
  active,
  inactiveIcon,
  activeIcon,
  className = 'h-4 w-4',
}: {
  active: boolean;
  inactiveIcon: ReactNode;
  activeIcon: ReactNode;
  className?: string;
}) {
  return (
    <span className={`v2-morph-icon shrink-0 ${className}`} aria-hidden="true">
      <span
        className={`v2-morph-layer absolute inset-0 flex items-center justify-center ${
          active ? 'rotate-45 scale-50 opacity-0' : 'rotate-0 scale-100 opacity-100'
        }`}
      >
        {inactiveIcon}
      </span>
      <span
        className={`v2-morph-layer absolute inset-0 flex items-center justify-center ${
          active ? 'rotate-0 scale-100 opacity-100' : '-rotate-45 scale-50 opacity-0'
        }`}
      >
        {activeIcon}
      </span>
    </span>
  );
}

/**
 * #13 Pop-in Badge – jemné vyskočení odznaku při prvním zobrazení nebo změně hodnoty.
 */
export function PopBadge({
  triggerKey,
  className = '',
  children,
  role,
  ariaLabel,
  title,
}: {
  triggerKey: string | number;
  className?: string;
  children: ReactNode;
  role?: string;
  ariaLabel?: string;
  title?: string;
}) {
  return (
    <span
      key={String(triggerKey)}
      role={role}
      aria-label={ariaLabel}
      title={title}
      className={`v2-badge-pop inline-flex ${className}`}
    >
      {children}
    </span>
  );
}

interface RippleEntry {
  id: number;
  x: number;
  y: number;
}

/**
 * #7 Ripple Effect – lehká dotyková vlna uvnitř řádku bez zvětšování obsahu.
 */
export function RippleSurface({
  onClick,
  className = '',
  role,
  children,
}: {
  onClick?: () => void;
  className?: string;
  role?: string;
  children: ReactNode;
}) {
  const [ripples, setRipples] = useState<RippleEntry[]>([]);
  const nextIdRef = useRef(1);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (prefersReducedMotion()) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const id = nextIdRef.current++;
    setRipples((prev) => [...prev.slice(-2), { id, x, y }]);
    window.setTimeout(() => {
      setRipples((prev) => prev.filter((item) => item.id !== id));
    }, 340);
  };

  return (
    <div
      role={role}
      onClick={onClick}
      onPointerDown={handlePointerDown}
      className={`relative overflow-hidden ${className}`}
    >
      {ripples.map((r) => (
        <span
          key={r.id}
          aria-hidden="true"
          className="v2-ripple-wave"
          style={{ left: `${r.x}px`, top: `${r.y}px` }}
        />
      ))}
      {children}
    </div>
  );
}

/**
 * #12 Liquid Fill – plynulé zaplnění vodorovného ukazatele přes GPU scaleX(0 -> ratio).
 */
export function LiquidProgressBar({
  ratio,
  barClassName = 'bg-neutral-900 dark:bg-neutral-200',
  trackClassName = 'bg-neutral-100 dark:bg-neutral-800',
  heightClassName = 'h-1.5',
}: {
  ratio: number;
  barClassName?: string;
  trackClassName?: string;
  heightClassName?: string;
}) {
  const clamped = Number.isFinite(ratio) ? Math.max(0, Math.min(1, ratio)) : 0;
  const [rendered, setRendered] = useState(() => (prefersReducedMotion() ? clamped : 0));

  useEffect(() => {
    if (prefersReducedMotion()) {
      setRendered(clamped);
      return;
    }
    const raf = window.requestAnimationFrame(() => {
      setRendered(clamped);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [clamped]);

  return (
    <div className={`w-full overflow-hidden rounded-full ${heightClassName} ${trackClassName}`}>
      <div
        className={`v2-liquid-bar h-full w-full rounded-full ${barClassName}`}
        style={{ transform: `scaleX(${rendered})` }}
      />
    </div>
  );
}

/**
 * #15 Floating Label + #11 Shake Error pro textová pole a cílovou cenu.
 */
export function FloatingInput({
  id,
  label,
  value,
  onChange,
  type = 'text',
  inputMode,
  placeholder,
  errorShakeKey = 0,
  hasError = false,
  leadingIcon,
  trailingSlot,
  className = '',
  inputClassName = '',
  autoComplete = 'off',
}: {
  id: string;
  label: string;
  value: string;
  onChange: (next: string) => void;
  type?: 'text' | 'search';
  inputMode?: 'text' | 'decimal' | 'numeric';
  placeholder?: string;
  errorShakeKey?: number;
  hasError?: boolean;
  leadingIcon?: ReactNode;
  trailingSlot?: ReactNode;
  className?: string;
  inputClassName?: string;
  autoComplete?: string;
}) {
  const [focused, setFocused] = useState(false);
  const [shaking, setShaking] = useState(false);

  useEffect(() => {
    if (errorShakeKey <= 0 || prefersReducedMotion()) return;
    setShaking(true);
    const t = window.setTimeout(() => setShaking(false), 300);
    return () => window.clearTimeout(t);
  }, [errorShakeKey]);

  const floated = focused || value.length > 0;
  const labelLeft = leadingIcon ? 'left-9' : 'left-3';

  return (
    <div
      className={`relative min-w-0 ${shaking ? 'v2-shake-error' : ''} ${className}`}
    >
      {leadingIcon && (
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400">
          {leadingIcon}
        </span>
      )}
      <input
        id={id}
        type={type}
        inputMode={inputMode}
        value={value}
        autoComplete={autoComplete}
        placeholder={floated ? placeholder : ' '}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(e) => onChange(e.target.value)}
        className={`peer min-h-[44px] w-full min-w-0 rounded-lg border bg-[#FAFAFA] pb-1.5 pt-4 text-sm text-neutral-950 placeholder:text-neutral-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-neutral-400/40 dark:bg-[#0A0A0A] dark:text-neutral-100 ${
          leadingIcon ? 'pl-9' : 'pl-3'
        } ${trailingSlot ? 'pr-11' : 'pr-3'} ${
          hasError
            ? 'border-rose-500 focus:border-rose-600 dark:border-rose-500'
            : 'border-neutral-200 focus:border-neutral-500 dark:border-neutral-800 dark:focus:border-neutral-500'
        } ${inputClassName}`}
      />
      <label
        htmlFor={id}
        className={`v2-floating-label pointer-events-none absolute top-1/2 max-w-[calc(100%-3rem)] truncate ${labelLeft} ${
          floated
            ? '-translate-y-[1.15rem] scale-[0.76] text-neutral-600 dark:text-neutral-400'
            : '-translate-y-1/2 scale-100 text-neutral-500 dark:text-neutral-400'
        } text-xs font-medium`}
      >
        {label}
      </label>
      {trailingSlot && (
        <div className="absolute right-0 top-1/2 flex -translate-y-1/2 items-center">
          {trailingSlot}
        </div>
      )}
    </div>
  );
}

/**
 * #22 Progress Morph – stabilní tlačítko přecházející plynule mezi idle / loading / success.
 */
export function ProgressMorphButton({
  id,
  type = 'button',
  state = 'idle',
  idleLabel,
  loadingLabel,
  successLabel,
  idleIcon,
  onClick,
  disabled = false,
  className = '',
}: {
  id?: string;
  type?: 'button' | 'submit';
  state?: 'idle' | 'loading' | 'success';
  idleLabel: string;
  loadingLabel?: string;
  successLabel?: string;
  idleIcon?: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      id={id}
      type={type}
      disabled={disabled || state === 'loading'}
      onClick={onClick}
      className={`btn-ink-fill tactile-press inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 text-xs font-semibold transition-colors disabled:opacity-60 ${className}`}
    >
      <span className="inline-flex items-center justify-center gap-1.5">
        {state === 'loading' ? (
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
        ) : state === 'success' ? (
          <Check className="v2-badge-pop h-3.5 w-3.5 shrink-0" />
        ) : (
          idleIcon
        )}
        <span>
          {state === 'loading'
            ? (loadingLabel ?? idleLabel)
            : state === 'success'
              ? (successLabel ?? idleLabel)
              : idleLabel}
        </span>
      </span>
    </button>
  );
}

/**
 * #17 Swipe-to-Action – na dotyku odhalí tlačítko Odebrat posunem řádku doleva.
 */
export function SwipeToActionRow({
  onAction,
  actionLabel,
  children,
  className = '',
}: {
  onAction: () => void;
  actionLabel: string;
  children: ReactNode;
  className?: string;
}) {
  const [offsetX, setOffsetX] = useState(0);
  const [swiping, setSwiping] = useState(false);
  const startRef = useRef<{ x: number; y: number; base: number } | null>(null);
  const lockedAxisRef = useRef<'x' | 'y' | null>(null);
  const REVEAL_PX = 80;

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const touch = e.touches[0];
    if (!touch) return;
    startRef.current = { x: touch.clientX, y: touch.clientY, base: offsetX };
    lockedAxisRef.current = null;
    setSwiping(true);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!startRef.current) return;
    const touch = e.touches[0];
    if (!touch) return;
    const dx = touch.clientX - startRef.current.x;
    const dy = touch.clientY - startRef.current.y;

    if (!lockedAxisRef.current) {
      if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        lockedAxisRef.current = 'x';
      } else if (Math.abs(dy) > 8) {
        lockedAxisRef.current = 'y';
      }
    }
    if (lockedAxisRef.current !== 'x') return;

    const raw = startRef.current.base + dx;
    // Plynulý odpor při přetažení doleva za REVEAL_PX i doprava přes 0
    const clamped =
      raw > 0
        ? Math.min(10, raw * 0.2)
        : raw < -REVEAL_PX
          ? -REVEAL_PX - Math.min(18, (-raw - REVEAL_PX) * 0.25)
          : raw;
    setOffsetX(clamped);
  };

  const handleTouchEnd = () => {
    setSwiping(false);
    startRef.current = null;
    lockedAxisRef.current = null;
    if (offsetX <= -48) {
      setOffsetX(-REVEAL_PX);
      triggerHaptic(6);
    } else {
      setOffsetX(0);
    }
  };

  return (
    <div className={`relative overflow-hidden rounded-xl ${className}`}>
      <div
        aria-hidden={offsetX === 0}
        className="absolute inset-y-0 right-0 flex w-20 items-center justify-center bg-rose-600 text-white"
      >
        <button
          type="button"
          onClick={() => {
            triggerHaptic(10);
            setOffsetX(0);
            onAction();
          }}
          aria-label={actionLabel}
          className="flex h-full min-h-[44px] w-full flex-col items-center justify-center gap-0.5 text-[10px] font-semibold"
        >
          <Trash2 className="h-4 w-4" />
          <span>{actionLabel}</span>
        </button>
      </div>
      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        style={{
          touchAction: 'pan-y',
          transform: `translateX(${offsetX.toFixed(1)}px)`,
          transition: swiping
            ? 'none'
            : `transform ${MOTION_MS.accordion}ms cubic-bezier(0.34, 1.4, 0.64, 1)`,
        }}
        className="relative z-10"
      >
        {children}
      </div>
    </div>
  );
}

/**
 * #24 Rubber Band – horizontálně posuvný pás s overscroll-x-contain,
 * maskou pravého okraje a tlumeným pružinovým odporem na koncích.
 */
export function RubberBandStrip({
  children,
  className = '',
  innerClassName = '',
  ariaLabel,
}: {
  children: ReactNode;
  className?: string;
  innerClassName?: string;
  ariaLabel?: string;
}) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [stretchX, setStretchX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const lastXRef = useRef<number | null>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const updateMask = () => {
      setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
    };
    updateMask();
    el.addEventListener('scroll', updateMask, { passive: true });
    const ro = new ResizeObserver(updateMask);
    ro.observe(el);
    return () => {
      el.removeEventListener('scroll', updateMask);
      ro.disconnect();
    };
  }, [children]);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    lastXRef.current = e.touches[0]?.clientX ?? null;
    setDragging(true);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const el = scrollRef.current;
    const x = e.touches[0]?.clientX;
    if (!el || x === undefined || lastXRef.current === null || prefersReducedMotion()) {
      return;
    }
    const dx = x - lastXRef.current;
    lastXRef.current = x;
    const atLeft = el.scrollLeft <= 1 && dx > 0;
    const atRight = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1 && dx < 0;
    if (atLeft || atRight) {
      setStretchX((prev) => Math.max(-14, Math.min(14, prev + dx * 0.22)));
    }
  };

  const handleTouchEnd = () => {
    lastXRef.current = null;
    setDragging(false);
    setStretchX(0);
  };

  const maskStyle: CSSProperties | undefined = canScrollRight
    ? {
        maskImage: 'linear-gradient(to right, black 92%, transparent 100%)',
        WebkitMaskImage: 'linear-gradient(to right, black 92%, transparent 100%)',
      }
    : undefined;

  return (
    <div className={`min-w-0 overflow-hidden ${className}`} aria-label={ariaLabel}>
      <div
        ref={scrollRef}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        style={maskStyle}
        className="no-scrollbar flex min-w-0 touch-pan-x items-center overflow-x-auto overscroll-x-contain"
      >
        <div
          className={`flex items-center ${innerClassName}`}
          style={{
            transform: stretchX !== 0 ? `translateX(${stretchX.toFixed(1)}px)` : undefined,
            transition: dragging
              ? 'none'
              : 'transform 260ms cubic-bezier(0.34, 1.56, 0.64, 1)',
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
