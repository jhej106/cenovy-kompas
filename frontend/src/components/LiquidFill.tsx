import {
  forwardRef,
  useEffect,
  useRef,
  useState,
  type AnchorHTMLAttributes,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { prefersReducedMotion, triggerHaptic, triggerJelly } from '../utils/tactile';

export type LiquidTone = 'emerald' | 'amber' | 'neutral';

const TONE_PALETTE: Record<
  LiquidTone,
  { backFill: string; backOpacity: number; frontFill: string; frontCrest: string }
> = {
  emerald: {
    backFill: '#34d399',
    backOpacity: 0.56,
    frontFill: '#059669',
    frontCrest: 'rgba(255, 255, 255, 0.58)',
  },
  amber: {
    backFill: '#f59e0b',
    backOpacity: 0.65,
    frontFill: '#b45309',
    frontCrest: 'rgba(255, 255, 255, 0.65)',
  },
  neutral: {
    backFill: '#34d399',
    backOpacity: 0.48,
    frontFill: '#059669',
    frontCrest: 'rgba(255, 255, 255, 0.5)',
  },
};

const BUBBLES: Array<{
  left: string;
  bottom: string;
  size: number;
  delay: string;
  bx: string;
}> = [
  { left: '16%', bottom: '8%', size: 5, delay: '0ms', bx: '4px' },
  { left: '42%', bottom: '4%', size: 4, delay: '320ms', bx: '-3px' },
  { left: '68%', bottom: '10%', size: 6, delay: '680ms', bx: '3px' },
  { left: '84%', bottom: '6%', size: 4, delay: '980ms', bx: '-4px' },
];

/**
 * #12 Liquid Fill – dvouvrstvá animovaná SVG vlna (zadní + přední sinusový hřeben + bublinky).
 * Hladina při aktivaci stoupá zdola nahoru a obě vrstvy se plynule vlní proti sobě.
 */
export function LiquidFillOverlay({ tone = 'emerald' }: { tone?: LiquidTone }) {
  const pal = TONE_PALETTE[tone];

  return (
    <span aria-hidden="true" className="v2-liquid-stage">
      <span className="v2-liquid-rise">
        {/* Zadní světlejší vlna (pomalejší, opačná fáze) */}
        <svg
          viewBox="0 0 240 120"
          preserveAspectRatio="none"
          className="v2-liquid-wave-track v2-liquid-wave-back"
        >
          <path
            d="M0 18 Q 30 4, 60 18 T 120 18 T 180 18 T 240 18 L 240 120 L 0 120 Z"
            fill={pal.backFill}
            fillOpacity={pal.backOpacity}
          />
        </svg>

        {/* Přední sytá vlna + světelný lesk na hřebenu hladiny */}
        <svg
          viewBox="0 0 240 120"
          preserveAspectRatio="none"
          className="v2-liquid-wave-track v2-liquid-wave-front"
        >
          <path
            d="M0 22 Q 30 34, 60 22 T 120 22 T 180 22 T 240 22 L 240 120 L 0 120 Z"
            fill={pal.frontFill}
          />
          <path
            d="M0 22 Q 30 34, 60 22 T 120 22 T 180 22 T 240 22"
            fill="none"
            stroke={pal.frontCrest}
            strokeWidth="2.4"
          />
        </svg>

        {/* Jemné stoupající bublinky uvnitř kapaliny */}
        {BUBBLES.map((b, idx) => (
          <span
            key={idx}
            className="v2-liquid-bubble"
            style={
              {
                left: b.left,
                bottom: b.bottom,
                width: `${b.size}px`,
                height: `${b.size}px`,
                animationDelay: b.delay,
                '--bx': b.bx,
              } as CSSProperties
            }
          />
        ))}
      </span>
    </span>
  );
}

/**
 * Tlačítko s realistickým #12 Liquid Fill – na hoveru i při ťuknutí na mobilu
 * se do tlačítka viditelně přelije dvouvrstvá vlnící se kapalina a text přejde na kontrastní barvu.
 */
export const LiquidFillButton = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & {
    tone?: LiquidTone;
    filled?: boolean;
    invertTextOnFill?: boolean;
    hapticMs?: number;
  }
>(function LiquidFillButton(
  {
    tone = 'emerald',
    filled = false,
    invertTextOnFill = true,
    hapticMs = 6,
    className = '',
    children,
    onClick,
    disabled,
    ...rest
  },
  ref
) {
  const [tapActive, setTapActive] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!disabled) {
      triggerHaptic(hapticMs);
      triggerJelly(e.currentTarget);
      if (!prefersReducedMotion()) {
        setTapActive(true);
        if (timerRef.current !== null) window.clearTimeout(timerRef.current);
        timerRef.current = window.setTimeout(() => {
          setTapActive(false);
        }, 720);
      }
    }
    onClick?.(e);
  };

  const isLiquidActive = filled || tapActive;

  return (
    <button
      {...rest}
      ref={ref}
      disabled={disabled}
      onClick={handleClick}
      data-liquid-active={isLiquidActive ? 'true' : 'false'}
      data-liquid-invert={invertTextOnFill ? 'white' : undefined}
      className={`v2-liquid-btn tactile-press transition-colors duration-300 ${className}`}
    >
      <LiquidFillOverlay tone={tone} />
      <span className="relative z-10 inline-flex min-w-0 items-center justify-center gap-1.5">
        {children}
      </span>
    </button>
  );
});

/**
 * Odkaz `<a>` s realistickým #12 Liquid Fill (např. tlačítko podpory Liberapay).
 */
export function LiquidFillAnchor({
  tone = 'amber',
  invertTextOnFill = false,
  className = '',
  children,
  onClick,
  ...rest
}: AnchorHTMLAttributes<HTMLAnchorElement> & {
  tone?: LiquidTone;
  invertTextOnFill?: boolean;
}) {
  const [tapActive, setTapActive] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  return (
    <a
      {...rest}
      onClick={(e) => {
        triggerHaptic(6);
        triggerJelly(e.currentTarget);
        if (!prefersReducedMotion()) {
          setTapActive(true);
          if (timerRef.current !== null) window.clearTimeout(timerRef.current);
          timerRef.current = window.setTimeout(() => setTapActive(false), 720);
        }
        onClick?.(e);
      }}
      data-liquid-active={tapActive ? 'true' : 'false'}
      data-liquid-invert={invertTextOnFill ? 'white' : undefined}
      className={`v2-liquid-btn tactile-press transition-colors duration-300 ${className}`}
    >
      <LiquidFillOverlay tone={tone} />
      <span className="relative z-10 inline-flex min-w-0 items-center justify-center gap-1.5">
        {children}
      </span>
    </a>
  );
}

/**
 * #12 Liquid Progress Bar – vodorovná kapsle s animovanou vlnící se hladinou (GPU translateX).
 */
export function LiquidProgressBar({
  ratio,
  barClassName = 'bg-emerald-600 dark:bg-emerald-500',
  trackClassName = 'bg-neutral-200/80 dark:bg-neutral-800',
  heightClassName = 'h-2.5',
}: {
  ratio: number;
  barClassName?: string;
  trackClassName?: string;
  heightClassName?: string;
  children?: ReactNode;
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

  const txPct = (rendered - 1) * 100;

  return (
    <div
      className={`relative w-full overflow-hidden rounded-full ${heightClassName} ${trackClassName}`}
    >
      <div
        className={`v2-liquid-gauge-fill relative h-full w-full overflow-hidden rounded-full ${barClassName}`}
        style={{ transform: `translate3d(${txPct.toFixed(2)}%, 0, 0)` }}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 120 12"
          preserveAspectRatio="none"
          className="v2-liquid-gauge-wave pointer-events-none absolute inset-y-0 left-0 h-full w-[200%]"
        >
          <path
            d="M0 4 Q 15 0, 30 4 T 60 4 T 90 4 T 120 4 L 120 12 L 0 12 Z"
            fill="rgba(255, 255, 255, 0.28)"
          />
        </svg>
        <span
          aria-hidden="true"
          className="v2-liquid-gauge-shimmer pointer-events-none absolute inset-0"
        />
      </div>
    </div>
  );
}
