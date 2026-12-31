import { Bookmark, CreditCard, Rotate3d } from 'lucide-react';
import { memo, useEffect, useRef, useState } from 'react';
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
  sanitizeDisplayText,
} from '../utils/formatters';
import {
  handleCardPointerLeave,
  handleCardPointerMove,
  triggerHaptic,
  triggerJelly,
} from '../utils/tactile';
import { CategoryVisual } from './GroupedOfferCard';
import { LiquidFillButton } from './LiquidFill';
import {
  LiquidProgressBar,
  MorphingIcon,
  ScrambleText,
} from './MotionPrimitives';
import { RatingBadge } from './RatingBadge';
import { PriceRangeBar } from './TactileControls';

interface SingleOfferCardProps {
  offer: OfferItem;
  chain: ChainInfo | undefined;
  zone: PriceZoneInfo | undefined;
  loyaltyMode: boolean;
  openFoodFactsEnabled: boolean;
  isWatched: boolean;
  staggerIndex?: number;
  staggerWave?: number;
  onToggleWatch: (productId: string, suggestedTarget: number) => void;
  onSelectProduct: (productId: string, preferredZoneId: string) => void;
}

export const SingleOfferCard = memo(function SingleOfferCard({
  offer,
  chain,
  zone,
  loyaltyMode,
  openFoodFactsEnabled,
  isWatched,
  staggerIndex,
  staggerWave = 0,
  onToggleWatch,
  onSelectProduct,
}: SingleOfferCardProps) {
  const { lang, t } = useI18n();
  const [flipped, setFlipped] = useState(false);
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = hostRef.current;
    if (!el || !flipped) return;
    el.style.setProperty('--tilt-rx', '0deg');
    el.style.setProperty('--tilt-ry', '0deg');
    el.style.setProperty('--tilt-lift', '0px');
    el.dataset.tilting = 'false';
  }, [flipped]);

  const effPrice = getEffectivePrice(offer, loyaltyMode);
  const effUnit = getEffectiveUnitPrice(offer, loyaltyMode);
  const effRating = getEffectiveRating(offer, loyaltyMode);
  const badgeStyle = getChainBadgeStyle(offer.chain_id, chain?.accent_color);

  const med180 = effRating.components?.median_180d_unit_price_czk;
  const dropPct =
    med180 && med180 > effUnit && effUnit > 0
      ? Math.round(((med180 - effUnit) / med180) * 100)
      : null;

  const loyaltyProgramLabel =
    (offer.loyalty_only || (loyaltyMode && offer.loyalty_price_czk !== null)) &&
    chain?.loyalty_program_name
      ? chain.loyalty_program_name
      : null;

  const microNotes: string[] = [];
  if (effRating.is_yearly_low) microNotes.push(t.yearlyLowBadge);
  if (dropPct !== null && dropPct > 0) {
    microNotes.push(`-${dropPct}${t.below6mMedianSuffix}`);
  }
  if (offer.is_per_100g) microNotes.push(t.pricePer100g);
  if (offer.min_quantity > 1) {
    microNotes.push(t.minQuantityBadge.replace('{qty}', String(offer.min_quantity)));
  }
  if (offer.shrinkflation) {
    microNotes.push(
      `-${offer.shrinkflation.size_drop_pct}${t.shrinkflationShortSuffix}`
    );
  }

  const packLabel = formatPackageSize(
    offer.package_size,
    offer.package_unit,
    offer.is_per_100g,
    lang
  );
  const displayName = sanitizeDisplayText(offer.canonical_name);
  const shouldStagger = staggerIndex !== undefined && staggerIndex < 12;
  const staggerCls = shouldStagger
    ? staggerWave % 2 === 1
      ? 'v2-stagger-in-b'
      : 'v2-stagger-in-a'
    : '';

  const comp = effRating.components;
  const miniMetrics = comp
    ? [
        { label: lang === 'en' ? '6M median' : '6M medián', score: comp.median_score },
        { label: lang === 'en' ? 'Rarity' : 'Vzácnost', score: comp.rarity_score },
        { label: lang === 'en' ? '12M percentile' : '12M percentil', score: comp.percentile_score },
        ...(comp.market_score !== null
          ? [{ label: lang === 'en' ? 'Market' : 'Trh', score: comp.market_score }]
          : []),
      ]
    : [];

  return (
    <div
      style={
        shouldStagger
          ? ({ '--stagger-idx': staggerIndex } as React.CSSProperties)
          : undefined
      }
      className={`v2-cv-card min-w-0 ${staggerCls}`}
    >
      <div
        ref={hostRef}
        data-flipped={flipped ? 'true' : 'false'}
        onPointerMove={(e) => handleCardPointerMove(e, flipped)}
        onPointerLeave={handleCardPointerLeave}
        onClick={(e) => {
          if (flipped) return;
          const target = e.target as HTMLElement | null;
          if (target?.closest('button, a, input, [data-no-card-open="true"]')) return;
          onSelectProduct(offer.product_id, offer.price_zone_id);
        }}
        className="v2-card-tilt-host"
      >
        <div className="v2-tilt-stage">
          <div className="v2-flip-scene">
            <div className="v2-flip-inner" data-flipped={flipped ? 'true' : 'false'}>
              <article
                data-offer-card="true"
                aria-hidden={flipped}
                onClick={(e) => {
                  if (flipped) return;
                  e.stopPropagation();
                  onSelectProduct(offer.product_id, offer.price_zone_id);
                }}
                className={`v2-flip-face v2-tilt-card v2-spotlight-card group flex min-w-0 cursor-pointer select-none flex-col justify-between rounded-xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#141414] ${
                  flipped ? '!pointer-events-none' : ''
                }`}
              >
          <div className="relative z-10 min-w-0">
            <div className="flex items-center justify-between gap-2 text-[11px] text-neutral-600 dark:text-neutral-400">
              <span className="min-w-0 truncate">
                {getCategoryLabel(offer.category_slug, lang)}
              </span>
              <div className="flex shrink-0 items-center gap-0">
                <span className="mr-1 font-mono">{packLabel}</span>
                <button
                  type="button"
                  data-flip-toggle="true"
                  tabIndex={flipped ? -1 : 0}
                  onClick={(e) => {
                    e.stopPropagation();
                    triggerHaptic(8);
                    triggerJelly(e.currentTarget);
                    setFlipped(true);
                  }}
                  title={t.quickFlipAria}
                  aria-label={t.quickFlipAria}
                  className="tactile-press -my-2.5 flex h-11 w-10 items-center justify-center rounded-lg text-neutral-500 hover:text-emerald-700 min-[360px]:w-11 dark:text-neutral-400 dark:hover:text-emerald-400"
                >
                  <Rotate3d className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  data-watch-toggle="true"
                  tabIndex={flipped ? -1 : 0}
                  onClick={(e) => {
                    e.stopPropagation();
                    triggerHaptic(8);
                    triggerJelly(e.currentTarget);
                    onToggleWatch(offer.product_id, effPrice);
                  }}
                  aria-label={isWatched ? t.watchRemoveAria : t.watchAddAria}
                  className={`tactile-press -my-2.5 -mr-2 flex h-11 w-10 items-center justify-center rounded-lg min-[360px]:w-11 ${
                    isWatched
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-200'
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

            <div className="mt-2 flex min-w-0 items-start gap-2.5">
              {openFoodFactsEnabled && (
                <CategoryVisual
                  category={offer.category_slug}
                  ean={offer.ean_primary}
                  openFoodFactsEnabled={openFoodFactsEnabled}
                />
              )}
              <h3 className="min-w-0 flex-1 text-sm font-semibold leading-snug tracking-tight text-neutral-950 dark:text-neutral-50">
                <button
                  type="button"
                  tabIndex={flipped ? -1 : 0}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectProduct(offer.product_id, offer.price_zone_id);
                  }}
                  className="line-clamp-2 w-full break-words text-left [overflow-wrap:anywhere] focus:outline-none focus-visible:underline"
                >
                  {displayName}
                </button>
              </h3>
            </div>

            <div className="mt-3.5 flex items-end justify-between gap-2">
              <div className="min-w-0">
                <span className="text-xl font-bold tracking-tight tabular-nums text-neutral-950 dark:text-white">
                  <ScrambleText text={formatCzk(effPrice, lang)} durationMs={260} />
                </span>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                  <p className="font-mono text-xs tabular-nums text-neutral-600 dark:text-neutral-400">
                    {formatUnitCzk(effUnit, offer.base_unit, lang)}
                  </p>
                  {loyaltyProgramLabel && (
                    <span
                      title={`${t.withLoyaltyPrefix} ${loyaltyProgramLabel}`}
                      className="inline-flex max-w-full items-center gap-1 rounded border border-emerald-200/80 bg-emerald-50/80 px-1.5 py-0.5 text-[10px] font-medium leading-none text-emerald-900 dark:border-emerald-800/80 dark:bg-emerald-950/50 dark:text-emerald-200"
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
                  <span className="mt-0.5 font-mono text-[10px] tabular-nums text-neutral-600 dark:text-neutral-400">
                    {Math.round(effRating.score)}&nbsp;{t.pointsShort}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="relative z-10 mt-3.5 min-w-0 space-y-2 border-t border-neutral-100 pt-2.5 dark:border-neutral-800/80">
            {microNotes.length > 0 && (
              <p
                className={`text-[11px] leading-snug ${
                  effRating.is_yearly_low
                    ? 'font-medium text-emerald-800 dark:text-emerald-400'
                    : 'text-neutral-600 dark:text-neutral-400'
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
              <span className="shrink-0 text-[11px] text-neutral-600 dark:text-neutral-400">
                {formatValidityUntil(offer.valid_to, lang)}
              </span>
            </div>
          </div>
        </article>

        <div
          aria-hidden={!flipped}
          className={`v2-flip-face v2-flip-back flex flex-col justify-between gap-3 rounded-xl border border-emerald-500/40 bg-white p-4 dark:border-emerald-500/40 dark:bg-[#121714] ${
            flipped ? '' : '!pointer-events-none invisible'
          }`}
        >
          <div className="space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <p className="line-clamp-2 min-w-0 text-xs font-bold text-neutral-950 dark:text-white">
                {displayName}
              </p>
              <RatingBadge rating={effRating} compact />
            </div>

            {miniMetrics.length > 0 ? (
              <div className="space-y-2">
                {miniMetrics.map((m) => (
                  <div key={m.label} className="space-y-0.5 text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-neutral-600 dark:text-neutral-400">{m.label}</span>
                      <span className="font-mono font-bold tabular-nums text-neutral-900 dark:text-neutral-100">
                        {Math.round(m.score)}/100
                      </span>
                    </div>
                    <LiquidProgressBar
                      ratio={flipped ? Math.max(0, Math.min(1, m.score / 100)) : 0}
                    />
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-neutral-600 dark:text-neutral-400">
                {t.collectingHistory}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 border-t border-neutral-100 pt-2.5 dark:border-neutral-800">
            <button
              type="button"
              data-flip-back="true"
              tabIndex={flipped ? 0 : -1}
              onClick={(e) => {
                e.stopPropagation();
                triggerHaptic(6);
                setFlipped(false);
              }}
              className="tactile-press inline-flex min-h-[40px] flex-1 items-center justify-center rounded-lg border border-neutral-300 bg-neutral-50 px-3 text-xs font-semibold text-neutral-800 hover:border-neutral-500 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
            >
              {t.quickFlipBackBtn}
            </button>
            <LiquidFillButton
              type="button"
              tone="emerald"
              tabIndex={flipped ? 0 : -1}
              onClick={(e) => {
                e.stopPropagation();
                onSelectProduct(offer.product_id, offer.price_zone_id);
              }}
              className="inline-flex min-h-[40px] flex-1 items-center justify-center rounded-lg border border-emerald-600 bg-emerald-50 px-3 text-xs font-semibold text-emerald-900 dark:border-emerald-500/80 dark:bg-emerald-950/50 dark:text-emerald-200"
            >
              {t.quickFlipDetailBtn}
            </LiquidFillButton>
          </div>
        </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});
