import {
  BarChart3,
  Bookmark,
  Check,
  ChevronDown,
  Flag,
  Loader2,
  ReceiptText,
  Share2,
  Store,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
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
  formatCzk,
  formatUnitCzk,
  getEffectivePrice,
  getEffectiveRating,
  getEffectiveUnitPrice,
} from '../utils/formatters';
import { CrossStoreCompare } from './CrossStoreCompare';
import { PriceStepChart } from './PriceStepChart';
import { RatingBadge } from './RatingBadge';
import { RatingBreakdownPanel } from './RatingBreakdownPanel';
import { ShrinkflationNotice } from './ShrinkflationNotice';

interface ProductDetailModalProps {
  productId: string | null;
  preferredZoneId: string | null;
  onClose: () => void;
  chainsMap: Map<ChainId, ChainInfo>;
  zonesMap: Map<string, PriceZoneInfo>;
  activeZoneIds: string[];
  loyaltyMode: boolean;
  darkMode: boolean;
  asOfDate: string;
  watchEntry: WatchlistEntry | undefined;
  onToggleWatch: (productId: string, suggestedTarget: number | null) => void;
  onUpdateTargetPrice: (productId: string, targetPriceCzk: number | null) => void;
  onOpenMethodology: () => void;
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
  asOfDate,
  watchEntry,
  onToggleWatch,
  onUpdateTargetPrice,
  onOpenMethodology,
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

  useEffect(() => {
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

  const cheapestOffer = useMemo(() => {
    if (!detail || detail.active_offers.length === 0) return null;
    const sorted = [...detail.active_offers].sort(
      (a, b) => getEffectiveUnitPrice(a, loyaltyMode) - getEffectiveUnitPrice(b, loyaltyMode)
    );
    return sorted[0];
  }, [detail, loyaltyMode]);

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

  const uniqueChainsCount = detail
    ? new Set(detail.active_offers.map((o) => o.chain_id)).size
    : 0;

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
    const priceLabel = highlightedOffer
      ? formatCzk(getEffectivePrice(highlightedOffer, loyaltyMode), lang)
      : '';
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
      setShareCopied(true);
      window.setTimeout(() => setShareCopied(false), 2200);
    } catch {
      // Fallback bez Clipboard API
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

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-detail-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-2xl border border-neutral-200 bg-white shadow-2xl sm:rounded-2xl dark:border-neutral-800 dark:bg-[#141414]">
        {/* Mobilní úchopový indikátor (Bottom Sheet) */}
        <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-neutral-300 sm:hidden dark:bg-neutral-700" />
        {/* Záhlaví detailu */}
        <div className="flex items-start justify-between gap-4 border-b border-neutral-200 px-5 py-4 dark:border-neutral-800">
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
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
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
              className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Tělo modálu */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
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
              {/* Stručný přehled nejlepší ceny + Hlídání cílové ceny (Watchlist) */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-neutral-50 p-3.5 dark:border-neutral-800 dark:bg-neutral-800/50">
                <div className="flex flex-wrap items-center gap-3">
                  {highlightedOffer && (
                    <div className="flex items-baseline gap-2 pr-2">
                      <span className="text-lg font-extrabold tabular-nums text-neutral-900 dark:text-white">
                        {formatCzk(getEffectivePrice(highlightedOffer, loyaltyMode), lang)}
                      </span>
                      <span className="text-xs font-semibold tabular-nums text-neutral-500 dark:text-neutral-400">
                        (
                        {formatUnitCzk(
                          getEffectiveUnitPrice(highlightedOffer, loyaltyMode),
                          detail.product.base_unit,
                          lang
                        )}
                        )
                      </span>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      onToggleWatch(
                        detail.product.id,
                        highlightedOffer
                          ? getEffectivePrice(highlightedOffer, loyaltyMode)
                          : null
                      )
                    }
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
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
                      highlightedOffer
                        ? formatCzk(getEffectivePrice(highlightedOffer, loyaltyMode), lang)
                        : t.targetPricePlaceholder
                    }
                    className="w-24 rounded-lg border border-neutral-300 bg-white px-2.5 py-1 text-xs font-semibold tabular-nums text-neutral-900 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-neutral-800 px-3 py-1 text-xs font-semibold text-white hover:bg-neutral-900 dark:bg-neutral-200 dark:text-neutral-900"
                  >
                    {t.saveLimitBtn}
                  </button>
                </form>
              </div>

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
                    onClick={() => setIsBreakdownOpen((prev) => !prev)}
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
                  onClick={() => setIsStoresOpen((prev) => !prev)}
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
