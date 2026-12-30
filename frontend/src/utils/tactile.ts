import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

/**
 * Centrální konstanty časování a fyziky pro V2 high-impact motion systém (0 kB závislostí).
 * Všechny efekty respektují `prefers-reduced-motion: reduce`.
 */
export const MOTION_MS = {
  micro: 320,
  jelly: 400,
  ripple: 420,
  flip: 440,
  accordion: 320,
  modalEnter: 400,
  modalExit: 240,
  popoverEnter: 340,
  popoverExit: 190,
  toastVisible: 2500,
  toastExit: 220,
  confetti: 680,
  scramble: 290,
} as const;

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function triggerHaptic(durationMs = 8): void {
  if (prefersReducedMotion()) return;
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(durationMs);
    }
  } catch {
    // Prohlížeč nebo zařízení vibrace nepovoluje – tiše přeskočíme
  }
}

/**
 * #2 Jelly Bounce – okamžité znovuspustitelné želatinové zhoupnutí prvku (400 ms).
 */
export function triggerJelly(el: HTMLElement | null): void {
  if (!el || prefersReducedMotion()) return;
  el.classList.remove('v2-jelly-pop');
  void el.offsetWidth;
  el.classList.add('v2-jelly-pop');
}

type DocumentWithTransition = Document & {
  startViewTransition?: (callback: () => void) => unknown;
};

/**
 * Spustí View Transition pouze pro malé DOM stromy (itemCount <= 80),
 * aby na velkých seznamech nezablokoval hlavní vlákno.
 */
export function runViewTransition(update: () => void, itemCount = 0): void {
  if (itemCount > 80 || prefersReducedMotion() || typeof document === 'undefined') {
    update();
    return;
  }
  const doc = document as DocumentWithTransition;
  if (typeof doc.startViewTransition === 'function') {
    try {
      doc.startViewTransition(update);
      return;
    } catch {
      // Fallback na okamžitou aktualizaci stavu
    }
  }
  update();
}

/**
 * Udrží komponentu v DOM po dobu výstupní animace před jejím unmountem (#21 Spring Modal, #13 Pop-in Badge).
 */
export function usePresence(
  isOpen: boolean,
  exitMs: number = MOTION_MS.modalExit
): { mounted: boolean; isExiting: boolean } {
  const [mounted, setMounted] = useState(isOpen);
  const [isExiting, setIsExiting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setMounted(true);
      setIsExiting(false);
      return;
    }
    if (!mounted) return;
    if (prefersReducedMotion() || exitMs <= 0) {
      setMounted(false);
      setIsExiting(false);
      return;
    }
    setIsExiting(true);
    const timer = window.setTimeout(() => {
      setMounted(false);
      setIsExiting(false);
    }, exitMs);
    return () => window.clearTimeout(timer);
  }, [exitMs, isOpen, mounted]);

  return { mounted, isExiting };
}

let activeBodyScrollLocks = 0;
let savedBodyOverflow = '';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

/**
 * Zámek scrollování pozadí, focus trap a návrat fokusu pro všechny modály a bottom sheety.
 */
export function useModalBehavior(
  isOpen: boolean,
  onClose: () => void,
  containerRef: RefObject<HTMLElement | null>
): void {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;

    const prevFocused = document.activeElement as HTMLElement | null;
    if (activeBodyScrollLocks === 0) {
      savedBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    activeBodyScrollLocks += 1;

    const focusTimer = window.setTimeout(() => {
      const container = containerRef.current;
      if (!container) return;
      if (!container.contains(document.activeElement)) {
        const firstFocusable = container.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
        firstFocusable?.focus({ preventScroll: true });
      }
    }, 30);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const container = containerRef.current;
      if (!container) return;
      const focusable = Array.from(
        container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
      ).filter((el) => el.offsetParent !== null);
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first || !container.contains(document.activeElement)) {
          e.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last || !container.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown, true);
      activeBodyScrollLocks = Math.max(0, activeBodyScrollLocks - 1);
      if (activeBodyScrollLocks === 0) {
        document.body.style.overflow = savedBodyOverflow;
      }
      if (prevFocused && typeof prevFocused.focus === 'function') {
        prevFocused.focus({ preventScroll: true });
      }
    };
  }, [containerRef, isOpen]);
}

/**
 * Ochrana proti nechtěnému rychlému dvojkliku u ukládání, sdílení, exportu a GPS hledání.
 */
export function useDoubleTapGuard(cooldownMs = 320): (fn: () => void) => void {
  const lastRunRef = useRef(0);
  return useCallback(
    (fn: () => void) => {
      const now = Date.now();
      if (now - lastRunRef.current < cooldownMs) return;
      lastRunRef.current = now;
      fn();
    },
    [cooldownMs]
  );
}

/**
 * #25 Spotlight Hover + #9 Parallax Tilt (±5°) pro desktopové karty s myší.
 */
export function handleCardPointerMove(
  e: React.PointerEvent<HTMLElement>,
  disableTilt = false
): void {
  if (e.pointerType !== 'mouse' || prefersReducedMotion()) return;
  const el = e.currentTarget;
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;

  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  el.style.setProperty('--spot-x', `${Math.round(x)}px`);
  el.style.setProperty('--spot-y', `${Math.round(y)}px`);

  if (disableTilt) {
    el.style.setProperty('--tilt-rx', '0deg');
    el.style.setProperty('--tilt-ry', '0deg');
    el.style.setProperty('--tilt-lift', '0px');
    el.dataset.tilting = 'false';
    return;
  }

  const nx = Math.max(-1, Math.min(1, (x / rect.width - 0.5) * 2));
  const ny = Math.max(-1, Math.min(1, (y / rect.height - 0.5) * 2));
  const rx = (-ny * 4.8).toFixed(2);
  const ry = (nx * 4.8).toFixed(2);
  el.style.setProperty('--tilt-rx', `${rx}deg`);
  el.style.setProperty('--tilt-ry', `${ry}deg`);
  el.style.setProperty('--tilt-lift', '-3px');
  el.dataset.tilting = 'true';
}

export function handleCardPointerLeave(e: React.PointerEvent<HTMLElement>): void {
  const el = e.currentTarget;
  el.style.setProperty('--tilt-rx', '0deg');
  el.style.setProperty('--tilt-ry', '0deg');
  el.style.setProperty('--tilt-lift', '0px');
  el.dataset.tilting = 'false';
}

export function handleSpotlightPointerMove(e: React.PointerEvent<HTMLElement>): void {
  handleCardPointerMove(e, true);
}
