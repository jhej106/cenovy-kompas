import {
  Bell,
  BellOff,
  Bookmark,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { getCategoryLabel } from '../constants/categories';
import { useI18n } from '../i18n/I18nContext';
import type {
  CatalogProduct,
  ChainId,
  ChainInfo,
  OfferItem,
  WatchlistEntry,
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
} from '../utils/formatters';
import { CategoryVisual } from './GroupedOfferCard';
import { RatingBadge } from './RatingBadge';
import { SlingshotSlider } from './TactileControls';
import { triggerHaptic } from '../utils/tactile';

interface WatchlistViewProps {
  watchlist: WatchlistEntry[];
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
  onSelectProduct,
  onRemoveWatch,
  onUpdateTargetPrice,
}: WatchlistRowProps) {
  const { lang, t } = useI18n();
  const [limitText, setLimitText] = useState<string>(
    entry.target_price_czk !== null ? String(entry.target_price_czk) : ''
  );
  const [savedNotice, setSavedNotice] = useState(false);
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

  const displayName =
    product?.canonical_name ?? bestOffer?.canonical_name ?? entry.product_id;
  const categorySlug = product?.category_slug ?? bestOffer?.category_slug ?? 'other';
  const eanPrimary = product?.ean_primary ?? bestOffer?.ean_primary ?? null;
  const baseUnit = product?.base_unit ?? bestOffer?.base_unit ?? 'kg';

  const sliderMin = bestPrice !== null ? Math.max(1, Math.floor(bestPrice * 0.5)) : 10;
  const sliderMax =
    bestPrice !== null ? Math.max(sliderMin + 5, Math.ceil(bestPrice * 1.15)) : 100;
  const parsedLimit = parseFloat(limitText.replace(',', '.'));
  const sliderValue =
    Number.isFinite(parsedLimit) && parsedLimit > 0
      ? Math.round(Math.min(sliderMax, Math.max(sliderMin, parsedLimit)))
      : bestPrice !== null
        ? Math.round(bestPrice)
        : sliderMin;

  const handleSaveTarget = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = limitText.trim();
    if (!trimmed) {
      onUpdateTargetPrice(entry.product_id, null);
    } else {
      const parsed = parseFloat(trimmed.replace(',', '.'));
      if (Number.isFinite(parsed) && parsed > 0) {
        onUpdateTargetPrice(entry.product_id, parsed);
      }
    }
    triggerHaptic(8);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1600);
  };

  return (
    <article
      className={`rounded-2xl border p-4 shadow-sm transition ${
        isBelowTarget
          ? 'border-emerald-500 bg-emerald-50/40 dark:border-emerald-600 dark:bg-emerald-950/20'
          : 'border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900'
      }`}
    >
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
        {/* Levá část: Produkt a aktuální akce */}
        <div className="flex items-start gap-3">
          <CategoryVisual
            category={categorySlug}
            ean={eanPrimary}
            openFoodFactsEnabled={openFoodFactsEnabled}
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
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
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[11px] font-bold text-white">
                  <CheckCircle2 className="h-3 w-3" />
                  <span>{t.watchlistBelowTarget}</span>
                </span>
              )}
              {bestRating && <RatingBadge rating={bestRating} compact />}
            </div>

            <button
              type="button"
              onClick={() =>
                onSelectProduct(entry.product_id, bestOffer?.price_zone_id ?? null)
              }
              className="mt-1 inline-flex items-center gap-1.5 text-left text-sm font-bold text-neutral-900 hover:text-neutral-950 dark:text-white dark:hover:text-white"
            >
              <span>{displayName}</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0 text-neutral-400" />
            </button>

            {bestOffer && bestPrice !== null && bestUnitPrice !== null ? (
              <div className="mt-2 space-y-1.5 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-extrabold tabular-nums text-neutral-900 dark:text-white">
                    {t.cheapestPrefix} {formatCzk(bestPrice, lang)} (
                    {bestChain?.name ?? bestOffer.chain_id})
                  </span>
                  <span className="text-neutral-500 dark:text-neutral-400">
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
                      className="tactile-press inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold text-neutral-700 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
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

                {storesOpen && bestPerChain.length > 1 && (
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
                          className="tactile-press inline-flex items-center gap-1 rounded-md border border-neutral-200 bg-neutral-50 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-neutral-700 hover:border-neutral-500 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
                        >
                          <span
                            className="flex h-4 w-4 items-center justify-center rounded-full text-[8px] font-bold tracking-tight ring-1 ring-black/10"
                            style={getChainBadgeStyle(offer.chain_id, chain?.accent_color)}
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
                )}
              </div>
            ) : (
              <p className="mt-1.5 text-xs text-neutral-500 dark:text-neutral-400">
                {t.watchlistNoActiveOffer}
              </p>
            )}
          </div>
        </div>

        {/* Pravá část: Nastavení cílové ceny (input + slingshot slider) a odebrání */}
        <div className="flex flex-col gap-2 border-t border-neutral-100 pt-3 md:min-w-[260px] md:border-t-0 md:pt-0 dark:border-neutral-800">
          <div className="flex flex-wrap items-center gap-2 md:justify-end">
            <form onSubmit={handleSaveTarget} className="flex items-center gap-1.5">
              <label
                htmlFor={`watch-limit-${entry.product_id}`}
                className="text-xs font-medium text-neutral-600 dark:text-neutral-300"
              >
                {t.watchlistTargetShort}
              </label>
              <input
                id={`watch-limit-${entry.product_id}`}
                type="text"
                inputMode="decimal"
                value={limitText}
                onChange={(e) => setLimitText(e.target.value)}
                placeholder={t.targetPricePlaceholder}
                className="w-24 rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs font-semibold tabular-nums text-neutral-900 focus:border-neutral-500 focus:outline-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
              />
              <button
                type="submit"
                className="btn-ink-fill tactile-press rounded-lg bg-neutral-900 px-2.5 py-1.5 text-xs font-semibold text-white dark:bg-neutral-100 dark:text-neutral-950"
              >
                <span>{savedNotice ? t.watchlistSaved : t.watchlistSave}</span>
              </button>
            </form>

            <button
              type="button"
              onClick={() => {
                triggerHaptic(8);
                onRemoveWatch(entry.product_id);
              }}
              title={t.watchRemoveAria}
              aria-label={t.watchRemoveAria}
              className="tactile-press rounded-lg border border-neutral-200 p-1.5 text-neutral-500 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 dark:border-neutral-700 dark:text-neutral-400 dark:hover:border-rose-800 dark:hover:bg-rose-950/40 dark:hover:text-rose-300"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>

          {bestPrice !== null && (
            <SlingshotSlider
              id={`slider-watch-${entry.product_id}`}
              min={sliderMin}
              max={sliderMax}
              step={1}
              value={sliderValue}
              onChange={(nextVal) => setLimitText(String(nextVal))}
              label={t.targetPriceSliderLabel}
              valueDisplay={formatCzk(sliderValue, lang)}
              minLabel={formatCzk(sliderMin, lang)}
              maxLabel={formatCzk(sliderMax, lang)}
            />
          )}
        </div>
      </div>
    </article>
  );
}

export function WatchlistView({
  watchlist,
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
  const { t } = useI18n();

  if (watchlist.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-neutral-300 bg-white px-6 py-14 text-center dark:border-neutral-700 dark:bg-neutral-900">
        <Bookmark className="mb-3 h-8 w-8 text-neutral-900 dark:text-neutral-100" />
        <h2 className="text-base font-bold text-neutral-900 dark:text-white">
          {t.watchlistEmptyTitle}
        </h2>
        <p className="mt-1 max-w-md text-xs text-neutral-500 dark:text-neutral-400">
          {t.watchlistEmptyDesc}
        </p>
        <button
          type="button"
          onClick={onSwitchToOffers}
          className="btn-ink-fill tactile-press mt-4 rounded-xl bg-neutral-950 px-4 py-2 text-xs font-semibold text-white hover:bg-neutral-800 dark:bg-neutral-100 dark:text-neutral-950 dark:hover:bg-white"
        >
          <span>{t.watchlistBrowseOffersBtn}</span>
        </button>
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

  return (
    <section aria-label={t.watchlistSectionAria} className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-neutral-200 bg-white px-4 py-3 text-xs text-neutral-600 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300">
        <span>
          {t.watchlistSummaryPrefix}{' '}
          <strong className="text-neutral-900 dark:text-white">{watchlist.length}</strong>{' '}
          {t.watchlistSummaryMid}{' '}
          <strong>{loyaltyMode ? t.stateOn : t.stateOff}</strong>).
        </span>

        {notificationsSupported && (
          <button
            id="btn-watchlist-notifications"
            type="button"
            onClick={() => {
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
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
              notificationsEnabled
                ? 'border-emerald-600 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-300'
                : 'border-neutral-300 bg-neutral-50 text-neutral-700 hover:border-neutral-500 disabled:opacity-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200'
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
        {watchlist.map((entry) => (
          <WatchlistRow
            key={entry.product_id}
            entry={entry}
            product={catalogMap.get(entry.product_id)}
            matchingOffers={offersByProduct.get(entry.product_id) ?? []}
            chainsMap={chainsMap}
            loyaltyMode={loyaltyMode}
            openFoodFactsEnabled={openFoodFactsEnabled}
            onSelectProduct={onSelectProduct}
            onRemoveWatch={onRemoveWatch}
            onUpdateTargetPrice={onUpdateTargetPrice}
          />
        ))}
      </div>
    </section>
  );
}
