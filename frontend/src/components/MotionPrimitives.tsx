import {
  ArrowUp,
  Check,
  CreditCard,
  Loader2,
  MapPin,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  forwardRef,
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type ReactNode,
} from 'react';
import {
  MOTION_MS,
  prefersReducedMotion,
  triggerHaptic,
  triggerJelly,
  usePresence,
} from '../utils/tactile';
import { LiquidFillOverlay, LiquidProgressBar, type LiquidTone } from './LiquidFill';

export { LiquidProgressBar };

/**
 * #14 Accordion Smooth – plynulé rozbalení/sbalení pomocí CSS Grid + translateY(-8px -> 0), 320 ms.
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
 * #4 Morphing Icon – zřetelná rotace ±90° a prostorové zvětšení/zmenšení SVG (320 ms spring).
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
          active ? 'rotate-90 scale-50 opacity-0' : 'rotate-0 scale-100 opacity-100'
        }`}
      >
        {inactiveIcon}
      </span>
      <span
        className={`v2-morph-layer absolute inset-0 flex items-center justify-center ${
          active ? 'rotate-0 scale-100 opacity-100' : '-rotate-90 scale-50 opacity-0'
        }`}
      >
        {activeIcon}
      </span>
    </span>
  );
}

/**
 * #13 Pop-in Badge – výrazný doskok dovnitř (scale 0.42 -> 1.22 -> 1, 340 ms).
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

/**
 * #13 Pop-in Badge s plynulým zmizením (scale 1 -> 0.35, 200 ms) místo tvrdého zmizení z DOMu.
 */
export function PopPresenceBadge({
  visible,
  triggerKey,
  className = '',
  children,
  ariaLabel,
}: {
  visible: boolean;
  triggerKey: string | number;
  className?: string;
  children: ReactNode;
  ariaLabel?: string;
}) {
  const { mounted, isExiting } = usePresence(visible, 200);
  if (!mounted) return null;
  return (
    <span
      key={String(triggerKey)}
      aria-label={ariaLabel}
      className={`inline-flex ${isExiting ? 'v2-badge-pop-exit' : 'v2-badge-pop'} ${className}`}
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
 * #7 Ripple Effect – kruhová vlna z místa dotyku / kliknutí (420 ms).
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
    }, MOTION_MS.ripple + 30);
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
 * #2 Jelly Bounce + #7 Ripple Effect – výrazné pružné tlačítko/pilulka s vlnou z místa kliku.
 */
export const RippleJellyButton = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & {
    hapticMs?: number;
    disableJelly?: boolean;
  }
>(function RippleJellyButton(
  {
    className = '',
    children,
    onClick,
    onPointerDown,
    disabled,
    hapticMs = 6,
    disableJelly = false,
    ...rest
  },
  ref
) {
  const [ripples, setRipples] = useState<RippleEntry[]>([]);
  const nextIdRef = useRef(1);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!disabled && !prefersReducedMotion()) {
      const rect = e.currentTarget.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const id = nextIdRef.current++;
      setRipples((prev) => [...prev.slice(-2), { id, x, y }]);
      window.setTimeout(() => {
        setRipples((prev) => prev.filter((item) => item.id !== id));
      }, MOTION_MS.ripple + 30);
    }
    onPointerDown?.(e);
  };

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!disabled) {
      triggerHaptic(hapticMs);
      if (!disableJelly) {
        triggerJelly(e.currentTarget);
      }
    }
    onClick?.(e);
  };

  return (
    <button
      {...rest}
      ref={ref}
      disabled={disabled}
      onPointerDown={handlePointerDown}
      onClick={handleClick}
      className={`${disableJelly ? 'transition-colors duration-200 active:scale-[0.98]' : 'tactile-press'} relative overflow-hidden ${className}`}
    >
      {ripples.map((r) => (
        <span
          key={r.id}
          aria-hidden="true"
          className="v2-ripple-wave"
          style={{ left: `${r.x}px`, top: `${r.y}px` }}
        />
      ))}
      <span className="relative z-10 inline-flex min-w-0 items-center justify-center gap-1.5">
        {children}
      </span>
    </button>
  );
});

/**
 * #3 Magnetic Pull – jemné přitahování ikonových tlačítek ke kurzoru (pouze myš na desktopu).
 */
export function MagneticButton({
  children,
  className = '',
  strength = 0.28,
}: {
  children: ReactNode;
  className?: string;
  strength?: number;
}) {
  const wrapRef = useRef<HTMLSpanElement | null>(null);

  const handleMove = (e: React.PointerEvent<HTMLSpanElement>) => {
    if (e.pointerType !== 'mouse' || prefersReducedMotion()) return;
    const el = wrapRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const dx = Math.max(-6, Math.min(6, (e.clientX - (rect.left + rect.width / 2)) * strength));
    const dy = Math.max(-6, Math.min(6, (e.clientY - (rect.top + rect.height / 2)) * strength));
    el.dataset.magnetActive = 'true';
    el.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
  };

  const handleLeave = () => {
    const el = wrapRef.current;
    if (!el) return;
    el.dataset.magnetActive = 'false';
    el.style.transform = 'translate3d(0px, 0px, 0)';
  };

  return (
    <span
      ref={wrapRef}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      className={`v2-magnetic ${className}`}
    >
      {children}
    </span>
  );
}

/**
 * #15 Floating Label + #11 Shake Error pro textová pole, vyhledávání a cílovou cenu.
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
  renderTrailing,
  className = '',
  inputClassName = '',
  autoComplete = 'off',
}: {
  id: string;
  label: ReactNode;
  value: string;
  onChange: (next: string) => void;
  type?: 'text' | 'search';
  inputMode?: 'text' | 'decimal' | 'numeric';
  placeholder?: string;
  errorShakeKey?: number;
  hasError?: boolean;
  leadingIcon?: ReactNode;
  trailingSlot?: ReactNode;
  renderTrailing?: (ctx: { focused: boolean; hasValue: boolean }) => ReactNode;
  className?: string;
  inputClassName?: string;
  autoComplete?: string;
}) {
  const [focused, setFocused] = useState(false);
  const [shaking, setShaking] = useState(false);

  useEffect(() => {
    if (errorShakeKey <= 0 || prefersReducedMotion()) return;
    setShaking(true);
    const t = window.setTimeout(() => setShaking(false), 400);
    return () => window.clearTimeout(t);
  }, [errorShakeKey]);

  const hasValue = value.length > 0;
  const floated = focused || hasValue;
  const labelLeft = leadingIcon ? 'left-9' : 'left-3';
  const renderedTrailing = renderTrailing ? renderTrailing({ focused, hasValue }) : trailingSlot;
  const hasTrailing = Boolean(renderedTrailing);

  return (
    <div
      className={`relative min-w-0 ${shaking ? 'v2-shake-error' : ''} ${className}`}
    >
      {leadingIcon && (
        <span
          className={`pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 transition-colors duration-150 ${
            focused ? 'text-emerald-600 dark:text-emerald-400' : 'text-neutral-400'
          }`}
        >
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
        className={`peer min-h-[44px] w-full min-w-0 rounded-lg border bg-[#FAFAFA] pb-1 pt-4 text-sm text-neutral-950 placeholder:text-neutral-400 focus:bg-white focus:outline-none focus:ring-2 dark:bg-[#0A0A0A] dark:text-neutral-100 dark:focus:bg-[#111111] ${
          leadingIcon ? 'pl-9' : 'pl-3'
        } ${hasTrailing ? 'pr-12' : 'pr-3'} ${
          hasError
            ? 'border-rose-500 focus:border-rose-600 focus:ring-rose-500/30 dark:border-rose-500'
            : 'border-neutral-200 focus:border-emerald-500 focus:ring-emerald-500/25 dark:border-neutral-800 dark:focus:border-emerald-500'
        } ${inputClassName}`}
      />
      <label
        htmlFor={id}
        className={`v2-floating-label pointer-events-none absolute top-1/2 truncate ${labelLeft} ${
          hasTrailing ? 'max-w-[calc(100%-5.25rem)]' : 'max-w-[calc(100%-3rem)]'
        } ${
          floated
            ? focused
              ? '-translate-y-[1.18rem] scale-[0.76] text-emerald-700 dark:text-emerald-400'
              : '-translate-y-[1.18rem] scale-[0.76] text-neutral-600 dark:text-neutral-400'
            : '-translate-y-1/2 scale-100 text-neutral-500 dark:text-neutral-400'
        } text-xs font-medium`}
      >
        {label}
      </label>
      {hasTrailing && (
        <div className="absolute right-0 top-1/2 flex -translate-y-1/2 items-center">
          {renderedTrailing}
        </div>
      )}
    </div>
  );
}

const CONFETTI_COLORS = [
  '#10b981',
  '#34d399',
  '#0ea5e9',
  '#f59e0b',
  '#f43f5e',
  '#a855f7',
];

const CONFETTI_PIECES = Array.from({ length: 18 }, (_, i) => {
  const angle = (i / 18) * Math.PI * 2 + (i % 2 === 0 ? 0.12 : -0.1);
  const dist = 36 + (i % 3) * 16;
  const tx = Math.round(Math.cos(angle) * dist);
  const ty = Math.round(Math.sin(angle) * dist - 18);
  const rot = (i % 2 === 0 ? 1 : -1) * (140 + (i % 4) * 55);
  return {
    id: i,
    tx: `${tx}px`,
    ty: `${ty}px`,
    rot: `${rot}deg`,
    color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
    size: i % 3 === 0 ? 7 : 5,
    delay: `${(i % 4) * 18}ms`,
  };
});

/**
 * #16 Confetti Burst – krátké slavnostní vystřelení barevných konfet (680 ms, GPU).
 */
export function ConfettiBurst({ burstKey }: { burstKey: number }) {
  const [activeKey, setActiveKey] = useState(0);

  useEffect(() => {
    if (burstKey <= 0 || prefersReducedMotion()) return;
    setActiveKey(burstKey);
    const t = window.setTimeout(() => setActiveKey(0), MOTION_MS.confetti + 120);
    return () => window.clearTimeout(t);
  }, [burstKey]);

  if (activeKey === 0) return null;

  return (
    <span
      key={activeKey}
      aria-hidden="true"
      className="pointer-events-none absolute left-1/2 top-1/2 z-30 h-0 w-0"
    >
      {CONFETTI_PIECES.map((p) => (
        <span
          key={p.id}
          className="v2-confetti-piece"
          style={
            {
              width: `${p.size}px`,
              height: `${p.size}px`,
              backgroundColor: p.color,
              animationDelay: p.delay,
              '--tx': p.tx,
              '--ty': p.ty,
              '--rot': p.rot,
            } as CSSProperties
          }
        />
      ))}
    </span>
  );
}

/**
 * #22 Progress Morph + #12 Liquid Fill – tlačítko s fázemi idle -> loading -> success,
 * reálnou dvouvrstvou SVG vlnou a volitelným #16 Confetti Burst.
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
  confettiKey = 0,
  liquidTone = 'emerald',
  invertTextOnFill = true,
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
  confettiKey?: number;
  liquidTone?: LiquidTone;
  invertTextOnFill?: boolean;
  className?: string;
}) {
  const [tapActive, setTapActive] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const isLiquidActive = state !== 'idle' || tapActive;

  return (
    <span className="relative inline-flex shrink-0">
      <button
        id={id}
        type={type}
        disabled={disabled || state === 'loading'}
        data-liquid-active={isLiquidActive ? 'true' : 'false'}
        data-liquid-invert={invertTextOnFill ? 'white' : undefined}
        onClick={(e) => {
          triggerJelly(e.currentTarget);
          if (!prefersReducedMotion()) {
            setTapActive(true);
            if (timerRef.current !== null) window.clearTimeout(timerRef.current);
            timerRef.current = window.setTimeout(() => setTapActive(false), 720);
          }
          onClick?.();
        }}
        className={`v2-liquid-btn tactile-press inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 text-xs font-semibold transition-colors duration-300 disabled:opacity-60 ${className}`}
      >
        <LiquidFillOverlay tone={liquidTone} />
        <span className="relative z-10 inline-flex items-center justify-center gap-1.5">
          {state === 'loading' ? (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
          ) : state === 'success' ? (
            <Check className="v2-badge-pop h-4 w-4 shrink-0" />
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
      <ConfettiBurst burstKey={confettiKey} />
    </span>
  );
}

/**
 * #20 Text Scramble – svižné protočení číslic při změně počtu výsledků nebo cenovky (260–320 ms).
 */
export function ScrambleText({
  text,
  scrambleOnMount = false,
  durationMs = MOTION_MS.scramble,
  className = '',
}: {
  text: string;
  scrambleOnMount?: boolean;
  durationMs?: number;
  className?: string;
}) {
  const [display, setDisplay] = useState(text);
  const prevTextRef = useRef<string | null>(scrambleOnMount ? null : text);

  useEffect(() => {
    if (prevTextRef.current === text) {
      setDisplay(text);
      return;
    }
    prevTextRef.current = text;
    if (prefersReducedMotion()) {
      setDisplay(text);
      return;
    }

    const start = performance.now();
    const chars = text.split('');
    const digitIndices = chars
      .map((ch, idx) => (/[0-9]/.test(ch) ? idx : -1))
      .filter((idx) => idx >= 0);

    if (digitIndices.length === 0) {
      setDisplay(text);
      return;
    }

    const timer = window.setInterval(() => {
      const progress = Math.min(1, (performance.now() - start) / durationMs);
      if (progress >= 1) {
        setDisplay(text);
        window.clearInterval(timer);
        return;
      }
      const resolvedCount = Math.floor(progress * digitIndices.length);
      const next = [...chars];
      for (let i = resolvedCount; i < digitIndices.length; i++) {
        next[digitIndices[i]] = String(Math.floor(Math.random() * 10));
      }
      setDisplay(next.join(''));
    }, 32);

    return () => window.clearInterval(timer);
  }, [durationMs, text]);

  return <span className={className}>{display}</span>;
}

/**
 * #17 Swipe-to-Action – na dotyku odhalí tlačítko Odebrat posunem řádku doleva beze švu a mezery.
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
  const [closing, setClosing] = useState(false);
  const startRef = useRef<{ x: number; y: number; base: number } | null>(null);
  const lockedAxisRef = useRef<'x' | 'y' | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const REVEAL_PX = 90;
  const UNDERLAP_PX = 48;

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  const isNonTouchDesktop = () =>
    typeof window !== 'undefined' &&
    window.matchMedia('(hover: hover) and (pointer: fine)').matches &&
    navigator.maxTouchPoints === 0;

  const exposedPx = Math.max(0, Math.round(-offsetX));
  const isRevealed = offsetX < -8;
  const isBackdropActive = offsetX < -1 || closing;
  const backdropWidthCss =
    exposedPx > 0
      ? `min(100%, ${exposedPx + UNDERLAP_PX}px)`
      : `${REVEAL_PX + UNDERLAP_PX}px`;

  const clearCloseTimer = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const closeRow = () => {
    clearCloseTimer();
    if (offsetX < -1) {
      setClosing(true);
      closeTimerRef.current = window.setTimeout(() => {
        closeTimerRef.current = null;
        setClosing(false);
      }, 260);
    } else {
      setClosing(false);
    }
    setOffsetX(0);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (isNonTouchDesktop()) return;
    const touch = e.touches[0];
    if (!touch) return;
    clearCloseTimer();
    setClosing(false);
    startRef.current = { x: touch.clientX, y: touch.clientY, base: offsetX };
    lockedAxisRef.current = null;
    setSwiping(true);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!startRef.current || isNonTouchDesktop()) return;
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
    const clamped =
      raw > 0
        ? Math.min(14, raw * 0.25)
        : raw < -REVEAL_PX
          ? -REVEAL_PX - Math.min(24, (-raw - REVEAL_PX) * 0.3)
          : raw;
    setOffsetX(clamped);
  };

  const handleTouchEnd = () => {
    if (!startRef.current && offsetX === 0) return;
    setSwiping(false);
    startRef.current = null;
    lockedAxisRef.current = null;
    if (offsetX <= -46 && !isNonTouchDesktop()) {
      clearCloseTimer();
      setClosing(false);
      setOffsetX(-REVEAL_PX);
      triggerHaptic(6);
    } else {
      closeRow();
    }
  };

  return (
    <div className={`relative overflow-hidden rounded-xl ${className}`}>
      {/* Červené pozadí souvisle pokračuje 48px pod zakulacenou přední kartu – nulová mezera i rohy */}
      <div
        data-swipe-action="true"
        aria-hidden={!isRevealed}
        style={{
          width: isBackdropActive ? backdropWidthCss : '0px',
          opacity: isBackdropActive ? 1 : 0,
          visibility: isBackdropActive ? 'visible' : 'hidden',
          pointerEvents: isRevealed ? 'auto' : 'none',
        }}
        className="absolute inset-y-0 right-0 flex items-stretch justify-end overflow-hidden bg-rose-600 text-white"
      >
        <button
          type="button"
          tabIndex={isRevealed ? 0 : -1}
          style={{ width: `${Math.max(REVEAL_PX, exposedPx)}px` }}
          onClick={() => {
            triggerHaptic(10);
            closeRow();
            onAction();
          }}
          aria-label={actionLabel}
          className="flex h-full min-h-[44px] shrink-0 flex-col items-center justify-center gap-0.5 text-[10px] font-semibold"
        >
          <Trash2 className="h-4 w-4 shrink-0" />
          <span className="whitespace-nowrap">{actionLabel}</span>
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
          transition: swiping ? 'none' : 'transform 240ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        className="relative z-10"
      >
        {children}
      </div>
    </div>
  );
}

/**
 * #24 Rubber Band – horizontálně posuvný pás s overscroll-x-contain a výrazným ±26px pružinovým odporem.
 */
export function RubberBandStrip({
  children,
  className = '',
  innerClassName = '',
  ariaLabel,
  dataStrip,
}: {
  children: ReactNode;
  className?: string;
  innerClassName?: string;
  ariaLabel?: string;
  dataStrip?: string;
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
      setStretchX((prev) => Math.max(-26, Math.min(26, prev + dx * 0.36)));
    }
  };

  const handleTouchEnd = () => {
    lastXRef.current = null;
    setDragging(false);
    setStretchX(0);
  };

  const maskStyle: CSSProperties | undefined = canScrollRight
    ? {
        maskImage: 'linear-gradient(to right, black 90%, transparent 100%)',
        WebkitMaskImage: 'linear-gradient(to right, black 90%, transparent 100%)',
      }
    : undefined;

  return (
    <div
      data-strip={dataStrip}
      className={`-my-2 min-w-0 overflow-x-clip overflow-y-visible ${className}`}
      aria-label={ariaLabel}
    >
      <div
        ref={scrollRef}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        style={maskStyle}
        className="no-scrollbar flex min-w-0 touch-pan-x items-center overflow-x-auto overscroll-x-contain py-2.5"
      >
        <div
          className={`flex items-center ${innerClassName}`}
          style={{
            transform: stretchX !== 0 ? `translateX(${stretchX.toFixed(1)}px)` : undefined,
            transition: dragging
              ? 'none'
              : 'transform 320ms cubic-bezier(0.34, 1.56, 0.64, 1)',
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

/**
 * #19 Gooey Menu – plovoucí rychlé menu s efektem spojujících se kapek při rozbalení (SVG goo filter).
 */
export function GooeyQuickMenu({
  visible,
  loyaltyMode,
  ariaLabel,
  topLabel,
  loyaltyLabel,
  storesLabel,
  onScrollTopAndSearch,
  onToggleLoyalty,
  onOpenStores,
}: {
  visible: boolean;
  loyaltyMode: boolean;
  ariaLabel: string;
  topLabel: string;
  loyaltyLabel: string;
  storesLabel: string;
  onScrollTopAndSearch: () => void;
  onToggleLoyalty: () => void;
  onOpenStores: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [gooActive, setGooActive] = useState(false);
  const { mounted, isExiting } = usePresence(visible, 220);

  useEffect(() => {
    if (!visible && open) setOpen(false);
  }, [open, visible]);

  const toggleMenu = () => {
    triggerHaptic(8);
    if (!prefersReducedMotion()) {
      setGooActive(true);
      window.setTimeout(() => setGooActive(false), 380);
    }
    setOpen((prev) => !prev);
  };

  if (!mounted) return null;

  const actions = [
    {
      key: 'top',
      label: topLabel,
      offsetY: -58,
      active: false,
      icon: <ArrowUp className="h-4 w-4" />,
      onClick: () => {
        setOpen(false);
        onScrollTopAndSearch();
      },
    },
    {
      key: 'loyalty',
      label: loyaltyLabel,
      offsetY: -112,
      active: loyaltyMode,
      icon: <CreditCard className="h-4 w-4" />,
      onClick: () => {
        setOpen(false);
        onToggleLoyalty();
      },
    },
    {
      key: 'stores',
      label: storesLabel,
      offsetY: -166,
      active: false,
      icon: <MapPin className="h-4 w-4" />,
      onClick: () => {
        setOpen(false);
        onOpenStores();
      },
    },
  ];

  return (
    <>
      <svg width="0" height="0" className="pointer-events-none fixed" aria-hidden="true">
        <defs>
          <filter id="v2-gooey-filter">
            <feGaussianBlur in="SourceGraphic" stdDeviation="6" result="blur" />
            <feColorMatrix
              in="blur"
              mode="matrix"
              values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 19 -8"
              result="goo"
            />
            <feComposite in="SourceGraphic" in2="goo" operator="atop" />
          </filter>
        </defs>
      </svg>

      <div
        className={`fixed bottom-4 right-4 z-40 sm:bottom-6 sm:right-6 ${
          isExiting ? 'v2-badge-pop-exit pointer-events-none' : 'v2-badge-pop'
        }`}
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        <div className="relative h-12 w-12">
          {/* Gooey vrstva pouze pro samotné kapky – textové popisky zůstávají ostré */}
          <div
            className="relative h-12 w-12"
            style={gooActive ? { filter: 'url(#v2-gooey-filter)' } : undefined}
          >
            {actions.map((action, idx) => (
              <button
                key={action.key}
                type="button"
                tabIndex={open ? 0 : -1}
                aria-hidden={!open}
                aria-label={action.label}
                onClick={(e) => {
                  triggerHaptic(6);
                  triggerJelly(e.currentTarget);
                  action.onClick();
                }}
                style={{
                  transform: open
                    ? `translate3d(0px, ${action.offsetY}px, 0) scale(1)`
                    : 'translate3d(0px, 0px, 0) scale(0.4)',
                  opacity: open ? 1 : 0,
                  transition: `transform 360ms cubic-bezier(0.34, 1.56, 0.64, 1) ${
                    open ? idx * 35 : 0
                  }ms, opacity 220ms ease`,
                }}
                className={`absolute bottom-0 right-0 flex h-11 w-11 items-center justify-center rounded-full shadow-lg ${
                  open ? 'pointer-events-auto' : 'pointer-events-none'
                } ${
                  action.active
                    ? 'bg-emerald-600 text-white'
                    : 'border border-neutral-200 bg-white text-neutral-900 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100'
                }`}
              >
                {action.icon}
              </button>
            ))}

            <button
              id="btn-gooey-quick-menu"
              type="button"
              aria-expanded={open}
              aria-label={ariaLabel}
              onClick={toggleMenu}
              className="tactile-press relative z-10 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-600 text-white shadow-xl hover:bg-emerald-500"
            >
              <MorphingIcon
                active={open}
                className="h-5 w-5"
                inactiveIcon={<Plus className="h-5 w-5" />}
                activeIcon={<X className="h-5 w-5" />}
              />
            </button>
          </div>

          {/* Ostré štítky vlevo od rozbalených kapek */}
          {actions.map((action, idx) => (
            <button
              key={`lbl-${action.key}`}
              type="button"
              tabIndex={open ? 0 : -1}
              aria-hidden={!open}
              onClick={() => action.onClick()}
              style={{
                transform: open
                  ? `translate3d(-56px, ${action.offsetY}px, 0) scale(1)`
                  : 'translate3d(-32px, 0px, 0) scale(0.85)',
                opacity: open ? 1 : 0,
                transition: `transform 300ms cubic-bezier(0.34, 1.56, 0.64, 1) ${
                  open ? idx * 35 + 40 : 0
                }ms, opacity 180ms ease`,
              }}
              className={`absolute bottom-1.5 right-0 whitespace-nowrap rounded-lg border border-neutral-200 bg-white/95 px-2.5 py-1.5 text-xs font-semibold text-neutral-900 shadow-md backdrop-blur dark:border-neutral-700 dark:bg-[#141414]/95 dark:text-neutral-100 ${
                open ? 'pointer-events-auto' : 'pointer-events-none'
              }`}
            >
              {action.label}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}

/**
 * V2 Language Switch A: Segmentové najíždění znaků/slov (Slot Roll / letištní tabule).
 * Starý text odjede nahoru, nový plynule najede zespodu s maskovaným ořezem a bez layout skoku.
 */
export function SlotRollText({
  text,
  className = '',
  splitBy = 'char',
  charStepMs = 30,
}: {
  text: string;
  className?: string;
  splitBy?: 'char' | 'word';
  charStepMs?: number;
}) {
  const [state, setState] = useState<{
    current: string;
    previous: string | null;
    seq: number;
  }>({ current: text, previous: null, seq: 0 });
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    setState((prev) => {
      if (prev.current === text) return prev;
      if (prefersReducedMotion()) {
        return { current: text, previous: null, seq: prev.seq + 1 };
      }
      return { current: text, previous: prev.current, seq: prev.seq + 1 };
    });
  }, [text]);

  useEffect(() => {
    if (state.previous === null) return;
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    const curUnits =
      splitBy === 'char'
        ? Array.from(state.current)
        : state.current.split(/(\s+)/).filter((part) => part.length > 0);
    const prevUnits =
      splitBy === 'char'
        ? Array.from(state.previous)
        : state.previous.split(/(\s+)/).filter((part) => part.length > 0);
    const maxSlots = Math.max(curUnits.length, prevUnits.length);
    const totalMs = 320 + maxSlots * charStepMs;
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setState((prev) => (prev.previous === null ? prev : { ...prev, previous: null }));
    }, totalMs);
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [charStepMs, splitBy, state.current, state.previous, state.seq]);

  if (state.previous === null) {
    return (
      <span data-slot-roll="idle" className={`inline-block whitespace-nowrap ${className}`}>
        {state.current}
      </span>
    );
  }

  const curUnits =
    splitBy === 'char'
      ? Array.from(state.current)
      : state.current.split(/(\s+)/).filter((part) => part.length > 0);
  const prevUnits =
    splitBy === 'char'
      ? Array.from(state.previous)
      : state.previous.split(/(\s+)/).filter((part) => part.length > 0);
  const slotCount = Math.max(curUnits.length, prevUnits.length);

  return (
    <span
      data-slot-roll="active"
      className={`inline-flex items-baseline overflow-hidden whitespace-nowrap ${className}`}
    >
      {Array.from({ length: slotCount }).map((_, idx) => {
        const curUnit = curUnits[idx] ?? '';
        const prevUnit = prevUnits[idx] ?? '';
        const delayStyle = { '--slot-delay': `${idx * charStepMs}ms` } as CSSProperties;
        return (
          <span
            key={`slot-${idx}`}
            className="relative inline-block overflow-hidden align-bottom"
          >
            <span aria-hidden="true" className="invisible whitespace-pre">
              {curUnit || ' '}
            </span>
            <span
              key={`out-${state.seq}-${idx}`}
              aria-hidden="true"
              style={delayStyle}
              className="v2-slot-out pointer-events-none absolute inset-0 whitespace-pre"
            >
              {prevUnit}
            </span>
            <span
              key={`in-${state.seq}-${idx}`}
              style={delayStyle}
              className="v2-slot-in absolute inset-0 whitespace-pre"
            >
              {curUnit}
            </span>
          </span>
        );
      })}
    </span>
  );
}
