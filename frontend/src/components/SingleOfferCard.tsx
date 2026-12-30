import { Bookmark, CreditCard } from 'lucide-react';
import { getCategoryLabel } from '../constants/categories';
import { useI18n } from '../i18n/I18nContext';
import type { ChainInfo, OfferItem, PriceZoneInfo } from '../types';
import {
  formatCzk,
  formatPackageSize,
  formatUnitCzk,
  formatValidityUntil,
  getChainBadgeStyle,
  getEffectivePrice,
  getEffectiveRating,
  getEffectiveUnitPrice,
} from '../utils/formatters';
import { CategoryVisual } from './GroupedOfferCard';
import { RatingBadge } from './RatingBadge';
import { PriceRangeBar } from './TactileControls';
import { triggerHaptic } from '../utils/tactile';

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
  const badgeStyle = getChainBadgeStyle(offer.chain_id, chain?.accent_color);

  const med180 = effRating.components?.median_180d_unit_price_czk;
  const dropPct =
    med180 && med180 > effUnit ? Math.round(((med180 - effUnit) / med180) * 100) : null;

  const loyaltyProgramLabel =
    (offer.loyalty_only || (loyaltyMode && offer.loyalty_price_czk !== null)) &&
    chain?.loyalty_program_name
      ? chain.loyalty_program_name
      : null;

  const microNotes: string[] = [];
  if (effRating.is_yearly_low) microNotes.push(t.yearlyLowBadge);
  if (dropPct !== null && dropPct > 0) {
    microNotes.push(`-${dropPct} ${t.below6mMedianSuffix}`);
  }
  if (offer.is_per_100g) microNotes.push(t.pricePer100g);
  if (offer.min_quantity > 1) {
    microNotes.push(t.minQuantityBadge.replace('{qty}', String(offer.min_quantity)));
  }
  if (offer.shrinkflation) {
    microNotes.push(
      `-${offer.shrinkflation.size_drop_pct} ${t.shrinkflationShortSuffix}`
    );
  }

  const packLabel = formatPackageSize(
    offer.package_size,
    offer.package_unit,
    offer.is_per_100g,
    lang
  );

  return (
    <article
      onClick={() => onSelectProduct(offer.product_id, offer.price_zone_id)}
      className="tactile-card group flex min-w-0 cursor-pointer flex-col justify-between overflow-hidden rounded-xl border border-neutral-200 bg-white p-4 hover:border-neutral-400 dark:border-neutral-800 dark:bg-[#141414] dark:hover:border-neutral-600"
    >
      <div className="min-w-0">
        <div className="flex items-center justify-between gap-2 text-[11px] text-neutral-500 dark:text-neutral-400">
          <span className="truncate">
            {getCategoryLabel(offer.category_slug, lang)}
          </span>
          <div className="flex shrink-0 items-center gap-1.5">
            <span className="font-mono">{packLabel}</span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                triggerHaptic(8);
                onToggleWatch(offer.product_id, effPrice);
              }}
              aria-label={isWatched ? t.watchRemoveAria : t.watchAddAria}
              className={`tactile-press rounded-md p-1 ${
                isWatched
                  ? 'text-neutral-950 dark:text-white'
                  : 'text-neutral-300 hover:text-neutral-700 dark:text-neutral-600 dark:hover:text-neutral-300'
              }`}
            >
              <Bookmark className={`h-3.5 w-3.5 ${isWatched ? 'fill-current' : ''}`} />
            </button>
          </div>
        </div>

        <div className="mt-1.5 flex items-start gap-2.5">
          {openFoodFactsEnabled && (
            <CategoryVisual
              category={offer.category_slug}
              ean={offer.ean_primary}
              openFoodFactsEnabled={openFoodFactsEnabled}
            />
          )}
          <h3 className="line-clamp-2 text-sm font-semibold leading-snug tracking-tight text-neutral-950 dark:text-neutral-50">
            {offer.canonical_name}
          </h3>
        </div>

        <div className="mt-3.5 flex items-end justify-between gap-2">
          <div className="min-w-0">
            <span className="text-xl font-bold tracking-tight tabular-nums text-neutral-950 dark:text-white">
              {formatCzk(effPrice, lang)}
            </span>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
              <p className="font-mono text-xs tabular-nums text-neutral-500 dark:text-neutral-400">
                {formatUnitCzk(effUnit, offer.base_unit, lang)}
              </p>
              {loyaltyProgramLabel && (
                <span
                  title={`${t.withLoyaltyPrefix} ${loyaltyProgramLabel}`}
                  className="inline-flex max-w-full items-center gap-1 rounded border border-neutral-200 bg-neutral-100/80 px-1.5 py-0.5 text-[10px] font-medium leading-none text-neutral-700 dark:border-neutral-700/80 dark:bg-neutral-800/80 dark:text-neutral-300"
                >
                  <CreditCard className="h-2.5 w-2.5 shrink-0" />
                  <span className="truncate">{loyaltyProgramLabel}</span>
                </span>
              )}
            </div>
          </div>

          <div className="flex shrink-0 flex-col items-end">
            <RatingBadge rating={effRating} square />
            {effRating.score !== null && (
              <span className="mt-0.5 font-mono text-[10px] tabular-nums text-neutral-400 dark:text-neutral-500">
                {Math.round(effRating.score)} {t.pointsShort}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="mt-3.5 min-w-0 space-y-2 border-t border-neutral-100 pt-2.5 dark:border-neutral-800/80">
        {microNotes.length > 0 && (
          <p
            className={`text-[11px] leading-snug ${
              effRating.is_yearly_low
                ? 'font-medium text-emerald-700 dark:text-emerald-400'
                : 'text-neutral-500 dark:text-neutral-400'
            }`}
          >
            {microNotes.join(' · ')}
          </p>
        )}

        <PriceRangeBar
          currentUnitPrice={effUnit}
          minUnitPrice={effRating.components?.min_180d_unit_price_czk}
          maxUnitPrice={effRating.components?.max_180d_unit_price_czk}
          medianUnitPrice={effRating.components?.median_180d_unit_price_czk}
          baseUnit={offer.base_unit}
          isYearlyLow={effRating.is_yearly_low}
          lang={lang}
          compact
          tooltipTemplate={t.range6mTooltip}
        />

        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <span
              className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] font-bold tracking-tight ring-1 ring-black/10"
              style={badgeStyle}
            >
              {chain?.short_code ?? 'OB'}
            </span>
            <span className="truncate text-xs font-medium text-neutral-700 dark:text-neutral-300">
              {zone?.zone_name ?? chain?.name ?? offer.chain_id}
            </span>
          </div>
          <span className="shrink-0 text-[11px] text-neutral-400 dark:text-neutral-500">
            {formatValidityUntil(offer.valid_to, lang)}
          </span>
        </div>
      </div>
    </article>
  );
}
