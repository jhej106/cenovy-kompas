import { CreditCard, Layers, Search, SlidersHorizontal, X } from 'lucide-react';
import {
  ALL_CATEGORIES,
  CATEGORY_LABELS_CZ,
  SORT_OPTIONS,
} from '../constants/categories';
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
  onlyGradesAB: boolean;
  onToggleOnlyGradesAB: () => void;
  onlyYearlyLows: boolean;
  onToggleOnlyYearlyLows: () => void;
  onlyShrinkflation: boolean;
  onToggleOnlyShrinkflation: () => void;
  onlySinglePieceNoMin: boolean;
  onToggleOnlySinglePieceNoMin: () => void;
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
  onlyGradesAB,
  onToggleOnlyGradesAB,
  onlyYearlyLows,
  onToggleOnlyYearlyLows,
  onlyShrinkflation,
  onToggleOnlyShrinkflation,
  onlySinglePieceNoMin,
  onToggleOnlySinglePieceNoMin,
  totalResultsCount,
}: FilterSortBarProps) {
  return (
    <section
      aria-label="Vyhledávání, věrnostní režim a filtry nabídek"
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
            placeholder="Hledat zboží či značku bez diakritiky (např. maslo, kava, sunka, pilsner)…"
            className="w-full rounded-xl border border-slate-300 bg-slate-50/60 py-2 pl-10 pr-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Vymazat hledání"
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
            aria-label="Řazení nabídek"
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 focus:border-teal-600 focus:outline-none md:w-auto dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                Řadit: {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 2. Řádek: Hlavní přepínače – Věrnostní aplikace a Seskupování produktů */}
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
            <span>Mám věrnostní aplikace</span>
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                loyaltyMode
                  ? 'bg-teal-900/50 text-teal-50'
                  : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
              }`}
            >
              {loyaltyMode ? 'ZAPNUTO' : 'VYPNUTO'}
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
            <span>Seskupit stejné produkty</span>
          </button>
        </div>

        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Zobrazeno:{' '}
          <strong className="text-slate-900 dark:text-white">{totalResultsCount}</strong>{' '}
          {groupingEnabled ? 'produktů' : 'nabídek'}
        </span>
      </div>

      {/* 3. Řádek: Čipy obchodních řetězců + rychlé analytické filtry */}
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
          Všechny mé obchody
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

        <span className="mx-1 h-4 w-px shrink-0 bg-slate-200 dark:bg-slate-700" />

        <button
          type="button"
          onClick={onToggleOnlyGradesAB}
          className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
            onlyGradesAB
              ? 'bg-emerald-700 text-white'
              : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-300'
          }`}
        >
          Jen A a B
        </button>

        <button
          type="button"
          onClick={onToggleOnlyYearlyLows}
          className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
            onlyYearlyLows
              ? 'bg-teal-700 text-white'
              : 'bg-teal-50 text-teal-800 hover:bg-teal-100 dark:bg-teal-950/50 dark:text-teal-300'
          }`}
        >
          12M minima
        </button>

        <button
          type="button"
          onClick={onToggleOnlyShrinkflation}
          className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
            onlyShrinkflation
              ? 'bg-amber-700 text-white'
              : 'bg-amber-50 text-amber-900 hover:bg-amber-100 dark:bg-amber-950/50 dark:text-amber-300'
          }`}
        >
          Změna gramáže
        </button>

        <button
          type="button"
          onClick={onToggleOnlySinglePieceNoMin}
          className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
            onlySinglePieceNoMin
              ? 'bg-slate-700 text-white'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
          }`}
        >
          Bez podmínky min. kusů
        </button>
      </div>

      {/* 4. Řádek: Čipy kategorií potravin */}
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
          Všechny kategorie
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
            {CATEGORY_LABELS_CZ[cat]}
          </button>
        ))}
      </div>
    </section>
  );
}
