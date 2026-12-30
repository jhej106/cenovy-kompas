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
import { formatCounted, getChainBadgeStyle } from '../utils/formatters';
import { triggerHaptic } from '../utils/tactile';
import {
  FloatingInput,
  PopBadge,
  RubberBandStrip,
  SmoothAccordion,
} from './MotionPrimitives';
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
  const catBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});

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

  const resultsLabel = groupingEnabled
    ? formatCounted(
        totalResultsCount,
        lang,
        ['produkt', 'produkty', 'produktů'],
        ['product', 'products']
      )
    : formatCounted(
        totalResultsCount,
        lang,
        ['nabídka', 'nabídky', 'nabídek'],
        ['offer', 'offers']
      );

  return (
    <section
      aria-label={t.filterSectionAria}
      className="min-w-0 space-y-3 rounded-xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#141414]"
    >
      {/* 1. Řádek: Vyhledávání s Floating Label + posuvný přepínač Karty/Řádky */}
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <FloatingInput
            id="input-offer-search"
            type="search"
            label={t.searchFieldLabel}
            value={searchQuery}
            onChange={onSearchChange}
            placeholder={t.searchPlaceholder}
            leadingIcon={<Search className="h-4 w-4" />}
            trailingSlot={
              searchQuery ? (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label={t.clearSearchAria}
                  className="tactile-press inline-flex h-11 w-11 items-center justify-center text-neutral-500 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              ) : (
                <kbd className="pointer-events-none mr-2.5 hidden rounded border border-neutral-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-neutral-500 sm:inline-block dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-400">
                  /
                </kbd>
              )
            }
            className="flex-1"
          />

          <SlidingSegmentedControl<OfferViewMode>
            ariaLabel={t.viewModeAria}
            value={viewMode}
            onChange={onChangeViewMode}
            size="sm"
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

        {/* 2. Řádek: Věrnostní + Seskupit (přerušitelný #1 Toggle Squish) + Filtry */}
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <button
            id="btn-toggle-loyalty-mode"
            type="button"
            role="switch"
            aria-checked={loyaltyMode}
            onClick={() => {
              triggerHaptic(8);
              onToggleLoyalty();
            }}
            className={`tactile-press inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 text-xs font-medium ${
              loyaltyMode
                ? 'border-neutral-950 bg-neutral-950 text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-950'
                : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-neutral-400 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300'
            }`}
          >
            <CreditCard className="h-3.5 w-3.5 shrink-0" />
            <span className="sm:hidden">{shortLoyaltyLabel}</span>
            <span className="hidden sm:inline">{t.loyaltyToggleLabel}</span>
            <span
              aria-hidden="true"
              className={`relative ml-0.5 inline-flex h-3.5 w-6 shrink-0 items-center rounded-full p-0.5 transition-colors duration-150 ${
                loyaltyMode
                  ? 'bg-white/25 dark:bg-neutral-950/20'
                  : 'bg-neutral-300/90 dark:bg-neutral-700'
              }`}
              style={{ '--squish-x': loyaltyMode ? '10px' : '0px' } as React.CSSProperties}
            >
              <span
                className={`v2-squish-thumb block h-2.5 w-2.5 rounded-full ${
                  loyaltyMode
                    ? 'bg-white dark:bg-neutral-950'
                    : 'bg-white dark:bg-neutral-300'
                }`}
                style={{ transform: `translateX(${loyaltyMode ? 10 : 0}px)` }}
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
              triggerHaptic(8);
              onToggleGrouping();
            }}
            className={`tactile-press inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 text-xs font-medium ${
              groupingEnabled
                ? 'border-neutral-900 bg-neutral-900 text-white dark:border-neutral-200 dark:bg-neutral-200 dark:text-neutral-950'
                : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-neutral-400 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300'
            }`}
          >
            <Layers className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">{t.groupingToggleLabel}</span>
            <span
              aria-hidden="true"
              className={`relative ml-0.5 inline-flex h-3.5 w-6 shrink-0 items-center rounded-full p-0.5 transition-colors duration-150 ${
                groupingEnabled
                  ? 'bg-white/25 dark:bg-neutral-950/20'
                  : 'bg-neutral-300/90 dark:bg-neutral-700'
              }`}
              style={
                { '--squish-x': groupingEnabled ? '10px' : '0px' } as React.CSSProperties
              }
            >
              <span
                className={`v2-squish-thumb block h-2.5 w-2.5 rounded-full ${
                  groupingEnabled
                    ? 'bg-white dark:bg-neutral-950'
                    : 'bg-white dark:bg-neutral-300'
                }`}
                style={{ transform: `translateX(${groupingEnabled ? 10 : 0}px)` }}
              />
            </span>
          </button>

          <button
            id="btn-toggle-advanced-filters"
            type="button"
            aria-expanded={advancedOpen}
            aria-controls="panel-advanced-filters"
            onClick={() => {
              triggerHaptic(5);
              setAdvancedOpen((prev) => !prev);
            }}
            className={`tactile-press ml-auto inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 text-xs font-medium lg:ml-0 ${
              advancedOpen || activeAdvancedCount > 0
                ? 'border-neutral-900 bg-neutral-100 text-neutral-950 dark:border-neutral-300 dark:bg-neutral-800 dark:text-white'
                : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-neutral-400 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300'
            }`}
          >
            <Filter className="h-3.5 w-3.5 shrink-0" />
            <span className="sm:hidden">{shortFiltersLabel}</span>
            <span className="hidden sm:inline">{t.advancedFiltersBtn}</span>
            {activeAdvancedCount > 0 && (
              <PopBadge
                triggerKey={activeAdvancedCount}
                className="rounded-full bg-neutral-950 px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-white dark:bg-neutral-100 dark:text-neutral-950"
              >
                {activeAdvancedCount}
              </PopBadge>
            )}
            <ChevronDown
              className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${
                advancedOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          <select
            id="select-sort-mode-desktop"
            value={sortMode}
            onChange={(e) => onSortChange(e.target.value as SortMode)}
            aria-label={t.sortAria}
            className="hidden h-10 max-w-[260px] rounded-lg border border-neutral-200 bg-white px-2.5 text-xs font-medium text-neutral-700 focus:border-neutral-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-neutral-400/50 lg:block dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200"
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
            className="h-10 min-w-0 flex-1 truncate rounded-lg border border-neutral-200 bg-white px-2.5 text-xs font-medium text-neutral-700 focus:border-neutral-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-neutral-400/50 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200"
          >
            {sortOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {t.sortPrefix} {opt.label}
              </option>
            ))}
          </select>
          <span className="shrink-0 whitespace-nowrap font-mono text-[11px] text-neutral-600 dark:text-neutral-400">
            {resultsLabel}
          </span>
        </div>
      </div>

      {/* Pás obchodních řetězců s #24 Rubber Band a rychlým 1-klik resetem */}
      <div className="flex min-w-0 items-center justify-between gap-2 border-t border-neutral-100 pt-2.5 dark:border-neutral-800/80">
        <RubberBandStrip
          className="flex-1"
          innerClassName="gap-1.5 py-0.5"
          ariaLabel={t.filterSectionAria}
        >
          <button
            type="button"
            onClick={() => {
              triggerHaptic(5);
              onSelectChainFilter('all');
            }}
            className={`tactile-press min-h-[36px] shrink-0 whitespace-nowrap rounded-full border px-3 text-xs font-medium ${
              selectedChainFilter === 'all'
                ? 'border-neutral-950 bg-neutral-950 text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-950'
                : 'border-neutral-200 bg-transparent text-neutral-700 hover:border-neutral-400 dark:border-neutral-800 dark:text-neutral-300'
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
                className={`tactile-press inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-xs font-medium ${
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
              className="tactile-press inline-flex min-h-[36px] shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-neutral-900 px-3 text-xs font-medium text-white dark:bg-neutral-100 dark:text-neutral-950"
            >
              <span>{getSubcategoryLabel(selectedSubcategory, lang)}</span>
              <X className="h-3 w-3" />
            </button>
          )}

          {!advancedOpen && activeAdvancedCount > 0 && (
            <button
              id="btn-quick-reset-advanced"
              type="button"
              onClick={() => {
                triggerHaptic(6);
                onResetAdvancedFilters();
              }}
              className="tactile-press inline-flex min-h-[36px] shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-neutral-300 bg-neutral-50 px-3 text-xs font-medium text-neutral-700 hover:border-neutral-500 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200"
            >
              <X className="h-3 w-3" />
              <span>{t.clearBtn}</span>
            </button>
          )}
        </RubberBandStrip>

        <span className="hidden shrink-0 whitespace-nowrap font-mono text-[11px] text-neutral-600 lg:inline dark:text-neutral-400">
          {resultsLabel}
        </span>
      </div>

      {/* Pás kategorií s #24 Rubber Band */}
      <RubberBandStrip innerClassName="gap-1 py-0.5">
        <button
          ref={(el) => {
            catBtnRefs.current.all = el;
          }}
          type="button"
          onClick={() => {
            triggerHaptic(5);
            onSelectCategory('all');
          }}
          className={`tactile-press min-h-[36px] shrink-0 whitespace-nowrap rounded-md px-2.5 text-xs font-medium ${
            selectedCategory === 'all'
              ? 'bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-950'
              : 'text-neutral-700 hover:bg-neutral-100 hover:text-neutral-950 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100'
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
            className={`tactile-press min-h-[36px] shrink-0 whitespace-nowrap rounded-md px-2.5 text-xs font-medium ${
              selectedCategory === cat
                ? 'bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-950'
                : 'text-neutral-700 hover:bg-neutral-100 hover:text-neutral-950 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100'
            }`}
          >
            {getCategoryLabel(cat, lang)}
          </button>
        ))}
      </RubberBandStrip>

      {/* Rozbalovací panel pokročilých filtrů (#14 Accordion Smooth) */}
      <SmoothAccordion open={advancedOpen} id="panel-advanced-filters">
        <div className="space-y-3 rounded-lg border border-neutral-200 bg-[#FAFAFA] p-4 dark:border-neutral-800 dark:bg-[#0F0F0F]">
          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="min-w-0 truncate font-mono text-[10px] font-semibold uppercase tracking-widest text-neutral-600 dark:text-neutral-400">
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
                  className="v2-hover-underline tactile-press inline-flex min-h-[32px] shrink-0 items-center gap-1 whitespace-nowrap text-[11px] font-medium text-neutral-700 hover:text-neutral-950 dark:text-neutral-300 dark:hover:text-white"
                >
                  <RotateCcw className="h-3 w-3 shrink-0" />
                  <span className="sm:hidden">{t.clearBtn}</span>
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
                    className="tactile-press min-h-[36px] rounded-md border border-neutral-300 bg-white px-2.5 text-xs font-medium text-neutral-700 hover:border-neutral-500 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200"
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
                      className={`tactile-press inline-flex min-h-[36px] items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium ${
                        isActive
                          ? 'border-neutral-950 bg-neutral-950 text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-950'
                          : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-400 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200'
                      }`}
                    >
                      <span>{getSubcategoryLabel(sub.slug, lang)}</span>
                      <span
                        className={`font-mono text-[10px] ${
                          isActive ? 'opacity-80' : 'text-neutral-500 dark:text-neutral-400'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-neutral-600 dark:text-neutral-400">
                {t.noSubcategories}
              </p>
            )}
          </div>

          <div className="space-y-3 border-t border-neutral-200/80 pt-3 dark:border-neutral-800">
            <div>
              <span className="mb-2 block font-mono text-[10px] font-semibold uppercase tracking-widest text-neutral-600 dark:text-neutral-400">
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
                  className={`tactile-press min-h-[36px] rounded-md border px-2.5 text-xs font-medium ${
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
                  className={`tactile-press min-h-[36px] rounded-md border px-2.5 text-xs font-medium ${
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
                  className={`tactile-press min-h-[36px] rounded-md border px-2.5 text-xs font-medium ${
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
                  className={`tactile-press min-h-[36px] rounded-md border px-2.5 text-xs font-medium ${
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
      </SmoothAccordion>
    </section>
  );
}
