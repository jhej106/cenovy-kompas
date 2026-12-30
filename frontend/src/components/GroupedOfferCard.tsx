import {
  Apple,
  Beef,
  Bookmark,
  ChevronDown,
  Coffee,
  CreditCard,
  Croissant,
  CupSoda,
  Milk,
  Package,
  Snowflake,
  Sparkles,
} from 'lucide-react';
import { memo, useEffect, useState } from 'react';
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
  getChainBadgeStyle,
  getEffectivePrice,
  getEffectiveRating,
  getEffectiveUnitPrice,
  sanitizeDisplayText,
} from '../utils/formatters';
import { handleSpotlightPointerMove, triggerHaptic } from '../utils/tactile';
import { MorphingIcon, SmoothAccordion } from './MotionPrimitives';
import { RatingBadge } from './RatingBadge';
import { PriceRangeBar } from './TactileControls';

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

/**
 * Fixní 40×40 kontejner bez CLS poskakování s automatickým fallbackem při 404 chybě obrázku (UI-14).
 */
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
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [offImageUrl]);

  if (openFoodFactsEnabled && offImageUrl && !imgFailed) {
    return (
      <div
        title="Open Food Facts (ODbL / CC-BY-SA 3.0)"
        className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-neutral-200 bg-white dark:border-neutral-800"
      >
        <img
          src={offImageUrl}
          alt=""
          width={40}
          height={40}
          loading="lazy"
          decoding="async"
          onError={() => {
            if (ean) offPhotoCache.set(ean, null);
            setImgFailed(true);
          }}
          className="h-full w-full object-contain p-0.5"
        />
        <span className="pointer-events-none absolute bottom-0 right-0 rounded-tl bg-black/65 px-1 text-[8px] font-semibold leading-tight text-white">
          CC
        </span>
      </div>
    );
  }

  const iconClass = 'h-4 w-4 text-neutral-600 dark:text-neutral-400';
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
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-neutral-200/80 bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-900"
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
  staggerIndex?: number;
  onToggleWatch: (productId: string, suggestedTarget: number) => void;
  onSelectProduct: (productId: string, preferredZoneId: string) => void;
}

export const GroupedOfferCard = memo(function GroupedOfferCard({
  group,
  chainsMap,
  loyaltyMode,
  openFoodFactsEnabled,
  isWatched,
  staggerIndex,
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

  // Nejlepší nabídka za každý unikátní řetězec v této skupině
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
    med180 && med180 > bestUnitPrice && bestUnitPrice > 0
      ? Math.round(((med180 - bestUnitPrice) / med180) * 100)
      : null;

  const loyaltyProgramLabel =
    (best.loyalty_only || (loyaltyMode && best.loyalty_price_czk !== null)) &&
    bestChain?.loyalty_program_name
      ? bestChain.loyalty_program_name
      : null;

  const microNotes: string[] = [];
  if (bestRating.is_yearly_low) microNotes.push(t.yearlyLowBadge);
  if (dropPct !== null && dropPct > 0) {
    microNotes.push(`-${dropPct}${t.below6mMedianSuffix}`);
  }
  if (best.is_per_100g) microNotes.push(t.pricePer100g);
  if (best.min_quantity > 1) {
    microNotes.push(t.minQuantityBadge.replace('{qty}', String(best.min_quantity)));
  }
  if (best.shrinkflation) {
    microNotes.push(
      `-${best.shrinkflation.size_drop_pct}${t.shrinkflationShortSuffix}`
    );
  }

  const packLabel = formatPackageSize(
    best.package_size,
    best.package_unit,
    best.is_per_100g,
    lang
  );
  const displayName = sanitizeDisplayText(group.canonical_name);
  const shouldStagger = staggerIndex !== undefined && staggerIndex < 12;

  return (
    <article
      data-offer-card="true"
      onClick={() => onSelectProduct(group.product_id, best.price_zone_id)}
      onPointerMove={handleSpotlightPointerMove}
      style={
        shouldStagger
          ? ({ '--stagger-idx': staggerIndex } as React.CSSProperties)
          : undefined
      }
      className={`tactile-card v2-spotlight-card v2-cv-card group flex min-w-0 cursor-pointer flex-col justify-between rounded-xl border border-neutral-200 bg-white p-4 hover:border-neutral-400 dark:border-neutral-800 dark:bg-[#141414] dark:hover:border-neutral-600 ${
        shouldStagger ? 'v2-stagger-in' : ''
      }`}
    >
      <div className="relative z-10 min-w-0">
        {/* 1. Úroveň: Kategorie + gramáž vlevo, 44x44 dotyková záložka vpravo */}
        <div className="flex items-center justify-between gap-2 text-[11px] text-neutral-600 dark:text-neutral-400">
          <span className="min-w-0 truncate">
            {getCategoryLabel(group.category_slug, lang)}
          </span>
          <div className="flex shrink-0 items-center gap-1">
            <span className="font-mono text-neutral-600 dark:text-neutral-400">
              {packLabel}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                triggerHaptic(8);
                onToggleWatch(group.product_id, bestPrice);
              }}
              aria-label={isWatched ? t.watchRemoveAria : t.watchAddAria}
              className={`tactile-press -m-2.5 flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg ${
                isWatched
                  ? 'text-neutral-950 dark:text-white'
                  : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-500 dark:hover:text-neutral-200'
              }`}
            >
              <MorphingIcon
                active={isWatched}
                className="h-3.5 w-3.5"
                inactiveIcon={<Bookmark className="h-3.5 w-3.5" />}
                activeIcon={<Bookmark className="h-3.5 w-3.5 fill-current" />}
              />
            </button>
          </div>
        </div>

        {/* 2. Úroveň: Volitelná fotka Open Food Facts (fixní 40x40) + bezpečný název */}
        <div className="mt-2 flex min-w-0 items-start gap-2.5">
          {openFoodFactsEnabled && (
            <CategoryVisual
              category={group.category_slug}
              ean={group.ean_primary}
              openFoodFactsEnabled={openFoodFactsEnabled}
            />
          )}
          <h3 className="min-w-0 flex-1 text-sm font-semibold leading-snug tracking-tight text-neutral-950 dark:text-neutral-50">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectProduct(group.product_id, best.price_zone_id);
              }}
              className="line-clamp-2 w-full break-words text-left [overflow-wrap:anywhere] focus:outline-none focus-visible:underline"
            >
              {displayName}
            </button>
          </h3>
        </div>

        {/* 3. Úroveň: Velká cena + mono jednotková cena (+ věrnostní štítek) vlevo, Rating vpravo */}
        <div className="mt-3.5 flex items-end justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-1">
              {bestPerChain.length > 1 && (
                <span className="text-xs font-normal text-neutral-600 dark:text-neutral-400">
                  {t.fromPricePrefix}
                </span>
              )}
              <span className="text-xl font-bold tracking-tight tabular-nums text-neutral-950 dark:text-white">
                {formatCzk(bestPrice, lang)}
              </span>
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
              <p className="font-mono text-xs tabular-nums text-neutral-600 dark:text-neutral-400">
                {formatUnitCzk(bestUnitPrice, group.base_unit, lang)}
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
            <RatingBadge rating={bestRating} square />
            {bestRating.score !== null && (
              <span className="mt-0.5 font-mono text-[10px] tabular-nums text-neutral-600 dark:text-neutral-400">
                {Math.round(bestRating.score)}&nbsp;{t.pointsShort}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Spodní oddělený mikro-řádek podmínek + 6M Price Range Bar + štítky obchodů */}
      <div className="relative z-10 mt-3.5 min-w-0 space-y-2 border-t border-neutral-100 pt-2.5 dark:border-neutral-800/80">
        {microNotes.length > 0 && (
          <p
            className={`text-[11px] leading-snug ${
              bestRating.is_yearly_low
                ? 'font-medium text-emerald-800 dark:text-emerald-400'
                : 'text-neutral-600 dark:text-neutral-400'
            }`}
          >
            {microNotes.join(' · ')}
          </p>
        )}

        <PriceRangeBar
          currentUnitPrice={bestUnitPrice}
          minUnitPrice={bestRating.components?.min_180d_unit_price_czk}
          maxUnitPrice={bestRating.components?.max_180d_unit_price_czk}
          medianUnitPrice={bestRating.components?.median_180d_unit_price_czk}
          baseUnit={group.base_unit}
          isYearlyLow={bestRating.is_yearly_low}
          lang={lang}
          compact
          tooltipTemplate={t.range6mTooltip}
        />

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <div className="flex items-center gap-1">
              {bestPerChain.map((o) => {
                const c = chainsMap.get(o.chain_id);
                const badgeStyle = getChainBadgeStyle(o.chain_id, c?.accent_color);
                return (
                  <span
                    key={o.chain_id}
                    className="flex h-5 w-5 items-center justify-center rounded-full text-[9px] font-bold tracking-tight ring-1 ring-black/10"
                    style={badgeStyle}
                    title={`${c?.name ?? o.chain_id}: ${formatCzk(
                      getEffectivePrice(o, loyaltyMode),
                      lang
                    )}`}
                  >
                    {c?.short_code ?? 'OB'}
                  </span>
                );
              })}
            </div>

            {bestPerChain.length > 1 && (
              <button
                type="button"
                aria-expanded={storesExpanded}
                aria-label={t.allStoresBtn}
                onClick={(e) => {
                  e.stopPropagation();
                  triggerHaptic(5);
                  setStoresExpanded((prev) => !prev);
                }}
                className="tactile-press -m-2.5 inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-0.5 rounded-md px-2 text-[11px] font-medium text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-neutral-100"
              >
                <span>{bestPerChain.length}</span>
                <ChevronDown
                  className={`h-3 w-3 transition-transform duration-200 ${
                    storesExpanded ? 'rotate-180' : ''
                  }`}
                />
              </button>
            )}
          </div>

          <span className="shrink-0 text-[11px] text-neutral-600 dark:text-neutral-400">
            {formatValidityUntil(best.valid_to, lang)}
          </span>
        </div>

        {/* #14 Accordion Smooth pro rozklik všech obchodů přímo na kartě */}
        {bestPerChain.length > 1 && (
          <SmoothAccordion open={storesExpanded}>
            <div
              onClick={(e) => e.stopPropagation()}
              className="mt-1 space-y-1 border-t border-neutral-100 pt-2 dark:border-neutral-800/80"
            >
              {bestPerChain.map((o) => {
                const c = chainsMap.get(o.chain_id);
                const badgeStyle = getChainBadgeStyle(o.chain_id, c?.accent_color);
                return (
                  <button
                    key={o.offer_id}
                    type="button"
                    onClick={() => onSelectProduct(group.product_id, o.price_zone_id)}
                    className="tactile-press flex min-h-[36px] w-full items-center justify-between gap-2 rounded-md px-2 py-1 text-left text-xs hover:bg-neutral-50 dark:hover:bg-neutral-900"
                  >
                    <span className="flex min-w-0 items-center gap-1.5 font-medium text-neutral-800 dark:text-neutral-200">
                      <span
                        className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[8px] font-bold ring-1 ring-black/10"
                        style={badgeStyle}
                      >
                        {c?.short_code ?? 'OB'}
                      </span>
                      <span className="truncate">{c?.name ?? o.chain_id}</span>
                    </span>
                    <span className="shrink-0 font-mono font-semibold tabular-nums text-neutral-900 dark:text-neutral-100">
                      {formatCzk(getEffectivePrice(o, loyaltyMode), lang)}
                    </span>
                  </button>
                );
              })}
            </div>
          </SmoothAccordion>
        )}
      </div>
    </article>
  );
});
