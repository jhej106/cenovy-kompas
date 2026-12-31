import { Bookmark, MapPin, Moon, Settings, Sun } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/I18nContext';
import { TRANSLATIONS } from '../i18n/translations';
import type { ApiMeta } from '../types';
import { formatDateShort } from '../utils/formatters';
import { triggerHaptic, triggerJelly } from '../utils/tactile';
import { BrandMark } from './BrandMark';
import {
  MagneticButton,
  MorphingIcon,
  PopPresenceBadge,
  SlotRollText,
} from './MotionPrimitives';
import { SlidingSegmentedControl } from './TactileControls';

interface HeaderProps {
  meta: ApiMeta | null;
  storesReady: boolean;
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
  storesReady,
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
  const { lang, targetLang, toggleLang, t } = useI18n();
  const tTarget = TRANSLATIONS[targetLang];
  const [headerHidden, setHeaderHidden] = useState(false);
  const lastScrollYRef = useRef(0);

  // Auto-hide na mobilu i v nízkém landscape režimu (innerHeight < 500 px)
  useEffect(() => {
    lastScrollYRef.current = typeof window !== 'undefined' ? window.scrollY : 0;
    const handleScroll = () => {
      const compactViewport = window.innerWidth < 640 || window.innerHeight < 500;
      if (!compactViewport) {
        setHeaderHidden(false);
        return;
      }
      const currentY = window.scrollY;
      const delta = currentY - lastScrollYRef.current;

      if (currentY <= 48) {
        setHeaderHidden(false);
      } else if (currentY > 76 && delta > 10) {
        setHeaderHidden(true);
      } else if (delta < -6) {
        setHeaderHidden(false);
      }
      lastScrollYRef.current = currentY;
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const segValue: 'offers' | 'watchlist' =
    activeTab === 'watchlist' ? 'watchlist' : 'offers';

  return (
    <header
      className={`safe-top sticky top-0 z-30 border-b border-neutral-200/90 bg-white/95 backdrop-blur transition-transform duration-200 ease-out dark:border-neutral-800/90 dark:bg-[#141414]/95 ${
        headerHidden ? '-translate-y-full' : 'translate-y-0'
      }`}
    >
      <div className="safe-x-header mx-auto flex max-w-6xl items-center justify-between gap-1.5 py-2 sm:gap-3 sm:py-2.5">
        {/* Monochromatická značka + celý název bez tří teček i na 360px/320px */}
        <button
          type="button"
          onClick={(e) => {
            triggerHaptic(5);
            triggerJelly(e.currentTarget);
            onTabChange('offers');
          }}
          className="tactile-press flex min-h-[44px] min-w-0 shrink-0 items-center gap-1.5 rounded-lg px-0.5 text-left min-[360px]:gap-2 sm:gap-2.5"
        >
          <BrandMark className="h-[22px] w-[22px] shrink-0 min-[360px]:h-6 min-[360px]:w-6 sm:h-8 sm:w-8" />
          <div className="flex items-center gap-2.5">
            <h1 className="whitespace-nowrap text-[13px] font-bold tracking-tight text-neutral-950 min-[360px]:text-[14.5px] sm:text-base dark:text-neutral-50">
              {t.appTitle}
            </h1>
            {meta && (
              <span className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap font-mono text-[11px] text-neutral-600 md:inline-flex dark:text-neutral-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                <span>{formatDateShort(meta.as_of_date, lang)}</span>
              </span>
            )}
          </div>
        </button>

        {/* Akční lišta s #3 Magnetic Pull (desktop) a 44×44 zónami na >= 360 px */}
        <div className="flex shrink-0 items-center gap-0.5 min-[360px]:gap-1 sm:gap-2">
          <MagneticButton>
            <button
              id="btn-open-branch-selector"
              type="button"
              disabled={!storesReady}
              aria-label={t.storesBtn}
              onClick={(e) => {
                triggerHaptic(6);
                triggerJelly(e.currentTarget);
                onOpenBranchModal();
              }}
              className="tactile-press inline-flex min-h-[44px] min-w-[38px] shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-neutral-200 bg-neutral-50 px-1.5 text-xs font-medium text-neutral-800 hover:border-neutral-400 hover:bg-white disabled:cursor-not-allowed disabled:opacity-50 min-[360px]:min-w-[44px] min-[360px]:px-2 sm:gap-1.5 sm:px-3 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:border-neutral-600"
            >
              <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span className="hidden lg:inline">
                <SlotRollText text={tTarget.storesBtn} splitBy="word" charStepMs={28} /> (
                {selectedBranchesCount} · {activeChainsCount}/{meta?.chains_count ?? 6})
              </span>
              <span className="hidden md:inline lg:hidden">
                <SlotRollText text={tTarget.storesBtn} splitBy="word" charStepMs={28} /> (
                {selectedBranchesCount})
              </span>
              <span className="font-mono text-[11px] font-semibold md:hidden">
                {selectedBranchesCount}
              </span>
            </button>
          </MagneticButton>

          <MagneticButton>
            <button
              id="btn-toggle-language"
              type="button"
              onClick={(e) => {
                triggerHaptic(6);
                triggerJelly(e.currentTarget);
                toggleLang();
              }}
              title={t.switchLangTitle}
              aria-label={t.switchLangTitle}
              className="tactile-press inline-flex h-11 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-neutral-200 bg-transparent font-mono text-[11px] font-semibold text-neutral-700 hover:border-neutral-400 hover:text-neutral-950 min-[360px]:w-11 dark:border-neutral-800 dark:text-neutral-300 dark:hover:border-neutral-600 dark:hover:text-white"
            >
              <SlotRollText
                text={targetLang === 'cs' ? 'EN' : 'CZ'}
                splitBy="char"
                charStepMs={32}
              />
            </button>
          </MagneticButton>

          <MagneticButton>
            <button
              id="btn-toggle-dark-mode"
              type="button"
              onClick={(e) => {
                triggerHaptic(6);
                triggerJelly(e.currentTarget);
                onToggleDarkMode();
              }}
              title={darkMode ? t.switchToLight : t.switchToDark}
              aria-label={darkMode ? t.switchToLight : t.switchToDark}
              className="tactile-press inline-flex h-11 w-9 shrink-0 items-center justify-center rounded-lg border border-neutral-200 bg-transparent text-neutral-700 hover:border-neutral-400 hover:text-neutral-950 min-[360px]:w-11 dark:border-neutral-800 dark:text-neutral-300 dark:hover:border-neutral-600 dark:hover:text-white"
            >
              <MorphingIcon
                active={darkMode}
                inactiveIcon={<Moon className="h-4 w-4" />}
                activeIcon={<Sun className="h-4 w-4" />}
              />
            </button>
          </MagneticButton>

          <MagneticButton>
            <button
              id="btn-open-settings"
              type="button"
              onClick={(e) => {
                triggerHaptic(6);
                triggerJelly(e.currentTarget);
                onOpenLegalModal('privacy');
              }}
              title={t.openSettingsTitle}
              aria-label={t.openSettingsTitle}
              className="tactile-press inline-flex h-11 w-9 shrink-0 items-center justify-center rounded-lg border border-neutral-200 bg-transparent text-neutral-700 hover:border-neutral-400 hover:text-neutral-950 min-[360px]:w-11 dark:border-neutral-800 dark:text-neutral-300 dark:hover:border-neutral-600 dark:hover:text-white"
            >
              <Settings className="h-4 w-4" />
            </button>
          </MagneticButton>
        </div>
      </div>

      {/* Posuvná pilulka pro navigaci Nabídky ↔ Hlídací seznam + #13 PopPresenceBadge */}
      <div className="safe-x-header mx-auto flex max-w-6xl items-center border-t border-neutral-100 py-1.5 dark:border-neutral-800/80">
        <SlidingSegmentedControl<'offers' | 'watchlist'>
          ariaLabel={t.appTitle}
          value={segValue}
          onChange={onTabChange}
          size="sm"
          className="w-full sm:w-auto sm:min-w-[330px]"
          options={[
            {
              id: 'tab-offers',
              value: 'offers',
              label: (
                <span className="truncate font-semibold tracking-tight">
                  <SlotRollText text={tTarget.tabOffers} splitBy="word" charStepMs={28} />
                </span>
              ),
            },
            {
              id: 'tab-watchlist',
              value: 'watchlist',
              label: (
                <span className="inline-flex min-w-0 items-center gap-1 font-semibold tracking-tight">
                  <Bookmark className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate sm:hidden">
                    <SlotRollText
                      text={tTarget.watchlistTabShort}
                      splitBy="word"
                      charStepMs={28}
                    />
                  </span>
                  <span className="hidden truncate sm:inline">
                    <SlotRollText
                      text={tTarget.tabWatchlist}
                      splitBy="word"
                      charStepMs={28}
                    />
                  </span>
                  <span className="shrink-0 font-mono text-[11px] opacity-75">
                    ({watchlistCount})
                  </span>
                  <PopPresenceBadge
                    visible={watchlistHitsCount > 0}
                    triggerKey={watchlistHitsCount}
                    className="v2-badge-pop-glow shrink-0 rounded-full bg-emerald-600 px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-white dark:bg-emerald-500 dark:text-neutral-950"
                  >
                    {watchlistHitsCount}
                  </PopPresenceBadge>
                </span>
              ),
            },
          ]}
        />
      </div>
    </header>
  );
}
