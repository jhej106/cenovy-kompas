import Fuse from 'fuse.js';
import { AlertCircle, WifiOff } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BranchSelectorModal } from './components/BranchSelectorModal';
import { CompactOfferRow } from './components/CompactOfferRow';
import { EmptyState } from './components/EmptyState';
import { FilterSortBar } from './components/FilterSortBar';
import { GroupedOfferCard } from './components/GroupedOfferCard';
import { Header } from './components/Header';
import {
  LegalMethodologyModal,
  type LegalModalTab,
} from './components/LegalMethodologyModal';
import { ProductDetailModal } from './components/ProductDetailModal';
import { RoadmapPage } from './components/RoadmapPage';
import { SingleOfferCard } from './components/SingleOfferCard';
import {
  OfferCardSkeleton,
  ToastStack,
  type ToastItem,
} from './components/TactileControls';
import { WatchlistAlertBanner } from './components/WatchlistAlertBanner';
import { WatchlistView } from './components/WatchlistView';
import { useGrouping } from './hooks/useGrouping';
import { useLoyaltyMode } from './hooks/useLoyaltyMode';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { usePreferences, type OfferViewMode } from './hooks/usePreferences';
import { useSelectedBranches } from './hooks/useSelectedBranches';
import { useWatchlist } from './hooks/useWatchlist';
import {
  useWatchlistNotifications,
  type WatchlistHitSummary,
} from './hooks/useWatchlistNotifications';
import { useI18n } from './i18n/I18nContext';
import type {
  ApiMeta,
  CatalogProduct,
  CategorySlug,
  ChainId,
  ChainInfo,
  OfferItem,
  PriceZoneInfo,
  SortMode,
  StoresPayload,
  ZoneOffersPayload,
} from './types';
import {
  compareOffers,
  fetchApiJson,
  formatDateShort,
  getEffectivePrice,
  getEffectiveRating,
  groupOffersByProduct,
  normalizeCzechSearch,
} from './utils/formatters';
import { runViewTransition, triggerHaptic } from './utils/tactile';

interface CatalogPayload {
  products: CatalogProduct[];
}

interface SearchableOffer {
  offer: OfferItem;
  normName: string;
  normBrand: string;
}

function readDeepLinkTarget(): {
  productId: string;
  preferredZoneId: string | null;
} | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const productId = params.get('product')?.trim();
    if (!productId) return null;
    const preferredZoneId = params.get('zone')?.trim() || null;
    return { productId, preferredZoneId };
  } catch {
    return null;
  }
}

function readInitialTab(): 'offers' | 'watchlist' | 'roadmap' {
  try {
    const view = new URLSearchParams(window.location.search).get('view')?.trim();
    if (view === 'roadmap') return 'roadmap';
  } catch {
    // Fallback na nabídky
  }
  return 'offers';
}

export function App() {
  const { lang, t } = useI18n();
  const [meta, setMeta] = useState<ApiMeta | null>(null);
  const [stores, setStores] = useState<StoresPayload | null>(null);
  const [catalogProducts, setCatalogProducts] = useState<CatalogProduct[]>([]);
  const [zonePayloads, setZonePayloads] = useState<Record<string, ZoneOffersPayload>>(
    {}
  );
  const [initialLoading, setInitialLoading] = useState(true);
  const [zonesLoading, setZonesLoading] = useState(false);
  const [fatalError, setFatalError] = useState<string | null>(null);

  // Navigace a modální okna (s podporou Deep-link URL `?product=...` a `?view=roadmap`)
  const [activeTab, setActiveTab] = useState<'offers' | 'watchlist' | 'roadmap'>(
    readInitialTab
  );
  const [branchModalOpen, setBranchModalOpen] = useState(false);
  const [legalModalOpen, setLegalModalOpen] = useState(false);
  const [legalModalTab, setLegalModalTab] = useState<LegalModalTab>('methodology');
  const [detailTarget, setDetailTarget] = useState<{
    productId: string;
    preferredZoneId: string | null;
  } | null>(readDeepLinkTarget);
  const [watchlistBannerDismissed, setWatchlistBannerDismissed] = useState(false);

  // V2: Pružinové plovoucí toasty
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastIdRef = useRef(1);
  const pushToast = useCallback((message: string) => {
    const id = toastIdRef.current++;
    setToasts((prev) => [...prev.slice(-2), { id, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 2400);
  }, []);

  // Filtry a řazení
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('rating_desc');
  const [selectedChainFilter, setSelectedChainFilter] = useState<ChainId | 'all'>('all');
  const [selectedCategory, setSelectedCategory] = useState<CategorySlug | 'all'>('all');
  const [selectedSubcategory, setSelectedSubcategory] = useState<string | 'all'>('all');
  const [onlyGradesAB, setOnlyGradesAB] = useState(false);
  const [onlyYearlyLows, setOnlyYearlyLows] = useState(false);
  const [onlyShrinkflation, setOnlyShrinkflation] = useState(false);
  const [onlySinglePieceNoMin, setOnlySinglePieceNoMin] = useState(false);
  const [minScore, setMinScore] = useState(0);

  // Stav uložený lokálně v prohlížeči uživatele (žádné cookies ani účty)
  const isOnline = useOnlineStatus();
  const {
    selectedBranchIds,
    activeZoneIds,
    activeChainIds,
    toggleBranch,
    toggleWholeChain,
    toggleCityBranches,
    selectBranchesBatch,
    selectAllBranches,
    clearAllBranches,
  } = useSelectedBranches(stores?.branches ?? []);

  const { loyaltyMode, toggleLoyaltyMode } = useLoyaltyMode();
  const { groupingEnabled, toggleGrouping } = useGrouping(activeZoneIds.length);
  const { watchlist, watchlistMap, isWatched, toggleWatch, updateTargetPrice } =
    useWatchlist();
  const {
    supported: notificationsSupported,
    permission: notificationsPermission,
    enabled: notificationsEnabled,
    enableNotifications,
    disableNotifications,
    notifyHits,
  } = useWatchlistNotifications();
  const {
    darkMode,
    toggleDarkMode,
    amoledMode,
    toggleAmoledMode,
    openFoodFactsEnabled,
    setOpenFoodFactsEnabled,
    viewMode,
    setViewMode,
    hiddenCategories,
    toggleHiddenCategory,
    clearHiddenCategories,
    exportUserBackupJson,
    importUserBackupJson,
    wipeAllLocalData,
  } = usePreferences();

  // 1. Načtení základních metadat, seznamu 5 řetězců/poboček a katalogu produktů
  useEffect(() => {
    let cancelled = false;
    setInitialLoading(true);
    setFatalError(null);

    Promise.all([
      fetchApiJson<ApiMeta>('meta.json'),
      fetchApiJson<StoresPayload>('stores.json'),
      fetchApiJson<CatalogPayload>('products_catalog.json'),
    ])
      .then(([metaData, storesData, catalogData]) => {
        if (cancelled) return;
        setMeta(metaData);
        setStores(storesData);
        setCatalogProducts(catalogData.products ?? []);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setFatalError(
            err instanceof Error
              ? err.message
              : 'Nepodařilo se načíst základní datové soubory aplikace.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setInitialLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // 2. Stahování ceníků VÝHRADNĚ pro unikátní cenové zóny vybraných poboček
  useEffect(() => {
    const missingZones = activeZoneIds.filter((zoneId) => !(zoneId in zonePayloads));
    if (missingZones.length === 0) return;

    let cancelled = false;
    setZonesLoading(true);

    Promise.all(
      missingZones.map((zoneId) =>
        fetchApiJson<ZoneOffersPayload>(`zones/${zoneId}/offers.json`)
      )
    )
      .then((results) => {
        if (cancelled) return;
        setZonePayloads((prev) => {
          const next = { ...prev };
          for (const payload of results) {
            next[payload.price_zone_id] = payload;
          }
          return next;
        });
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setFatalError(
            err instanceof Error
              ? err.message
              : 'Nepodařilo se načíst nabídky vybrané cenové zóny.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setZonesLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeZoneIds, zonePayloads]);

  // Rychlé vyhledávací mapy
  const chainsMap = useMemo(() => {
    const map = new Map<ChainId, ChainInfo>();
    for (const c of stores?.chains ?? []) map.set(c.id, c);
    return map;
  }, [stores]);

  const zonesMap = useMemo(() => {
    const map = new Map<string, PriceZoneInfo>();
    for (const z of stores?.price_zones ?? []) map.set(z.id, z);
    return map;
  }, [stores]);

  const catalogMap = useMemo(() => {
    const map = new Map<string, CatalogProduct>();
    for (const p of catalogProducts) map.set(p.id, p);
    return map;
  }, [catalogProducts]);

  const availableChains = useMemo(() => {
    const activeSet = new Set(activeChainIds);
    return (stores?.chains ?? []).filter((c) => activeSet.has(c.id));
  }, [activeChainIds, stores]);

  // Všechny aktivní nabídky z vybraných cenových zón
  const activeOffers = useMemo(() => {
    const list: OfferItem[] = [];
    for (const zoneId of activeZoneIds) {
      const payload = zonePayloads[zoneId];
      if (payload) {
        list.push(...payload.offers);
      }
    }
    return list;
  }, [activeZoneIds, zonePayloads]);

  // Položky ve Watchlistu, které klesly na nebo pod cílovou cenu
  const watchlistHits = useMemo<WatchlistHitSummary[]>(() => {
    if (watchlist.length === 0 || activeOffers.length === 0) return [];
    const results: WatchlistHitSummary[] = [];
    for (const entry of watchlist) {
      if (entry.target_price_czk === null) continue;
      let bestOffer: OfferItem | null = null;
      let bestPrice = Number.POSITIVE_INFINITY;
      for (const o of activeOffers) {
        if (o.product_id !== entry.product_id) continue;
        const p = getEffectivePrice(o, loyaltyMode);
        if (p <= entry.target_price_czk && p < bestPrice) {
          bestPrice = p;
          bestOffer = o;
        }
      }
      if (bestOffer) {
        const chain = chainsMap.get(bestOffer.chain_id);
        results.push({
          product_id: entry.product_id,
          canonical_name: bestOffer.canonical_name,
          best_price_czk: bestPrice,
          target_price_czk: entry.target_price_czk,
          chain_name: chain?.name ?? bestOffer.chain_id,
          preferred_zone_id: bestOffer.price_zone_id,
        });
      }
    }
    return results;
  }, [activeOffers, chainsMap, loyaltyMode, watchlist]);

  const watchlistHitsCount = watchlistHits.length;

  // Synchronizace Deep-link URL (`?product=...` a `?view=roadmap`)
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      if (detailTarget?.productId) {
        url.searchParams.set('product', detailTarget.productId);
        if (detailTarget.preferredZoneId) {
          url.searchParams.set('zone', detailTarget.preferredZoneId);
        } else {
          url.searchParams.delete('zone');
        }
      } else {
        url.searchParams.delete('product');
        url.searchParams.delete('zone');
      }
      if (activeTab === 'roadmap') {
        url.searchParams.set('view', 'roadmap');
      } else {
        url.searchParams.delete('view');
      }
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Ignorováno při nedostupném History API
    }
  }, [activeTab, detailTarget]);

  // Volitelná lokální PWA notifikace (0 serverů, max 1× na datum letáku a cenu)
  useEffect(() => {
    if (!meta || watchlistHits.length === 0) return;
    void notifyHits(watchlistHits, meta.as_of_date, lang);
  }, [lang, meta, notifyHits, watchlistHits]);

  // Klávesové zkratky na počítači: "/" zaměří hledání, "Esc" zavře otevřené okno
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (detailTarget) {
          setDetailTarget(null);
        } else if (branchModalOpen) {
          setBranchModalOpen(false);
        } else if (legalModalOpen) {
          setLegalModalOpen(false);
        } else if (activeTab === 'roadmap') {
          setActiveTab('offers');
        }
        return;
      }

      if (
        e.key === '/' &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !detailTarget &&
        !branchModalOpen &&
        !legalModalOpen
      ) {
        const tag = (e.target as HTMLElement | null)?.tagName ?? '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        e.preventDefault();
        if (activeTab !== 'offers') setActiveTab('offers');
        const input = document.getElementById('input-offer-search') as HTMLInputElement | null;
        input?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeTab, branchModalOpen, detailTarget, legalModalOpen]);

  const hiddenCategorySet = useMemo(() => new Set(hiddenCategories), [hiddenCategories]);

  // Pokud uživatel v Nastavení skryje právě vybranou kategorii, vrátíme filtr na „Vše“
  useEffect(() => {
    if (selectedCategory !== 'all' && hiddenCategorySet.has(selectedCategory)) {
      setSelectedCategory('all');
      setSelectedSubcategory('all');
    }
  }, [hiddenCategorySet, selectedCategory]);

  // Fuzzy vyhledávání bez diakritiky s tolerancí překlepů (Fuse.js)
  const searchableIndex = useMemo(() => {
    const items: SearchableOffer[] = activeOffers.map((offer) => ({
      offer,
      normName: normalizeCzechSearch(offer.canonical_name),
      normBrand: normalizeCzechSearch(offer.brand ?? ''),
    }));
    const fuse = new Fuse(items, {
      keys: [
        { name: 'normName', weight: 0.75 },
        { name: 'normBrand', weight: 0.25 },
      ],
      threshold: 0.32,
      ignoreLocation: true,
      minMatchCharLength: 2,
    });
    return { items, fuse };
  }, [activeOffers]);

  // Živé počty podkategorií podle aktuálně vybraných obchodů (před filtrem podkategorie)
  const subcategoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    const seenBySub = new Map<string, Set<string>>();
    for (const offer of activeOffers) {
      if (hiddenCategorySet.has(offer.category_slug)) {
        continue;
      }
      if (selectedChainFilter !== 'all' && offer.chain_id !== selectedChainFilter) {
        continue;
      }
      if (selectedCategory !== 'all' && offer.category_slug !== selectedCategory) {
        continue;
      }
      const sub = offer.subcategory_slug;
      if (!sub) continue;
      if (groupingEnabled) {
        let set = seenBySub.get(sub);
        if (!set) {
          set = new Set<string>();
          seenBySub.set(sub, set);
        }
        if (set.has(offer.product_id)) continue;
        set.add(offer.product_id);
      }
      counts[sub] = (counts[sub] ?? 0) + 1;
    }
    return counts;
  }, [activeOffers, groupingEnabled, hiddenCategorySet, selectedCategory, selectedChainFilter]);

  const filteredOffers = useMemo(() => {
    const normQ = normalizeCzechSearch(searchQuery);
    let candidateOffers: OfferItem[] = activeOffers;

    if (normQ.length > 0) {
      const matchedIds = new Set<string>();
      const ordered: OfferItem[] = [];

      // 1. Přesná podřetězcová shoda bez diakritiky
      for (const item of searchableIndex.items) {
        if (item.normName.includes(normQ) || item.normBrand.includes(normQ)) {
          matchedIds.add(item.offer.offer_id);
          ordered.push(item.offer);
        }
      }

      // 2. Fuzzy shoda s tolerancí překlepů
      if (normQ.length >= 2) {
        for (const res of searchableIndex.fuse.search(normQ)) {
          if (!matchedIds.has(res.item.offer.offer_id)) {
            matchedIds.add(res.item.offer.offer_id);
            ordered.push(res.item.offer);
          }
        }
      }
      candidateOffers = ordered;
    }

    return candidateOffers.filter((offer) => {
      if (hiddenCategorySet.has(offer.category_slug)) {
        return false;
      }
      if (selectedChainFilter !== 'all' && offer.chain_id !== selectedChainFilter) {
        return false;
      }
      if (selectedCategory !== 'all' && offer.category_slug !== selectedCategory) {
        return false;
      }
      if (
        selectedSubcategory !== 'all' &&
        offer.subcategory_slug !== selectedSubcategory
      ) {
        return false;
      }
      const rating = getEffectiveRating(offer, loyaltyMode);
      if (onlyGradesAB && rating.grade !== 'A' && rating.grade !== 'B') {
        return false;
      }
      if (onlyYearlyLows && !rating.is_yearly_low) {
        return false;
      }
      if (onlyShrinkflation && offer.shrinkflation === null) {
        return false;
      }
      if (onlySinglePieceNoMin && offer.min_quantity > 1) {
        return false;
      }
      if (minScore > 0 && (rating.score ?? -1) < minScore) {
        return false;
      }
      return true;
    });
  }, [
    activeOffers,
    hiddenCategorySet,
    loyaltyMode,
    minScore,
    onlyGradesAB,
    onlyShrinkflation,
    onlySinglePieceNoMin,
    onlyYearlyLows,
    searchQuery,
    searchableIndex,
    selectedCategory,
    selectedChainFilter,
    selectedSubcategory,
  ]);

  const groupedOffers = useMemo(() => {
    if (!groupingEnabled) return [];
    return groupOffersByProduct(filteredOffers, loyaltyMode, sortMode);
  }, [filteredOffers, groupingEnabled, loyaltyMode, sortMode]);

  const sortedSingleOffers = useMemo(() => {
    if (groupingEnabled) return [];
    return [...filteredOffers].sort((a, b) =>
      compareOffers(a, b, sortMode, loyaltyMode)
    );
  }, [filteredOffers, groupingEnabled, loyaltyMode, sortMode]);

  const handleToggleWatchWithToast = useCallback(
    (productId: string, suggestedTarget: number | null) => {
      const wasWatched = watchlistMap.has(productId);
      triggerHaptic(8);
      toggleWatch(productId, suggestedTarget);
      pushToast(wasWatched ? t.toastWatchRemoved : t.toastWatchAdded);
    },
    [pushToast, t.toastWatchAdded, t.toastWatchRemoved, toggleWatch, watchlistMap]
  );

  const handleUpdateTargetWithToast = useCallback(
    (productId: string, targetPriceCzk: number | null) => {
      triggerHaptic(8);
      updateTargetPrice(productId, targetPriceCzk);
      pushToast(targetPriceCzk !== null ? t.toastTargetSaved : t.toastTargetCleared);
    },
    [pushToast, t.toastTargetCleared, t.toastTargetSaved, updateTargetPrice]
  );

  const handleTabChange = useCallback((nextTab: 'offers' | 'watchlist' | 'roadmap') => {
    runViewTransition(() => {
      setActiveTab(nextTab);
    });
  }, []);

  const handleViewModeChange = useCallback(
    (nextMode: OfferViewMode) => {
      runViewTransition(() => {
        setViewMode(nextMode);
      });
    },
    [setViewMode]
  );

  const handleToggleGrouping = useCallback(() => {
    runViewTransition(() => {
      toggleGrouping();
    });
  }, [toggleGrouping]);

  const handleSelectCategory = (cat: CategorySlug | 'all') => {
    setSelectedCategory(cat);
    setSelectedSubcategory('all');
  };

  const handleSelectSubcategory = (
    sub: string | 'all',
    parentCategory?: CategorySlug
  ) => {
    setSelectedSubcategory(sub);
    if (sub !== 'all' && parentCategory && selectedCategory === 'all') {
      setSelectedCategory(parentCategory);
    }
  };

  const resetAdvancedFilters = () => {
    setSelectedSubcategory('all');
    setOnlyGradesAB(false);
    setOnlyYearlyLows(false);
    setOnlyShrinkflation(false);
    setOnlySinglePieceNoMin(false);
    setMinScore(0);
  };

  const resetAllFilters = () => {
    setSearchQuery('');
    setSelectedChainFilter('all');
    setSelectedCategory('all');
    resetAdvancedFilters();
  };

  const openLegalModal = (tab: LegalModalTab) => {
    setLegalModalTab(tab);
    setLegalModalOpen(true);
  };

  const totalDisplayed = groupingEnabled
    ? groupedOffers.length
    : sortedSingleOffers.length;

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-[#FAFAFA] text-neutral-950 dark:bg-[#0A0A0A] dark:text-neutral-100">
      <Header
        meta={meta}
        activeTab={activeTab}
        onTabChange={handleTabChange}
        selectedBranchesCount={selectedBranchIds.length}
        activeChainsCount={activeChainIds.length}
        watchlistCount={watchlist.length}
        watchlistHitsCount={watchlistHitsCount}
        darkMode={darkMode}
        onToggleDarkMode={toggleDarkMode}
        onOpenBranchModal={() => setBranchModalOpen(true)}
        onOpenLegalModal={openLegalModal}
      />

      {!isOnline && (
        <div
          role="status"
          aria-live="polite"
          className="border-b border-amber-200 bg-amber-50/95 px-4 py-2 text-xs text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/50 dark:text-amber-200"
        >
          <div className="mx-auto flex max-w-6xl items-center gap-2">
            <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-400" />
            <p>
              <strong className="font-semibold">{t.offlineBannerTitle}</strong> –{' '}
              {meta?.as_of_date
                ? t.offlineBannerWithDate.replace(
                    '{date}',
                    formatDateShort(meta.as_of_date, lang)
                  )
                : t.offlineBannerNoDate}
            </p>
          </div>
        </div>
      )}

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-4 px-4 py-5">
        {fatalError && (
          <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-bold">{t.loadErrorTitle}</p>
              <p className="mt-0.5">{fatalError}</p>
            </div>
          </div>
        )}

        {activeTab === 'roadmap' ? (
          <RoadmapPage onBack={() => handleTabChange('offers')} />
        ) : initialLoading ? (
          <div className="space-y-3" aria-label={t.initialLoading}>
            <div className="skeleton-pulse h-36 rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#141414]" />
            <OfferCardSkeleton viewMode={viewMode} />
          </div>
        ) : activeTab === 'watchlist' ? (
          <WatchlistView
            watchlist={watchlist}
            catalogMap={catalogMap}
            activeOffers={activeOffers}
            chainsMap={chainsMap}
            loyaltyMode={loyaltyMode}
            openFoodFactsEnabled={openFoodFactsEnabled}
            notificationsSupported={notificationsSupported}
            notificationsEnabled={notificationsEnabled}
            notificationsPermission={notificationsPermission}
            onEnableNotifications={enableNotifications}
            onDisableNotifications={disableNotifications}
            onSelectProduct={(productId, preferredZoneId) =>
              setDetailTarget({ productId, preferredZoneId })
            }
            onRemoveWatch={(productId) => handleToggleWatchWithToast(productId, null)}
            onUpdateTargetPrice={handleUpdateTargetWithToast}
            onSwitchToOffers={() => handleTabChange('offers')}
          />
        ) : (
          <>
            {!watchlistBannerDismissed && watchlistHits.length > 0 && (
              <WatchlistAlertBanner
                hits={watchlistHits}
                onSelectProduct={(productId, preferredZoneId) =>
                  setDetailTarget({ productId, preferredZoneId })
                }
                onOpenWatchlist={() => handleTabChange('watchlist')}
                onDismiss={() => setWatchlistBannerDismissed(true)}
              />
            )}

            <FilterSortBar
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              sortMode={sortMode}
              onSortChange={setSortMode}
              viewMode={viewMode}
              onChangeViewMode={handleViewModeChange}
              loyaltyMode={loyaltyMode}
              onToggleLoyalty={toggleLoyaltyMode}
              groupingEnabled={groupingEnabled}
              onToggleGrouping={handleToggleGrouping}
              availableChains={availableChains}
              selectedChainFilter={selectedChainFilter}
              onSelectChainFilter={setSelectedChainFilter}
              selectedCategory={selectedCategory}
              onSelectCategory={handleSelectCategory}
              hiddenCategories={hiddenCategories}
              selectedSubcategory={selectedSubcategory}
              onSelectSubcategory={handleSelectSubcategory}
              subcategoryCounts={subcategoryCounts}
              onlyGradesAB={onlyGradesAB}
              onToggleOnlyGradesAB={() => setOnlyGradesAB((v) => !v)}
              onlyYearlyLows={onlyYearlyLows}
              onToggleOnlyYearlyLows={() => setOnlyYearlyLows((v) => !v)}
              onlyShrinkflation={onlyShrinkflation}
              onToggleOnlyShrinkflation={() => setOnlyShrinkflation((v) => !v)}
              onlySinglePieceNoMin={onlySinglePieceNoMin}
              onToggleOnlySinglePieceNoMin={() => setOnlySinglePieceNoMin((v) => !v)}
              minScore={minScore}
              onMinScoreChange={setMinScore}
              onResetAdvancedFilters={resetAdvancedFilters}
              totalResultsCount={totalDisplayed}
            />

            {zonesLoading && (
              <div className="space-y-2" aria-label={t.updatingZones}>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  {t.updatingZones}
                </p>
                {totalDisplayed === 0 && <OfferCardSkeleton viewMode={viewMode} />}
              </div>
            )}

            {totalDisplayed === 0 && !zonesLoading ? (
              <EmptyState
                noBranchesSelected={selectedBranchIds.length === 0}
                onResetFilters={resetAllFilters}
                onOpenBranches={() => setBranchModalOpen(true)}
              />
            ) : viewMode === 'rows' ? (
              <section
                aria-label={groupingEnabled ? t.ariaGroupedOffers : t.ariaSingleOffers}
                className="divide-y divide-neutral-200/80 overflow-hidden rounded-xl border border-neutral-200 bg-white dark:divide-neutral-800 dark:border-neutral-800 dark:bg-[#141414]"
              >
                {groupingEnabled
                  ? groupedOffers.map((group) => {
                      const extraChains = Array.from(
                        new Set(group.offers.map((o) => o.chain_id))
                      ).filter((cid) => cid !== group.best_offer.chain_id);
                      return (
                        <CompactOfferRow
                          key={group.product_id}
                          offer={group.best_offer}
                          extraChains={extraChains}
                          chainsMap={chainsMap}
                          loyaltyMode={loyaltyMode}
                          isWatched={isWatched(group.product_id)}
                          onToggleWatch={(prodId, suggested) =>
                            handleToggleWatchWithToast(prodId, suggested)
                          }
                          onSelectProduct={(productId, preferredZoneId) =>
                            setDetailTarget({ productId, preferredZoneId })
                          }
                        />
                      );
                    })
                  : sortedSingleOffers.map((offer) => (
                      <CompactOfferRow
                        key={offer.offer_id}
                        offer={offer}
                        chainsMap={chainsMap}
                        loyaltyMode={loyaltyMode}
                        isWatched={isWatched(offer.product_id)}
                        onToggleWatch={(prodId, suggested) =>
                          handleToggleWatchWithToast(prodId, suggested)
                        }
                        onSelectProduct={(productId, preferredZoneId) =>
                          setDetailTarget({ productId, preferredZoneId })
                        }
                      />
                    ))}
              </section>
            ) : groupingEnabled ? (
              <section
                aria-label={t.ariaGroupedOffers}
                className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
              >
                {groupedOffers.map((group) => (
                  <GroupedOfferCard
                    key={group.product_id}
                    group={group}
                    chainsMap={chainsMap}
                    loyaltyMode={loyaltyMode}
                    openFoodFactsEnabled={openFoodFactsEnabled}
                    isWatched={isWatched(group.product_id)}
                    onToggleWatch={(prodId, suggested) =>
                      handleToggleWatchWithToast(prodId, suggested)
                    }
                    onSelectProduct={(productId, preferredZoneId) =>
                      setDetailTarget({ productId, preferredZoneId })
                    }
                  />
                ))}
              </section>
            ) : (
              <section
                aria-label={t.ariaSingleOffers}
                className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
              >
                {sortedSingleOffers.map((offer) => (
                  <SingleOfferCard
                    key={offer.offer_id}
                    offer={offer}
                    chain={chainsMap.get(offer.chain_id)}
                    zone={zonesMap.get(offer.price_zone_id)}
                    loyaltyMode={loyaltyMode}
                    openFoodFactsEnabled={openFoodFactsEnabled}
                    isWatched={isWatched(offer.product_id)}
                    onToggleWatch={(prodId, suggested) =>
                      handleToggleWatchWithToast(prodId, suggested)
                    }
                    onSelectProduct={(productId, preferredZoneId) =>
                      setDetailTarget({ productId, preferredZoneId })
                    }
                  />
                ))}
              </section>
            )}
          </>
        )}
      </main>

      {/* Patička s právními informacemi a otevřenou metodikou */}
      <footer className="mt-10 border-t border-neutral-200 bg-white px-4 py-6 text-xs text-neutral-500 dark:border-neutral-800 dark:bg-[#141414] dark:text-neutral-400">
        <div className="mx-auto flex max-w-6xl flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <p>
            <strong className="text-neutral-800 dark:text-neutral-200">{t.appTitle}</strong> ·{' '}
            {t.footerDesc}
          </p>
          <div className="flex flex-wrap items-center gap-4 font-medium text-neutral-600 dark:text-neutral-300">
            <button
              type="button"
              onClick={() => openLegalModal('methodology')}
              className="hover:text-neutral-950 hover:underline dark:hover:text-white"
            >
              {t.footerMethodology}
            </button>
            <button
              type="button"
              onClick={() => openLegalModal('legal')}
              className="hover:text-neutral-950 hover:underline dark:hover:text-white"
            >
              {t.footerLegal}
            </button>
            <button
              type="button"
              onClick={() => openLegalModal('privacy')}
              className="hover:text-neutral-950 hover:underline dark:hover:text-white"
            >
              {t.footerPrivacy}
            </button>
          </div>
        </div>
        <div className="mx-auto mt-3 flex max-w-6xl justify-end">
          <span className="font-mono text-[10px] tracking-wide text-neutral-400/80 dark:text-neutral-600">
            by jhej106
          </span>
        </div>
      </footer>

      {/* Modální okna */}
      <BranchSelectorModal
        isOpen={branchModalOpen}
        onClose={() => setBranchModalOpen(false)}
        chains={stores?.chains ?? []}
        zones={stores?.price_zones ?? []}
        branches={stores?.branches ?? []}
        selectedBranchIds={selectedBranchIds}
        activeZoneIds={activeZoneIds}
        onToggleBranch={toggleBranch}
        onToggleWholeChain={toggleWholeChain}
        onToggleCityBranches={toggleCityBranches}
        onSelectBranchesBatch={selectBranchesBatch}
        onSelectAll={selectAllBranches}
        onClearAll={clearAllBranches}
      />

      <ProductDetailModal
        productId={detailTarget?.productId ?? null}
        preferredZoneId={detailTarget?.preferredZoneId ?? null}
        onClose={() => setDetailTarget(null)}
        chainsMap={chainsMap}
        zonesMap={zonesMap}
        activeZoneIds={activeZoneIds}
        loyaltyMode={loyaltyMode}
        darkMode={darkMode}
        amoledMode={amoledMode}
        asOfDate={meta?.as_of_date ?? new Date().toISOString().slice(0, 10)}
        watchEntry={
          detailTarget ? watchlistMap.get(detailTarget.productId) : undefined
        }
        onToggleWatch={handleToggleWatchWithToast}
        onUpdateTargetPrice={handleUpdateTargetWithToast}
        onOpenMethodology={() => {
          setDetailTarget(null);
          openLegalModal('methodology');
        }}
        onNotify={pushToast}
      />

      <LegalMethodologyModal
        isOpen={legalModalOpen}
        initialTab={legalModalTab}
        onClose={() => setLegalModalOpen(false)}
        meta={meta}
        darkMode={darkMode}
        onToggleDarkMode={toggleDarkMode}
        amoledMode={amoledMode}
        onToggleAmoledMode={toggleAmoledMode}
        openFoodFactsEnabled={openFoodFactsEnabled}
        onSetOpenFoodFactsEnabled={setOpenFoodFactsEnabled}
        hiddenCategories={hiddenCategories}
        onToggleHiddenCategory={toggleHiddenCategory}
        onClearHiddenCategories={clearHiddenCategories}
        notificationsSupported={notificationsSupported}
        notificationsEnabled={notificationsEnabled}
        notificationsPermission={notificationsPermission}
        onEnableNotifications={enableNotifications}
        onDisableNotifications={disableNotifications}
        onOpenRoadmap={() => {
          setLegalModalOpen(false);
          handleTabChange('roadmap');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onExportBackup={exportUserBackupJson}
        onImportBackup={importUserBackupJson}
        onWipeAllData={wipeAllLocalData}
        onNotify={pushToast}
      />

      <ToastStack toasts={toasts} />
    </div>
  );
}
