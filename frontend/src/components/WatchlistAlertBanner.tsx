import { BellRing, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { WatchlistHitSummary } from '../hooks/useWatchlistNotifications';
import { useI18n } from '../i18n/I18nContext';
import { formatCzk, pluralizeCz, sanitizeDisplayText } from '../utils/formatters';
import { RippleJellyButton, SmoothAccordion } from './MotionPrimitives';

interface WatchlistAlertBannerProps {
  isOpen: boolean;
  hits: WatchlistHitSummary[];
  onSelectProduct: (productId: string, preferredZoneId: string) => void;
  onOpenWatchlist: () => void;
  onDismiss: () => void;
}

/**
 * Zelený banner „produkty pod cílovou cenou“ s plynulým #14 Accordion Smooth
 * (zabraňuje tvrdému skoku celé stránky při přepínání přepínače Věrnostní).
 */
export function WatchlistAlertBanner({
  isOpen,
  hits,
  onSelectProduct,
  onOpenWatchlist,
  onDismiss,
}: WatchlistAlertBannerProps) {
  const { lang, t } = useI18n();
  const [cachedHits, setCachedHits] = useState<WatchlistHitSummary[]>(hits);

  useEffect(() => {
    if (hits.length > 0) {
      setCachedHits(hits);
    }
  }, [hits]);

  const activeHits = hits.length > 0 ? hits : cachedHits;
  if (activeHits.length === 0 && !isOpen) return null;

  const productsWord = pluralizeCz(activeHits.length, 'produkt', 'produkty', 'produktů');
  const heading =
    activeHits.length === 1
      ? t.watchlistBannerTitleSingle
      : t.watchlistBannerTitleMulti
          .replace('{count}', String(activeHits.length))
          .replace('{productsWord}', productsWord);

  return (
    <SmoothAccordion open={isOpen} id="watchlist-price-drop-accordion">
      <div className="px-0.5 pb-4 pt-0.5">
        <div
          id="watchlist-price-drop-banner"
          role="status"
          aria-hidden={!isOpen}
          className={`rounded-xl border border-emerald-300 bg-emerald-50/90 px-4 py-3 text-xs text-emerald-950 dark:border-emerald-800/80 dark:bg-emerald-950/45 dark:text-emerald-100 ${
            isOpen ? 'v2-pulse-glow-emerald' : ''
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <BellRing className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
                <span className="font-bold">{heading}</span>
                <button
                  type="button"
                  tabIndex={isOpen ? 0 : -1}
                  onClick={onOpenWatchlist}
                  className="v2-hover-underline font-semibold text-emerald-800 dark:text-emerald-300"
                >
                  {t.watchlistBannerOpenBtn}
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {activeHits.slice(0, 4).map((hit) => (
                  <RippleJellyButton
                    key={hit.product_id}
                    type="button"
                    tabIndex={isOpen ? 0 : -1}
                    onClick={() =>
                      onSelectProduct(hit.product_id, hit.preferred_zone_id)
                    }
                    className="min-h-[36px] max-w-full rounded-lg border border-emerald-300 bg-white px-2.5 text-[11px] font-semibold text-emerald-950 hover:border-emerald-600 dark:border-emerald-800 dark:bg-[#141414] dark:text-emerald-200"
                  >
                    <span className="max-w-[160px] truncate">
                      {sanitizeDisplayText(hit.canonical_name)}
                    </span>
                    <span className="font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                      {formatCzk(hit.best_price_czk, lang)}
                    </span>
                    <span className="text-[10px] text-neutral-600 dark:text-neutral-400">
                      ({hit.chain_name})
                    </span>
                  </RippleJellyButton>
                ))}
              </div>
            </div>

            <button
              type="button"
              tabIndex={isOpen ? 0 : -1}
              onClick={onDismiss}
              aria-label={t.watchlistBannerDismissAria}
              className="tactile-press inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-emerald-800 hover:bg-emerald-100 dark:text-emerald-300 dark:hover:bg-emerald-900/50"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </SmoothAccordion>
  );
}
