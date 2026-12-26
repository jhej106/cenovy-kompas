import { useI18n } from '../i18n/I18nContext';
import type { ChainId, ChainInfo, OfferItem, PriceZoneInfo } from '../types';
import {
  formatCzk,
  formatPackageSize,
  formatUnitCzk,
  formatValidityUntil,
  getEffectiveRating,
  getEffectiveUnitPrice,
} from '../utils/formatters';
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
      <p className="text-xs text-slate-500 dark:text-slate-400">{t.compareEmpty}</p>
    );
  }

  const activeSet = new Set(activeZoneIds);
  const sorted = [...offers].sort(
    (a, b) => getEffectiveUnitPrice(a, loyaltyMode) - getEffectiveUnitPrice(b, loyaltyMode)
  );
  const minUnit = getEffectiveUnitPrice(sorted[0], loyaltyMode);

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-400">
            <tr>
              <th className="px-3 py-2.5">{t.compareColStore}</th>
              <th className="px-3 py-2.5">{t.compareColPackage}</th>
              <th className="px-3 py-2.5">{t.compareColNoCard}</th>
              <th className="px-3 py-2.5">{t.compareColWithCard}</th>
              <th className="px-3 py-2.5">{t.compareColUnitPrice}</th>
              <th className="px-3 py-2.5">{t.compareColRating}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-800 dark:bg-slate-900">
            {sorted.map((offer) => {
              const chain = chainsMap.get(offer.chain_id);
              const zone = zonesMap.get(offer.price_zone_id);
              const effUnit = getEffectiveUnitPrice(offer, loyaltyMode);
              const isCheapest = Math.abs(effUnit - minUnit) < 0.01;
              const isUserZone = activeSet.has(offer.price_zone_id);

              return (
                <tr
                  key={offer.offer_id}
                  onClick={() => onSelectZoneForChart(offer.price_zone_id)}
                  className={`cursor-pointer transition hover:bg-slate-50 dark:hover:bg-slate-800/60 ${
                    isCheapest ? 'bg-emerald-50/40 dark:bg-emerald-950/20' : ''
                  }`}
                >
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-2">
                      <span
                        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] font-bold text-white"
                        style={{ backgroundColor: chain?.accent_color ?? '#475569' }}
                      >
                        {chain?.short_code ?? 'OB'}
                      </span>
                      <div>
                        <span className="font-bold text-slate-900 dark:text-white">
                          {chain?.name ?? offer.chain_id}
                        </span>
                        {isUserZone && (
                          <span className="ml-1.5 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                            {t.yourStoreBadge}
                          </span>
                        )}
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {zone?.zone_name ?? offer.price_zone_id} ·{' '}
                          {formatValidityUntil(offer.valid_to, lang)}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 tabular-nums text-slate-700 dark:text-slate-300">
                    {formatPackageSize(
                      offer.package_size,
                      offer.package_unit,
                      offer.is_per_100g,
                      lang
                    )}
                    {offer.min_quantity > 1 && (
                      <span className="block text-[10px] font-semibold text-amber-700 dark:text-amber-400">
                        {t.buyMinQtySmall.replace('{qty}', String(offer.min_quantity))}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                    {offer.loyalty_only ? t.cardOnlyText : formatCzk(offer.price_czk, lang)}
                  </td>
                  <td className="px-3 py-2.5 font-semibold tabular-nums text-teal-700 dark:text-teal-400">
                    {offer.loyalty_price_czk !== null
                      ? formatCzk(offer.loyalty_price_czk, lang)
                      : '—'}
                  </td>
                  <td className="px-3 py-2.5 font-bold tabular-nums text-slate-900 dark:text-white">
                    {formatUnitCzk(effUnit, offer.base_unit, lang)}
                    {isCheapest && sorted.length > 1 && (
                      <span className="ml-1.5 rounded bg-emerald-700 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        {t.lowestBadge}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2.5">
                    <RatingBadge
                      rating={getEffectiveRating(offer, loyaltyMode)}
                      compact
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
