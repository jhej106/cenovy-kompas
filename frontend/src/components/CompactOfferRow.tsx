import { Bookmark, CreditCard } from 'lucide-react';
import { memo } from 'react';
import { useI18n } from '../i18n/I18nContext';
import type { ChainId, ChainInfo, OfferItem } from '../types';
import {
  formatCounted,
  formatCzk,
  formatPackageSize,
  formatUnitCzk,
  getChainBadgeStyle,
  getEffectivePrice,
  getEffectiveRating,
  getEffectiveUnitPrice,
  sanitizeDisplayText,
} from '../utils/formatters';
import { triggerHaptic } from '../utils/tactile';
import { MorphingIcon, RippleSurface } from './MotionPrimitives';
import { RatingBadge } from './RatingBadge';

interface CompactOfferRowProps {
  offer: OfferItem;
  extraChains?: ChainId[];
  chainsMap: Map<ChainId, ChainInfo>;
  loyaltyMode: boolean;
  isWatched: boolean;
  staggerIndex?: number;
  staggerWave?: number;
  onToggleWatch: (productId: string, suggestedTarget: number) => void;
  onSelectProduct: (productId: string, preferredZoneId: string) => void;
}

/**
 * Kompaktní řádkový režim V2: jednotný px-4, Ripple Effect (#7), viditelná záložka i na mobilu (44×44)
 * a správné české skloňování obchodů.
 */
export const CompactOfferRow = memo(function CompactOfferRow({
  offer,
  extraChains = [],
  chainsMap,
  loyaltyMode,
  isWatched,
  staggerIndex,
  staggerWave = 0,
  onToggleWatch,
  onSelectProduct,
}: CompactOfferRowProps) {
  const { lang, t } = useI18n();
  const effPrice = getEffectivePrice(offer, loyaltyMode);
  const effUnit = getEffectiveUnitPrice(offer, loyaltyMode);
  const effRating = getEffectiveRating(offer, loyaltyMode);
  const chain = chainsMap.get(offer.chain_id);
  const badgeStyle = getChainBadgeStyle(offer.chain_id, chain?.accent_color);
  const totalChains = 1 + extraChains.length;
  const loyaltyProgramLabel =
    (offer.loyalty_only || (loyaltyMode && offer.loyalty_price_czk !== null)) &&
    chain?.loyalty_program_name
      ? chain.loyalty_program_name
      : null;

  const packLabel = formatPackageSize(
    offer.package_size,
    offer.package_unit,
    offer.is_per_100g,
    lang
  );

  const metaParts: string[] = [packLabel];
  if (totalChains > 1) {
    metaParts.push(
      formatCounted(totalChains, lang, ['obchod', 'obchody', 'obchodů'], ['store', 'stores'])
    );
  }
  if (effRating.is_yearly_low) {
    metaParts.push(t.yearlyLowBadge);
  }
  if (offer.min_quantity > 1) {
    metaParts.push(t.minQuantityBadge.replace('{qty}', String(offer.min_quantity)));
  }

  const shouldStagger = staggerIndex !== undefined && staggerIndex < 12;
  const staggerCls = shouldStagger
    ? staggerWave % 2 === 1
      ? 'v2-stagger-in-b'
      : 'v2-stagger-in-a'
    : '';

  return (
    <div
      data-offer-row="true"
      style={
        shouldStagger
          ? ({ '--stagger-idx': staggerIndex } as React.CSSProperties)
          : undefined
      }
      className={`v2-cv-row ${staggerCls}`}
    >
      <RippleSurface
        onClick={() => onSelectProduct(offer.product_id, offer.price_zone_id)}
        className="group flex min-h-[60px] min-w-0 cursor-pointer select-none items-center justify-between gap-2.5 px-4 py-3 transition-colors hover:bg-neutral-50 active:bg-neutral-100/80 dark:hover:bg-neutral-900/70 dark:active:bg-neutral-800/60"
      >
        <div className="relative z-10 flex min-w-0 flex-1 items-center gap-2.5">
          <span
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[9px] font-bold tracking-tight ring-1 ring-black/10"
            style={badgeStyle}
            title={chain?.name ?? offer.chain_id}
          >
            {chain?.short_code ?? 'OB'}
          </span>
          <div className="min-w-0 flex-1">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectProduct(offer.product_id, offer.price_zone_id);
              }}
              className="block w-full truncate text-left text-sm font-medium text-neutral-950 group-hover:underline focus:outline-none focus-visible:underline dark:text-neutral-100"
            >
              {sanitizeDisplayText(offer.canonical_name)}
            </button>
            <p className="truncate text-[11px] text-neutral-600 dark:text-neutral-400">
              {metaParts.join(' · ')}
            </p>
          </div>
        </div>

        <div className="relative z-10 flex shrink-0 items-center gap-2 sm:gap-3">
          <div className="text-right">
            <p className="flex items-center justify-end gap-1 text-sm font-bold tabular-nums text-neutral-950 dark:text-neutral-50">
              {loyaltyProgramLabel && (
                <span
                  title={`${t.withLoyaltyPrefix} ${loyaltyProgramLabel}`}
                  className="text-neutral-600 dark:text-neutral-400"
                >
                  <CreditCard className="h-3 w-3" />
                </span>
              )}
              {totalChains > 1 && (
                <span className="text-[11px] font-normal text-neutral-600 dark:text-neutral-400">
                  {t.fromPricePrefix}
                </span>
              )}
              <span>{formatCzk(effPrice, lang)}</span>
            </p>
            <p className="font-mono text-[11px] tabular-nums text-neutral-600 dark:text-neutral-400">
              {formatUnitCzk(effUnit, offer.base_unit, lang)}
            </p>
          </div>

          <RatingBadge rating={effRating} square />

          <button
            type="button"
            data-watch-toggle="true"
            onClick={(e) => {
              e.stopPropagation();
              triggerHaptic(8);
              onToggleWatch(offer.product_id, effPrice);
            }}
            aria-label={isWatched ? t.watchRemoveAria : t.watchAddAria}
            className={`tactile-press -m-2 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg ${
              isWatched
                ? 'text-neutral-950 dark:text-white'
                : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-500 dark:hover:text-neutral-200'
            }`}
          >
            <MorphingIcon
              active={isWatched}
              className="h-4 w-4"
              inactiveIcon={<Bookmark className="h-4 w-4" />}
              activeIcon={<Bookmark className="h-4 w-4 fill-current" />}
            />
          </button>
        </div>
      </RippleSurface>
    </div>
  );
});
