import { useCallback, useEffect, useState } from 'react';
import { ALL_CATEGORIES, STORAGE_KEYS } from '../constants/categories';
import type { CategorySlug } from '../types';

export type OfferViewMode = 'cards' | 'rows';

const VALID_CATEGORY_SET = new Set<string>(ALL_CATEGORIES);

function readStoredHiddenCategories(): CategorySlug[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.HIDDEN_CATEGORIES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CategorySlug =>
        typeof item === 'string' && VALID_CATEGORY_SET.has(item)
    );
  } catch {
    return [];
  }
}

export function usePreferences() {
  const [darkMode, setDarkModeState] = useState<boolean>(() => {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEYS.DARK_MODE);
      if (stored === 'true') return true;
      if (stored === 'false') return false;
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    } catch {
      return false;
    }
  });

  const [amoledMode, setAmoledModeState] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(STORAGE_KEYS.AMOLED_MODE) === 'true';
    } catch {
      return false;
    }
  });

  // Právní pravidlo 2.1.1: Načítání fotek z Open Food Facts je ve výchozím stavu VYPNUTO
  const [openFoodFactsEnabled, setOpenFoodFactsState] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(STORAGE_KEYS.OPEN_FOOD_FACTS) === 'true';
    } catch {
      return false;
    }
  });

  const [viewMode, setViewModeState] = useState<OfferViewMode>(() => {
    try {
      return window.localStorage.getItem(STORAGE_KEYS.VIEW_MODE) === 'rows'
        ? 'rows'
        : 'cards';
    } catch {
      return 'cards';
    }
  });

  const [hiddenCategories, setHiddenCategoriesState] = useState<CategorySlug[]>(
    readStoredHiddenCategories
  );

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', darkMode);
    root.classList.toggle('amoled', darkMode && amoledMode);
    const themeColor = darkMode ? (amoledMode ? '#000000' : '#0a0a0a') : '#fafafa';
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', themeColor);
    }
  }, [amoledMode, darkMode]);

  const setDarkMode = useCallback((next: boolean) => {
    setDarkModeState(next);
    try {
      window.localStorage.setItem(STORAGE_KEYS.DARK_MODE, String(next));
    } catch {
      // Ignorováno
    }
  }, []);

  const setAmoledMode = useCallback((next: boolean) => {
    setAmoledModeState(next);
    try {
      window.localStorage.setItem(STORAGE_KEYS.AMOLED_MODE, String(next));
    } catch {
      // Ignorováno
    }
    if (next) {
      setDarkModeState(true);
      try {
        window.localStorage.setItem(STORAGE_KEYS.DARK_MODE, 'true');
      } catch {
        // Ignorováno
      }
    }
  }, []);

  const setOpenFoodFactsEnabled = useCallback((next: boolean) => {
    setOpenFoodFactsState(next);
    try {
      window.localStorage.setItem(STORAGE_KEYS.OPEN_FOOD_FACTS, String(next));
    } catch {
      // Ignorováno
    }
  }, []);

  const setViewMode = useCallback((next: OfferViewMode) => {
    setViewModeState(next);
    try {
      window.localStorage.setItem(STORAGE_KEYS.VIEW_MODE, next);
    } catch {
      // Ignorováno
    }
  }, []);

  const toggleHiddenCategory = useCallback((category: CategorySlug) => {
    setHiddenCategoriesState((prev) => {
      const exists = prev.includes(category);
      const next = exists
        ? prev.filter((item) => item !== category)
        : [...prev, category];
      try {
        window.localStorage.setItem(
          STORAGE_KEYS.HIDDEN_CATEGORIES,
          JSON.stringify(next)
        );
      } catch {
        // Ignorováno
      }
      return next;
    });
  }, []);

  const clearHiddenCategories = useCallback(() => {
    setHiddenCategoriesState([]);
    try {
      window.localStorage.removeItem(STORAGE_KEYS.HIDDEN_CATEGORIES);
    } catch {
      // Ignorováno
    }
  }, []);

  const exportUserBackupJson = useCallback((): string => {
    const snapshot: Record<string, unknown> = {
      app: 'cenovy-kompas',
      exported_at: new Date().toISOString(),
      storage: {},
    };
    const storageObj: Record<string, string | null> = {};
    for (const key of Object.values(STORAGE_KEYS)) {
      storageObj[key] = window.localStorage.getItem(key);
    }
    snapshot.storage = storageObj;
    return JSON.stringify(snapshot, null, 2);
  }, []);

  const importUserBackupJson = useCallback((jsonText: string): void => {
    const parsed = JSON.parse(jsonText);
    if (!parsed || typeof parsed !== 'object' || !parsed.storage) {
      throw new Error('INVALID_BACKUP_FORMAT');
    }
    const allowedKeys = new Set<string>(Object.values(STORAGE_KEYS));
    for (const [k, v] of Object.entries(parsed.storage as Record<string, unknown>)) {
      if (allowedKeys.has(k) && typeof v === 'string') {
        window.localStorage.setItem(k, v);
      }
    }
    window.location.reload();
  }, []);

  const wipeAllLocalData = useCallback(() => {
    for (const key of Object.values(STORAGE_KEYS)) {
      window.localStorage.removeItem(key);
    }
    window.location.reload();
  }, []);

  return {
    darkMode,
    setDarkMode,
    toggleDarkMode: () => setDarkMode(!darkMode),
    amoledMode,
    setAmoledMode,
    toggleAmoledMode: () => setAmoledMode(!amoledMode),
    openFoodFactsEnabled,
    setOpenFoodFactsEnabled,
    viewMode,
    setViewMode,
    hiddenCategories,
    toggleHiddenCategory,
    clearHiddenCategories,
    exportUserBackupJson,
    importUserBackupJson,
    wipeAllLocalData,
  };
}
