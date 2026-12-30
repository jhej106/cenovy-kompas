import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

/**
 * Centrální konstanty časování a lehké pomocné hooky pro V2 motion systém (0 kB závislostí).
 * Všechny efekty respektují `prefers-reduced-motion: reduce`.
 */
export const MOTION_MS = {
  micro: 200,
  accordion: 230,
  modalEnter: 280,
  modalExit: 200,
  toastVisible: 2400,
  toastExit: 190,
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

type DocumentWithTransition = Document & {
  startViewTransition?: (callback: () => void) => unknown;
};

/**
 * Spustí View Transition pouze pro malé DOM stromy (itemCount <= 80),
 * aby na velkých seznamech (2 482+ karet) nezablokoval hlavní vlákno.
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
 * Udrží komponentu v DOM po dobu výstupní animace před jejím unmountem (#21 Spring Modal).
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
  'select:not([disabled])',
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
 * Nastaví CSS proměnné `--spot-x` a `--spot-y` pro #25 Spotlight Hover na myši.
 */
export function handleSpotlightPointerMove(e: React.PointerEvent<HTMLElement>): void {
  if (e.pointerType !== 'mouse' || prefersReducedMotion()) return;
  const rect = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty('--spot-x', `${Math.round(e.clientX - rect.left)}px`);
  e.currentTarget.style.setProperty('--spot-y', `${Math.round(e.clientY - rect.top)}px`);
}
