import {
  Apple,
  ArrowDownRight,
  Beef,
  Bookmark,
  ChevronDown,
  Coffee,
  Croissant,
  CupSoda,
  Milk,
  Package,
  Scale,
  Snowflake,
  Sparkles,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { getCategoryLabel } from '../constants/categories';
import { useI18n } from '../i18n/I18nContext';
import type {
  CategorySlug,
  ChainId,
  ChainInfo,
  GroupedProductOffer,
  OfferItem,
} from '../types';
import {
  formatCzk,
  formatPackageSize,
  formatUnitCzk,
  formatValidityUntil,
  getEffectivePrice,
  getEffectiveRating,
  getEffectiveUnitPrice,
} from '../utils/formatters';
import { RatingBadge } from './RatingBadge';

const offPhotoCache = new Map<string, string | null>();

export function useOpenFoodFactsImage(ean: string | null, enabled: boolean): string | null {
  const [url, setUrl] = useState<string | null>(() =>
    ean && enabled && offPhotoCache.has(ean) ? (offPhotoCache.get(ean) ?? null) : null
  );

  useEffect(() => {
    if (!enabled || !ean) {
      setUrl(null);
      return;
    }
    if (offPhotoCache.has(ean)) {
      setUrl(offPhotoCache.get(ean) ?? null);
      return;
    }
    let cancelled = false;
    fetch(
      `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(ean)}.json?fields=image_front_small_url`
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const img =
          typeof data?.product?.image_front_small_url === 'string' &&
          data.product.image_front_small_url.includes('openfoodfacts.org')
            ? data.product.image_front_small_url
            : null;
        offPhotoCache.set(ean, img);
        if (!cancelled) setUrl(img);
      })
      .catch(() => {
        offPhotoCache.set(ean, null);
      });

    return () => {
      cancelled = true;
    };
  }, [ean, enabled]);

  return url;
}

export function CategoryVisual({
  category,
  ean,
  openFoodFactsEnabled,
}: {
  category: CategorySlug;
  ean: string | null;
  openFoodFactsEnabled: boolean;
}) {
  const { lang } = useI18n();
  const offImageUrl = useOpenFoodFactsImage(ean, openFoodFactsEnabled);

  if (openFoodFactsEnabled && offImageUrl) {
    return (
      <div className="flex flex-col items-center gap-1">
        <img
          src={offImageUrl}
          alt=""
          loading="lazy"
          className="h-12 w-12 rounded-xl border border-slate-200 bg-white object-contain p-1 dark:border-slate-700"
        />
        <span className="text-[9px] leading-tight text-slate-400">
          ODbL / CC-BY-SA 3.0
        </span>
      </div>
    );
  }

  const iconClass = 'h-5 w-5 text-teal-700 dark:text-teal-400';
  let iconNode = <Package className={iconClass} />;
  if (category === 'dairy') iconNode = <Milk className={iconClass} />;
  else if (category === 'bakery') iconNode = <Croissant className={iconClass} />;
  else if (category === 'beverages') iconNode = <CupSoda className={iconClass} />;
  else if (category === 'meat') iconNode = <Beef className={iconClass} />;
  else if (category === 'produce') iconNode = <Apple className={iconClass} />;
  else if (category === 'pantry') iconNode = <Coffee className={iconClass} />;
  else if (category === 'drugstore') iconNode = <Sparkles className={iconClass} />;
  else if (category === 'frozen') iconNode = <Snowflake className={iconClass} />;

  return (
    <div
      title={getCategoryLabel(category, lang)}
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800"
    >
      {iconNode}
    </div>
  );
}

interface GroupedOfferCardProps {
  group: GroupedProductOffer;
  chainsMap: Map<ChainId, ChainInfo>;
  loyaltyMode: boolean;
  openFoodFactsEnabled: boolean;
  isWatched: boolean;
  onToggleWatch: (productId: string, suggestedTarget: number) => void;
  onSelectProduct: (productId: string, preferredZoneId: string) => void;
}

export function GroupedOfferCard({
  group,
  chainsMap,
  loyaltyMode,
  openFoodFactsEnabled,
  isWatched,
  onToggleWatch,
  onSelectProduct,
}: GroupedOfferCardProps) {
  const { lang, t } = useI18n();
  const [storesExpanded, setStoresExpanded] = useState(false);

  const best = group.best_offer;
  const bestPrice = getEffectivePrice(best, loyaltyMode);
  const bestUnitPrice = getEffectiveUnitPrice(best, loyaltyMode);
  const bestRating = getEffectiveRating(best, loyaltyMode);
  const bestChain = chainsMap.get(best.chain_id);

  // Vybereme nejlepší nabídku za každý unikátní řetězec v této skupině
  const bestPerChain: OfferItem[] = [];
  const seenChains = new Set<ChainId>();
  for (const offer of group.offers) {
    if (!seenChains.has(offer.chain_id)) {
      seenChains.add(offer.chain_id);
      bestPerChain.push(offer);
    }
  }

  const med180 = bestRating.components?.median_180d_unit_price_czk;
  const dropPct =
    med180 && med180 > bestUnitPrice
      ? Math.round(((med180 - bestUnitPrice) / med180) * 100)
      : null;

  return (
    <article
      onClick={() => onSelectProduct(group.product_id, best.price_zone_id)}
      className="group relative flex cursor-pointer flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-teal-600/70 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-teal-500/60"
    >
      <div>
        {/* Horní lišta: Rating + tlačítko Watchlist */}
        <div className="mb-3 flex items-start justify-between gap-2">
          <RatingBadge rating={bestRating} />
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleWatch(group.product_id, bestPrice);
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

        {/* Ikona kategorie + název a gramáž */}
        <div className="flex items-start gap-3">
          <CategoryVisual
            category={group.category_slug}
            ean={group.ean_primary}
            openFoodFactsEnabled={openFoodFactsEnabled}
          />
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {getCategoryLabel(group.category_slug, lang)} ·{' '}
              {formatPackageSize(
                best.package_size,
                best.package_unit,
                best.is_per_100g,
                lang
              )}
            </p>
            <h3 className="mt-0.5 line-clamp-2 text-sm font-bold text-slate-900 group-hover:text-teal-700 dark:text-white dark:group-hover:text-teal-400">
              {group.canonical_name}
            </h3>
          </div>
        </div>

        {/* Podmínky akce a faktická upozornění */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {best.is_per_100g && (
            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              {t.pricePer100g}
            </span>
          )}
          {best.min_quantity > 1 && (
            <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:bg-amber-950/60 dark:text-amber-300">
              {t.minQuantityBadge.replace('{qty}', String(best.min_quantity))}
            </span>
          )}
          {(best.loyalty_only || (loyaltyMode && best.loyalty_price_czk !== null)) &&
            bestChain && (
              <span className="rounded-md bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800 dark:bg-teal-950/60 dark:text-teal-300">
                {t.withLoyaltyPrefix} {bestChain.loyalty_program_name}
              </span>
            )}
          {group.has_shrinkflation && (
            <span className="inline-flex items-center gap-1 rounded-md bg-amber-100/80 px-2 py-0.5 text-[11px] font-semibold text-amber-950 dark:bg-amber-950/70 dark:text-amber-200">
              <Scale className="h-3 w-3" />
              <span>{t.shrinkflationBadge}</span>
            </span>
          )}
        </div>
      </div>

      {/* Spodní blok: Nejlepší cena + výbalný rozklik všech obchodů */}
      <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {bestPerChain.length > 1 ? t.fromPricePrefix : ''}
            </span>
            <span className="text-xl font-extrabold tabular-nums text-slate-900 dark:text-white">
              {formatCzk(bestPrice, lang)}
            </span>
            <p className="text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300">
              {formatUnitCzk(bestUnitPrice, group.base_unit, lang)}
            </p>
          </div>

          <div className="text-right">
            {dropPct !== null && dropPct > 0 && (
              <span className="inline-flex items-center gap-0.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                <ArrowDownRight className="h-3.5 w-3.5" />-{dropPct}{' '}
                {t.below6mMedianSuffix}
              </span>
            )}
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {formatValidityUntil(best.valid_to, lang)}
            </p>
          </div>
        </div>

        {/* Nejlevnější řetězec + tlačítko pro rozbalení ostatních obchodů */}
        <div className="mt-2.5 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
            <span
              className="flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-bold text-white"
              style={{ backgroundColor: bestChain?.accent_color ?? '#475569' }}
            >
              {bestChain?.short_code ?? best.chain_id.slice(0, 2).toUpperCase()}
            </span>
            <span>
              {t.cheapestPrefix} {bestChain?.name ?? best.chain_id}
            </span>
          </span>

          {bestPerChain.length > 1 && (
            <button
              type="button"
              aria-expanded={storesExpanded}
              onClick={(e) => {
                e.stopPropagation();
                setStoresExpanded((prev) => !prev);
              }}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-teal-700 transition hover:bg-teal-50 dark:text-teal-400 dark:hover:bg-teal-950/50"
            >
              <span>
                {t.allStoresBtn} ({bestPerChain.length})
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-200 ${
                  storesExpanded ? 'rotate-180' : ''
                }`}
              />
            </button>
          )}
        </div>

        {storesExpanded && bestPerChain.length > 1 && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="mt-2 flex flex-wrap items-center gap-1.5 rounded-xl bg-slate-50 p-2 dark:bg-slate-800/70"
          >
            {bestPerChain.map((offer) => {
              const chain = chainsMap.get(offer.chain_id);
              const effPrice = getEffectivePrice(offer, loyaltyMode);
              return (
                <button
                  key={offer.offer_id}
                  type="button"
                  onClick={() => onSelectProduct(group.product_id, offer.price_zone_id)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold tabular-nums text-slate-700 transition hover:border-teal-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <span
                    className="flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-bold text-white"
                    style={{ backgroundColor: chain?.accent_color ?? '#475569' }}
                  >
                    {chain?.short_code ?? offer.chain_id.slice(0, 2).toUpperCase()}
                  </span>
                  <span>{chain?.name ?? offer.chain_id}:</span>
                  <span className="font-bold">{formatCzk(effPrice, lang)}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </article>
  );
}
