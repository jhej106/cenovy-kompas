/**
 * Lehké pomocné funkce pro haptickou odezvu a View Transitions (0 kB závislostí).
 * Respektují nastavení operačního systému `prefers-reduced-motion: reduce`.
 */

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

export function runViewTransition(update: () => void): void {
  if (prefersReducedMotion() || typeof document === 'undefined') {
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
