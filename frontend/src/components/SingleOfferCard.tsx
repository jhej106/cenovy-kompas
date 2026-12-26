import { ArrowDownRight, Bookmark, Scale } from 'lucide-react';
import { getCategoryLabel } from '../constants/categories';
import { useI18n } from '../i18n/I18nContext';
import type { ChainInfo, OfferItem, PriceZoneInfo } from '../types';
import {
  formatCzk,
  formatPackageSize,
  formatUnitCzk,
  formatValidityUntil,
  getEffectivePrice,
  getEffectiveRating,
  getEffectiveUnitPrice,
} from '../utils/formatters';
import { CategoryVisual } from './GroupedOfferCard';
import { RatingBadge } from './RatingBadge';

interface SingleOfferCardProps {
  offer: OfferItem;
  chain: ChainInfo | undefined;
  zone: PriceZoneInfo | undefined;
  loyaltyMode: boolean;
  openFoodFactsEnabled: boolean;
  isWatched: boolean;
  onToggleWatch: (productId: string, suggestedTarget: number) => void;
  onSelectProduct: (productId: string, preferredZoneId: string) => void;
}

export function SingleOfferCard({
  offer,
  chain,
  zone,
  loyaltyMode,
  openFoodFactsEnabled,
  isWatched,
  onToggleWatch,
  onSelectProduct,
}: SingleOfferCardProps) {
  const { lang, t } = useI18n();
  const effPrice = getEffectivePrice(offer, loyaltyMode);
  const effUnit = getEffectiveUnitPrice(offer, loyaltyMode);
  const effRating = getEffectiveRating(offer, loyaltyMode);

  const med180 = effRating.components?.median_180d_unit_price_czk;
  const dropPct =
    med180 && med180 > effUnit ? Math.round(((med180 - effUnit) / med180) * 100) : null;

  return (
    <article
      onClick={() => onSelectProduct(offer.product_id, offer.price_zone_id)}
      className="group flex cursor-pointer flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-teal-600/70 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-teal-500/60"
    >
      <div>
        <div className="mb-3 flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-800 dark:bg-slate-800 dark:text-slate-100">
              <span
                className="flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-bold text-white"
                style={{ backgroundColor: chain?.accent_color ?? '#475569' }}
              >
                {chain?.short_code ?? 'OB'}
              </span>
              <span>{chain?.name ?? offer.chain_id}</span>
            </span>
            <RatingBadge rating={effRating} compact />
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleWatch(offer.product_id, effPrice);
            }}
            aria-label={isWatched ? t.watchRemoveAria : t.watchAddAria}
            className={`rounded-lg p-1.5 transition ${
              isWatched
                ? 'bg-teal-50 text-teal-700 dark:bg-teal-950/70 dark:text-teal-300'
                : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800'
            }`}
          >
            <Bookmark className={`h-4 w-4 ${isWatched ? 'fill-current' : ''}`} />
          </button>
        </div>

        <div className="flex items-start gap-3">
          <CategoryVisual
            category={offer.category_slug}
            ean={offer.ean_primary}
            openFoodFactsEnabled={openFoodFactsEnabled}
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {getCategoryLabel(offer.category_slug, lang)} ·{' '}
              {formatPackageSize(
                offer.package_size,
                offer.package_unit,
                offer.is_per_100g,
                lang
              )}
              {zone ? ` · ${zone.zone_name}` : ''}
            </p>
            <h3 className="mt-0.5 line-clamp-2 text-sm font-bold text-slate-900 group-hover:text-teal-700 dark:text-white dark:group-hover:text-teal-400">
              {offer.canonical_name}
            </h3>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {offer.is_per_100g && (
            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              {t.pricePer100g}
            </span>
          )}
          {offer.min_quantity > 1 && (
            <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:bg-amber-950/60 dark:text-amber-300">
              {t.minQuantityBadge.replace('{qty}', String(offer.min_quantity))}
            </span>
          )}
          {(offer.loyalty_only || (loyaltyMode && offer.loyalty_price_czk !== null)) &&
            chain && (
              <span className="rounded-md bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800 dark:bg-teal-950/60 dark:text-teal-300">
                {t.withLoyaltyPrefix} {chain.loyalty_program_name}
              </span>
            )}
          {!loyaltyMode &&
            offer.loyalty_price_czk !== null &&
            offer.loyalty_price_czk < offer.price_czk &&
            chain && (
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {t.withLoyaltyPrefix} {chain.loyalty_program_name}:{' '}
                {formatCzk(offer.loyalty_price_czk, lang)}
              </span>
            )}
          {offer.shrinkflation && (
            <span className="inline-flex items-center gap-1 rounded-md bg-amber-100/80 px-2 py-0.5 text-[11px] font-semibold text-amber-950 dark:bg-amber-950/70 dark:text-amber-200">
              <Scale className="h-3 w-3" />
              <span>
                -{offer.shrinkflation.size_drop_pct} {t.shrinkflationShortSuffix}
              </span>
            </span>
          )}
        </div>
      </div>

      <div className="mt-4 flex items-end justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
        <div>
          <span className="text-xl font-extrabold tabular-nums text-slate-900 dark:text-white">
            {formatCzk(effPrice, lang)}
          </span>
          <p className="text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300">
            {formatUnitCzk(effUnit, offer.base_unit, lang)}
          </p>
        </div>
        <div className="text-right">
          {dropPct !== null && dropPct > 0 && (
            <span className="inline-flex items-center gap-0.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
              <ArrowDownRight className="h-3.5 w-3.5" />-{dropPct} {t.below6mMedianSuffix}
            </span>
          )}
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {formatValidityUntil(offer.valid_to, lang)}
          </p>
        </div>
      </div>
    </article>
  );
}
