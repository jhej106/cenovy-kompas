import { BellRing, X } from 'lucide-react';
import type { WatchlistHitSummary } from '../hooks/useWatchlistNotifications';
import { useI18n } from '../i18n/I18nContext';
import { formatCzk } from '../utils/formatters';

interface WatchlistAlertBannerProps {
  hits: WatchlistHitSummary[];
  onSelectProduct: (productId: string, preferredZoneId: string) => void;
  onOpenWatchlist: () => void;
  onDismiss: () => void;
}

export function WatchlistAlertBanner({
  hits,
  onSelectProduct,
  onOpenWatchlist,
  onDismiss,
}: WatchlistAlertBannerProps) {
  const { lang, t } = useI18n();

  if (hits.length === 0) return null;

  const heading =
    hits.length === 1
      ? t.watchlistBannerTitleSingle
      : t.watchlistBannerTitleMulti.replace('{count}', String(hits.length));

  return (
    <div
      id="watchlist-price-drop-banner"
      role="status"
      className="rounded-2xl border border-emerald-300 bg-emerald-50/90 px-4 py-3 text-xs text-emerald-950 shadow-sm dark:border-emerald-800/80 dark:bg-emerald-950/40 dark:text-emerald-100"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <BellRing className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
            <span className="font-bold">{heading}</span>
            <button
              type="button"
              onClick={onOpenWatchlist}
              className="font-semibold text-emerald-800 underline hover:no-underline dark:text-emerald-300"
            >
              {t.watchlistBannerOpenBtn}
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {hits.slice(0, 4).map((hit) => (
              <button
                key={hit.product_id}
                type="button"
                onClick={() =>
                  onSelectProduct(hit.product_id, hit.preferred_zone_id)
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-950 transition hover:border-emerald-600 dark:border-emerald-800 dark:bg-neutral-900 dark:text-emerald-200"
              >
                <span className="max-w-[180px] truncate">{hit.canonical_name}</span>
                <span className="font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                  {formatCzk(hit.best_price_czk, lang)}
                </span>
                <span className="text-[10px] text-neutral-500 dark:text-neutral-400">
                  ({hit.chain_name})
                </span>
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          aria-label={t.watchlistBannerDismissAria}
          className="rounded-lg p-1 text-emerald-700 hover:bg-emerald-100 dark:text-emerald-300 dark:hover:bg-emerald-900/50"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
