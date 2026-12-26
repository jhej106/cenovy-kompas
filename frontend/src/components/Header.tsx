import { Bookmark, Compass, MapPin, Moon, Settings, Sun } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import type { ApiMeta } from '../types';
import { formatDateShort } from '../utils/formatters';

interface HeaderProps {
  meta: ApiMeta | null;
  activeTab: 'offers' | 'watchlist' | 'roadmap';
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
  const { lang, toggleLang, t } = useI18n();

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
                {t.appTitle}
              </h1>
              {meta && (
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {meta.data_mode === 'demo' ? t.badgeDemo : t.badgeLive}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {meta
                ? `${t.headerSubtitleCheck} ${formatDateShort(meta.as_of_date, lang)} · ${t.headerSubtitleMath}`
                : t.headerSubtitleLoading}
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
              {t.storesBtn} ({selectedBranchesCount} · {activeChainsCount}/5 {t.chainsWord})
            </span>
          </button>

          <button
            id="btn-toggle-language"
            type="button"
            onClick={toggleLang}
            title={t.switchLangTitle}
            aria-label={t.switchLangTitle}
            className="inline-flex h-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 px-2 text-[11px] font-bold tracking-wide text-slate-700 transition hover:border-teal-600 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-teal-500"
          >
            {lang === 'cs' ? 'EN' : 'CZ'}
          </button>

          <button
            id="btn-toggle-dark-mode"
            type="button"
            onClick={onToggleDarkMode}
            title={darkMode ? t.switchToLight : t.switchToDark}
            aria-label={darkMode ? t.switchToLight : t.switchToDark}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
          >
            {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <button
            id="btn-open-settings"
            type="button"
            onClick={() => onOpenLegalModal('privacy')}
            title={t.openSettingsTitle}
            aria-label={t.openSettingsTitle}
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
          {t.tabOffers}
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
          <span>
            {t.tabWatchlist} ({watchlistCount})
          </span>
          {watchlistHitsCount > 0 && (
            <span className="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
              {watchlistHitsCount} {t.belowTargetBadge}
            </span>
          )}
        </button>
      </div>
    </header>
  );
}
