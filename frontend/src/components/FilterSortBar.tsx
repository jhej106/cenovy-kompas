import {
  ChevronDown,
  CreditCard,
  Filter,
  Layers,
  LayoutGrid,
  List,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  ALL_CATEGORIES,
  getCategoryLabel,
  getSortOptions,
} from '../constants/categories';
import {
  getSubcategoryLabel,
  POPULAR_SUBCATEGORY_SLUGS,
  SUBCATEGORIES_BY_CATEGORY,
  SUBCATEGORY_MAP,
} from '../constants/subcategories';
import type { OfferViewMode } from '../hooks/usePreferences';
import { useI18n } from '../i18n/I18nContext';
import type { CategorySlug, ChainId, ChainInfo, SortMode } from '../types';
import { getChainBadgeStyle } from '../utils/formatters';
import { triggerHaptic } from '../utils/tactile';
import { SlidingSegmentedControl, SlingshotSlider } from './TactileControls';

interface FilterSortBarProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  sortMode: SortMode;
  onSortChange: (mode: SortMode) => void;
  viewMode: OfferViewMode;
  onChangeViewMode: (mode: OfferViewMode) => void;
  loyaltyMode: boolean;
  onToggleLoyalty: () => void;
  groupingEnabled: boolean;
  onToggleGrouping: () => void;
  availableChains: ChainInfo[];
  selectedChainFilter: ChainId | 'all';
  onSelectChainFilter: (chain: ChainId | 'all') => void;
  selectedCategory: CategorySlug | 'all';
  onSelectCategory: (cat: CategorySlug | 'all') => void;
  hiddenCategories: CategorySlug[];
  selectedSubcategory: string | 'all';
  onSelectSubcategory: (sub: string | 'all', parentCategory?: CategorySlug) => void;
  subcategoryCounts: Record<string, number>;
  onlyGradesAB: boolean;
  onToggleOnlyGradesAB: () => void;
  onlyYearlyLows: boolean;
  onToggleOnlyYearlyLows: () => void;
  onlyShrinkflation: boolean;
  onToggleOnlyShrinkflation: () => void;
  onlySinglePieceNoMin: boolean;
  onToggleOnlySinglePieceNoMin: () => void;
  minScore: number;
  onMinScoreChange: (value: number) => void;
  onResetAdvancedFilters: () => void;
  totalResultsCount: number;
}

export function FilterSortBar({
  searchQuery,
  onSearchChange,
  sortMode,
  onSortChange,
  viewMode,
  onChangeViewMode,
  loyaltyMode,
  onToggleLoyalty,
  groupingEnabled,
  onToggleGrouping,
  availableChains,
  selectedChainFilter,
  onSelectChainFilter,
  selectedCategory,
  onSelectCategory,
  hiddenCategories,
  selectedSubcategory,
  onSelectSubcategory,
  subcategoryCounts,
  onlyGradesAB,
  onToggleOnlyGradesAB,
  onlyYearlyLows,
  onToggleOnlyYearlyLows,
  onlyShrinkflation,
  onToggleOnlyShrinkflation,
  onlySinglePieceNoMin,
  onToggleOnlySinglePieceNoMin,
  minScore,
  onMinScoreChange,
  onResetAdvancedFilters,
  totalResultsCount,
}: FilterSortBarProps) {
  const { lang, t } = useI18n();
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [loyaltyTouched, setLoyaltyTouched] = useState(false);
  const [groupTouched, setGroupTouched] = useState(false);
  const catBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  // Při změně kategorie ji na mobilu jemně posuneme do zorného pole pásu kategorií
  useEffect(() => {
    const el = catBtnRefs.current[selectedCategory];
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
    }
  }, [selectedCategory]);

  const sortOptions = getSortOptions(lang);
  const hiddenSet = new Set(hiddenCategories);
  const visibleCategories = ALL_CATEGORIES.filter((cat) => !hiddenSet.has(cat));

  const activeAdvancedCount =
    (selectedSubcategory !== 'all' ? 1 : 0) +
    (onlyGradesAB ? 1 : 0) +
    (onlyYearlyLows ? 1 : 0) +
    (onlyShrinkflation ? 1 : 0) +
    (onlySinglePieceNoMin ? 1 : 0) +
    (minScore > 0 ? 1 : 0);

  const visibleSubcategories =
    selectedCategory === 'all'
      ? POPULAR_SUBCATEGORY_SLUGS.map((slug) => SUBCATEGORY_MAP[slug]).filter(
          (item) =>
            item &&
            !hiddenSet.has(item.parentCategory) &&
            (subcategoryCounts[item.slug] ?? 0) > 0
        )
      : (SUBCATEGORIES_BY_CATEGORY[selectedCategory] ?? []).filter(
          (item) => (subcategoryCounts[item.slug] ?? 0) > 0
        );

  const shortLoyaltyLabel = lang === 'en' ? 'Loyalty' : 'Věrnostní';
  const shortFiltersLabel = lang === 'en' ? 'Filters' : 'Filtry';
  const shortResetLabel = lang === 'en' ? 'Clear' : 'Vymazat';

  return (
    <section
      aria-label={t.filterSectionAria}
      className="min-w-0 space-y-2.5 overflow-hidden rounded-xl border border-neutral-200 bg-white p-3 sm:space-y-3 sm:p-4 dark:border-neutral-800 dark:bg-[#141414]"
    >
      {/* 1. Řádek: Vyhledávání + posuvný přepínač Karty/Řádky */}
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-neutral-400" />
            <input
              id="input-offer-search"
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="w-full min-w-0 rounded-lg border border-neutral-200 bg-[#FAFAFA] py-1.5 pl-9 pr-8 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-500 focus:bg-white focus:outline-none sm:pr-10 dark:border-neutral-800 dark:bg-[#0A0A0A] dark:text-neutral-100 dark:focus:border-neutral-500"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label={t.clearSearchAria}
                className="tactile-press absolute right-2.5 top-2 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
              >
                <X className="h-4 w-4" />
              </button>
            ) : (
              <kbd className="pointer-events-none absolute right-2.5 top-1.5 hidden rounded border border-neutral-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-neutral-400 sm:inline-block dark:border-neutral-700 dark:bg-neutral-900">
                /
              </kbd>
            )}
          </div>

          <SlidingSegmentedControl<OfferViewMode>
            ariaLabel={t.viewModeAria}
            value={viewMode}
            onChange={onChangeViewMode}
            options={[
              {
                id: 'btn-view-cards',
                value: 'cards',
                ariaLabel: t.viewCardsLabel,
                label: (
                  <>
                    <LayoutGrid className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{t.viewCardsLabel}</span>
                  </>
                ),
              },
              {
                id: 'btn-view-rows',
                value: 'rows',
                ariaLabel: t.viewRowsLabel,
                label: (
                  <>
                    <List className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{t.viewRowsLabel}</span>
                  </>
                ),
              },
            ]}
          />
        </div>

        {/* 2. Řádek: Věrnostní + Seskupit (s pružinovým squish přepínačem) + Filtry */}
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <button
            id="btn-toggle-loyalty-mode"
            type="button"
            role="switch"
            aria-checked={loyaltyMode}
            onClick={() => {
              setLoyaltyTouched(true);
              triggerHaptic(8);
              onToggleLoyalty();
            }}
            className={`tactile-press inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2 text-xs font-medium sm:px-2.5 ${
              loyaltyMode
                ? 'border-neutral-950 bg-neutral-950 text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-950'
                : 'border-neutral-200 bg-neutral-50 text-neutral-600 hover:border-neutral-400 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300'
            }`}
          >
            <CreditCard className="h-3.5 w-3.5 shrink-0" />
            <span className="sm:hidden">{shortLoyaltyLabel}</span>
            <span className="hidden sm:inline">{t.loyaltyToggleLabel}</span>
            <span
              aria-hidden="true"
              className={`relative ml-0.5 inline-flex h-3.5 w-6 shrink-0 items-center rounded-full p-0.5 ${
                loyaltyMode
                  ? 'bg-white/25 dark:bg-neutral-950/20'
                  : 'bg-neutral-300/80 dark:bg-neutral-700'
              }`}
              style={{ '--squish-dist': '10px' } as React.CSSProperties}
            >
              <span
                className={`block h-2.5 w-2.5 rounded-full ${
                  loyaltyMode
                    ? 'bg-white dark:bg-neutral-950'
                    : 'bg-white dark:bg-neutral-300'
                } ${
                  loyaltyTouched
                    ? loyaltyMode
                      ? 'squish-thumb-on'
                      : 'squish-thumb-off'
                    : loyaltyMode
                      ? 'translate-x-[10px]'
                      : 'translate-x-0'
                }`}
              />
            </span>
          </button>

          <button
            id="btn-toggle-grouping"
            type="button"
            role="switch"
            aria-checked={groupingEnabled}
            title={t.groupingToggleLabel}
            aria-label={t.groupingToggleLabel}
            onClick={() => {
              setGroupTouched(true);
              triggerHaptic(8);
              onToggleGrouping();
            }}
            className={`tactile-press inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2 text-xs font-medium sm:px-2.5 ${
              groupingEnabled
                ? 'border-neutral-900 bg-neutral-900 text-white dark:border-neutral-200 dark:bg-neutral-200 dark:text-neutral-950'
                : 'border-neutral-200 bg-neutral-50 text-neutral-600 hover:border-neutral-400 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300'
            }`}
          >
            <Layers className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">{t.groupingToggleLabel}</span>
            <span
              aria-hidden="true"
              className={`relative ml-0.5 inline-flex h-3.5 w-6 shrink-0 items-center rounded-full p-0.5 ${
                groupingEnabled
                  ? 'bg-white/25 dark:bg-neutral-950/20'
                  : 'bg-neutral-300/80 dark:bg-neutral-700'
              }`}
              style={{ '--squish-dist': '10px' } as React.CSSProperties}
            >
              <span
                className={`block h-2.5 w-2.5 rounded-full ${
                  groupingEnabled
                    ? 'bg-white dark:bg-neutral-950'
                    : 'bg-white dark:bg-neutral-300'
                } ${
                  groupTouched
                    ? groupingEnabled
                      ? 'squish-thumb-on'
                      : 'squish-thumb-off'
                    : groupingEnabled
                      ? 'translate-x-[10px]'
                      : 'translate-x-0'
                }`}
              />
            </span>
          </button>

          <button
            id="btn-toggle-advanced-filters"
            type="button"
            aria-expanded={advancedOpen}
            onClick={() => {
              triggerHaptic(5);
              setAdvancedOpen((prev) => !prev);
            }}
            className={`tactile-press ml-auto inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 text-xs font-medium lg:ml-0 ${
              advancedOpen || activeAdvancedCount > 0
                ? 'border-neutral-900 bg-neutral-100 text-neutral-950 dark:border-neutral-300 dark:bg-neutral-800 dark:text-white'
                : 'border-neutral-200 bg-neutral-50 text-neutral-600 hover:border-neutral-400 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300'
            }`}
          >
            <Filter className="h-3.5 w-3.5 shrink-0" />
            <span className="sm:hidden">{shortFiltersLabel}</span>
            <span className="hidden sm:inline">{t.advancedFiltersBtn}</span>
            {activeAdvancedCount > 0 && (
              <span className="rounded-full bg-neutral-950 px-1.5 py-0.2 font-mono text-[10px] font-bold text-white dark:bg-neutral-100 dark:text-neutral-950">
                {activeAdvancedCount}
              </span>
            )}
            <ChevronDown
              className={`h-3.5 w-3.5 shrink-0 transition-transform duration-150 ${
                advancedOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          <select
            id="select-sort-mode-desktop"
            value={sortMode}
            onChange={(e) => onSortChange(e.target.value as SortMode)}
            aria-label={t.sortAria}
            className="hidden h-8 max-w-[260px] rounded-lg border border-neutral-200 bg-white px-2.5 text-xs font-medium text-neutral-700 focus:border-neutral-500 focus:outline-none lg:block dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200"
          >
            {sortOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {t.sortPrefix} {opt.label}
              </option>
            ))}
          </select>
        </div>

        {/* Mobilní řádek řazení + počet výsledků */}
        <div className="flex min-w-0 items-center gap-2 lg:hidden">
          <select
            id="select-sort-mode"
            value={sortMode}
            onChange={(e) => onSortChange(e.target.value as SortMode)}
            aria-label={t.sortAria}
            className="h-8 min-w-0 flex-1 truncate rounded-lg border border-neutral-200 bg-white px-2.5 text-xs font-medium text-neutral-700 focus:border-neutral-500 focus:outline-none dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200"
          >
            {sortOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {t.sortPrefix} {opt.label}
              </option>
            ))}
          </select>
          <span className="shrink-0 whitespace-nowrap font-mono text-[11px] text-neutral-500 dark:text-neutral-400">
            {totalResultsCount} {groupingEnabled ? t.productsWord : t.offersWord}
          </span>
        </div>
      </div>

      {/* Pás obchodních řetězců s autentickými barevnými puntíky */}
      <div className="flex min-w-0 items-center justify-between gap-2 border-t border-neutral-100 pt-2.5 dark:border-neutral-800/80">
        <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto">
          <button
            type="button"
            onClick={() => {
              triggerHaptic(5);
              onSelectChainFilter('all');
            }}
            className={`tactile-press shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium ${
              selectedChainFilter === 'all'
                ? 'border-neutral-950 bg-neutral-950 text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-950'
                : 'border-neutral-200 bg-transparent text-neutral-600 hover:border-neutral-400 dark:border-neutral-800 dark:text-neutral-300'
            }`}
          >
            {t.allMyStores}
          </button>
          {availableChains.map((c) => {
            const badgeStyle = getChainBadgeStyle(c.id, c.accent_color);
            const active = selectedChainFilter === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  triggerHaptic(5);
                  onSelectChainFilter(active ? 'all' : c.id);
                }}
                className={`tactile-press inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
                  active
                    ? 'border-neutral-950 bg-neutral-950 text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-950'
                    : 'border-neutral-200 bg-transparent text-neutral-700 hover:border-neutral-400 dark:border-neutral-800 dark:text-neutral-300'
                }`}
              >
                <span
                  className="inline-block h-2 w-2 rounded-full ring-1 ring-black/10"
                  style={{ backgroundColor: badgeStyle.backgroundColor }}
                />
                <span>{c.name}</span>
              </button>
            );
          })}

          {!advancedOpen && selectedSubcategory !== 'all' && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic(5);
                onSelectSubcategory('all');
              }}
              className="tactile-press ml-1 inline-flex shrink-0 items-center gap-1 rounded-full bg-neutral-900 px-2.5 py-1 text-xs font-medium text-white dark:bg-neutral-100 dark:text-neutral-950"
            >
              <span>{getSubcategoryLabel(selectedSubcategory, lang)}</span>
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        <span className="hidden shrink-0 whitespace-nowrap font-mono text-[11px] text-neutral-500 lg:inline dark:text-neutral-400">
          {totalResultsCount} {groupingEnabled ? t.productsWord : t.offersWord}
        </span>
      </div>

      {/* Pás kategorií (automaticky posune aktivní kategorii do záběru) */}
      <div className="no-scrollbar flex min-w-0 items-center gap-1 overflow-x-auto">
        <button
          ref={(el) => {
            catBtnRefs.current.all = el;
          }}
          type="button"
          onClick={() => {
            triggerHaptic(5);
            onSelectCategory('all');
          }}
          className={`tactile-press shrink-0 rounded-md px-2.5 py-1 text-xs font-medium ${
            selectedCategory === 'all'
              ? 'bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-950'
              : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100'
          }`}
        >
          {t.allCategories}
        </button>
        {visibleCategories.map((cat) => (
          <button
            key={cat}
            ref={(el) => {
              catBtnRefs.current[cat] = el;
            }}
            type="button"
            onClick={() => {
              triggerHaptic(5);
              onSelectCategory(selectedCategory === cat ? 'all' : cat);
            }}
            className={`tactile-press shrink-0 rounded-md px-2.5 py-1 text-xs font-medium ${
              selectedCategory === cat
                ? 'bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-950'
                : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100'
            }`}
          >
            {getCategoryLabel(cat, lang)}
          </button>
        ))}
      </div>

      {/* Rozbalovací panel: Pokročilé filtry + Podkategorie + V2 SlingshotSlider */}
      {advancedOpen && (
        <div
          id="panel-advanced-filters"
          className="space-y-3 rounded-lg border border-neutral-200 bg-[#FAFAFA] p-3 sm:p-3.5 dark:border-neutral-800 dark:bg-[#0F0F0F]"
        >
          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="min-w-0 truncate font-mono text-[10px] font-semibold uppercase tracking-widest text-neutral-400 dark:text-neutral-500">
                {selectedCategory === 'all'
                  ? t.subcatQuickHeader
                  : `${t.subcatSectionPrefix} ${getCategoryLabel(selectedCategory, lang)}`}
              </span>
              {activeAdvancedCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(6);
                    onResetAdvancedFilters();
                  }}
                  className="tactile-press inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[11px] font-medium text-neutral-600 hover:text-neutral-950 hover:underline dark:text-neutral-400 dark:hover:text-white"
                >
                  <RotateCcw className="h-3 w-3 shrink-0" />
                  <span className="sm:hidden">{shortResetLabel}</span>
                  <span className="hidden sm:inline">{t.resetAdvancedBtn}</span>
                </button>
              )}
            </div>

            {visibleSubcategories.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {selectedSubcategory !== 'all' && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(5);
                      onSelectSubcategory('all');
                    }}
                    className="tactile-press rounded-md border border-neutral-300 bg-white px-2.5 py-1 text-xs font-medium text-neutral-700 hover:border-neutral-500 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200"
                  >
                    {t.allInCategory}
                  </button>
                )}
                {visibleSubcategories.map((sub) => {
                  const isActive = selectedSubcategory === sub.slug;
                  const count = subcategoryCounts[sub.slug] ?? 0;
                  return (
                    <button
                      key={sub.slug}
                      type="button"
                      onClick={() => {
                        triggerHaptic(5);
                        onSelectSubcategory(
                          isActive ? 'all' : sub.slug,
                          sub.parentCategory
                        );
                      }}
                      className={`tactile-press inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium ${
                        isActive
                          ? 'border-neutral-950 bg-neutral-950 text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-950'
                          : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-400 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200'
                      }`}
                    >
                      <span>{getSubcategoryLabel(sub.slug, lang)}</span>
                      <span
                        className={`font-mono text-[10px] ${
                          isActive ? 'opacity-75' : 'text-neutral-400'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {t.noSubcategories}
              </p>
            )}
          </div>

          <div className="space-y-3 border-t border-neutral-200/80 pt-3 dark:border-neutral-800">
            <div>
              <span className="mb-2 block font-mono text-[10px] font-semibold uppercase tracking-widest text-neutral-400 dark:text-neutral-500">
                {t.ratingAndTermsHeader}
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  id="filter-only-ab"
                  type="button"
                  onClick={() => {
                    triggerHaptic(6);
                    onToggleOnlyGradesAB();
                  }}
                  className={`tactile-press rounded-md border px-2.5 py-1 text-xs font-medium ${
                    onlyGradesAB
                      ? 'border-neutral-950 bg-neutral-950 text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-950'
                      : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-400 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300'
                  }`}
                >
                  {t.filterOnlyAB}
                </button>

                <button
                  id="filter-yearly-lows"
                  type="button"
                  onClick={() => {
                    triggerHaptic(6);
                    onToggleOnlyYearlyLows();
                  }}
                  className={`tactile-press rounded-md border px-2.5 py-1 text-xs font-medium ${
                    onlyYearlyLows
                      ? 'border-neutral-950 bg-neutral-950 text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-950'
                      : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-400 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300'
                  }`}
                >
                  {t.filterYearlyLows}
                </button>

                <button
                  id="filter-shrinkflation"
                  type="button"
                  onClick={() => {
                    triggerHaptic(6);
                    onToggleOnlyShrinkflation();
                  }}
                  className={`tactile-press rounded-md border px-2.5 py-1 text-xs font-medium ${
                    onlyShrinkflation
                      ? 'border-neutral-950 bg-neutral-950 text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-950'
                      : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-400 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300'
                  }`}
                >
                  {t.filterShrinkflation}
                </button>

                <button
                  id="filter-no-min-qty"
                  type="button"
                  onClick={() => {
                    triggerHaptic(6);
                    onToggleOnlySinglePieceNoMin();
                  }}
                  className={`tactile-press rounded-md border px-2.5 py-1 text-xs font-medium ${
                    onlySinglePieceNoMin
                      ? 'border-neutral-950 bg-neutral-950 text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-950'
                      : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-400 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300'
                  }`}
                >
                  {t.filterNoMinQty}
                </button>
              </div>
            </div>

            <div className="max-w-sm pt-0.5">
              <SlingshotSlider
                id="slider-min-score"
                min={0}
                max={90}
                step={5}
                value={minScore}
                onChange={onMinScoreChange}
                label={t.minScoreFilterLabel}
                valueDisplay={
                  minScore === 0
                    ? t.minScoreAnyLabel
                    : `${minScore}+ ${t.pointsShort}`
                }
                minLabel="0"
                maxLabel="90+"
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
