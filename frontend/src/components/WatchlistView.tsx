import {
  Bell,
  BellOff,
  BellRing,
  Bookmark,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  Trash2,
} from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { getCategoryLabel } from '../constants/categories';
import type { WatchlistHitSummary } from '../hooks/useWatchlistNotifications';
import { useI18n } from '../i18n/I18nContext';
import type {
  CatalogProduct,
  ChainId,
  ChainInfo,
  OfferItem,
  WatchlistEntry,
} from '../types';
import {
  formatCounted,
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
import { triggerHaptic, useDoubleTapGuard } from '../utils/tactile';
import { CategoryVisual } from './GroupedOfferCard';
import { LiquidFillButton } from './LiquidFill';
import {
  FloatingInput,
  PopBadge,
  ProgressMorphButton,
  RippleJellyButton,
  SmoothAccordion,
  SwipeToActionRow,
} from './MotionPrimitives';
import { RatingBadge } from './RatingBadge';
import { SlingshotSlider } from './TactileControls';

interface WatchlistViewProps {
  watchlist: WatchlistEntry[];
  watchlistHits: WatchlistHitSummary[];
  catalogMap: Map<string, CatalogProduct>;
  activeOffers: OfferItem[];
  chainsMap: Map<ChainId, ChainInfo>;
  loyaltyMode: boolean;
  openFoodFactsEnabled: boolean;
  notificationsSupported: boolean;
  notificationsEnabled: boolean;
  notificationsPermission: NotificationPermission;
  onEnableNotifications: () => Promise<{ ok: boolean; denied?: boolean }>;
  onDisableNotifications: () => void;
  onSelectProduct: (productId: string, preferredZoneId: string | null) => void;
  onRemoveWatch: (productId: string) => void;
  onUpdateTargetPrice: (productId: string, targetPriceCzk: number | null) => void;
  onSwitchToOffers: () => void;
}

interface WatchlistRowProps {
  entry: WatchlistEntry;
  product: CatalogProduct | undefined;
  matchingOffers: OfferItem[];
  chainsMap: Map<ChainId, ChainInfo>;
  loyaltyMode: boolean;
  openFoodFactsEnabled: boolean;
  staggerIndex: number;
  onSelectProduct: (productId: string, preferredZoneId: string | null) => void;
  onRemoveWatch: (productId: string) => void;
  onUpdateTargetPrice: (productId: string, targetPriceCzk: number | null) => void;
}

function WatchlistRow({
  entry,
  product,
  matchingOffers,
  chainsMap,
  loyaltyMode,
  openFoodFactsEnabled,
  staggerIndex,
  onSelectProduct,
  onRemoveWatch,
  onUpdateTargetPrice,
}: WatchlistRowProps) {
  const { lang, t } = useI18n();
  const guardTap = useDoubleTapGuard(320);
  const [limitText, setLimitText] = useState<string>(
    entry.target_price_czk !== null ? String(entry.target_price_czk) : ''
  );
  const [limitError, setLimitError] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [saveState, setSaveState] = useState<'idle' | 'loading' | 'success'>('idle');
  const [confettiKey, setConfettiKey] = useState(0);
  const [storesOpen, setStoresOpen] = useState(false);

  const sortedOffers = [...matchingOffers].sort(
    (a, b) => getEffectivePrice(a, loyaltyMode) - getEffectivePrice(b, loyaltyMode)
  );
  const bestPerChain: OfferItem[] = [];
  const seenChains = new Set<ChainId>();
  for (const o of sortedOffers) {
    if (!seenChains.has(o.chain_id)) {
      seenChains.add(o.chain_id);
      bestPerChain.push(o);
    }
  }

  const bestOffer = sortedOffers[0] ?? null;
  const bestChain = bestOffer ? chainsMap.get(bestOffer.chain_id) : undefined;
  const bestPrice = bestOffer ? getEffectivePrice(bestOffer, loyaltyMode) : null;
  const bestUnitPrice = bestOffer ? getEffectiveUnitPrice(bestOffer, loyaltyMode) : null;
  const bestRating = bestOffer ? getEffectiveRating(bestOffer, loyaltyMode) : null;

  const isBelowTarget =
    bestPrice !== null &&
    entry.target_price_czk !== null &&
    bestPrice <= entry.target_price_czk;

  const displayName = sanitizeDisplayText(
    product?.canonical_name ?? bestOffer?.canonical_name ?? entry.product_id
  );
  const categorySlug = product?.category_slug ?? bestOffer?.category_slug ?? 'other';
  const eanPrimary = product?.ean_primary ?? bestOffer?.ean_primary ?? null;
  const baseUnit = product?.base_unit ?? bestOffer?.base_unit ?? 'kg';

  const sliderMin =
    bestPrice !== null && bestPrice > 0 ? Math.max(1, Math.floor(bestPrice * 0.5)) : 10;
  const sliderMax =
    bestPrice !== null && bestPrice > 0
      ? Math.max(sliderMin + 5, Math.ceil(bestPrice * 1.15))
      : 100;
  const parsedLimit = parseFloat(limitText.replace(',', '.'));
  const sliderValue =
    Number.isFinite(parsedLimit) && parsedLimit > 0
      ? Math.round(Math.min(sliderMax, Math.max(sliderMin, parsedLimit)))
      : bestPrice !== null && bestPrice > 0
        ? Math.round(bestPrice)
        : sliderMin;

  const handleSaveTarget = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = limitText.trim();
    if (!trimmed) {
      setLimitError(null);
      setSaveState('loading');
      onUpdateTargetPrice(entry.product_id, null);
      window.setTimeout(() => {
        setSaveState('success');
        window.setTimeout(() => setSaveState('idle'), 1400);
      }, 160);
      return;
    }
    const parsed = parseFloat(trimmed.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed <= 0) {
      // Neplatný vstup nikdy tiše neukládá ani nesmaže předchozí limit (#11 Shake Error)
      setLimitError(t.invalidTargetError);
      setShakeKey((k) => k + 1);
      triggerHaptic(14);
      return;
    }
    setLimitError(null);
    setSaveState('loading');
    onUpdateTargetPrice(entry.product_id, parsed);
    triggerHaptic(8);
    window.setTimeout(() => {
      setSaveState('success');
      setConfettiKey((k) => k + 1);
      window.setTimeout(() => setSaveState('idle'), 1500);
    }, 160);
  };

  return (
    <SwipeToActionRow
      actionLabel={t.removeShortLabel}
      onAction={() => onRemoveWatch(entry.product_id)}
      className={staggerIndex < 12 ? 'v2-stagger-in' : ''}
    >
      <article
        style={
          staggerIndex < 12
            ? ({ '--stagger-idx': staggerIndex } as CSSProperties)
            : undefined
        }
        className={`rounded-xl border p-4 transition-colors ${
          isBelowTarget
            ? 'v2-pulse-glow-emerald border-emerald-500 bg-[#F2FBF6] dark:border-emerald-600 dark:bg-[#0E2018]'
            : 'border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#141414]'
        }`}
      >
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          {/* Levá část: Produkt a aktuální akce */}
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <button
              type="button"
              onClick={() =>
                onSelectProduct(entry.product_id, bestOffer?.price_zone_id ?? null)
              }
              aria-label={displayName}
              className="tactile-press shrink-0 cursor-pointer rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              <CategoryVisual
                category={categorySlug}
                ean={eanPrimary}
                openFoodFactsEnabled={openFoodFactsEnabled}
              />
            </button>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                  {getCategoryLabel(categorySlug, lang)}
                  {product
                    ? ` · ${formatPackageSize(
                        product.current_package_size,
                        product.current_package_unit,
                        false,
                        lang
                      )}`
                    : ''}
                </span>
                {isBelowTarget && (
                  <PopBadge
                    triggerKey={`below-${entry.product_id}-${bestPrice}`}
                    className="items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[11px] font-bold text-white"
                  >
                    <CheckCircle2 className="h-3 w-3 shrink-0" />
                    <span>{t.watchlistBelowTarget}</span>
                  </PopBadge>
                )}
                {bestRating && <RatingBadge rating={bestRating} compact />}
              </div>

              <button
                type="button"
                onClick={() =>
                  onSelectProduct(entry.product_id, bestOffer?.price_zone_id ?? null)
                }
                className="v2-hover-underline mt-1 inline-flex min-w-0 max-w-full cursor-pointer items-center gap-1.5 break-words text-left text-sm font-bold text-neutral-950 [overflow-wrap:anywhere] dark:text-white"
              >
                <span>{displayName}</span>
                <ExternalLink className="h-3.5 w-3.5 shrink-0 text-neutral-500 dark:text-neutral-400" />
              </button>

              {bestOffer && bestPrice !== null && bestUnitPrice !== null ? (
                <div className="mt-2 space-y-1.5 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-extrabold tabular-nums text-neutral-950 dark:text-white">
                      {t.cheapestPrefix} {formatCzk(bestPrice, lang)} (
                      {bestChain?.name ?? bestOffer.chain_id})
                    </span>
                    <span className="text-neutral-600 dark:text-neutral-400">
                      · {formatUnitCzk(bestUnitPrice, baseUnit, lang)} ·{' '}
                      {formatValidityUntil(bestOffer.valid_to, lang)}
                    </span>
                    {bestPerChain.length > 1 && (
                      <button
                        type="button"
                        aria-expanded={storesOpen}
                        onClick={() => {
                          triggerHaptic(5);
                          setStoresOpen((prev) => !prev);
                        }}
                        className="tactile-press inline-flex min-h-[36px] items-center gap-1 rounded-md px-2 text-[11px] font-semibold text-neutral-700 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
                      >
                        <span>
                          {t.allStoresBtn} ({bestPerChain.length})
                        </span>
                        <ChevronDown
                          className={`h-3 w-3 transition-transform duration-200 ${
                            storesOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                    )}
                  </div>

                  {bestPerChain.length > 1 && (
                    <SmoothAccordion open={storesOpen}>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {bestPerChain.map((offer) => {
                          const chain = chainsMap.get(offer.chain_id);
                          return (
                            <button
                              key={offer.offer_id}
                              type="button"
                              onClick={() =>
                                onSelectProduct(entry.product_id, offer.price_zone_id)
                              }
                              className="tactile-press inline-flex min-h-[36px] items-center gap-1 rounded-md border border-neutral-200 bg-neutral-50 px-2.5 text-[11px] font-semibold tabular-nums text-neutral-700 hover:border-neutral-500 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
                            >
                              <span
                                className="flex h-4 w-4 items-center justify-center rounded-full text-[8px] font-bold tracking-tight ring-1 ring-black/10"
                                style={getChainBadgeStyle(
                                  offer.chain_id,
                                  chain?.accent_color
                                )}
                              >
                                {chain?.short_code ?? 'OB'}
                              </span>
                              <span>{chain?.name ?? offer.chain_id}:</span>
                              <span className="font-bold">
                                {formatCzk(getEffectivePrice(offer, loyaltyMode), lang)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </SmoothAccordion>
                  )}
                </div>
              ) : (
                <p className="mt-1.5 text-xs text-neutral-600 dark:text-neutral-400">
                  {t.watchlistNoActiveOffer}
                </p>
              )}
            </div>
          </div>

          {/* Pravá část: Cílová cena (FloatingInput + ProgressMorphButton + jediný koš + SlingshotSlider) */}
          <div className="flex flex-col gap-2.5 border-t border-neutral-200/80 pt-3 md:w-[292px] md:shrink-0 md:border-t-0 md:pt-0 dark:border-neutral-800">
            <div className="flex flex-wrap items-end gap-2 md:flex-nowrap md:justify-end">
              <form
                onSubmit={handleSaveTarget}
                className="flex min-w-0 flex-wrap items-end gap-2 md:flex-nowrap"
              >
                <FloatingInput
                  id={`watch-limit-${entry.product_id}`}
                  label={t.targetPriceShortLabel}
                  inputMode="decimal"
                  value={limitText}
                  onChange={(next) => {
                    setLimitText(next);
                    if (limitError) setLimitError(null);
                  }}
                  placeholder={t.targetPricePlaceholder}
                  hasError={Boolean(limitError)}
                  errorShakeKey={shakeKey}
                  className="w-28"
                  inputClassName="font-semibold tabular-nums"
                />
                <ProgressMorphButton
                  type="submit"
                  state={saveState}
                  confettiKey={confettiKey}
                  liquidTone="emerald"
                  idleLabel={t.watchlistSave}
                  loadingLabel="…"
                  successLabel={t.watchlistSaved}
                  className="border border-emerald-600 bg-emerald-50 text-emerald-900 dark:border-emerald-500/80 dark:bg-emerald-950/50 dark:text-emerald-200"
                />
              </form>

              <button
                type="button"
                data-watchlist-trash="true"
                onClick={() =>
                  guardTap(() => {
                    triggerHaptic(8);
                    onRemoveWatch(entry.product_id);
                  })
                }
                title={t.watchRemoveAria}
                aria-label={t.watchRemoveAria}
                className="tactile-press inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-neutral-200 text-neutral-600 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 dark:border-neutral-700 dark:text-neutral-300 dark:hover:border-rose-800 dark:hover:bg-rose-950/40 dark:hover:text-rose-300"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>

            {limitError && (
              <p
                role="alert"
                className="text-[11px] font-medium text-rose-700 md:text-right dark:text-rose-400"
              >
                {limitError}
              </p>
            )}

            {bestPrice !== null && (
              <SlingshotSlider
                id={`slider-watch-${entry.product_id}`}
                min={sliderMin}
                max={sliderMax}
                step={1}
                value={sliderValue}
                onChange={(nextVal) => {
                  setLimitText(String(nextVal));
                  if (limitError) setLimitError(null);
                }}
                label={t.targetPriceSliderLabel}
                valueDisplay={formatCzk(sliderValue, lang)}
                minLabel={formatCzk(sliderMin, lang)}
                maxLabel={formatCzk(sliderMax, lang)}
              />
            )}
          </div>
        </div>
      </article>
    </SwipeToActionRow>
  );
}

export function WatchlistView({
  watchlist,
  watchlistHits,
  catalogMap,
  activeOffers,
  chainsMap,
  loyaltyMode,
  openFoodFactsEnabled,
  notificationsSupported,
  notificationsEnabled,
  notificationsPermission,
  onEnableNotifications,
  onDisableNotifications,
  onSelectProduct,
  onRemoveWatch,
  onUpdateTargetPrice,
  onSwitchToOffers,
}: WatchlistViewProps) {
  const { lang, t } = useI18n();

  if (watchlist.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-neutral-300 bg-white px-6 py-14 text-center dark:border-neutral-700 dark:bg-[#141414]">
        <Bookmark className="mb-3 h-8 w-8 text-neutral-900 dark:text-neutral-100" />
        <h2 className="text-base font-bold text-neutral-950 dark:text-white">
          {t.watchlistEmptyTitle}
        </h2>
        <p className="mt-1 max-w-md text-xs text-neutral-600 dark:text-neutral-400">
          {t.watchlistEmptyDesc}
        </p>
        <LiquidFillButton
          type="button"
          tone="emerald"
          onClick={onSwitchToOffers}
          className="mt-4 inline-flex min-h-[44px] items-center rounded-xl border border-emerald-600/70 bg-emerald-50/70 px-4 text-xs font-semibold text-emerald-900 dark:border-emerald-500/50 dark:bg-emerald-950/35 dark:text-emerald-200"
        >
          {t.watchlistBrowseOffersBtn}
        </LiquidFillButton>
      </div>
    );
  }

  const offersByProduct = new Map<string, OfferItem[]>();
  for (const offer of activeOffers) {
    const list = offersByProduct.get(offer.product_id);
    if (list) {
      list.push(offer);
    } else {
      offersByProduct.set(offer.product_id, [offer]);
    }
  }

  const hitProductIds = new Set(watchlistHits.map((h) => h.product_id));
  const sortedWatchlist = [...watchlist].sort((a, b) => {
    const aHit = hitProductIds.has(a.product_id) ? 0 : 1;
    const bHit = hitProductIds.has(b.product_id) ? 0 : 1;
    return aHit - bHit;
  });

  const watchedLabel = formatCounted(
    watchlist.length,
    lang,
    ['hlídaný produkt', 'hlídané produkty', 'hlídaných produktů'],
    ['watched product', 'watched products']
  );

  return (
    <section aria-label={t.watchlistSectionAria} className="space-y-3">
      {watchlistHits.length > 0 && (
        <div
          id="watchlist-hits-panel"
          role="status"
          className="v2-pulse-glow-emerald space-y-2.5 rounded-xl border border-emerald-400/70 bg-[#ECFDF5] p-4 text-xs text-emerald-950 dark:border-emerald-700/80 dark:bg-[#0D1F17] dark:text-emerald-100"
        >
          <div className="flex items-center gap-2">
            <BellRing className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
            <span className="font-bold">
              {t.watchlistHitsSectionTitle} ({watchlistHits.length})
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {watchlistHits.map((hit) => (
              <RippleJellyButton
                key={hit.product_id}
                type="button"
                onClick={() => onSelectProduct(hit.product_id, hit.preferred_zone_id)}
                className="min-h-[38px] max-w-full rounded-lg border border-emerald-300 bg-white px-2.5 text-[11px] font-semibold text-emerald-950 hover:border-emerald-600 dark:border-emerald-800 dark:bg-[#141414] dark:text-emerald-200"
              >
                <span className="max-w-[170px] truncate">
                  {sanitizeDisplayText(hit.canonical_name)}
                </span>
                <span className="font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                  {formatCzk(hit.best_price_czk, lang)}
                </span>
                <span className="text-[10px] text-neutral-600 dark:text-neutral-400">
                  ({hit.chain_name})
                </span>
              </RippleJellyButton>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-neutral-200 bg-white px-4 py-3 text-xs text-neutral-700 dark:border-neutral-800 dark:bg-[#141414] dark:text-neutral-300">
        <span>
          <strong className="text-neutral-950 dark:text-white">{watchedLabel}</strong> ·{' '}
          {t.loyaltyToggleLabel}: <strong>{loyaltyMode ? t.stateOn : t.stateOff}</strong>
        </span>

        {notificationsSupported && (
          <button
            id="btn-watchlist-notifications"
            type="button"
            onClick={() => {
              triggerHaptic(6);
              if (notificationsEnabled) {
                onDisableNotifications();
              } else {
                void onEnableNotifications();
              }
            }}
            disabled={notificationsPermission === 'denied' && !notificationsEnabled}
            title={
              notificationsPermission === 'denied'
                ? t.notifDeniedNote
                : t.notifSettingDesc
            }
            className={`tactile-press inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 text-[11px] font-semibold disabled:opacity-50 ${
              notificationsEnabled
                ? 'border-emerald-600 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-300'
                : 'border-neutral-300 bg-neutral-50 text-neutral-700 hover:border-neutral-500 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200'
            }`}
          >
            {notificationsEnabled ? (
              <>
                <Bell className="h-3.5 w-3.5" />
                <span>{t.notifWatchlistEnabledBadge}</span>
              </>
            ) : (
              <>
                <BellOff className="h-3.5 w-3.5" />
                <span>{t.notifWatchlistPromptBtn}</span>
              </>
            )}
          </button>
        )}
      </div>

      <div className="space-y-3">
        {sortedWatchlist.map((entry, idx) => (
          <WatchlistRow
            key={entry.product_id}
            entry={entry}
            product={catalogMap.get(entry.product_id)}
            matchingOffers={offersByProduct.get(entry.product_id) ?? []}
            chainsMap={chainsMap}
            loyaltyMode={loyaltyMode}
            openFoodFactsEnabled={openFoodFactsEnabled}
            staggerIndex={idx}
            onSelectProduct={onSelectProduct}
            onRemoveWatch={onRemoveWatch}
            onUpdateTargetPrice={onUpdateTargetPrice}
          />
        ))}
      </div>
    </section>
  );
}
