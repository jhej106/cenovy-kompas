import { useCallback, useState } from 'react';
import { STORAGE_KEYS } from '../constants/categories';

export function useGrouping(activeStoresCount: number) {
  const [userOverride, setUserOverride] = useState<boolean | null>(() => {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEYS.GROUPING_MODE);
      if (stored === 'true') return true;
      if (stored === 'false') return false;
      return null;
    } catch {
      return null;
    }
  });

  // Výchozí stav: ZAPNUTO při výběru více než 1 obchodu/zóny
  const groupingEnabled =
    userOverride !== null ? userOverride : activeStoresCount > 1;

  const setGroupingEnabled = useCallback((next: boolean) => {
    setUserOverride(next);
    try {
      window.localStorage.setItem(STORAGE_KEYS.GROUPING_MODE, String(next));
    } catch {
      // Ignorováno
    }
  }, []);

  const toggleGrouping = useCallback(() => {
    setGroupingEnabled(!groupingEnabled);
  }, [groupingEnabled, setGroupingEnabled]);

  return { groupingEnabled, setGroupingEnabled, toggleGrouping };
}
