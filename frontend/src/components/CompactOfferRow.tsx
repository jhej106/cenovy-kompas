import { Bookmark, CreditCard } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import type { ChainId, ChainInfo, OfferItem } from '../types';
import {
  formatCzk,
  formatPackageSize,
  formatUnitCzk,
  getChainBadgeStyle,
  getEffectivePrice,
  getEffectiveRating,
  getEffectiveUnitPrice,
} from '../utils/formatters';
import { RatingBadge } from './RatingBadge';
import { triggerHaptic } from '../utils/tactile';

interface CompactOfferRowProps {
  offer: OfferItem;
  extraChains?: ChainId[];
  chainsMap: Map<ChainId, ChainInfo>;
  loyaltyMode: boolean;
  isWatched: boolean;
  onToggleWatch: (productId: string, suggestedTarget: number) => void;
  onSelectProduct: (productId: string, preferredZoneId: string) => void;
}

/**
 * Ultra-čistý kompaktní řádkový režim (v1.7 / V2) pro rychlé projetí 8–10 nabídek najednou na mobilu.
 */
export function CompactOfferRow({
  offer,
  extraChains = [],
  chainsMap,
  loyaltyMode,
  isWatched,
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
    metaParts.push(`${totalChains} ${t.storesShortWord}`);
  }
  if (effRating.is_yearly_low) {
    metaParts.push(t.yearlyLowBadge);
  }
  if (offer.min_quantity > 1) {
    metaParts.push(t.minQuantityBadge.replace('{qty}', String(offer.min_quantity)));
  }

  return (
    <div
      onClick={() => onSelectProduct(offer.product_id, offer.price_zone_id)}
      className="group flex min-w-0 cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 transition-colors hover:bg-neutral-50 active:bg-neutral-100/80 dark:hover:bg-neutral-900/70 dark:active:bg-neutral-800/60"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <span
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[9px] font-bold tracking-tight ring-1 ring-black/10"
          style={badgeStyle}
          title={chain?.name ?? offer.chain_id}
        >
          {chain?.short_code ?? 'OB'}
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-neutral-950 group-hover:underline dark:text-neutral-100">
            {offer.canonical_name}
          </p>
          <p className="truncate text-[11px] text-neutral-500 dark:text-neutral-400">
            {metaParts.join(' · ')}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
        <div className="text-right">
          <p className="flex items-center justify-end gap-1 text-sm font-bold tabular-nums text-neutral-950 dark:text-neutral-50">
            {loyaltyProgramLabel && (
              <span
                title={`${t.withLoyaltyPrefix} ${loyaltyProgramLabel}`}
                className="text-neutral-400 dark:text-neutral-500"
              >
                <CreditCard className="h-3 w-3" />
              </span>
            )}
            {totalChains > 1 && (
              <span className="text-[11px] font-normal text-neutral-400">
                {t.fromPricePrefix}
              </span>
            )}
            <span>{formatCzk(effPrice, lang)}</span>
          </p>
          <p className="font-mono text-[11px] tabular-nums text-neutral-500 dark:text-neutral-400">
            {formatUnitCzk(effUnit, offer.base_unit, lang)}
          </p>
        </div>

        <RatingBadge rating={effRating} square />

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            triggerHaptic(8);
            onToggleWatch(offer.product_id, effPrice);
          }}
          aria-label={isWatched ? t.watchRemoveAria : t.watchAddAria}
          className={`tactile-press hidden rounded-md p-1 sm:inline-flex ${
            isWatched
              ? 'text-neutral-950 dark:text-white'
              : 'text-neutral-300 hover:text-neutral-700 dark:text-neutral-600 dark:hover:text-neutral-300'
          }`}
        >
          <Bookmark className={`h-3.5 w-3.5 ${isWatched ? 'fill-current' : ''}`} />
        </button>
      </div>
    </div>
  );
}
