import { useCallback, useState } from 'react';
import { STORAGE_KEYS } from '../constants/categories';
import type { Language } from '../i18n/translations';
import { TRANSLATIONS } from '../i18n/translations';
import { formatCzk } from '../utils/formatters';

const NOTIFIED_HITS_KEY = 'kompas_notified_hits_v1';

export interface WatchlistHitSummary {
  product_id: string;
  canonical_name: string;
  best_price_czk: number;
  target_price_czk: number;
  chain_name: string;
  preferred_zone_id: string;
}

function readNotifiedKeys(): Set<string> {
  try {
    const raw = window.localStorage.getItem(NOTIFIED_HITS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((x): x is string => typeof x === 'string'));
    }
  } catch {
    // Ignorováno
  }
  return new Set();
}

function saveNotifiedKeys(keys: Set<string>): void {
  try {
    // Uchováváme max 150 posledních záznamů, aby localStorage zbytečně nerostl
    const trimmed = Array.from(keys).slice(-150);
    window.localStorage.setItem(NOTIFIED_HITS_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignorováno
  }
}

export function useWatchlistNotifications() {
  const supported =
    typeof window !== 'undefined' && typeof window.Notification !== 'undefined';

  const [permission, setPermission] = useState<NotificationPermission>(() =>
    supported ? window.Notification.permission : 'denied'
  );

  const [enabled, setEnabledState] = useState<boolean>(() => {
    if (!supported) return false;
    try {
      return (
        window.localStorage.getItem(STORAGE_KEYS.WATCHLIST_NOTIFICATIONS) === 'true' &&
        window.Notification.permission === 'granted'
      );
    } catch {
      return false;
    }
  });

  const enableNotifications = useCallback(async (): Promise<{
    ok: boolean;
    denied?: boolean;
  }> => {
    if (!supported) {
      return { ok: false };
    }
    try {
      const result =
        window.Notification.permission === 'granted'
          ? 'granted'
          : await window.Notification.requestPermission();
      setPermission(result);
      if (result === 'granted') {
        setEnabledState(true);
        window.localStorage.setItem(STORAGE_KEYS.WATCHLIST_NOTIFICATIONS, 'true');
        return { ok: true };
      }
      setEnabledState(false);
      window.localStorage.setItem(STORAGE_KEYS.WATCHLIST_NOTIFICATIONS, 'false');
      return { ok: false, denied: result === 'denied' };
    } catch {
      return { ok: false };
    }
  }, [supported]);

  const disableNotifications = useCallback(() => {
    setEnabledState(false);
    try {
      window.localStorage.setItem(STORAGE_KEYS.WATCHLIST_NOTIFICATIONS, 'false');
    } catch {
      // Ignorováno
    }
  }, []);

  const notifyHits = useCallback(
    async (hits: WatchlistHitSummary[], asOfDate: string, lang: Language) => {
      if (!supported || !enabled || window.Notification.permission !== 'granted') {
        return;
      }
      if (hits.length === 0) return;

      const alreadyNotified = readNotifiedKeys();
      const freshHits = hits.filter((hit) => {
        const key = `${asOfDate}:${hit.product_id}:${hit.best_price_czk.toFixed(2)}`;
        return !alreadyNotified.has(key);
      });

      if (freshHits.length === 0) return;

      for (const hit of freshHits) {
        alreadyNotified.add(
          `${asOfDate}:${hit.product_id}:${hit.best_price_czk.toFixed(2)}`
        );
      }
      saveNotifiedKeys(alreadyNotified);

      const t = TRANSLATIONS[lang];
      const title = t.notifSystemTitle;
      const body =
        freshHits.length === 1
          ? t.notifSystemBodySingle
              .replace('{name}', freshHits[0].canonical_name)
              .replace('{price}', formatCzk(freshHits[0].best_price_czk, lang))
              .replace('{chain}', freshHits[0].chain_name)
          : t.notifSystemBodyMulti
              .replace('{count}', String(freshHits.length))
              .replace('{first}', freshHits[0].canonical_name)
              .replace('{price}', formatCzk(freshHits[0].best_price_czk, lang));

      const base = import.meta.env.BASE_URL || './';
      const iconUrl = `${base.endsWith('/') ? base : `${base}/`}icons/icon-192.png`;

      try {
        if ('serviceWorker' in navigator) {
          const reg = await navigator.serviceWorker.getRegistration();
          if (reg && typeof reg.showNotification === 'function') {
            await reg.showNotification(title, {
              body,
              icon: iconUrl,
              tag: `kompas-watchlist-${asOfDate}`,
            });
            return;
          }
        }
        new window.Notification(title, {
          body,
          icon: iconUrl,
          tag: `kompas-watchlist-${asOfDate}`,
        });
      } catch {
        // Některé mobilní prohlížeče (např. iOS Safari mimo nainstalovanou PWA)
        // nepodporují přímý konstruktor Notification – uživatel stále uvidí horní banner.
      }
    },
    [enabled, supported]
  );

  return {
    supported,
    permission,
    enabled,
    enableNotifications,
    disableNotifications,
    notifyHits,
  };
}
