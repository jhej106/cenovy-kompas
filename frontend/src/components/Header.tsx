import { Bookmark, MapPin, Moon, Settings, Sun } from 'lucide-react';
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
    <header className="sticky top-0 z-30 border-b border-neutral-200/90 bg-white/95 backdrop-blur dark:border-neutral-800/90 dark:bg-[#141414]/95">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3.5 py-2.5 sm:gap-3 sm:px-4 sm:py-3">
        {/* Monochromatická značka + název + nenápadný status */}
        <button
          type="button"
          onClick={() => onTabChange('offers')}
          className="flex min-w-0 items-center gap-2 text-left sm:gap-2.5"
        >
          <span
            aria-hidden="true"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-neutral-950 font-mono text-xs font-bold tracking-tight text-white dark:bg-neutral-100 dark:text-neutral-950"
          >
            CK
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-[15px] font-bold tracking-tight text-neutral-950 sm:text-base dark:text-neutral-50">
                {t.appTitle}
              </h1>
              {meta && (
                <span className="hidden items-center gap-1.5 font-mono text-[11px] text-neutral-500 sm:inline-flex dark:text-neutral-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  <span>{formatDateShort(meta.as_of_date, lang)}</span>
                </span>
              )}
            </div>
          </div>
        </button>

        {/* Klidná akční lišta vpravo (na mobilu bez zalomení na 2 řádky) */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <button
            id="btn-open-branch-selector"
            type="button"
            onClick={onOpenBranchModal}
            className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-neutral-200 bg-neutral-50 px-2 text-xs font-medium text-neutral-800 transition hover:border-neutral-400 hover:bg-white sm:gap-1.5 sm:px-2.5 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:border-neutral-600"
          >
            <MapPin className="h-3.5 w-3.5 shrink-0 text-neutral-500 dark:text-neutral-400" />
            <span className="hidden sm:inline">
              {t.storesBtn} ({selectedBranchesCount} · {activeChainsCount}/5)
            </span>
            <span className="font-mono text-[11px] font-semibold sm:hidden">
              {selectedBranchesCount}
            </span>
          </button>

          <button
            id="btn-toggle-language"
            type="button"
            onClick={toggleLang}
            title={t.switchLangTitle}
            aria-label={t.switchLangTitle}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-neutral-200 bg-transparent font-mono text-[11px] font-semibold text-neutral-600 transition hover:border-neutral-400 hover:text-neutral-950 dark:border-neutral-800 dark:text-neutral-300 dark:hover:border-neutral-600 dark:hover:text-white"
          >
            {lang === 'cs' ? 'EN' : 'CZ'}
          </button>

          <button
            id="btn-toggle-dark-mode"
            type="button"
            onClick={onToggleDarkMode}
            title={darkMode ? t.switchToLight : t.switchToDark}
            aria-label={darkMode ? t.switchToLight : t.switchToDark}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-neutral-200 bg-transparent text-neutral-600 transition hover:border-neutral-400 hover:text-neutral-950 dark:border-neutral-800 dark:text-neutral-300 dark:hover:border-neutral-600 dark:hover:text-white"
          >
            {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <button
            id="btn-open-settings"
            type="button"
            onClick={() => onOpenLegalModal('privacy')}
            title={t.openSettingsTitle}
            aria-label={t.openSettingsTitle}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-neutral-200 bg-transparent text-neutral-600 transition hover:border-neutral-400 hover:text-neutral-950 dark:border-neutral-800 dark:text-neutral-300 dark:hover:border-neutral-600 dark:hover:text-white"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Čistá navigace: Nabídky vs. Hlídací seznam */}
      <div className="mx-auto flex max-w-6xl gap-6 border-t border-neutral-100 px-4 dark:border-neutral-800/80">
        <button
          id="tab-offers"
          type="button"
          onClick={() => onTabChange('offers')}
          className={`border-b-2 py-2 text-xs font-semibold tracking-tight transition sm:text-sm ${
            activeTab === 'offers'
              ? 'border-neutral-950 text-neutral-950 dark:border-neutral-100 dark:text-neutral-50'
              : 'border-transparent text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-200'
          }`}
        >
          {t.tabOffers}
        </button>

        <button
          id="tab-watchlist"
          type="button"
          onClick={() => onTabChange('watchlist')}
          className={`inline-flex items-center gap-1.5 border-b-2 py-2 text-xs font-semibold tracking-tight transition sm:text-sm ${
            activeTab === 'watchlist'
              ? 'border-neutral-950 text-neutral-950 dark:border-neutral-100 dark:text-neutral-50'
              : 'border-transparent text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-200'
          }`}
        >
          <Bookmark className="h-3.5 w-3.5" />
          <span>
            {t.tabWatchlist}{' '}
            <span className="font-mono text-[11px] opacity-70">({watchlistCount})</span>
          </span>
          {watchlistHitsCount > 0 && (
            <span className="rounded-full bg-emerald-600 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
              {watchlistHitsCount}
            </span>
          )}
        </button>
      </div>
    </header>
  );
}
