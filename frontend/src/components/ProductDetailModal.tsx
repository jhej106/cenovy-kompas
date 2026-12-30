import {
  BarChart3,
  Bookmark,
  Check,
  ChevronDown,
  Flag,
  Loader2,
  ReceiptText,
  Share2,
  Star,
  Store,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { getCategoryLabel } from '../constants/categories';
import { useI18n } from '../i18n/I18nContext';
import { getLocalizedGradeLabel } from '../i18n/translations';
import type {
  ChainId,
  ChainInfo,
  PriceZoneInfo,
  ProductDetailPayload,
  WatchlistEntry,
} from '../types';
import {
  fetchApiJson,
  formatBaseUnit,
  formatCzk,
  formatPackageSize,
  formatUnitCzk,
  getEffectivePrice,
  getEffectiveRating,
  getEffectiveUnitPrice,
} from '../utils/formatters';
import { triggerHaptic } from '../utils/tactile';
import { CrossStoreCompare } from './CrossStoreCompare';
import { PriceStepChart } from './PriceStepChart';
import { RatingBadge } from './RatingBadge';
import { RatingBreakdownPanel } from './RatingBreakdownPanel';
import { ShrinkflationNotice } from './ShrinkflationNotice';
import { PriceRangeBar, SlingshotSlider } from './TactileControls';

interface ProductDetailModalProps {
  productId: string | null;
  preferredZoneId: string | null;
  onClose: () => void;
  chainsMap: Map<ChainId, ChainInfo>;
  zonesMap: Map<string, PriceZoneInfo>;
  activeZoneIds: string[];
  loyaltyMode: boolean;
  darkMode: boolean;
  amoledMode?: boolean;
  asOfDate: string;
  watchEntry: WatchlistEntry | undefined;
  onToggleWatch: (productId: string, suggestedTarget: number | null) => void;
  onUpdateTargetPrice: (productId: string, targetPriceCzk: number | null) => void;
  onOpenMethodology: () => void;
  onNotify?: (message: string) => void;
}

export function ProductDetailModal({
  productId,
  preferredZoneId,
  onClose,
  chainsMap,
  zonesMap,
  activeZoneIds,
  loyaltyMode,
  darkMode,
  amoledMode = false,
  asOfDate,
  watchEntry,
  onToggleWatch,
  onUpdateTargetPrice,
  onOpenMethodology,
  onNotify,
}: ProductDetailModalProps) {
  const { lang, t } = useI18n();
  const [detail, setDetail] = useState<ProductDetailPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [chartZoneId, setChartZoneId] = useState<string>('');
  const [targetInput, setTargetInput] = useState<string>('');
  const [shareCopied, setShareCopied] = useState(false);

  // Výbalné sekce jsou ve výchozím stavu sbalené, aby uživatel nebyl zahlcen čísly
  const [isBreakdownOpen, setIsBreakdownOpen] = useState(false);
  const [isStoresOpen, setIsStoresOpen] = useState(false);

  // V2: Gesture Spring Bottom Sheet na mobilních zařízeních
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{ y: number; time: number } | null>(null);

  useEffect(() => {
    setDragY(0);
    setIsDragging(false);
    dragStartRef.current = null;

    if (!productId) {
      setDetail(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    setShareCopied(false);
    setIsBreakdownOpen(false);
    setIsStoresOpen(false);

    fetchApiJson<ProductDetailPayload>(`products/${productId}.json`)
      .then((payload) => {
        if (cancelled) return;
        setDetail(payload);
        const zonesWithHist = Object.keys(payload.history_by_zone);
        const chosenZone =
          preferredZoneId && zonesWithHist.includes(preferredZoneId)
            ? preferredZoneId
            : (zonesWithHist[0] ?? '');
        setChartZoneId(chosenZone);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : t.detailLoadError);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [preferredZoneId, productId, t.detailLoadError]);

  useEffect(() => {
    setTargetInput(
      watchEntry?.target_price_czk ? String(watchEntry.target_price_czk) : ''
    );
  }, [watchEntry]);

  const sortedActiveOffers = useMemo(() => {
    if (!detail || detail.active_offers.length === 0) return [];
    return [...detail.active_offers].sort(
      (a, b) =>
        getEffectiveUnitPrice(a, loyaltyMode) - getEffectiveUnitPrice(b, loyaltyMode)
    );
  }, [detail, loyaltyMode]);

  const cheapestOffer = sortedActiveOffers[0] ?? null;

  const crossStoreBestVariant = useMemo(() => {
    if (sortedActiveOffers.length < 2 || !cheapestOffer) return null;
    const distinctSizes = new Set(
      sortedActiveOffers.map(
        (o) => `${o.package_size}_${o.package_unit}_${o.is_per_100g ? 1 : 0}`
      )
    );
    if (distinctSizes.size < 2) return null;
    const mostExpensive = sortedActiveOffers[sortedActiveOffers.length - 1];
    const bestUnit = getEffectiveUnitPrice(cheapestOffer, loyaltyMode);
    const worstUnit = getEffectiveUnitPrice(mostExpensive, loyaltyMode);
    const pct =
      worstUnit > 0 ? Math.round(((worstUnit - bestUnit) / worstUnit) * 100) : 0;
    return {
      offer: cheapestOffer,
      worstOffer: mostExpensive,
      bestUnit,
      savingsPct: pct,
    };
  }, [cheapestOffer, loyaltyMode, sortedActiveOffers]);

  const highlightedOffer = useMemo(() => {
    if (!detail || detail.active_offers.length === 0) return null;
    const matchByZone = detail.active_offers.find(
      (o) => o.price_zone_id === chartZoneId
    );
    return matchByZone ?? cheapestOffer;
  }, [chartZoneId, cheapestOffer, detail]);

  if (!productId) return null;

  const activeRating = highlightedOffer
    ? getEffectiveRating(highlightedOffer, loyaltyMode)
    : null;
  const effHighlightPrice = highlightedOffer
    ? getEffectivePrice(highlightedOffer, loyaltyMode)
    : null;
  const effHighlightUnit = highlightedOffer
    ? getEffectiveUnitPrice(highlightedOffer, loyaltyMode)
    : null;

  const uniqueChainsCount = detail
    ? new Set(detail.active_offers.map((o) => o.chain_id)).size
    : 0;

  const sliderMin = effHighlightPrice
    ? Math.max(1, Math.floor(effHighlightPrice * 0.5))
    : 10;
  const sliderMax = effHighlightPrice
    ? Math.max(sliderMin + 5, Math.ceil(effHighlightPrice * 1.15))
    : 100;
  const parsedTarget = parseFloat(targetInput.replace(',', '.'));
  const sliderValue =
    Number.isFinite(parsedTarget) && parsedTarget > 0
      ? Math.round(Math.min(sliderMax, Math.max(sliderMin, parsedTarget)))
      : effHighlightPrice
        ? Math.round(effHighlightPrice)
        : sliderMin;

  const handleSheetTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (typeof window !== 'undefined' && window.innerWidth >= 640) return;
    const touch = e.touches[0];
    if (!touch) return;
    dragStartRef.current = { y: touch.clientY, time: Date.now() };
    setIsDragging(true);
  };

  const handleSheetTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    const touch = e.touches[0];
    if (!touch) return;
    const dy = touch.clientY - dragStartRef.current.y;
    // Směrem nahoru pružinový odpor (rubber-band), dolů plynulý posun
    setDragY(dy >= 0 ? dy : dy * 0.16);
  };

  const handleSheetTouchEnd = () => {
    if (!dragStartRef.current) return;
    const elapsed = Math.max(1, Date.now() - dragStartRef.current.time);
    const velocity = dragY / elapsed;
    const shouldClose = dragY > 96 || (dragY > 36 && velocity > 0.55);
    dragStartRef.current = null;
    setIsDragging(false);

    if (shouldClose) {
      triggerHaptic(10);
      setDragY(0);
      onClose();
    } else {
      setDragY(0);
    }
  };

  const handleShareProduct = async () => {
    if (!detail) return;
    const shareUrl = new URL(window.location.href);
    shareUrl.searchParams.set('product', detail.product.id);
    if (chartZoneId) {
      shareUrl.searchParams.set('zone', chartZoneId);
    } else {
      shareUrl.searchParams.delete('zone');
    }
    const urlStr = shareUrl.toString();
    const priceLabel = effHighlightPrice ? formatCzk(effHighlightPrice, lang) : '';
    const shareText = priceLabel
      ? t.shareTextTemplate
          .replace('{name}', detail.product.canonical_name)
          .replace('{price}', priceLabel)
      : detail.product.canonical_name;

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${detail.product.canonical_name} · ${t.appTitle}`,
          text: shareText,
          url: urlStr,
        });
        return;
      } catch {
        // Uživatel zavřel dialog sdílení nebo Web Share není dostupný -> fallback do schránky
      }
    }

    try {
      await navigator.clipboard.writeText(urlStr);
      triggerHaptic(8);
      setShareCopied(true);
      onNotify?.(t.toastLinkCopied);
      window.setTimeout(() => setShareCopied(false), 2200);
    } catch {
      window.prompt(t.shareProductBtn, urlStr);
    }
  };

  // Předvyplněné GitHub Issue formuláře pro nenápadné nahlášení chyby ceny nebo přidání běžné ceny
  const activeChainName = highlightedOffer
    ? chainsMap.get(highlightedOffer.chain_id)?.name ?? 'Více řetězců / Obecný dotaz'
    : 'Více řetězců / Obecný dotaz';

  const reportErrorUrl = detail
    ? (() => {
        const params = new URLSearchParams({
          template: 'data_correction.yml',
          title: `[DATA] ${detail.product.canonical_name}`,
          request_type:
            'Oprava chybně přečtené ceny, gramáže nebo podmínky věrnostní karty',
          chain: activeChainName,
          product_name: `${detail.product.canonical_name} (ID: ${detail.product.id}${chartZoneId ? `, zóna: ${chartZoneId}` : ''})`,
          details: highlightedOffer
            ? `Aplikace zobrazuje: ${formatCzk(getEffectivePrice(highlightedOffer, loyaltyMode), 'cs')} (${formatUnitCzk(getEffectiveUnitPrice(highlightedOffer, loyaltyMode), detail.product.base_unit, 'cs')}), balení ${highlightedOffer.package_size} ${highlightedOffer.package_unit}.\nSkutečnost v letáku / na prodejně: `
            : 'Popis nepřesnosti: ',
        });
        return `https://github.com/jhej106/cenovy-kompas/issues/new?${params.toString()}`;
      })()
    : '';

  const submitRegularPriceUrl = detail
    ? (() => {
        const params = new URLSearchParams({
          template: 'regular_price_submission.yml',
          title: `[BĚŽNÁ CENA] ${detail.product.canonical_name}`,
          chain: activeChainName,
          product_name: detail.product.canonical_name,
          package_text: `${detail.product.current_package_size} ${detail.product.current_package_unit}`,
          ean: detail.product.ean_primary ?? '',
        });
        return `https://github.com/jhej106/cenovy-kompas/issues/new?${params.toString()}`;
      })()
    : '';

  const backdropAlpha = Math.max(0.2, 0.6 - Math.max(0, dragY) / 500);

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      style={{ backgroundColor: `rgba(0, 0, 0, ${backdropAlpha.toFixed(2)})` }}
      className="fixed inset-0 z-50 flex items-end justify-center p-0 backdrop-blur-sm transition-colors sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-detail-title"
    >
      <div
        style={{
          transform: dragY !== 0 ? `translateY(${dragY.toFixed(1)}px)` : undefined,
          transition: isDragging
            ? 'none'
            : 'transform 300ms cubic-bezier(0.34, 1.4, 0.64, 1)',
        }}
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-2xl border border-neutral-200 bg-white shadow-2xl sm:rounded-2xl dark:border-neutral-800 dark:bg-[#141414]"
      >
        {/* Mobilní gesto úchopu (Bottom Sheet drag-to-dismiss) */}
        <div
          onTouchStart={handleSheetTouchStart}
          onTouchMove={handleSheetTouchMove}
          onTouchEnd={handleSheetTouchEnd}
          onTouchCancel={handleSheetTouchEnd}
          style={{ touchAction: 'none' }}
          className="cursor-grab select-none active:cursor-grabbing sm:cursor-auto"
        >
          <div className="mx-auto mb-1 mt-2.5 h-1.5 w-11 rounded-full bg-neutral-300 sm:hidden dark:bg-neutral-700" />
          {/* Záhlaví detailu */}
          <div className="flex items-start justify-between gap-4 border-b border-neutral-200 px-5 py-3.5 sm:py-4 dark:border-neutral-800">
            <div>
              {detail && (
                <p className="font-mono text-[11px] text-neutral-500 dark:text-neutral-400">
                  {getCategoryLabel(detail.product.category_slug, lang)}
                  {detail.product.brand ? ` · ${detail.product.brand}` : ''}
                  {detail.product.ean_primary ? ` · EAN ${detail.product.ean_primary}` : ''}
                </p>
              )}
              <h2
                id="product-detail-title"
                className="mt-0.5 text-lg font-bold tracking-tight text-neutral-950 dark:text-neutral-50"
              >
                {detail?.product.canonical_name ?? t.detailLoadingTitle}
              </h2>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {detail && (
                <button
                  id="btn-share-product"
                  type="button"
                  onClick={handleShareProduct}
                  className={`tactile-press inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                    shareCopied
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:border-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-neutral-400 hover:text-neutral-950 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200'
                  }`}
                >
                  {shareCopied ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Share2 className="h-3.5 w-3.5" />
                  )}
                  <span>{shareCopied ? t.shareCopiedLabel : t.shareProductBtn}</span>
                </button>
              )}
              <button
                id="btn-close-product-detail"
                type="button"
                onClick={onClose}
                aria-label={t.detailCloseAria}
                className="tactile-press rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>

        {/* Tělo modálu */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          {loading && (
            <div className="flex items-center justify-center py-14 text-sm text-neutral-500">
              <Loader2 className="mr-2 h-5 w-5 animate-spin text-neutral-900 dark:text-neutral-100" />
              <span>{t.detailLoadingHistory}</span>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
              {error}
            </div>
          )}

          {detail && !loading && (
            <>
              {/* Stručný přehled nejlepší ceny + 6M range + Hlídání cílové ceny (Watchlist + slingshot slider) */}
              <div className="space-y-3 rounded-xl border border-neutral-200 bg-neutral-50 p-3.5 dark:border-neutral-800 dark:bg-neutral-800/40">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3">
                    {highlightedOffer && effHighlightPrice !== null && effHighlightUnit !== null && (
                      <div className="flex items-baseline gap-2 pr-1">
                        <span className="text-lg font-extrabold tabular-nums text-neutral-950 dark:text-white">
                          {formatCzk(effHighlightPrice, lang)}
                        </span>
                        <span className="font-mono text-xs font-medium tabular-nums text-neutral-500 dark:text-neutral-400">
                          ({formatUnitCzk(effHighlightUnit, detail.product.base_unit, lang)})
                        </span>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        onToggleWatch(detail.product.id, effHighlightPrice)
                      }
                      className={`tactile-press inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold ${
                        watchEntry
                          ? 'bg-neutral-950 text-white dark:bg-neutral-100 dark:text-neutral-950'
                          : 'border border-neutral-300 bg-white text-neutral-700 hover:border-neutral-500 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200'
                      }`}
                    >
                      <Bookmark
                        className={`h-3.5 w-3.5 ${watchEntry ? 'fill-current' : ''}`}
                      />
                      <span>{watchEntry ? t.watchingBtn : t.watchBtn}</span>
                    </button>
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const parsed = parseFloat(targetInput.replace(',', '.'));
                      onUpdateTargetPrice(
                        detail.product.id,
                        Number.isFinite(parsed) && parsed > 0 ? parsed : null
                      );
                    }}
                    className="flex items-center gap-2 text-xs"
                  >
                    <label
                      htmlFor="input-target-price"
                      className="font-medium text-neutral-600 dark:text-neutral-300"
                    >
                      {t.targetPriceLabel}
                    </label>
                    <input
                      id="input-target-price"
                      type="text"
                      inputMode="decimal"
                      value={targetInput}
                      onChange={(e) => setTargetInput(e.target.value)}
                      placeholder={
                        effHighlightPrice !== null
                          ? formatCzk(effHighlightPrice, lang)
                          : t.targetPricePlaceholder
                      }
                      className="w-24 rounded-lg border border-neutral-300 bg-white px-2.5 py-1 text-xs font-semibold tabular-nums text-neutral-900 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
                    />
                    <button
                      type="submit"
                      className="btn-ink-fill tactile-press rounded-lg bg-neutral-900 px-3 py-1 text-xs font-semibold text-white dark:bg-neutral-100 dark:text-neutral-950"
                    >
                      <span>{t.saveLimitBtn}</span>
                    </button>
                  </form>
                </div>

                {effHighlightUnit !== null &&
                  activeRating?.components?.min_180d_unit_price_czk &&
                  activeRating?.components?.max_180d_unit_price_czk && (
                    <PriceRangeBar
                      currentUnitPrice={effHighlightUnit}
                      minUnitPrice={activeRating.components.min_180d_unit_price_czk}
                      maxUnitPrice={activeRating.components.max_180d_unit_price_czk}
                      medianUnitPrice={activeRating.components.median_180d_unit_price_czk}
                      baseUnit={detail.product.base_unit}
                      isYearlyLow={activeRating.is_yearly_low}
                      lang={lang}
                      tooltipTemplate={t.range6mTooltip}
                    />
                  )}

                {effHighlightPrice !== null && (
                  <SlingshotSlider
                    id="slider-target-price-detail"
                    min={sliderMin}
                    max={sliderMax}
                    step={1}
                    value={sliderValue}
                    onChange={(nextVal) => setTargetInput(String(nextVal))}
                    label={t.targetPriceSliderLabel}
                    valueDisplay={formatCzk(sliderValue, lang)}
                    minLabel={formatCzk(sliderMin, lang)}
                    maxLabel={formatCzk(sliderMax, lang)}
                  />
                )}
              </div>

              {/* V2: Nejvýhodnější varianta napříč aktivními obchody při více velikostech balení */}
              {crossStoreBestVariant && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(6);
                    setChartZoneId(crossStoreBestVariant.offer.price_zone_id);
                  }}
                  className="tactile-press flex w-full flex-wrap items-center gap-1.5 rounded-xl border border-emerald-200/80 bg-emerald-50/75 px-3.5 py-2.5 text-left text-xs text-emerald-900 hover:border-emerald-400 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200"
                >
                  <Star className="h-3.5 w-3.5 shrink-0 fill-emerald-600 text-emerald-600 dark:fill-emerald-400 dark:text-emerald-400" />
                  <span className="font-semibold">{t.bestValueVariantPrefix}</span>
                  <span className="font-bold">
                    {formatPackageSize(
                      crossStoreBestVariant.offer.package_size,
                      crossStoreBestVariant.offer.package_unit,
                      crossStoreBestVariant.offer.is_per_100g,
                      lang
                    )}
                  </span>
                  <span>
                    ·{' '}
                    {chainsMap.get(crossStoreBestVariant.offer.chain_id)?.name ??
                      crossStoreBestVariant.offer.chain_id}
                  </span>
                  <span className="font-mono font-semibold tabular-nums">
                    (
                    {formatUnitCzk(
                      crossStoreBestVariant.bestUnit,
                      detail.product.base_unit,
                      lang
                    )}
                    )
                  </span>
                  {crossStoreBestVariant.savingsPct >= 3 && (
                    <span className="text-emerald-800/90 dark:text-emerald-300/90">
                      ·{' '}
                      {t.bestValueLessPerUnit
                        .replace('{pct}', String(crossStoreBestVariant.savingsPct))
                        .replace('{unit}', formatBaseUnit(detail.product.base_unit, lang))
                        .replace(
                          '{other}',
                          formatPackageSize(
                            crossStoreBestVariant.worstOffer.package_size,
                            crossStoreBestVariant.worstOffer.package_unit,
                            crossStoreBestVariant.worstOffer.is_per_100g,
                            lang
                          )
                        )}
                    </span>
                  )}
                </button>
              )}

              {/* Případné upozornění na změnu velikosti balení */}
              <ShrinkflationNotice events={detail.shrinkflation_events} />

              {/* Schůdkový graf Apache ECharts */}
              <div>
                <h3 className="mb-2 text-sm font-bold text-neutral-900 dark:text-white">
                  {t.chartHeading}
                </h3>
                <PriceStepChart
                  historyByZone={detail.history_by_zone}
                  selectedZoneId={chartZoneId}
                  onSelectZoneId={setChartZoneId}
                  zonesMap={zonesMap}
                  baseUnit={detail.product.base_unit}
                  loyaltyMode={loyaltyMode}
                  median180dUnitPrice={
                    activeRating?.components?.median_180d_unit_price_czk ?? null
                  }
                  shrinkflationEvents={detail.shrinkflation_events}
                  darkMode={darkMode}
                  amoledMode={amoledMode}
                  asOfDate={asOfDate}
                />
              </div>

              {/* 1. VÝBALNÝ ROZKLIK: Matematický rozbor 4 složek ratingu */}
              {activeRating && (
                <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900/70">
                  <button
                    id="btn-toggle-rating-breakdown"
                    type="button"
                    aria-expanded={isBreakdownOpen}
                    onClick={() => {
                      triggerHaptic(5);
                      setIsBreakdownOpen((prev) => !prev);
                    }}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-neutral-50 dark:hover:bg-neutral-800/60"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <BarChart3 className="h-4 w-4 shrink-0 text-neutral-900 dark:text-neutral-100" />
                      <div className="min-w-0">
                        <span className="block text-sm font-bold text-neutral-900 dark:text-white">
                          {t.breakdownTitle}
                        </span>
                        <span className="block truncate text-xs text-neutral-500 dark:text-neutral-400">
                          {zonesMap.get(highlightedOffer?.price_zone_id ?? '')
                            ?.zone_name ?? chartZoneId}{' '}
                          · {getLocalizedGradeLabel(activeRating, lang)}
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2.5">
                      <RatingBadge rating={activeRating} compact />
                      <ChevronDown
                        className={`h-4 w-4 text-neutral-400 transition-transform duration-200 ${
                          isBreakdownOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </div>
                  </button>

                  {isBreakdownOpen && (
                    <div className="border-t border-neutral-200 p-4 dark:border-neutral-800">
                      <RatingBreakdownPanel
                        rating={activeRating}
                        baseUnit={detail.product.base_unit}
                        onOpenMethodology={onOpenMethodology}
                      />
                    </div>
                  )}
                </div>
              )}

              {/* 2. VÝBALNÝ ROZKLIK: Srovnání cen ve všech obchodech a cenových zónách */}
              <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900/70">
                <button
                  id="btn-toggle-all-stores"
                  type="button"
                  aria-expanded={isStoresOpen}
                  onClick={() => {
                    triggerHaptic(5);
                    setIsStoresOpen((prev) => !prev);
                  }}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-neutral-50 dark:hover:bg-neutral-800/60"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Store className="h-4 w-4 shrink-0 text-neutral-900 dark:text-neutral-100" />
                    <div className="min-w-0">
                      <span className="block text-sm font-bold text-neutral-900 dark:text-white">
                        {t.allStoresCompareTitle}
                      </span>
                      <span className="block truncate text-xs text-neutral-500 dark:text-neutral-400">
                        {detail.active_offers.length > 0
                          ? t.availableInStores
                              .replace('{chains}', String(uniqueChainsCount))
                              .replace('{zones}', String(detail.active_offers.length))
                          : t.noActiveFlyerOffer}
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2.5">
                    {cheapestOffer && (
                      <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-bold tabular-nums text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                        {t.fromPricePrefix}
                        {formatCzk(getEffectivePrice(cheapestOffer, loyaltyMode), lang)}
                      </span>
                    )}
                    <ChevronDown
                      className={`h-4 w-4 text-neutral-400 transition-transform duration-200 ${
                        isStoresOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </div>
                </button>

                {isStoresOpen && (
                  <div className="space-y-2 border-t border-neutral-200 p-4 dark:border-neutral-800">
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                      {t.clickRowToSwitchZone}
                    </p>
                    <CrossStoreCompare
                      offers={detail.active_offers}
                      chainsMap={chainsMap}
                      zonesMap={zonesMap}
                      activeZoneIds={activeZoneIds}
                      loyaltyMode={loyaltyMode}
                      onSelectZoneForChart={setChartZoneId}
                    />
                  </div>
                )}
              </div>

              {/* Nenápadná patička detailu: nahlášení chyby ceny + přidání běžné ceny z regálu */}
              <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-1.5 border-t border-neutral-100 pt-2.5 text-[11px] text-neutral-400 dark:border-neutral-800/80 dark:text-neutral-500">
                <a
                  id="link-submit-regular-price"
                  href={submitRegularPriceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 transition hover:text-neutral-950 hover:underline dark:hover:text-white"
                >
                  <ReceiptText className="h-3 w-3" />
                  <span>{t.submitRegularPriceLink}</span>
                </a>
                <a
                  id="link-report-price-error"
                  href={reportErrorUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 transition hover:text-neutral-700 hover:underline dark:hover:text-neutral-300"
                >
                  <Flag className="h-3 w-3" />
                  <span>{t.reportPriceErrorLink}</span>
                </a>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
