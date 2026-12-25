import { useCallback, useState } from 'react';
import { STORAGE_KEYS } from '../constants/categories';

export function useLoyaltyMode() {
  const [loyaltyMode, setLoyaltyModeState] = useState<boolean>(() => {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEYS.LOYALTY_MODE);
      return stored === 'true';
    } catch {
      return false;
    }
  });

  const setLoyaltyMode = useCallback((next: boolean) => {
    setLoyaltyModeState(next);
    try {
      window.localStorage.setItem(STORAGE_KEYS.LOYALTY_MODE, String(next));
    } catch {
      // Ignorováno
    }
  }, []);

  const toggleLoyaltyMode = useCallback(() => {
    setLoyaltyMode(!loyaltyMode);
  }, [loyaltyMode, setLoyaltyMode]);

  return { loyaltyMode, setLoyaltyMode, toggleLoyaltyMode };
}
