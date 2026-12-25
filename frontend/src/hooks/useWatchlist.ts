import { useCallback, useMemo, useState } from 'react';
import { STORAGE_KEYS } from '../constants/categories';
import type { WatchlistEntry } from '../types';

function loadWatchlist(): WatchlistEntry[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.WATCHLIST);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function useWatchlist() {
  const [watchlist, setWatchlistState] = useState<WatchlistEntry[]>(loadWatchlist);

  const persist = useCallback((entries: WatchlistEntry[]) => {
    setWatchlistState(entries);
    try {
      window.localStorage.setItem(STORAGE_KEYS.WATCHLIST, JSON.stringify(entries));
    } catch {
      // Ignorováno
    }
  }, []);

  const watchlistMap = useMemo(() => {
    const map = new Map<string, WatchlistEntry>();
    for (const item of watchlist) {
      map.set(item.product_id, item);
    }
    return map;
  }, [watchlist]);

  const isWatched = useCallback(
    (productId: string) => watchlistMap.has(productId),
    [watchlistMap]
  );

  const toggleWatch = useCallback(
    (productId: string, initialTargetCzk: number | null = null) => {
      if (watchlistMap.has(productId)) {
        persist(watchlist.filter((item) => item.product_id !== productId));
      } else {
        persist([
          ...watchlist,
          {
            product_id: productId,
            target_price_czk: initialTargetCzk,
            added_at: new Date().toISOString(),
          },
        ]);
      }
    },
    [persist, watchlist, watchlistMap]
  );

  const updateTargetPrice = useCallback(
    (productId: string, targetPriceCzk: number | null) => {
      const cleanTarget =
        targetPriceCzk !== null && !Number.isNaN(targetPriceCzk) && targetPriceCzk > 0
          ? Math.round(targetPriceCzk * 100) / 100
          : null;

      if (!watchlistMap.has(productId)) {
        persist([
          ...watchlist,
          {
            product_id: productId,
            target_price_czk: cleanTarget,
            added_at: new Date().toISOString(),
          },
        ]);
        return;
      }

      persist(
        watchlist.map((item) =>
          item.product_id === productId
            ? { ...item, target_price_czk: cleanTarget }
            : item
        )
      );
    },
    [persist, watchlist, watchlistMap]
  );

  return {
    watchlist,
    watchlistMap,
    isWatched,
    toggleWatch,
    updateTargetPrice,
    replaceWatchlist: persist,
  };
}
