import {
  ChevronDown,
  CreditCard,
  Filter,
  Layers,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useState } from 'react';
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
import { useI18n } from '../i18n/I18nContext';
import type { CategorySlug, ChainId, ChainInfo, SortMode } from '../types';

interface FilterSortBarProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  sortMode: SortMode;
  onSortChange: (mode: SortMode) => void;
  loyaltyMode: boolean;
  onToggleLoyalty: () => void;
  groupingEnabled: boolean;
  onToggleGrouping: () => void;
  availableChains: ChainInfo[];
  selectedChainFilter: ChainId | 'all';
  onSelectChainFilter: (chain: ChainId | 'all') => void;
  selectedCategory: CategorySlug | 'all';
  onSelectCategory: (cat: CategorySlug | 'all') => void;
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
  onResetAdvancedFilters: () => void;
  totalResultsCount: number;
}

export function FilterSortBar({
  searchQuery,
  onSearchChange,
  sortMode,
  onSortChange,
  loyaltyMode,
  onToggleLoyalty,
  groupingEnabled,
  onToggleGrouping,
  availableChains,
  selectedChainFilter,
  onSelectChainFilter,
  selectedCategory,
  onSelectCategory,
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
  onResetAdvancedFilters,
  totalResultsCount,
}: FilterSortBarProps) {
  const { lang, t } = useI18n();
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const sortOptions = getSortOptions(lang);

  const activeAdvancedCount =
    (selectedSubcategory !== 'all' ? 1 : 0) +
    (onlyGradesAB ? 1 : 0) +
    (onlyYearlyLows ? 1 : 0) +
    (onlyShrinkflation ? 1 : 0) +
    (onlySinglePieceNoMin ? 1 : 0);

  const visibleSubcategories =
    selectedCategory === 'all'
      ? POPULAR_SUBCATEGORY_SLUGS.map((slug) => SUBCATEGORY_MAP[slug]).filter(
          (item) => item && (subcategoryCounts[item.slug] ?? 0) > 0
        )
      : (SUBCATEGORIES_BY_CATEGORY[selectedCategory] ?? []).filter(
          (item) => (subcategoryCounts[item.slug] ?? 0) > 0
        );

  return (
    <section
      aria-label={t.filterSectionAria}
      className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
    >
      {/* 1. Řádek: Vyhledávání bez diakritiky + výběr 1 z 5 režimů řazení */}
      <div className="flex flex-col gap-3 md:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" />
          <input
            id="input-offer-search"
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="w-full rounded-xl border border-slate-300 bg-slate-50/60 py-2 pl-10 pr-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label={t.clearSearchAria}
              className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <SlidersHorizontal className="hidden h-4 w-4 shrink-0 text-slate-400 sm:block" />
          <select
            id="select-sort-mode"
            value={sortMode}
            onChange={(e) => onSortChange(e.target.value as SortMode)}
            aria-label={t.sortAria}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 focus:border-teal-600 focus:outline-none md:w-auto dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            {sortOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {t.sortPrefix} {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 2. Řádek: Věrnostní aplikace, Seskupování a rozbalovací Pokročilé filtry */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-y border-slate-100 py-2.5 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-2">
          <button
            id="btn-toggle-loyalty-mode"
            type="button"
            role="switch"
            aria-checked={loyaltyMode}
            onClick={onToggleLoyalty}
            className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
              loyaltyMode
                ? 'border-teal-700 bg-teal-700 text-white shadow-sm'
                : 'border-slate-300 bg-slate-50 text-slate-700 hover:border-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            <CreditCard className="h-3.5 w-3.5" />
            <span>{t.loyaltyToggleLabel}</span>
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                loyaltyMode
                  ? 'bg-teal-900/50 text-teal-50'
                  : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
              }`}
            >
              {loyaltyMode ? t.stateOn : t.stateOff}
            </span>
          </button>

          <button
            id="btn-toggle-grouping"
            type="button"
            role="switch"
            aria-checked={groupingEnabled}
            onClick={onToggleGrouping}
            className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
              groupingEnabled
                ? 'border-slate-800 bg-slate-800 text-white dark:border-slate-200 dark:bg-slate-200 dark:text-slate-900'
                : 'border-slate-300 bg-slate-50 text-slate-700 hover:border-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>{t.groupingToggleLabel}</span>
          </button>

          <button
            id="btn-toggle-advanced-filters"
            type="button"
            aria-expanded={advancedOpen}
            onClick={() => setAdvancedOpen((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
              advancedOpen || activeAdvancedCount > 0
                ? 'border-teal-600 bg-teal-50 text-teal-800 dark:border-teal-500 dark:bg-teal-950/50 dark:text-teal-300'
                : 'border-slate-300 bg-slate-50 text-slate-700 hover:border-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            <Filter className="h-3.5 w-3.5" />
            <span>{t.advancedFiltersBtn}</span>
            {activeAdvancedCount > 0 && (
              <span className="rounded-full bg-teal-700 px-1.5 py-0.5 text-[10px] font-bold text-white">
                {activeAdvancedCount}
              </span>
            )}
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform duration-200 ${
                advancedOpen ? 'rotate-180' : ''
              }`}
            />
          </button>
        </div>

        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
          {t.displayedLabel}{' '}
          <strong className="text-slate-900 dark:text-white">{totalResultsCount}</strong>{' '}
          {groupingEnabled ? t.productsWord : t.offersWord}
        </span>
      </div>

      {/* 3. Řádek: Čipy obchodních řetězců */}
      <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
        <button
          type="button"
          onClick={() => onSelectChainFilter('all')}
          className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
            selectedChainFilter === 'all'
              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
              : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
          }`}
        >
          {t.allMyStores}
        </button>
        {availableChains.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() =>
              onSelectChainFilter(selectedChainFilter === c.id ? 'all' : c.id)
            }
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
              selectedChainFilter === c.id
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            <span
              className="inline-block h-2 w-2 rounded-full"
              style={{ backgroundColor: c.accent_color }}
            />
            <span>{c.name}</span>
          </button>
        ))}

        {/* Aktivní štítek podkategorie, i když je rozbalovací panel zavřený */}
        {!advancedOpen && selectedSubcategory !== 'all' && (
          <button
            type="button"
            onClick={() => onSelectSubcategory('all')}
            className="ml-1 inline-flex shrink-0 items-center gap-1 rounded-lg bg-teal-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-teal-800"
          >
            <span>{getSubcategoryLabel(selectedSubcategory, lang)}</span>
            <X className="h-3 w-3" />
          </button>
        )}
      </div>

      {/* 4. Řádek: Čipy hlavních kategorií potravin */}
      <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
        <button
          type="button"
          onClick={() => onSelectCategory('all')}
          className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
            selectedCategory === 'all'
              ? 'bg-teal-700 font-semibold text-white'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
          }`}
        >
          {t.allCategories}
        </button>
        {ALL_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => onSelectCategory(selectedCategory === cat ? 'all' : cat)}
            className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
              selectedCategory === cat
                ? 'bg-teal-700 font-semibold text-white'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
            }`}
          >
            {getCategoryLabel(cat, lang)}
          </button>
        ))}
      </div>

      {/* 5. Rozbalovací panel: Pokročilé filtry + Podkategorie (Metoda A) */}
      {advancedOpen && (
        <div
          id="panel-advanced-filters"
          className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40"
        >
          {/* Podkategorie (jemné členění např. Mražené -> Zmrzlina / Polotovary) */}
          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {selectedCategory === 'all'
                  ? t.subcatQuickHeader
                  : `${t.subcatSectionPrefix} ${getCategoryLabel(selectedCategory, lang)}`}
              </span>
              {activeAdvancedCount > 0 && (
                <button
                  type="button"
                  onClick={onResetAdvancedFilters}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 hover:underline dark:text-teal-400"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>{t.resetAdvancedBtn}</span>
                </button>
              )}
            </div>

            {visibleSubcategories.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {selectedCategory !== 'all' && (
                  <button
                    type="button"
                    onClick={() => onSelectSubcategory('all')}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                      selectedSubcategory === 'all'
                        ? 'bg-teal-700 font-semibold text-white'
                        : 'border border-slate-200 bg-white text-slate-700 hover:border-teal-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                    }`}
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
                      onClick={() =>
                        onSelectSubcategory(
                          isActive ? 'all' : sub.slug,
                          isActive ? undefined : sub.parentCategory
                        )
                      }
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                        isActive
                          ? 'bg-teal-700 font-semibold text-white shadow-sm'
                          : 'border border-slate-200 bg-white text-slate-700 hover:border-teal-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                      }`}
                    >
                      <span>{lang === 'en' ? sub.labelEn : sub.label}</span>
                      <span
                        className={`text-[10px] ${
                          isActive
                            ? 'text-teal-100'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t.noSubcategories}
              </p>
            )}
          </div>

          {/* Analytické filtry hodnocení a podmínek */}
          <div className="border-t border-slate-200 pt-2.5 dark:border-slate-700/70">
            <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {t.ratingAndTermsHeader}
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={onToggleOnlyGradesAB}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  onlyGradesAB
                    ? 'bg-emerald-700 text-white'
                    : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-300'
                }`}
              >
                {t.filterOnlyAB}
              </button>

              <button
                type="button"
                onClick={onToggleOnlyYearlyLows}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  onlyYearlyLows
                    ? 'bg-teal-700 text-white'
                    : 'bg-teal-50 text-teal-800 hover:bg-teal-100 dark:bg-teal-950/50 dark:text-teal-300'
                }`}
              >
                {t.filterYearlyLows}
              </button>

              <button
                type="button"
                onClick={onToggleOnlyShrinkflation}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  onlyShrinkflation
                    ? 'bg-amber-700 text-white'
                    : 'bg-amber-50 text-amber-900 hover:bg-amber-100 dark:bg-amber-950/50 dark:text-amber-300'
                }`}
              >
                {t.filterShrinkflation}
              </button>

              <button
                type="button"
                onClick={onToggleOnlySinglePieceNoMin}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  onlySinglePieceNoMin
                    ? 'bg-slate-700 text-white'
                    : 'bg-slate-200/70 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {t.filterNoMinQty}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
