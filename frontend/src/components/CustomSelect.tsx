import { Check, ChevronDown, X } from 'lucide-react';
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import {
  MOTION_MS,
  triggerHaptic,
  triggerJelly,
  usePresence,
} from '../utils/tactile';
import { PopBadge, RippleJellyButton } from './MotionPrimitives';

export interface CustomSelectOption<T extends string> {
  value: T;
  label: string;
  shortLabel?: string;
}

interface CustomSelectProps<T extends string> {
  id?: string;
  value: T;
  options: CustomSelectOption<T>[];
  onChange: (value: T) => void;
  ariaLabel: string;
  prefixLabel?: string;
  sheetTitle: string;
  icon?: ReactNode;
  className?: string;
  closeLabel?: string;
}

/**
 * Plně stylovaná náhrada za nativní `<select>` (0 systémových bílých dialogů v Dark Mode).
 * Desktop (>= 640 px): pružný plovoucí popover (#21 Spring Modal).
 * Mobil (< 640 px): tématický Bottom Sheet se zachováním aktivního tématu a bezpečných okrajů.
 */
export function CustomSelect<T extends string>({
  id,
  value,
  options,
  onChange,
  ariaLabel,
  prefixLabel,
  sheetTitle,
  icon,
  className = '',
  closeLabel = 'Zavřít',
}: CustomSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [popoverRect, setPopoverRect] = useState<{
    top: number;
    left: number;
    width: number;
  } | null>(null);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const { mounted, isExiting } = usePresence(open, MOTION_MS.modalExit);

  const selected = options.find((opt) => opt.value === value) ?? options[0];

  useLayoutEffect(() => {
    if (!open) return;
    const mobile = window.innerWidth < 640;
    setIsMobile(mobile);
    if (!mobile && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const width = Math.min(Math.max(rect.width, 280), window.innerWidth - 24);
      const left = Math.max(
        12,
        Math.min(rect.left, window.innerWidth - width - 12)
      );
      const estHeight = Math.min(360, options.length * 48 + 16);
      const spaceBelow = window.innerHeight - rect.bottom - 12;
      const top =
        spaceBelow < estHeight && rect.top > estHeight
          ? Math.max(12, rect.top - estHeight - 6)
          : Math.min(rect.bottom + 6, window.innerHeight - estHeight - 12);
      setPopoverRect({ top, left, width });
    }
  }, [open, options.length]);

  useEffect(() => {
    if (!open) return;

    const handleResizeOrScroll = () => {
      if (window.innerWidth >= 640) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus({ preventScroll: true });
      }
    };

    document.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('resize', handleResizeOrScroll);
    return () => {
      document.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('resize', handleResizeOrScroll);
    };
  }, [open]);

  const handleToggle = () => {
    triggerHaptic(6);
    triggerJelly(triggerRef.current);
    setOpen((prev) => !prev);
  };

  const handleSelect = (nextValue: T) => {
    triggerHaptic(8);
    onChange(nextValue);
    setOpen(false);
    triggerRef.current?.focus({ preventScroll: true });
  };

  return (
    <div className={`relative min-w-0 ${className}`}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={handleToggle}
        className={`tactile-press flex min-h-[42px] w-full min-w-0 items-center justify-between gap-2 rounded-lg border px-3 text-left text-xs font-medium ${
          open
            ? 'border-emerald-500/70 bg-emerald-50/70 text-emerald-950 ring-2 ring-emerald-500/20 dark:border-emerald-500/50 dark:bg-emerald-950/35 dark:text-emerald-100'
            : 'border-neutral-200 bg-neutral-50 text-neutral-800 hover:border-neutral-400 dark:border-neutral-800 dark:bg-[#0E0E0E] dark:text-neutral-200 dark:hover:border-neutral-600'
        }`}
      >
        <span className="flex min-w-0 flex-1 items-center gap-1.5">
          {icon && <span className="shrink-0 text-neutral-500 dark:text-neutral-400">{icon}</span>}
          {prefixLabel && (
            <span className="hidden shrink-0 font-normal text-neutral-500 sm:inline dark:text-neutral-400">
              {prefixLabel}
            </span>
          )}
          <span className="truncate font-semibold sm:hidden">
            {selected?.shortLabel ?? selected?.label}
          </span>
          <span className="hidden truncate font-semibold sm:inline">
            {selected?.label}
          </span>
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-neutral-500 transition-transform duration-300 dark:text-neutral-400 ${
            open ? 'rotate-180 text-emerald-600 dark:text-emerald-400' : ''
          }`}
        />
      </button>

      {mounted &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[70]"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setOpen(false);
                triggerRef.current?.focus({ preventScroll: true });
              }
            }}
          >
            {/* Pozadí */}
            <div
              onClick={() => {
                setOpen(false);
                triggerRef.current?.focus({ preventScroll: true });
              }}
              className={`fixed inset-0 ${
                isMobile
                  ? 'bg-black/60 backdrop-blur-sm'
                  : 'bg-black/10 dark:bg-black/25'
              } ${isExiting ? 'v2-backdrop-exit pointer-events-none' : 'v2-backdrop-enter'}`}
            />

            {isMobile ? (
              /* Mobilní tématický Bottom Sheet (#21 Spring Modal) */
              <div
                ref={menuRef}
                role="listbox"
                aria-label={ariaLabel}
                className={`safe-bottom-sheet fixed inset-x-0 bottom-0 z-10 flex max-h-[82dvh] flex-col overflow-hidden rounded-t-2xl border-t border-neutral-200 bg-white shadow-2xl dark:border-neutral-800 dark:bg-[#141414] ${
                  isExiting ? 'v2-sheet-exit' : 'v2-sheet-enter'
                }`}
              >
                <div className="mx-auto mb-1 mt-2.5 h-1.5 w-11 shrink-0 rounded-full bg-neutral-300 dark:bg-neutral-700" />
                <div className="flex items-center justify-between gap-2 border-b border-neutral-200 px-4 py-2.5 dark:border-neutral-800">
                  <span className="text-sm font-bold text-neutral-950 dark:text-white">
                    {sheetTitle}
                  </span>
                  <button
                    type="button"
                    aria-label={closeLabel}
                    onClick={() => setOpen(false)}
                    className="tactile-press inline-flex h-11 w-11 items-center justify-center rounded-lg text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <div className="flex-1 space-y-1 overflow-y-auto overscroll-contain p-3">
                  {options.map((opt) => {
                    const isSelected = opt.value === value;
                    return (
                      <RippleJellyButton
                        key={opt.value}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => handleSelect(opt.value)}
                        className={`flex min-h-[48px] w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-sm ${
                          isSelected
                            ? 'border-emerald-500/60 bg-emerald-50 font-semibold text-emerald-950 dark:border-emerald-500/50 dark:bg-emerald-950/55 dark:text-emerald-200'
                            : 'border-transparent bg-transparent font-medium text-neutral-800 hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-800/70'
                        }`}
                      >
                        <span className="flex w-full items-center justify-between gap-3">
                          <span className="min-w-0 flex-1 text-left">{opt.label}</span>
                          {isSelected && (
                            <PopBadge
                              triggerKey={opt.value}
                              className="shrink-0 text-emerald-600 dark:text-emerald-400"
                            >
                              <Check className="h-4 w-4" />
                            </PopBadge>
                          )}
                        </span>
                      </RippleJellyButton>
                    );
                  })}
                </div>
              </div>
            ) : (
              /* Desktopový plovoucí Popover (#21 Spring Popover) */
              <div
                ref={menuRef}
                role="listbox"
                aria-label={ariaLabel}
                style={
                  popoverRect
                    ? {
                        top: `${popoverRect.top}px`,
                        left: `${popoverRect.left}px`,
                        width: `${popoverRect.width}px`,
                      }
                    : { top: '64px', left: '16px', width: '280px' }
                }
                className={`fixed z-10 max-h-[360px] space-y-1 overflow-y-auto overscroll-contain rounded-xl border border-neutral-200 bg-white p-1.5 shadow-2xl dark:border-neutral-700/90 dark:bg-[#161616] ${
                  isExiting ? 'v2-popover-exit' : 'v2-popover-enter'
                }`}
              >
                {options.map((opt) => {
                  const isSelected = opt.value === value;
                  return (
                    <RippleJellyButton
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => handleSelect(opt.value)}
                      className={`flex min-h-[42px] w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs ${
                        isSelected
                          ? 'bg-emerald-50 font-semibold text-emerald-950 dark:bg-emerald-950/60 dark:text-emerald-200'
                          : 'font-medium text-neutral-800 hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-800/80'
                      }`}
                    >
                      <span className="flex w-full items-center justify-between gap-2.5">
                        <span className="min-w-0 flex-1 text-left">{opt.label}</span>
                        {isSelected && (
                          <PopBadge
                            triggerKey={opt.value}
                            className="shrink-0 text-emerald-600 dark:text-emerald-400"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </PopBadge>
                        )}
                      </span>
                    </RippleJellyButton>
                  );
                })}
              </div>
            )}
          </div>,
          document.body
        )}
    </div>
  );
}
