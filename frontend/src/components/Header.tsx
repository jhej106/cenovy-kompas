import { Bookmark, Compass, MapPin, Moon, Settings, Sun } from 'lucide-react';
import type { ApiMeta } from '../types';
import { formatDateShortCz } from '../utils/formatters';

interface HeaderProps {
  meta: ApiMeta | null;
  activeTab: 'offers' | 'watchlist';
  onTabChange: (tab: 'offers' | 'watchlist') => void;
  selectedBranchesCount: number;
  activeChainsCount: number;
  watchlistCount: number;
  watchlistHitsCount: number;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onOpenBranchModal: () => void;
  onOpenLegalModal: (initialTab: 'methodology' | 'legal' | 'privacy') => void;
}

export function Header({
  meta,
  activeTab,
  onTabChange,
  selectedBranchesCount,
  activeChainsCount,
  watchlistCount,
  watchlistHitsCount,
  darkMode,
  onToggleDarkMode,
  onOpenBranchModal,
  onOpenLegalModal,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        {/* Značka aplikace a čas poslední kontroly */}
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-white shadow-sm">
            <Compass className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                Cenový Kompas
              </h1>
              {meta && (
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {meta.data_mode === 'demo' ? 'Demo data (5 řetězců)' : 'Aktuální letáky'}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {meta
                ? `Kontrola letáků: ${formatDateShortCz(meta.as_of_date)} · 100% matematické srovnání`
                : 'Načítám přehled cen z vybraných obchodů…'}
            </p>
          </div>
        </div>

        {/* Akční tlačítka vpravo */}
        <div className="flex items-center gap-2">
          <button
            id="btn-open-branch-selector"
            type="button"
            onClick={onOpenBranchModal}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-teal-600 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-teal-500"
          >
            <MapPin className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
            <span>
              Prodejny ({selectedBranchesCount} · {activeChainsCount}/5 řetězců)
            </span>
          </button>

          <button
            id="btn-toggle-dark-mode"
            type="button"
            onClick={onToggleDarkMode}
            title={darkMode ? 'Přepnout na světlý režim' : 'Přepnout na tmavý režim'}
            aria-label={darkMode ? 'Přepnout na světlý režim' : 'Přepnout na tmavý režim'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
          >
            {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <button
            id="btn-open-settings"
            type="button"
            onClick={() => onOpenLegalModal('privacy')}
            title="Nastavení soukromí, záloha a metodika"
            aria-label="Nastavení soukromí, záloha a metodika"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Přepínač hlavních pohledů: Nabídky vs. Watchlist */}
      <div className="mx-auto flex max-w-6xl gap-6 border-t border-slate-100 px-4 dark:border-slate-800/80">
        <button
          id="tab-offers"
          type="button"
          onClick={() => onTabChange('offers')}
          className={`border-b-2 py-2.5 text-sm font-semibold transition ${
            activeTab === 'offers'
              ? 'border-teal-700 text-teal-700 dark:border-teal-400 dark:text-teal-400'
              : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          Akční nabídky
        </button>

        <button
          id="tab-watchlist"
          type="button"
          onClick={() => onTabChange('watchlist')}
          className={`inline-flex items-center gap-1.5 border-b-2 py-2.5 text-sm font-semibold transition ${
            activeTab === 'watchlist'
              ? 'border-teal-700 text-teal-700 dark:border-teal-400 dark:text-teal-400'
              : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          <Bookmark className="h-3.5 w-3.5" />
          <span>Hlídací seznam ({watchlistCount})</span>
          {watchlistHitsCount > 0 && (
            <span className="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
              {watchlistHitsCount} pod cílem
            </span>
          )}
        </button>
      </div>
    </header>
  );
}
