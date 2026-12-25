import { useCallback, useEffect, useState } from 'react';
import { STORAGE_KEYS } from '../constants/categories';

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

  // Právní pravidlo 2.1.1: Načítání fotek z Open Food Facts je ve výchozím stavu VYPNUTO
  const [openFoodFactsEnabled, setOpenFoodFactsState] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(STORAGE_KEYS.OPEN_FOOD_FACTS) === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [darkMode]);

  const setDarkMode = useCallback((next: boolean) => {
    setDarkModeState(next);
    try {
      window.localStorage.setItem(STORAGE_KEYS.DARK_MODE, String(next));
    } catch {
      // Ignorováno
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
      throw new Error('Soubor nemá platnou strukturu zálohy Cenového Kompasu.');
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
    openFoodFactsEnabled,
    setOpenFoodFactsEnabled,
    exportUserBackupJson,
    importUserBackupJson,
    wipeAllLocalData,
  };
}
