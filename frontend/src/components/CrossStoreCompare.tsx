import { useI18n } from '../i18n/I18nContext';
import type { ChainId, ChainInfo, OfferItem, PriceZoneInfo } from '../types';
import {
  formatCzk,
  formatPackageSize,
  formatUnitCzk,
  formatValidityUntil,
  getChainBadgeStyle,
  getEffectiveRating,
  getEffectiveUnitPrice,
} from '../utils/formatters';
import { triggerHaptic } from '../utils/tactile';
import { RatingBadge } from './RatingBadge';

interface CrossStoreCompareProps {
  offers: OfferItem[];
  chainsMap: Map<ChainId, ChainInfo>;
  zonesMap: Map<string, PriceZoneInfo>;
  activeZoneIds: string[];
  loyaltyMode: boolean;
  onSelectZoneForChart: (zoneId: string) => void;
}

export function CrossStoreCompare({
  offers,
  chainsMap,
  zonesMap,
  activeZoneIds,
  loyaltyMode,
  onSelectZoneForChart,
}: CrossStoreCompareProps) {
  const { lang, t } = useI18n();

  if (offers.length === 0) {
    return (
      <p className="text-xs text-neutral-600 dark:text-neutral-400">{t.compareEmpty}</p>
    );
  }

  const activeSet = new Set(activeZoneIds);
  const sorted = [...offers].sort(
    (a, b) => getEffectiveUnitPrice(a, loyaltyMode) - getEffectiveUnitPrice(b, loyaltyMode)
  );
  const minUnit = getEffectiveUnitPrice(sorted[0], loyaltyMode);

  return (
    <div className="overflow-hidden rounded-xl border border-neutral-200 dark:border-neutral-800">
      <div className="touch-pan-x overflow-x-auto overscroll-x-contain">
        <table className="w-full min-w-[560px] text-left text-xs">
          <thead className="border-b border-neutral-200 bg-neutral-50 text-[10px] font-semibold uppercase tracking-wider text-neutral-600 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-400">
            <tr>
              <th className="px-3 py-2.5">{t.compareColStore}</th>
              <th className="px-3 py-2.5">{t.compareColPackage}</th>
              <th className="px-3 py-2.5">{t.compareColNoCard}</th>
              <th className="px-3 py-2.5">{t.compareColWithCard}</th>
              <th className="px-3 py-2.5">{t.compareColUnitPrice}</th>
              <th className="px-3 py-2.5">{t.compareColRating}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100 bg-white dark:divide-neutral-800 dark:bg-[#141414]">
            {sorted.map((offer) => {
              const chain = chainsMap.get(offer.chain_id);
              const zone = zonesMap.get(offer.price_zone_id);
              const badgeStyle = getChainBadgeStyle(offer.chain_id, chain?.accent_color);
              const effUnit = getEffectiveUnitPrice(offer, loyaltyMode);
              const isCheapest = Math.abs(effUnit - minUnit) < 0.01;
              const isUserZone = activeSet.has(offer.price_zone_id);

              const selectRow = () => {
                triggerHaptic(5);
                onSelectZoneForChart(offer.price_zone_id);
              };

              return (
                <tr
                  key={offer.offer_id}
                  tabIndex={0}
                  onClick={selectRow}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      selectRow();
                    }
                  }}
                  className={`cursor-pointer transition-colors hover:bg-neutral-50 focus-visible:bg-neutral-100 focus-visible:outline-none active:bg-neutral-100 dark:hover:bg-neutral-900/70 dark:focus-visible:bg-neutral-800/80 dark:active:bg-neutral-800 ${
                    isCheapest ? 'bg-emerald-50/40 dark:bg-emerald-950/20' : ''
                  }`}
                >
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-2">
                      <span
                        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] font-bold tracking-tight ring-1 ring-black/10"
                        style={badgeStyle}
                      >
                        {chain?.short_code ?? 'OB'}
                      </span>
                      <div className="min-w-0">
                        <span className="font-semibold text-neutral-950 dark:text-neutral-100">
                          {chain?.name ?? offer.chain_id}
                        </span>
                        {isUserZone && (
                          <span className="ml-1.5 rounded bg-neutral-200 px-1.5 py-0.5 text-[10px] font-medium text-neutral-800 dark:bg-neutral-800 dark:text-neutral-300">
                            {t.yourStoreBadge}
                          </span>
                        )}
                        <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                          {zone?.zone_name ?? offer.price_zone_id} ·{' '}
                          {formatValidityUntil(offer.valid_to, lang)}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3 font-mono tabular-nums text-neutral-700 dark:text-neutral-300">
                    {formatPackageSize(
                      offer.package_size,
                      offer.package_unit,
                      offer.is_per_100g,
                      lang
                    )}
                    {offer.min_quantity > 1 && (
                      <span className="block font-sans text-[10px] font-medium text-amber-800 dark:text-amber-400">
                        {t.buyMinQtySmall.replace('{qty}', String(offer.min_quantity))}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-3 font-mono font-semibold tabular-nums text-neutral-800 dark:text-neutral-200">
                    {offer.loyalty_only ? t.cardOnlyText : formatCzk(offer.price_czk, lang)}
                  </td>
                  <td className="px-3 py-3 font-mono font-semibold tabular-nums text-neutral-950 dark:text-white">
                    {offer.loyalty_price_czk !== null
                      ? formatCzk(offer.loyalty_price_czk, lang)
                      : '—'}
                  </td>
                  <td className="px-3 py-3 font-mono font-bold tabular-nums text-neutral-950 dark:text-white">
                    {formatUnitCzk(effUnit, offer.base_unit, lang)}
                    {isCheapest && sorted.length > 1 && (
                      <span className="ml-1.5 rounded bg-emerald-700 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-white">
                        {t.lowestBadge}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    <RatingBadge
                      rating={getEffectiveRating(offer, loyaltyMode)}
                      square
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
