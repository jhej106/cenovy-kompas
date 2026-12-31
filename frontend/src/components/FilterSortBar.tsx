import {
  ArrowUpDown,
  CreditCard,
  Filter,
  Layers,
  LayoutGrid,
  List,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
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
import { prefersReducedMotion, triggerHaptic, triggerJelly } from '../utils/tactile';
import { CustomSelect } from './CustomSelect';
import {
  FloatingInput,
  MorphingIcon,
  PopBadge,
  RippleJellyButton,
  RubberBandStrip,
  ScrambleText,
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

interface WaveState {
  origin: number;
  seq: number;
}

function InlineSquishTrack({
  checked,
  animClass,
}: {
  checked: boolean;
  animClass: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 ${
        checked
          ? 'bg-emerald-600 dark:bg-emerald-500'
          : 'bg-neutral-300 dark:bg-neutral-700'
      }`}
      style={
        {
          '--squish-x': checked ? '12px' : '0px',
          '--squish-dist': '12px',
        } as CSSProperties
      }
    >
      <span
        className={`v2-squish-thumb block h-3 w-3 rounded-full bg-white shadow-sm ${animClass}`}
        style={{ transform: `translateX(${checked ? 12 : 0}px)` }}
      />
    </span>
  );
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

  // Mexická vlna napříč řetězci a kategoriemi (oběma směry od kliknuté pilulky)
  const [chainWave, setChainWave] = useState<WaveState | null>(null);
  const [catWave, setCatWave] = useState<WaveState | null>(null);

  // #1 Toggle Squish animace pro Věrnostní a Seskupit
  const mountedRef = useRef(false);
  const [loyaltyAnim, setLoyaltyAnim] = useState('');
  const [groupAnim, setGroupAnim] = useState('');

  useEffect(() => {
    if (!mountedRef.current || prefersReducedMotion()) return;
    setLoyaltyAnim(loyaltyMode ? 'v2-squish-anim-on' : 'v2-squish-anim-off');
    const timer = window.setTimeout(() => setLoyaltyAnim(''), 340);
    return () => window.clearTimeout(timer);
  }, [loyaltyMode]);

  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      return;
    }
    if (prefersReducedMotion()) return;
    setGroupAnim(groupingEnabled ? 'v2-squish-anim-on' : 'v2-squish-anim-off');
    const timer = window.setTimeout(() => setGroupAnim(''), 340);
    return () => window.clearTimeout(timer);
  }, [groupingEnabled]);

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

  const toggleSurface = (active: boolean) =>
    active
      ? 'border-emerald-500/70 bg-emerald-50/90 text-emerald-950 dark:border-emerald-500/55 dark:bg-emerald-950/50 dark:text-emerald-200'
      : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-neutral-400 dark:border-neutral-800 dark:bg-[#0E0E0E] dark:text-neutral-300 dark:hover:border-neutral-600';

  const getWaveProps = (wave: WaveState | null, idx: number) => {
    if (!wave || prefersReducedMotion()) {
      return { className: 'inline-flex shrink-0', style: undefined };
    }
    const dist = Math.abs(idx - wave.origin);
    return {
      className: `inline-flex shrink-0 ${
        wave.seq % 2 === 1 ? 'v2-mexican-wave-a' : 'v2-mexican-wave-b'
      }`,
      style: { '--wave-delay': `${dist * 75}ms` } as CSSProperties,
    };
  };

  const triggerChainWave = (origin: number) => {
    if (prefersReducedMotion()) return;
    setChainWave((prev) => ({ origin, seq: (prev?.seq ?? 0) + 1 }));
  };

  const triggerCatWave = (origin: number) => {
    if (prefersReducedMotion()) return;
    setCatWave((prev) => ({ origin, seq: (prev?.seq ?? 0) + 1 }));
  };

  return (
    <section
      aria-label={t.filterSectionAria}
      className="min-w-0 space-y-2 md:space-y-3 md:rounded-xl md:border md:border-neutral-200 md:bg-white md:p-4 md:dark:border-neutral-800 md:dark:bg-[#141414]"
    >
      {/* 1. Řádek: Vyhledávání + tlačítko Filtry (mobil) | Vyhledávání + CustomSelect + Filtry + Karty/Řádky (desktop) */}
      <div className="flex flex-wrap items-center gap-2">
        <FloatingInput
          id="input-offer-search"
          type="search"
          label={
            <>
              <span className="sm:hidden">{t.searchShortLabel}</span>
              <span className="hidden sm:inline">{t.searchFieldLabel}</span>
            </>
          }
          value={searchQuery}
          onChange={onSearchChange}
          placeholder={t.searchPlaceholder}
          leadingIcon={<Search className="h-4 w-4" />}
          renderTrailing={({ focused, hasValue }) =>
            hasValue ? (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label={t.clearSearchAria}
                className="tactile-press inline-flex h-11 w-11 items-center justify-center rounded-lg text-neutral-500 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            ) : (
              <kbd
                aria-hidden="true"
                className={`pointer-events-none mr-3 hidden rounded border border-neutral-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-neutral-500 transition-all duration-150 lg:inline-flex dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-400 ${
                  focused ? 'scale-75 opacity-0' : 'scale-100 opacity-100'
                }`}
              >
                /
              </kbd>
            )
          }
          className="order-1 min-w-0 flex-[1_1_160px] lg:min-w-[260px] lg:flex-[1_1_280px]"
        />

        {/* Tablet/Desktop: zarovnaný CustomSelect řazení */}
        <CustomSelect<SortMode>
          id="select-sort-mode-desktop"
          value={sortMode}
          options={sortOptions}
          onChange={onSortChange}
          ariaLabel={t.sortAria}
          prefixLabel={t.sortPrefix}
          sheetTitle={t.sortSheetTitle}
          closeLabel={t.detailCloseAria}
          icon={<ArrowUpDown className="h-3.5 w-3.5" />}
          className="order-2 hidden shrink-0 md:block md:w-[230px] lg:w-[300px] xl:w-[330px]"
        />

        <button
          id="btn-toggle-advanced-filters"
          type="button"
          aria-expanded={advancedOpen}
          aria-controls="panel-advanced-filters"
          onClick={(e) => {
            triggerHaptic(5);
            triggerJelly(e.currentTarget);
            setAdvancedOpen((prev) => !prev);
          }}
          className={`tactile-press order-2 inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-xs font-semibold md:order-3 md:min-h-[42px] ${
            advancedOpen || activeAdvancedCount > 0
              ? 'border-emerald-500/70 bg-emerald-50/90 text-emerald-950 dark:border-emerald-500/55 dark:bg-emerald-950/50 dark:text-emerald-200'
              : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-400 md:bg-neutral-50 dark:border-neutral-800 dark:bg-[#141414] dark:text-neutral-300 dark:hover:border-neutral-600 md:dark:bg-[#0E0E0E]'
          }`}
        >
          <MorphingIcon
            active={advancedOpen}
            className="h-3.5 w-3.5"
            inactiveIcon={<Filter className="h-3.5 w-3.5" />}
            activeIcon={<X className="h-3.5 w-3.5" />}
          />
          <span className="sm:hidden">{shortFiltersLabel}</span>
          <span className="hidden sm:inline">{t.advancedFiltersBtn}</span>
          {activeAdvancedCount > 0 ? (
            <PopBadge
              triggerKey={activeAdvancedCount}
              className="rounded-full bg-emerald-600 px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-white dark:bg-emerald-500 dark:text-neutral-950"
            >
              {activeAdvancedCount}
            </PopBadge>
          ) : (
            loyaltyMode && (
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full bg-emerald-500 md:hidden"
              />
            )
          )}
        </button>

        {/* Desktop: kontrastní přepínač Karty / Řádky */}
        <div className="order-4 hidden shrink-0 lg:block">
          <SlidingSegmentedControl<OfferViewMode>
            ariaLabel={t.viewModeAria}
            value={viewMode}
            onChange={onChangeViewMode}
            size="sm"
            tone="contrast"
            options={[
              {
                id: 'btn-view-cards',
                value: 'cards',
                ariaLabel: t.viewCardsLabel,
                label: (
                  <>
                    <LayoutGrid className="h-3.5 w-3.5" />
                    <span>{t.viewCardsLabel}</span>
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
                    <span>{t.viewRowsLabel}</span>
                  </>
                ),
              },
            ]}
          />
        </div>
      </div>

      {/* Desktop/tablet: přepínače Věrnostní + Seskupit + počítadlo (na mobilu uvnitř panelu Filtry) */}
      <div className="hidden items-center justify-between gap-2 md:flex">
        <div className="flex flex-wrap items-center gap-2">
          <button
            id="btn-toggle-loyalty-mode"
            type="button"
            role="switch"
            aria-checked={loyaltyMode}
            onClick={(e) => {
              triggerHaptic(8);
              triggerJelly(e.currentTarget);
              onToggleLoyalty();
            }}
            className={`tactile-press inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap rounded-lg border px-3 text-xs font-semibold ${toggleSurface(
              loyaltyMode
            )}`}
          >
            <CreditCard className="h-3.5 w-3.5 shrink-0" />
            <span>{t.loyaltyToggleLabel}</span>
            <InlineSquishTrack checked={loyaltyMode} animClass={loyaltyAnim} />
          </button>

          <button
            id="btn-toggle-grouping"
            type="button"
            role="switch"
            aria-checked={groupingEnabled}
            title={t.groupingToggleLabel}
            aria-label={t.groupingToggleLabel}
            onClick={(e) => {
              triggerHaptic(8);
              triggerJelly(e.currentTarget);
              onToggleGrouping();
            }}
            className={`tactile-press inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap rounded-lg border px-3 text-xs font-semibold ${toggleSurface(
              groupingEnabled
            )}`}
          >
            <Layers className="h-3.5 w-3.5 shrink-0" />
            <span>{t.groupingToggleLabel}</span>
            <InlineSquishTrack checked={groupingEnabled} animClass={groupAnim} />
          </button>
        </div>

        <span className="hidden shrink-0 whitespace-nowrap font-mono text-[11px] font-semibold tabular-nums text-neutral-600 lg:inline dark:text-neutral-400">
          <ScrambleText text={resultsLabel} />
        </span>
      </div>

      {/* Plná šířka: Pás obchodních řetězců s jemnou Mexickou vlnou (720 ms / 75 ms krok) */}
      <div className="md:border-t md:border-neutral-100 md:pt-2.5 md:dark:border-neutral-800/80">
        <RubberBandStrip
          dataStrip="chains"
          className="w-full"
          innerClassName="gap-1.5"
          ariaLabel={t.filterSectionAria}
        >
          {(() => {
            const wp = getWaveProps(chainWave, 0);
            return (
              <span data-wave-item="true" className={wp.className} style={wp.style}>
                <RippleJellyButton
                  disableJelly
                  type="button"
                  onClick={() => {
                    triggerChainWave(0);
                    onSelectChainFilter('all');
                  }}
                  className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-full border px-3 text-xs font-semibold ${
                    selectedChainFilter === 'all'
                      ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm dark:border-emerald-500 dark:bg-emerald-600 dark:text-white'
                      : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-400 md:bg-transparent dark:border-neutral-800 dark:bg-[#141414] dark:text-neutral-300 md:dark:bg-transparent'
                  }`}
                >
                  {t.allMyStores}
                </RippleJellyButton>
              </span>
            );
          })()}

          {availableChains.map((c, idx) => {
            const badgeStyle = getChainBadgeStyle(c.id, c.accent_color);
            const active = selectedChainFilter === c.id;
            const waveIdx = idx + 1;
            const wp = getWaveProps(chainWave, waveIdx);
            return (
              <span
                key={c.id}
                data-wave-item="true"
                className={wp.className}
                style={wp.style}
              >
                <RippleJellyButton
                  disableJelly
                  type="button"
                  onClick={() => {
                    triggerChainWave(waveIdx);
                    onSelectChainFilter(active ? 'all' : c.id);
                  }}
                  className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-full border px-3 text-xs font-semibold ${
                    active
                      ? 'border-emerald-500/80 bg-emerald-50 text-emerald-950 shadow-sm dark:border-emerald-400/70 dark:bg-emerald-950/60 dark:text-emerald-100'
                      : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-400 md:bg-transparent dark:border-neutral-800 dark:bg-[#141414] dark:text-neutral-300 md:dark:bg-transparent'
                  }`}
                >
                  <span
                    className="inline-block h-2.5 w-2.5 rounded-full ring-1 ring-black/15"
                    style={{ backgroundColor: badgeStyle.backgroundColor }}
                  />
                  <span>{c.name}</span>
                </RippleJellyButton>
              </span>
            );
          })}

          {!advancedOpen && selectedSubcategory !== 'all' && (
            <RippleJellyButton
              type="button"
              onClick={() => onSelectSubcategory('all')}
              className="min-h-[38px] shrink-0 whitespace-nowrap rounded-full bg-emerald-600 px-3 text-xs font-semibold text-white"
            >
              <span>{getSubcategoryLabel(selectedSubcategory, lang)}</span>
              <X className="h-3 w-3" />
            </RippleJellyButton>
          )}

          {!advancedOpen && activeAdvancedCount > 0 && (
            <RippleJellyButton
              id="btn-quick-reset-advanced"
              type="button"
              onClick={onResetAdvancedFilters}
              className="min-h-[38px] shrink-0 whitespace-nowrap rounded-full border border-neutral-300 bg-neutral-50 px-3 text-xs font-medium text-neutral-700 hover:border-neutral-500 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200"
            >
              <X className="h-3 w-3" />
              <span>{t.clearBtn}</span>
            </RippleJellyButton>
          )}
        </RubberBandStrip>
      </div>

      {/* Plná šířka: Pás kategorií s jemnou Mexickou vlnou (720 ms / 75 ms krok) */}
      <RubberBandStrip dataStrip="categories" className="w-full" innerClassName="gap-1">
        {(() => {
          const wp = getWaveProps(catWave, 0);
          return (
            <span data-wave-item="true" className={wp.className} style={wp.style}>
              <RippleJellyButton
                disableJelly
                ref={(el) => {
                  catBtnRefs.current.all = el;
                }}
                type="button"
                onClick={() => {
                  triggerCatWave(0);
                  onSelectCategory('all');
                }}
                className={`min-h-[36px] shrink-0 whitespace-nowrap rounded-md px-2.5 text-xs font-semibold ${
                  selectedCategory === 'all'
                    ? 'bg-neutral-900 text-white dark:bg-neutral-800 dark:text-emerald-300 dark:ring-1 dark:ring-emerald-500/40'
                    : 'text-neutral-700 hover:bg-neutral-100 hover:text-neutral-950 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100'
                }`}
              >
                {t.allCategories}
              </RippleJellyButton>
            </span>
          );
        })()}
        {visibleCategories.map((cat, idx) => {
          const waveIdx = idx + 1;
          const wp = getWaveProps(catWave, waveIdx);
          return (
            <span
              key={cat}
              data-wave-item="true"
              className={wp.className}
              style={wp.style}
            >
              <RippleJellyButton
                disableJelly
                ref={(el) => {
                  catBtnRefs.current[cat] = el;
                }}
                type="button"
                onClick={() => {
                  triggerCatWave(waveIdx);
                  onSelectCategory(selectedCategory === cat ? 'all' : cat);
                }}
                className={`min-h-[36px] shrink-0 whitespace-nowrap rounded-md px-2.5 text-xs font-semibold ${
                  selectedCategory === cat
                    ? 'bg-neutral-900 text-white dark:bg-neutral-800 dark:text-emerald-300 dark:ring-1 dark:ring-emerald-500/40'
                    : 'text-neutral-700 hover:bg-neutral-100 hover:text-neutral-950 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100'
                }`}
              >
                {getCategoryLabel(cat, lang)}
              </RippleJellyButton>
            </span>
          );
        })}
      </RubberBandStrip>

      {/* Rozbalovací panel pokročilých filtrů (#14 Accordion Smooth, 320 ms) */}
      <SmoothAccordion open={advancedOpen} id="panel-advanced-filters">
        <div className="space-y-3 rounded-xl border border-neutral-200 bg-white p-3.5 md:rounded-lg md:bg-[#FAFAFA] md:p-4 dark:border-neutral-800 dark:bg-[#141414] md:dark:bg-[#0F0F0F]">
          {/* Mobil (< 768 px): Věrnostní + Seskupit uvnitř panelu Filtry */}
          <div className="border-b border-neutral-200/80 pb-3 md:hidden dark:border-neutral-800">
            <span className="mb-2 block font-mono text-[10px] font-semibold uppercase tracking-widest text-neutral-600 dark:text-neutral-400">
              {t.displayOptionsHeader}
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                id="btn-toggle-loyalty-mode-mob"
                type="button"
                role="switch"
                aria-checked={loyaltyMode}
                onClick={(e) => {
                  triggerHaptic(8);
                  triggerJelly(e.currentTarget);
                  onToggleLoyalty();
                }}
                className={`tactile-press inline-flex min-h-[42px] items-center justify-between gap-2 whitespace-nowrap rounded-lg border px-2.5 text-xs font-semibold ${toggleSurface(
                  loyaltyMode
                )}`}
              >
                <span className="inline-flex min-w-0 items-center gap-1.5">
                  <CreditCard className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{shortLoyaltyLabel}</span>
                </span>
                <InlineSquishTrack checked={loyaltyMode} animClass={loyaltyAnim} />
              </button>

              <button
                id="btn-toggle-grouping-mob"
                type="button"
                role="switch"
                aria-checked={groupingEnabled}
                aria-label={t.groupingToggleLabel}
                onClick={(e) => {
                  triggerHaptic(8);
                  triggerJelly(e.currentTarget);
                  onToggleGrouping();
                }}
                className={`tactile-press inline-flex min-h-[42px] items-center justify-between gap-2 whitespace-nowrap rounded-lg border px-2.5 text-xs font-semibold ${toggleSurface(
                  groupingEnabled
                )}`}
              >
                <span className="inline-flex min-w-0 items-center gap-1.5">
                  <Layers className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{t.groupingShortLabel}</span>
                </span>
                <InlineSquishTrack checked={groupingEnabled} animClass={groupAnim} />
              </button>
            </div>
          </div>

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
                  className="v2-hover-underline tactile-press inline-flex min-h-[32px] shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-1.5 text-[11px] font-medium text-neutral-700 hover:text-neutral-950 dark:text-neutral-300 dark:hover:text-white"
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
                  <RippleJellyButton
                    type="button"
                    onClick={() => onSelectSubcategory('all')}
                    className="min-h-[36px] rounded-md border border-neutral-300 bg-white px-2.5 text-xs font-medium text-neutral-700 hover:border-neutral-500 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200"
                  >
                    {t.allInCategory}
                  </RippleJellyButton>
                )}
                {visibleSubcategories.map((sub) => {
                  const isActive = selectedSubcategory === sub.slug;
                  const count = subcategoryCounts[sub.slug] ?? 0;
                  return (
                    <RippleJellyButton
                      key={sub.slug}
                      type="button"
                      onClick={() =>
                        onSelectSubcategory(
                          isActive ? 'all' : sub.slug,
                          sub.parentCategory
                        )
                      }
                      className={`min-h-[36px] rounded-md border px-2.5 text-xs font-medium ${
                        isActive
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-400 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200'
                      }`}
                    >
                      <span>{getSubcategoryLabel(sub.slug, lang)}</span>
                      <span
                        className={`font-mono text-[10px] ${
                          isActive ? 'opacity-85' : 'text-neutral-500 dark:text-neutral-400'
                        }`}
                      >
                        {count}
                      </span>
                    </RippleJellyButton>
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
                <RippleJellyButton
                  id="filter-only-ab"
                  type="button"
                  onClick={onToggleOnlyGradesAB}
                  className={`min-h-[36px] rounded-md border px-2.5 text-xs font-medium ${
                    onlyGradesAB
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-400 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300'
                  }`}
                >
                  {t.filterOnlyAB}
                </RippleJellyButton>

                <RippleJellyButton
                  id="filter-yearly-lows"
                  type="button"
                  onClick={onToggleOnlyYearlyLows}
                  className={`min-h-[36px] rounded-md border px-2.5 text-xs font-medium ${
                    onlyYearlyLows
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-400 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300'
                  }`}
                >
                  {t.filterYearlyLows}
                </RippleJellyButton>

                <RippleJellyButton
                  id="filter-shrinkflation"
                  type="button"
                  onClick={onToggleOnlyShrinkflation}
                  className={`min-h-[36px] rounded-md border px-2.5 text-xs font-medium ${
                    onlyShrinkflation
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-400 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300'
                  }`}
                >
                  {t.filterShrinkflation}
                </RippleJellyButton>

                <RippleJellyButton
                  id="filter-no-min-qty"
                  type="button"
                  onClick={onToggleOnlySinglePieceNoMin}
                  className={`min-h-[36px] rounded-md border px-2.5 text-xs font-medium ${
                    onlySinglePieceNoMin
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-400 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300'
                  }`}
                >
                  {t.filterNoMinQty}
                </RippleJellyButton>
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

      {/* Tenký utility řádek přímo nad seznamem produktů (mobil a tablet < 1024 px) */}
      <div className="flex items-center justify-between gap-2 pt-0.5 lg:hidden">
        <span className="shrink-0 whitespace-nowrap font-mono text-[11px] font-semibold tabular-nums text-neutral-600 dark:text-neutral-400">
          <ScrambleText text={resultsLabel} />
        </span>

        <div className="flex min-w-0 items-center gap-1.5">
          <CustomSelect<SortMode>
            id="select-sort-mode"
            align="right"
            value={sortMode}
            options={sortOptions}
            onChange={onSortChange}
            ariaLabel={t.sortAria}
            prefixLabel={t.sortPrefix}
            sheetTitle={t.sortSheetTitle}
            closeLabel={t.detailCloseAria}
            icon={<ArrowUpDown className="h-3.5 w-3.5" />}
            className="min-w-0 max-w-[168px] sm:max-w-[220px] md:hidden"
          />

          <SlidingSegmentedControl<OfferViewMode>
            ariaLabel={t.viewModeAria}
            value={viewMode}
            onChange={onChangeViewMode}
            size="xs"
            tone="contrast"
            options={[
              {
                id: 'btn-view-cards-mob',
                value: 'cards',
                ariaLabel: t.viewCardsLabel,
                label: <LayoutGrid className="h-3.5 w-3.5" />,
              },
              {
                id: 'btn-view-rows-mob',
                value: 'rows',
                ariaLabel: t.viewRowsLabel,
                label: <List className="h-3.5 w-3.5" />,
              },
            ]}
          />
        </div>
      </div>
    </section>
  );
}
