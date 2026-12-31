import {
  BarChart3,
  BellRing,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Flag,
  Loader2,
  RefreshCw,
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
  sanitizeDisplayText,
} from '../utils/formatters';
import {
  MOTION_MS,
  triggerHaptic,
  useDoubleTapGuard,
  useModalBehavior,
  usePresence,
} from '../utils/tactile';
import { CrossStoreCompare } from './CrossStoreCompare';
import { LiquidFillButton } from './LiquidFill';
import {
  ConfettiBurst,
  FloatingInput,
  MorphingIcon,
  PopBadge,
  ProgressMorphButton,
  ScrambleText,
  SmoothAccordion,
} from './MotionPrimitives';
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
  const isOpen = Boolean(productId);
  const { mounted, isExiting } = usePresence(isOpen, MOTION_MS.modalExit);
  const modalCardRef = useRef<HTMLDivElement | null>(null);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);
  const guardTap = useDoubleTapGuard(320);

  const [detail, setDetail] = useState<ProductDetailPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [chartZoneId, setChartZoneId] = useState<string>('');
  const [targetInput, setTargetInput] = useState<string>('');
  const [targetError, setTargetError] = useState<string | null>(null);
  const [targetShakeKey, setTargetShakeKey] = useState(0);
  const [targetSaveState, setTargetSaveState] = useState<'idle' | 'loading' | 'success'>('idle');
  const [saveConfettiKey, setSaveConfettiKey] = useState(0);
  const [watchConfettiKey, setWatchConfettiKey] = useState(0);
  const [shareCopied, setShareCopied] = useState(false);

  // Výbalné sekce jsou ve výchozím stavu sbalené, aby uživatel nebyl zahlcen čísly
  const [isWatchPanelOpen, setIsWatchPanelOpen] = useState(false);
  const [isBreakdownOpen, setIsBreakdownOpen] = useState(false);
  const [isStoresOpen, setIsStoresOpen] = useState(false);

  // V2: Gesture Spring Bottom Sheet na mobilních zařízeních s okamžitou rychlostí posledního pohybu
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef<{
    startY: number;
    lastY: number;
    lastTime: number;
    velocityY: number;
    fromBody: boolean;
    active: boolean;
  } | null>(null);

  useModalBehavior(isOpen, onClose, modalCardRef);

  useEffect(() => {
    setDragY(0);
    setIsDragging(false);
    dragRef.current = null;
    setTargetError(null);
    setTargetSaveState('idle');

    if (!productId) {
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    setShareCopied(false);
    setIsWatchPanelOpen(false);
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
      .catch(() => {
        if (!cancelled) {
          setError(t.detailLoadError);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [preferredZoneId, productId, retryCount, t.detailLoadError]);

  useEffect(() => {
    setTargetInput(
      watchEntry?.target_price_czk ? String(watchEntry.target_price_czk) : ''
    );
    setTargetError(null);
  }, [watchEntry, productId]);

  const sortedActiveOffers = useMemo(() => {
    if (!detail || detail.active_offers.length === 0) return [];
    return [...detail.active_offers].sort(
      (a, b) =>
        getEffectiveUnitPrice(a, loyaltyMode) - getEffectiveUnitPrice(b, loyaltyMode)
    );
  }, [detail, loyaltyMode]);

  const cheapestOffer = sortedActiveOffers[0] ?? null;

  // Srovnání variant pouze u stejné základní jednotky (kg vs kg, l vs l, ks vs ks)
  const crossStoreBestVariant = useMemo(() => {
    if (!detail || sortedActiveOffers.length < 2) return null;
    const comparableOffers = sortedActiveOffers.filter(
      (o) =>
        o.base_unit === detail.product.base_unit &&
        Number.isFinite(getEffectiveUnitPrice(o, loyaltyMode)) &&
        getEffectiveUnitPrice(o, loyaltyMode) > 0
    );
    if (comparableOffers.length < 2) return null;
    const distinctSizes = new Set(
      comparableOffers.map(
        (o) => `${o.package_size}_${o.package_unit}_${o.is_per_100g ? 1 : 0}`
      )
    );
    if (distinctSizes.size < 2) return null;
    const best = comparableOffers[0];
    const mostExpensive = comparableOffers[comparableOffers.length - 1];
    const bestUnit = getEffectiveUnitPrice(best, loyaltyMode);
    const worstUnit = getEffectiveUnitPrice(mostExpensive, loyaltyMode);
    const pct =
      worstUnit > 0 ? Math.round(((worstUnit - bestUnit) / worstUnit) * 100) : 0;
    return {
      offer: best,
      worstOffer: mostExpensive,
      bestUnit,
      savingsPct: pct,
    };
  }, [detail, loyaltyMode, sortedActiveOffers]);

  const highlightedOffer = useMemo(() => {
    if (!detail || detail.active_offers.length === 0) return null;
    const matchByZone = detail.active_offers.find(
      (o) => o.price_zone_id === chartZoneId
    );
    return matchByZone ?? cheapestOffer;
  }, [chartZoneId, cheapestOffer, detail]);

  if (!mounted) return null;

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

  const sliderMin =
    effHighlightPrice && effHighlightPrice > 0
      ? Math.max(1, Math.floor(effHighlightPrice * 0.5))
      : 10;
  const sliderMax =
    effHighlightPrice && effHighlightPrice > 0
      ? Math.max(sliderMin + 5, Math.ceil(effHighlightPrice * 1.15))
      : 100;
  const parsedTarget = parseFloat(targetInput.replace(',', '.'));
  const sliderValue =
    Number.isFinite(parsedTarget) && parsedTarget > 0
      ? Math.round(Math.min(sliderMax, Math.max(sliderMin, parsedTarget)))
      : effHighlightPrice && effHighlightPrice > 0
        ? Math.round(effHighlightPrice)
        : sliderMin;

  const beginSheetDrag = (clientY: number, fromBody: boolean) => {
    if (typeof window !== 'undefined' && window.innerWidth >= 640) return;
    const now = performance.now();
    dragRef.current = {
      startY: clientY,
      lastY: clientY,
      lastTime: now,
      velocityY: 0,
      fromBody,
      active: !fromBody,
    };
    if (!fromBody) {
      setIsDragging(true);
    }
  };

  const updateSheetDrag = (clientY: number) => {
    const state = dragRef.current;
    if (!state) return;
    const dy = clientY - state.startY;

    if (state.fromBody && !state.active) {
      const bodyScrollTop = scrollBodyRef.current?.scrollTop ?? 0;
      if (bodyScrollTop <= 0 && dy > 10) {
        state.active = true;
        state.startY = clientY;
        state.lastY = clientY;
        state.lastTime = performance.now();
        setIsDragging(true);
        return;
      }
      return;
    }

    const now = performance.now();
    const dt = Math.max(1, now - state.lastTime);
    state.velocityY = (clientY - state.lastY) / dt;
    state.lastY = clientY;
    state.lastTime = now;

    // Směrem nahoru pružinový odpor (rubber-band), dolů plynulý posun
    setDragY(dy >= 0 ? dy : dy * 0.16);
  };

  const endSheetDrag = () => {
    const state = dragRef.current;
    if (!state) return;
    const currentDrag = state.active ? state.lastY - state.startY : 0;
    const velocity = state.velocityY;
    const shouldClose =
      state.active && (currentDrag > 96 || (currentDrag > 34 && velocity > 0.45));
    dragRef.current = null;
    setIsDragging(false);

    if (shouldClose) {
      triggerHaptic(10);
      setDragY(0);
      onClose();
    } else {
      setDragY(0);
    }
  };

  const handleSaveTargetSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    const trimmed = targetInput.trim();
    if (!trimmed) {
      setTargetError(null);
      setTargetSaveState('loading');
      onUpdateTargetPrice(detail.product.id, null);
      window.setTimeout(() => {
        setTargetSaveState('success');
        window.setTimeout(() => setTargetSaveState('idle'), 1400);
      }, 160);
      return;
    }
    const parsed = parseFloat(trimmed.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed <= 0) {
      // Nikdy tiše nesmažeme stávající uložený limit při neplatném vstupu (#11 Shake Error)
      setTargetError(t.invalidTargetError);
      setTargetShakeKey((prev) => prev + 1);
      triggerHaptic(14);
      return;
    }
    setTargetError(null);
    setTargetSaveState('loading');
    onUpdateTargetPrice(detail.product.id, parsed);
    window.setTimeout(() => {
      setTargetSaveState('success');
      setSaveConfettiKey((k) => k + 1);
      window.setTimeout(() => setTargetSaveState('idle'), 1500);
    }, 160);
  };

  const handleShareProduct = () => {
    if (!detail) return;
    guardTap(() => {
      void (async () => {
        const shareUrl = new URL(window.location.href);
        shareUrl.searchParams.set('product', detail.product.id);
        if (chartZoneId) {
          shareUrl.searchParams.set('zone', chartZoneId);
        } else {
          shareUrl.searchParams.delete('zone');
        }
        const urlStr = shareUrl.toString();
        const priceLabel = effHighlightPrice ? formatCzk(effHighlightPrice, lang) : '';
        const cleanTitle = sanitizeDisplayText(detail.product.canonical_name);
        const shareText = priceLabel
          ? t.shareTextTemplate
              .replace('{name}', cleanTitle)
              .replace('{price}', priceLabel)
          : cleanTitle;

        if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
          try {
            await navigator.share({
              title: `${cleanTitle} · ${t.appTitle}`,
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
      })();
    });
  };

  const activeChainName = highlightedOffer
    ? (chainsMap.get(highlightedOffer.chain_id)?.name ?? 'Více řetězců / Obecný dotaz')
    : 'Více řetězců / Obecný dotaz';

  const cleanName = detail ? sanitizeDisplayText(detail.product.canonical_name) : '';

  const reportErrorUrl = detail
    ? (() => {
        const params = new URLSearchParams({
          template: 'data_correction.yml',
          title: `[DATA] ${cleanName}`,
          request_type:
            'Oprava chybně přečtené ceny, gramáže nebo podmínky věrnostní karty',
          chain: activeChainName,
          product_name: `${cleanName} (ID: ${detail.product.id}${chartZoneId ? `, zóna: ${chartZoneId}` : ''})`,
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
          title: `[BĚŽNÁ CENA] ${cleanName}`,
          chain: activeChainName,
          product_name: cleanName,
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
      className={`fixed inset-0 z-50 flex items-end justify-center p-0 backdrop-blur-sm sm:items-center sm:p-4 ${
        isExiting ? 'v2-backdrop-exit pointer-events-none' : 'v2-backdrop-enter'
      }`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-detail-title"
    >
      <div
        ref={modalCardRef}
        style={
          dragY !== 0
            ? {
                transform: `translateY(${dragY.toFixed(1)}px)`,
                transition: isDragging
                  ? 'none'
                  : 'transform 260ms cubic-bezier(0.34, 1.35, 0.64, 1)',
              }
            : undefined
        }
        className={`flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-t-2xl border border-neutral-200 bg-white shadow-2xl sm:max-h-[88dvh] sm:rounded-2xl dark:border-neutral-800 dark:bg-[#141414] ${
          !isDragging && dragY === 0
            ? isExiting
              ? 'v2-sheet-exit'
              : 'v2-sheet-enter'
            : ''
        }`}
      >
        {/* Mobilní gesto úchopu (Bottom Sheet drag-to-dismiss) */}
        <div
          onTouchStart={(e) => {
            const touch = e.touches[0];
            if (touch) beginSheetDrag(touch.clientY, false);
          }}
          onTouchMove={(e) => {
            const touch = e.touches[0];
            if (touch) updateSheetDrag(touch.clientY);
          }}
          onTouchEnd={endSheetDrag}
          onTouchCancel={endSheetDrag}
          style={{ touchAction: 'none' }}
          className="cursor-grab select-none active:cursor-grabbing sm:cursor-auto"
        >
          <div className="mx-auto mb-1 mt-2.5 h-1.5 w-11 rounded-full bg-neutral-300 sm:hidden dark:bg-neutral-700" />
          {/* Záhlaví detailu – oddělený breadcrumb bez kolize s tlačítky */}
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 border-b border-neutral-200 px-4 py-3 sm:gap-4 sm:px-5 sm:py-4 [@media(max-height:500px)]:py-2 dark:border-neutral-800">
            <div className="min-w-0">
              {detail && (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] text-neutral-600 dark:text-neutral-400 [@media(max-height:500px)]:hidden">
                  <span className="truncate">
                    {getCategoryLabel(detail.product.category_slug, lang)}
                    {detail.product.brand
                      ? ` · ${sanitizeDisplayText(detail.product.brand)}`
                      : ''}
                  </span>
                  {detail.product.ean_primary && (
                    <span className="rounded bg-neutral-100 px-1.5 py-0.5 text-[10px] leading-none text-neutral-600 dark:bg-neutral-800/80 dark:text-neutral-400">
                      EAN {detail.product.ean_primary}
                    </span>
                  )}
                </div>
              )}
              <h2
                id="product-detail-title"
                className="mt-1 break-words text-base font-bold tracking-tight text-neutral-950 [overflow-wrap:anywhere] sm:text-lg dark:text-neutral-50"
              >
                {detail ? cleanName : t.detailLoadingTitle}
              </h2>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
              {detail && (
                <button
                  id="btn-share-product"
                  type="button"
                  onClick={handleShareProduct}
                  aria-label={shareCopied ? t.shareCopiedLabel : t.shareProductBtn}
                  className={`tactile-press inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium ${
                    shareCopied
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:border-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-neutral-400 hover:text-neutral-950 dark:border-neutral-800 dark:bg-neutral-800/70 dark:text-neutral-200'
                  }`}
                >
                  <MorphingIcon
                    active={shareCopied}
                    className="h-4 w-4"
                    inactiveIcon={<Share2 className="h-4 w-4" />}
                    activeIcon={<Check className="h-4 w-4" />}
                  />
                  <span className="hidden sm:inline">
                    {shareCopied ? t.shareCopiedLabel : t.shareProductBtn}
                  </span>
                </button>
              )}
              <button
                id="btn-close-product-detail"
                type="button"
                onClick={onClose}
                aria-label={t.detailCloseAria}
                className="tactile-press inline-flex h-11 w-11 items-center justify-center rounded-lg text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950 dark:text-neutral-300 dark:hover:bg-neutral-800 dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>

        {/* Tělo modálu */}
        <div
          ref={scrollBodyRef}
          onTouchStart={(e) => {
            const touch = e.touches[0];
            if (touch && (scrollBodyRef.current?.scrollTop ?? 0) <= 0) {
              beginSheetDrag(touch.clientY, true);
            }
          }}
          onTouchMove={(e) => {
            const touch = e.touches[0];
            if (touch && dragRef.current?.fromBody) {
              updateSheetDrag(touch.clientY);
            }
          }}
          onTouchEnd={() => {
            if (dragRef.current?.fromBody) endSheetDrag();
          }}
          onTouchCancel={() => {
            if (dragRef.current?.fromBody) endSheetDrag();
          }}
          className="safe-bottom-sheet flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 pt-4 sm:px-5 sm:pt-5"
        >
          {loading && (
            <div className="flex items-center justify-center py-14 text-sm text-neutral-600 dark:text-neutral-400">
              <Loader2 className="mr-2 h-5 w-5 animate-spin text-neutral-900 dark:text-neutral-100" />
              <span>{t.detailLoadingHistory}</span>
            </div>
          )}

          {error && !loading && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
              <span className="min-w-0 flex-1">{error}</span>
              <button
                id="btn-retry-detail"
                type="button"
                onClick={() => setRetryCount((c) => c + 1)}
                className="tactile-press inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 text-xs font-semibold text-rose-900 hover:bg-rose-100 dark:border-rose-800 dark:bg-neutral-900 dark:text-rose-200"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>{t.retryBtn}</span>
              </button>
            </div>
          )}

          {detail && !loading && !error && (
            <>
              {/* Stručný přehled nejlepší ceny + 6M range (čistý content-first úvod) */}
              <div className="space-y-2.5 rounded-xl border border-neutral-200 bg-neutral-50 p-3.5 sm:p-4 dark:border-neutral-800 dark:bg-neutral-800/40">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  {highlightedOffer &&
                    effHighlightPrice !== null &&
                    effHighlightUnit !== null && (
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="text-xl font-extrabold tabular-nums text-neutral-950 dark:text-white">
                          <ScrambleText
                            text={formatCzk(effHighlightPrice, lang)}
                            scrambleOnMount
                            durationMs={300}
                          />
                        </span>
                        <span className="font-mono text-xs font-medium tabular-nums text-neutral-600 dark:text-neutral-400">
                          ({formatUnitCzk(effHighlightUnit, detail.product.base_unit, lang)})
                        </span>
                      </div>
                    )}

                  <div className="flex flex-wrap items-center gap-2">
                    {highlightedOffer && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-neutral-200 bg-white px-2 py-1 text-[11px] font-medium text-neutral-700 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300">
                        <Store className="h-3 w-3 shrink-0 text-neutral-500 dark:text-neutral-400" />
                        <span>
                          {chainsMap.get(highlightedOffer.chain_id)?.name ??
                            highlightedOffer.chain_id}
                        </span>
                      </span>
                    )}
                    {activeRating && <RatingBadge rating={activeRating} compact />}
                  </div>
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
              </div>

              {/* V2: Nejvýhodnější varianta napříč aktivními obchody při více velikostech balení */}
              {crossStoreBestVariant && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(6);
                    setChartZoneId(crossStoreBestVariant.offer.price_zone_id);
                  }}
                  className="tactile-press flex min-h-[44px] w-full flex-wrap items-center gap-1.5 rounded-xl border border-emerald-200/80 bg-emerald-50/75 px-4 py-2.5 text-left text-xs text-emerald-900 hover:border-emerald-400 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200"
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
              <div id="detail-price-chart-section">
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

              {/* 1. VÝBALNÝ ROZKLIK (POD GRAFEM): Hlídání ceny a nastavení limitu (#14 Accordion Smooth + #12 SVG Liquid Fill) */}
              <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900/70">
                <button
                  id="btn-toggle-watch-panel"
                  type="button"
                  aria-expanded={isWatchPanelOpen}
                  aria-controls="panel-watch-limit"
                  onClick={() => {
                    triggerHaptic(5);
                    setIsWatchPanelOpen((prev) => !prev);
                  }}
                  className={`v2-accordion-trigger flex min-h-[50px] w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-neutral-50 dark:hover:bg-neutral-800/60 ${
                    isWatchPanelOpen ? 'rounded-t-xl' : 'rounded-xl'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {watchEntry ? (
                      <BellRing className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Bookmark className="h-4 w-4 shrink-0 text-neutral-900 dark:text-neutral-100" />
                    )}
                    <div className="min-w-0">
                      <span className="block text-sm font-bold text-neutral-900 dark:text-white">
                        {t.watchAccordionTitle}
                      </span>
                      <span className="block truncate text-xs text-neutral-600 dark:text-neutral-400">
                        {watchEntry
                          ? watchEntry.target_price_czk !== null
                            ? t.watchAccordionSubtitleActive.replace(
                                '{price}',
                                formatCzk(watchEntry.target_price_czk, lang)
                              )
                            : t.watchAccordionSubtitleNoTarget
                          : t.watchAccordionSubtitleIdle}
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {watchEntry && (
                      <PopBadge
                        triggerKey={`watch-${watchEntry.target_price_czk ?? 'on'}`}
                        className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                      >
                        {watchEntry.target_price_czk !== null
                          ? formatCzk(watchEntry.target_price_czk, lang)
                          : t.watchAccordionBadgeOn}
                      </PopBadge>
                    )}
                    <MorphingIcon
                      active={isWatchPanelOpen}
                      className="h-4 w-4 text-neutral-500 dark:text-neutral-400"
                      inactiveIcon={<ChevronDown className="h-4 w-4" />}
                      activeIcon={<ChevronUp className="h-4 w-4" />}
                    />
                  </div>
                </button>

                <SmoothAccordion open={isWatchPanelOpen} id="panel-watch-limit">
                  <div className="space-y-3 border-t border-neutral-200 p-4 dark:border-neutral-800">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="relative inline-flex">
                        <LiquidFillButton
                          id="btn-detail-watch"
                          type="button"
                          tone="emerald"
                          filled={Boolean(watchEntry)}
                          onClick={() => {
                            guardTap(() => {
                              const willWatch = !watchEntry;
                              onToggleWatch(detail.product.id, effHighlightPrice);
                              if (willWatch) setWatchConfettiKey((k) => k + 1);
                            });
                          }}
                          className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3.5 text-xs font-bold ${
                            watchEntry
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-emerald-600/60 bg-white text-emerald-900 dark:border-emerald-500/50 dark:bg-neutral-900 dark:text-emerald-200'
                          }`}
                        >
                          <MorphingIcon
                            active={Boolean(watchEntry)}
                            className="h-3.5 w-3.5"
                            inactiveIcon={<Bookmark className="h-3.5 w-3.5" />}
                            activeIcon={<Bookmark className="h-3.5 w-3.5 fill-current" />}
                          />
                          <span>{watchEntry ? t.watchingBtn : t.watchBtn}</span>
                        </LiquidFillButton>
                        <ConfettiBurst burstKey={watchConfettiKey} />
                      </span>

                      <form
                        onSubmit={handleSaveTargetSubmit}
                        className="flex min-w-0 flex-wrap items-end gap-2 text-xs"
                      >
                        <FloatingInput
                          id="input-target-price"
                          label={t.targetPriceShortLabel}
                          inputMode="decimal"
                          value={targetInput}
                          onChange={(next) => {
                            setTargetInput(next);
                            if (targetError) setTargetError(null);
                          }}
                          placeholder={
                            effHighlightPrice !== null
                              ? formatCzk(effHighlightPrice, lang)
                              : t.targetPricePlaceholder
                          }
                          hasError={Boolean(targetError)}
                          errorShakeKey={targetShakeKey}
                          className="w-32"
                          inputClassName="font-semibold tabular-nums"
                        />
                        <ProgressMorphButton
                          id="btn-detail-save-limit"
                          type="submit"
                          state={targetSaveState}
                          confettiKey={saveConfettiKey}
                          liquidTone="emerald"
                          idleLabel={t.saveLimitBtn}
                          loadingLabel="…"
                          successLabel={t.watchlistSaved}
                          className="border border-emerald-600 bg-emerald-50 text-emerald-900 dark:border-emerald-500/80 dark:bg-emerald-950/50 dark:text-emerald-200"
                        />
                      </form>
                    </div>

                    {targetError && (
                      <p
                        role="alert"
                        className="text-[11px] font-medium text-rose-700 dark:text-rose-400"
                      >
                        {targetError}
                      </p>
                    )}

                    {effHighlightPrice !== null && (
                      <SlingshotSlider
                        id="slider-target-price-detail"
                        min={sliderMin}
                        max={sliderMax}
                        step={1}
                        value={sliderValue}
                        onChange={(nextVal) => {
                          setTargetInput(String(nextVal));
                          if (targetError) setTargetError(null);
                        }}
                        label={t.targetPriceSliderLabel}
                        valueDisplay={formatCzk(sliderValue, lang)}
                        minLabel={formatCzk(sliderMin, lang)}
                        maxLabel={formatCzk(sliderMax, lang)}
                      />
                    )}
                  </div>
                </SmoothAccordion>
              </div>

              {/* 2. VÝBALNÝ ROZKLIK: Matematický rozbor 4 složek ratingu (#14 Accordion Smooth) */}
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
                    className={`v2-accordion-trigger flex min-h-[48px] w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-neutral-50 dark:hover:bg-neutral-800/60 ${
                      isBreakdownOpen ? 'rounded-t-xl' : 'rounded-xl'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <BarChart3 className="h-4 w-4 shrink-0 text-neutral-900 dark:text-neutral-100" />
                      <div className="min-w-0">
                        <span className="block text-sm font-bold text-neutral-900 dark:text-white">
                          {t.breakdownTitle}
                        </span>
                        <span className="block truncate text-xs text-neutral-600 dark:text-neutral-400">
                          {zonesMap.get(highlightedOffer?.price_zone_id ?? '')
                            ?.zone_name ?? chartZoneId}{' '}
                          · {getLocalizedGradeLabel(activeRating, lang)}
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2.5">
                      <RatingBadge rating={activeRating} compact />
                      <MorphingIcon
                        active={isBreakdownOpen}
                        className="h-4 w-4 text-neutral-500 dark:text-neutral-400"
                        inactiveIcon={<ChevronDown className="h-4 w-4" />}
                        activeIcon={<ChevronUp className="h-4 w-4" />}
                      />
                    </div>
                  </button>

                  <SmoothAccordion open={isBreakdownOpen} id="panel-rating-breakdown">
                    <div className="border-t border-neutral-200 p-4 dark:border-neutral-800">
                      <RatingBreakdownPanel
                        rating={activeRating}
                        baseUnit={detail.product.base_unit}
                        onOpenMethodology={onOpenMethodology}
                      />
                    </div>
                  </SmoothAccordion>
                </div>
              )}

              {/* 3. VÝBALNÝ ROZKLIK: Srovnání cen ve všech obchodech a cenových zónách (#14 Accordion Smooth) */}
              <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900/70">
                <button
                  id="btn-toggle-all-stores"
                  type="button"
                  aria-expanded={isStoresOpen}
                  onClick={() => {
                    triggerHaptic(5);
                    setIsStoresOpen((prev) => !prev);
                  }}
                  className={`v2-accordion-trigger flex min-h-[48px] w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-neutral-50 dark:hover:bg-neutral-800/60 ${
                    isStoresOpen ? 'rounded-t-xl' : 'rounded-xl'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Store className="h-4 w-4 shrink-0 text-neutral-900 dark:text-neutral-100" />
                    <div className="min-w-0">
                      <span className="block text-sm font-bold text-neutral-900 dark:text-white">
                        {t.allStoresCompareTitle}
                      </span>
                      <span className="block truncate text-xs text-neutral-600 dark:text-neutral-400">
                        {detail.active_offers.length > 0
                          ? t.availableInStores
                              .replace('{chains}', String(uniqueChainsCount))
                              .replace('{zones}', String(detail.active_offers.length))
                          : t.noActiveFlyerOffer}
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {cheapestOffer && (
                      <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-bold tabular-nums text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                        {t.fromPricePrefix}
                        {formatCzk(getEffectivePrice(cheapestOffer, loyaltyMode), lang)}
                      </span>
                    )}
                    <MorphingIcon
                      active={isStoresOpen}
                      className="h-4 w-4 text-neutral-500 dark:text-neutral-400"
                      inactiveIcon={<ChevronDown className="h-4 w-4" />}
                      activeIcon={<ChevronUp className="h-4 w-4" />}
                    />
                  </div>
                </button>

                <SmoothAccordion open={isStoresOpen} id="panel-all-stores">
                  <div className="space-y-2 border-t border-neutral-200 p-4 dark:border-neutral-800">
                    <p className="text-xs text-neutral-600 dark:text-neutral-400">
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
                </SmoothAccordion>
              </div>

              {/* Nenápadná patička detailu: nahlášení chyby ceny + přidání běžné ceny z regálu */}
              <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2 border-t border-neutral-100 pt-3 text-[11px] text-neutral-600 dark:border-neutral-800/80 dark:text-neutral-400">
                <a
                  id="link-submit-regular-price"
                  href={submitRegularPriceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="v2-hover-underline inline-flex min-h-[36px] items-center gap-1 transition hover:text-neutral-950 dark:hover:text-white"
                >
                  <ReceiptText className="h-3.5 w-3.5" />
                  <span>{t.submitRegularPriceLink}</span>
                </a>
                <a
                  id="link-report-price-error"
                  href={reportErrorUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="v2-hover-underline inline-flex min-h-[36px] items-center gap-1 transition hover:text-neutral-950 dark:hover:text-white"
                >
                  <Flag className="h-3.5 w-3.5" />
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
