import {
  Check,
  ChevronDown,
  MapPin,
  Navigation,
  Search,
  Store,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../i18n/I18nContext';
import type { BranchInfo, ChainId, ChainInfo, PriceZoneInfo } from '../types';
import {
  formatCounted,
  formatDistanceKm,
  getChainBadgeStyle,
  haversineDistanceKm,
  normalizeCzechSearch,
  sanitizeDisplayText,
} from '../utils/formatters';
import {
  MOTION_MS,
  triggerHaptic,
  useDoubleTapGuard,
  useModalBehavior,
  usePresence,
} from '../utils/tactile';
import { LiquidFillButton } from './LiquidFill';
import {
  FloatingInput,
  PopBadge,
  ProgressMorphButton,
  RubberBandStrip,
  SmoothAccordion,
  SwipeToActionRow,
} from './MotionPrimitives';
import { SlidingSegmentedControl } from './TactileControls';

type SelectorTab = 'city' | 'chain' | 'selected';

interface BranchSelectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  chains: ChainInfo[];
  zones: PriceZoneInfo[];
  branches: BranchInfo[];
  selectedBranchIds: string[];
  activeZoneIds: string[];
  onToggleBranch: (branchId: string) => void;
  onToggleWholeChain: (chainId: ChainId) => void;
  onToggleCityBranches: (city: string) => void;
  onSelectBranchesBatch: (branchIds: string[]) => void;
  onSelectAll: () => void;
  onClearAll: () => void;
}

export function BranchSelectorModal({
  isOpen,
  onClose,
  chains,
  zones,
  branches,
  selectedBranchIds,
  activeZoneIds,
  onToggleBranch,
  onToggleWholeChain,
  onToggleCityBranches,
  onSelectBranchesBatch,
  onSelectAll,
  onClearAll,
}: BranchSelectorModalProps) {
  const { lang, t } = useI18n();
  const { mounted, isExiting } = usePresence(isOpen, MOTION_MS.modalExit);
  const modalCardRef = useRef<HTMLDivElement | null>(null);
  const guardTap = useDoubleTapGuard(350);

  const [activeTab, setActiveTab] = useState<SelectorTab>('city');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCity, setSelectedCity] = useState<string>('');
  const [expandedChainId, setExpandedChainId] = useState<ChainId | null>(null);
  const [userCoords, setUserCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [geoErrorShakeKey, setGeoErrorShakeKey] = useState(0);

  useModalBehavior(isOpen, onClose, modalCardRef);

  const zonesById = useMemo(() => {
    const map = new Map<string, PriceZoneInfo>();
    for (const z of zones) map.set(z.id, z);
    return map;
  }, [zones]);

  const chainsById = useMemo(() => {
    const map = new Map<ChainId, ChainInfo>();
    for (const c of chains) map.set(c.id, c);
    return map;
  }, [chains]);

  const selectedSet = useMemo(() => new Set(selectedBranchIds), [selectedBranchIds]);
  const normQuery = normalizeCzechSearch(searchQuery);

  const distanceByBranchId = useMemo(() => {
    const map = new Map<string, number>();
    if (!userCoords) return map;
    for (const b of branches) {
      if (b.lat !== null && b.lon !== null) {
        map.set(b.id, haversineDistanceKm(userCoords.lat, userCoords.lon, b.lat, b.lon));
      }
    }
    return map;
  }, [branches, userCoords]);

  const citiesList = useMemo(() => {
    const grouped = new Map<
      string,
      { city: string; total: number; selected: number; minDist: number }
    >();
    for (const b of branches) {
      const existing = grouped.get(b.city);
      const isSel = selectedSet.has(b.id) ? 1 : 0;
      const dist = distanceByBranchId.get(b.id) ?? Number.POSITIVE_INFINITY;
      if (existing) {
        existing.total += 1;
        existing.selected += isSel;
        if (dist < existing.minDist) existing.minDist = dist;
      } else {
        grouped.set(b.city, {
          city: b.city,
          total: 1,
          selected: isSel,
          minDist: dist,
        });
      }
    }
    const arr = Array.from(grouped.values());
    if (userCoords) {
      arr.sort((a, b) => a.minDist - b.minDist || a.city.localeCompare(b.city, 'cs'));
    } else {
      arr.sort((a, b) => a.city.localeCompare(b.city, 'cs'));
    }
    return arr;
  }, [branches, distanceByBranchId, selectedSet, userCoords]);

  useEffect(() => {
    if (!isOpen || citiesList.length === 0) return;
    if (selectedCity && citiesList.some((c) => c.city === selectedCity)) return;
    const firstSelectedBranch = branches.find((b) => selectedSet.has(b.id));
    if (firstSelectedBranch) {
      setSelectedCity(firstSelectedBranch.city);
    } else if (citiesList.some((c) => c.city === 'Praha')) {
      setSelectedCity('Praha');
    } else {
      setSelectedCity(citiesList[0].city);
    }
  }, [branches, citiesList, isOpen, selectedCity, selectedSet]);

  const nearbyBranches = useMemo(() => {
    if (!userCoords) return [];
    const withDist = branches
      .map((branch) => ({
        branch,
        dist: distanceByBranchId.get(branch.id) ?? Number.POSITIVE_INFINITY,
      }))
      .filter((item) => item.dist <= 15)
      .sort((a, b) => a.dist - b.dist);
    if (withDist.length > 0) {
      return withDist.slice(0, 6);
    }
    return branches
      .map((branch) => ({
        branch,
        dist: distanceByBranchId.get(branch.id) ?? Number.POSITIVE_INFINITY,
      }))
      .filter((item) => Number.isFinite(item.dist))
      .sort((a, b) => a.dist - b.dist)
      .slice(0, 5);
  }, [branches, distanceByBranchId, userCoords]);

  const activeCityBranches = useMemo(() => {
    if (!selectedCity) return [];
    const list = branches.filter((b) => b.city === selectedCity);
    if (userCoords) {
      return [...list].sort((a, b) => {
        const da = distanceByBranchId.get(a.id) ?? Number.POSITIVE_INFINITY;
        const db = distanceByBranchId.get(b.id) ?? Number.POSITIVE_INFINITY;
        return da - db;
      });
    }
    return [...list].sort(
      (a, b) =>
        a.chain_id.localeCompare(b.chain_id) || a.name.localeCompare(b.name, 'cs')
    );
  }, [branches, distanceByBranchId, selectedCity, userCoords]);

  const searchMatchingBranches = useMemo(() => {
    if (!normQuery) return [];
    const matches = branches.filter((b) => {
      const chainName = chainsById.get(b.chain_id)?.name ?? '';
      return normalizeCzechSearch(
        `${b.city} ${b.name} ${b.street} ${chainName}`
      ).includes(normQuery);
    });
    if (userCoords) {
      return [...matches].sort((a, b) => {
        const da = distanceByBranchId.get(a.id) ?? Number.POSITIVE_INFINITY;
        const db = distanceByBranchId.get(b.id) ?? Number.POSITIVE_INFINITY;
        return da - db;
      });
    }
    return [...matches].sort(
      (a, b) => a.city.localeCompare(b.city, 'cs') || a.name.localeCompare(b.name, 'cs')
    );
  }, [branches, chainsById, distanceByBranchId, normQuery, userCoords]);

  const selectedBranchesSorted = useMemo(() => {
    return branches
      .filter((b) => selectedSet.has(b.id))
      .sort(
        (a, b) =>
          a.city.localeCompare(b.city, 'cs') ||
          a.chain_id.localeCompare(b.chain_id) ||
          a.name.localeCompare(b.name, 'cs')
      );
  }, [branches, selectedSet]);

  const handleFindNearest = () => {
    guardTap(() => {
      setGeoError(null);
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        setGeoError(t.nearestUnsupportedError);
        setGeoErrorShakeKey((k) => k + 1);
        return;
      }
      setLocating(true);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords = {
            lat: pos.coords.latitude,
            lon: pos.coords.longitude,
          };
          setUserCoords(coords);
          setLocating(false);
          setActiveTab('city');
          let bestCity = '';
          let bestDist = Number.POSITIVE_INFINITY;
          for (const b of branches) {
            if (b.lat !== null && b.lon !== null) {
              const d = haversineDistanceKm(coords.lat, coords.lon, b.lat, b.lon);
              if (d < bestDist) {
                bestDist = d;
                bestCity = b.city;
              }
            }
          }
          if (bestCity) {
            setSelectedCity(bestCity);
          }
        },
        () => {
          setGeoError(t.nearestDeniedError);
          setGeoErrorShakeKey((k) => k + 1);
          setLocating(false);
        },
        { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
      );
    });
  };

  const handleSelectNearbyAll = () => {
    triggerHaptic(6);
    onSelectBranchesBatch(nearbyBranches.map((item) => item.branch.id));
  };

  // Celý řádek jako jediný interaktivní button s role="checkbox" (odstraňuje vnořený <label>+<button>)
  const renderBranchRow = (branch: BranchInfo, showCity = false) => {
    const checked = selectedSet.has(branch.id);
    const chain = chainsById.get(branch.chain_id);
    const zone = zonesById.get(branch.price_zone_id);
    const dist = distanceByBranchId.get(branch.id);

    return (
      <button
        key={branch.id}
        type="button"
        role="checkbox"
        aria-checked={checked}
        onClick={() => {
          triggerHaptic(6);
          onToggleBranch(branch.id);
        }}
        className="flex min-h-[48px] w-full cursor-pointer items-center justify-between gap-3 py-2.5 text-left text-xs transition hover:bg-neutral-50/80 active:bg-neutral-100/70 dark:hover:bg-neutral-800/40 dark:active:bg-neutral-800/70"
      >
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          {/* Neutrální kruhový štítek s iniciálami řetězce (žádná cizí loga!) */}
          <span
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold tracking-tight ring-1 ring-black/10"
            style={getChainBadgeStyle(branch.chain_id, chain?.accent_color)}
          >
            {chain?.short_code ?? 'OB'}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <p className="break-words font-semibold text-neutral-900 dark:text-neutral-100">
                {showCity
                  ? `${sanitizeDisplayText(branch.city)} – ${sanitizeDisplayText(branch.name)}`
                  : sanitizeDisplayText(branch.name)}
              </p>
              {dist !== undefined && (
                <span className="rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-neutral-700 dark:bg-neutral-800 dark:text-neutral-200">
                  {formatDistanceKm(dist, lang)}
                </span>
              )}
            </div>
            <p className="truncate text-[11px] text-neutral-600 dark:text-neutral-400">
              {sanitizeDisplayText(branch.street)}, {branch.postal_code} ·{' '}
              <span className="text-neutral-700 dark:text-neutral-300">
                {zone?.zone_name ?? branch.price_zone_id}
              </span>
            </p>
          </div>
        </div>
        <span
          aria-hidden="true"
          className={`v2-squish-thumb flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors ${
            checked
              ? 'border-neutral-950 bg-neutral-950 text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-950'
              : 'border-neutral-300 bg-white dark:border-neutral-600 dark:bg-neutral-800'
          }`}
          style={{ '--squish-x': '0px' } as React.CSSProperties}
        >
          {checked && <Check className="h-3.5 w-3.5" />}
        </span>
      </button>
    );
  };

  if (!mounted) return null;

  const activeCitySelectedCount = activeCityBranches.filter((b) =>
    selectedSet.has(b.id)
  ).length;
  const allInActiveCitySelected =
    activeCityBranches.length > 0 &&
    activeCitySelectedCount === activeCityBranches.length;

  const footerBranchesLabel = formatCounted(
    selectedBranchIds.length,
    lang,
    ['vybraná prodejna', 'vybrané prodejny', 'vybraných prodejen'],
    ['selected store', 'selected stores']
  );
  const footerZonesLabel = formatCounted(
    activeZoneIds.length,
    lang,
    ['cenová zóna', 'cenové zóny', 'cenových zón'],
    ['price zone', 'price zones']
  );

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className={`fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-4 ${
        isExiting ? 'v2-backdrop-exit pointer-events-none' : 'v2-backdrop-enter'
      }`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="branch-modal-title"
    >
      <div
        ref={modalCardRef}
        className={`flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-neutral-200 bg-white shadow-2xl sm:max-h-[88dvh] sm:rounded-2xl dark:border-neutral-800 dark:bg-[#141414] ${
          isExiting ? 'v2-sheet-exit' : 'v2-sheet-enter'
        }`}
      >
        <div className="mx-auto mb-0.5 mt-2.5 h-1.5 w-11 shrink-0 rounded-full bg-neutral-300 sm:hidden dark:bg-neutral-700" />

        {/* Záhlaví modálu */}
        <div className="flex items-center justify-between gap-3 border-b border-neutral-200 px-4 py-3 sm:px-5 sm:py-4 [@media(max-height:500px)]:py-2 dark:border-neutral-800">
          <div className="min-w-0 flex-1">
            <h2
              id="branch-modal-title"
              className="truncate text-base font-bold text-neutral-950 dark:text-white"
            >
              {t.branchModalTitle}
            </h2>
            <p className="truncate text-xs text-neutral-600 dark:text-neutral-400 [@media(max-height:500px)]:hidden">
              {t.branchModalSubtitlePrefix} ({footerZonesLabel}).
            </p>
          </div>
          <button
            id="btn-close-branch-modal"
            type="button"
            onClick={onClose}
            className="tactile-press inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950 dark:text-neutral-300 dark:hover:bg-neutral-800 dark:hover:text-white"
            aria-label={t.branchModalCloseAria}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Vyhledávání + GPS + posuvný přepínač 3 režimů */}
        <div className="space-y-2.5 border-b border-neutral-200/80 bg-neutral-50/70 px-4 py-3 sm:px-5 [@media(max-height:500px)]:py-2 dark:border-neutral-800 dark:bg-neutral-900/60">
          <div className="flex flex-wrap items-stretch gap-2">
            <FloatingInput
              id="input-branch-search"
              type="search"
              label={t.branchSearchLabel}
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder={t.branchSearchPlaceholder}
              leadingIcon={<Search className="h-4 w-4" />}
              trailingSlot={
                searchQuery ? (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label={t.clearSearchAria}
                    className="tactile-press inline-flex h-11 w-11 items-center justify-center rounded-lg text-neutral-500 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                ) : undefined
              }
              className="min-w-0 flex-1 basis-44"
            />

            <ProgressMorphButton
              id="btn-find-nearest-branches"
              state={locating ? 'loading' : 'idle'}
              liquidTone="neutral"
              idleLabel={t.findNearestBtn}
              loadingLabel={t.locatingBtn}
              idleIcon={<Navigation className="h-3.5 w-3.5" />}
              onClick={handleFindNearest}
              className={`shrink-0 border ${
                userCoords
                  ? 'border-emerald-500/70 bg-emerald-50 text-emerald-950 dark:border-emerald-500/50 dark:bg-emerald-950/50 dark:text-emerald-200'
                  : 'border-neutral-300 bg-white text-neutral-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200'
              }`}
            />
          </div>

          {!normQuery && (
            <SlidingSegmentedControl<SelectorTab>
              ariaLabel={t.branchModalTitle}
              value={activeTab}
              onChange={setActiveTab}
              size="sm"
              className="w-full"
              options={[
                {
                  id: 'tab-branches-by-city',
                  value: 'city',
                  label: (
                    <>
                      <MapPin className="hidden h-3.5 w-3.5 sm:block" />
                      <span>{t.branchTabByCity}</span>
                    </>
                  ),
                },
                {
                  id: 'tab-branches-by-chain',
                  value: 'chain',
                  label: (
                    <>
                      <Store className="hidden h-3.5 w-3.5 sm:block" />
                      <span>{t.branchTabByChain}</span>
                    </>
                  ),
                },
                {
                  id: 'tab-branches-selected',
                  value: 'selected',
                  label: (
                    <>
                      <span>{t.branchTabSelected}</span>
                      <PopBadge
                        triggerKey={selectedBranchIds.length}
                        className="rounded-full bg-neutral-200 px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-neutral-900 dark:bg-neutral-700 dark:text-neutral-100"
                      >
                        {selectedBranchIds.length}
                      </PopBadge>
                    </>
                  ),
                },
              ]}
            />
          )}

          {userCoords && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-900 dark:text-neutral-100">
              <span>
                <strong>{t.nearestActiveBadge}</strong> · {t.nearestPrivacyNote}
              </span>
              <button
                type="button"
                onClick={() => setUserCoords(null)}
                className="v2-hover-underline min-h-[32px] font-semibold"
              >
                {t.nearestClearBtn}
              </button>
            </div>
          )}

          {geoError && (
            <p
              key={geoErrorShakeKey}
              role="alert"
              className="v2-shake-error text-[11px] font-medium text-amber-800 dark:text-amber-300"
            >
              {geoError}
            </p>
          )}
        </div>

        {/* Hlavní obsah */}
        <div className="flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
          {normQuery ? (
            <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-800/30">
              <div className="border-b border-neutral-100 px-4 py-2 text-xs font-semibold text-neutral-600 dark:border-neutral-800 dark:text-neutral-300">
                {t.branchSearchResultsTitle.replace(
                  '{count}',
                  String(searchMatchingBranches.length)
                )}
              </div>
              {searchMatchingBranches.length === 0 ? (
                <p className="px-4 py-6 text-center text-xs text-neutral-600 dark:text-neutral-400">
                  {t.branchNoSearchMatch}
                </p>
              ) : (
                <div className="divide-y divide-neutral-100 px-4 dark:divide-neutral-800">
                  {searchMatchingBranches.map((branch) => renderBranchRow(branch, true))}
                </div>
              )}
            </div>
          ) : activeTab === 'city' ? (
            <>
              {userCoords && nearbyBranches.length > 0 && (
                <div className="overflow-hidden rounded-xl border border-neutral-200 bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-900/60">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200/80 px-4 py-2 dark:border-neutral-800">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-neutral-900 dark:text-neutral-100">
                      <Navigation className="h-3.5 w-3.5" />
                      <span>{t.nearestSectionTitle}</span>
                    </span>
                    <button
                      type="button"
                      onClick={handleSelectNearbyAll}
                      className="btn-ink-fill tactile-press min-h-[36px] rounded-lg bg-neutral-950 px-3 text-[11px] font-semibold text-white hover:bg-neutral-800 dark:bg-neutral-100 dark:text-neutral-950"
                    >
                      <span>{t.nearestSelectNearbyBtn}</span>
                    </button>
                  </div>
                  <div className="divide-y divide-neutral-200/70 px-4 dark:divide-neutral-800">
                    {nearbyBranches.map(({ branch }) => renderBranchRow(branch, true))}
                  </div>
                </div>
              )}

              {/* Kompaktní čipy českých měst s #24 Rubber Band na úzkých obrazovkách */}
              <div>
                <p className="mb-2 text-[11px] text-neutral-600 dark:text-neutral-400">
                  {t.branchCityHint}
                </p>
                <RubberBandStrip innerClassName="gap-1.5 py-0.5 sm:flex-wrap">
                  {citiesList.map((item) => {
                    const isActive = item.city === selectedCity;
                    return (
                      <button
                        key={item.city}
                        type="button"
                        onClick={() => {
                          triggerHaptic(5);
                          setSelectedCity(item.city);
                        }}
                        className={`tactile-press inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-xs font-medium ${
                          isActive
                            ? 'border-neutral-950 bg-neutral-950 text-white shadow-sm dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-950'
                            : item.selected > 0
                              ? 'border-neutral-400 bg-neutral-100 text-neutral-950 hover:border-neutral-600 dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-100'
                              : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-500 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200'
                        }`}
                      >
                        <span>{item.city}</span>
                        {item.selected > 0 && (
                          <span
                            className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                              isActive
                                ? 'bg-white/25 text-white dark:bg-neutral-950/20 dark:text-neutral-950'
                                : 'bg-neutral-900/10 text-neutral-900 dark:bg-white/15 dark:text-neutral-100'
                            }`}
                          >
                            {item.selected}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </RubberBandStrip>
              </div>

              {selectedCity && (
                <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-800/30">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 bg-neutral-50/70 px-4 py-2.5 dark:border-neutral-800 dark:bg-neutral-900/50">
                    <div className="flex flex-wrap items-center gap-2">
                      <MapPin className="h-4 w-4 shrink-0 text-neutral-900 dark:text-neutral-100" />
                      <span className="text-sm font-bold text-neutral-900 dark:text-white">
                        {selectedCity}
                      </span>
                      <span className="text-xs text-neutral-600 dark:text-neutral-400">
                        ({activeCitySelectedCount}/{activeCityBranches.length}{' '}
                        {t.branchCountSuffix})
                      </span>
                    </div>
                    <button
                      id="btn-toggle-city-all"
                      type="button"
                      onClick={() => {
                        triggerHaptic(6);
                        onToggleCityBranches(selectedCity);
                      }}
                      className={`tactile-press min-h-[36px] rounded-lg px-3 text-xs font-semibold ${
                        allInActiveCitySelected
                          ? 'bg-neutral-950 text-white hover:bg-neutral-800 dark:bg-neutral-100 dark:text-neutral-950'
                          : 'border border-neutral-300 bg-white text-neutral-700 hover:border-neutral-500 dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-200'
                      }`}
                    >
                      {(allInActiveCitySelected
                        ? t.branchUnselectAllInCity
                        : t.branchSelectAllInCity
                      ).replace('{city}', selectedCity)}
                    </button>
                  </div>
                  <div className="divide-y divide-neutral-100 px-4 dark:divide-neutral-800">
                    {activeCityBranches.map((branch) => renderBranchRow(branch, false))}
                  </div>
                </div>
              )}
            </>
          ) : activeTab === 'chain' ? (
            <div className="space-y-2.5">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(6);
                    onSelectAll();
                  }}
                  className="tactile-press min-h-[40px] rounded-lg border border-neutral-300 bg-white px-3 text-xs font-semibold text-neutral-700 hover:border-neutral-500 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
                >
                  {t.branchSelectAll}
                </button>
              </div>

              {chains.map((chain) => {
                const chainBranches = branches.filter((b) => b.chain_id === chain.id);
                const sortedChainBranches = userCoords
                  ? [...chainBranches].sort((a, b) => {
                      const da = distanceByBranchId.get(a.id) ?? Number.POSITIVE_INFINITY;
                      const db = distanceByBranchId.get(b.id) ?? Number.POSITIVE_INFINITY;
                      return da - db;
                    })
                  : [...chainBranches].sort(
                      (a, b) =>
                        a.city.localeCompare(b.city, 'cs') ||
                        a.name.localeCompare(b.name, 'cs')
                    );

                const selectedInChain = chainBranches.filter((b) =>
                  selectedSet.has(b.id)
                );
                const allInChainSelected =
                  chainBranches.length > 0 &&
                  selectedInChain.length === chainBranches.length;
                const isExpanded = expandedChainId === chain.id;

                return (
                  <div
                    key={chain.id}
                    className="overflow-hidden rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-800/40"
                  >
                    <div className="flex items-center justify-between gap-2 px-4 py-3">
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        onClick={() => {
                          triggerHaptic(5);
                          setExpandedChainId(isExpanded ? null : chain.id);
                        }}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left"
                      >
                        <span
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold tracking-tight ring-1 ring-black/10"
                          style={getChainBadgeStyle(chain.id, chain.accent_color)}
                        >
                          {chain.short_code}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-bold text-neutral-900 dark:text-white">
                              {chain.name}
                            </span>
                            <span className="text-xs text-neutral-600 dark:text-neutral-400">
                              ({selectedInChain.length}/{chainBranches.length})
                            </span>
                          </div>
                          <p className="truncate text-xs text-neutral-600 dark:text-neutral-400">
                            {t.loyaltyProgramPrefix} {chain.loyalty_program_name}
                          </p>
                        </div>
                      </button>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            triggerHaptic(6);
                            onToggleWholeChain(chain.id);
                          }}
                          className={`tactile-press min-h-[38px] rounded-lg px-2.5 text-xs font-semibold ${
                            allInChainSelected
                              ? 'bg-neutral-950 text-white hover:bg-neutral-800 dark:bg-neutral-100 dark:text-neutral-950'
                              : 'border border-neutral-300 bg-neutral-50 text-neutral-700 hover:border-neutral-500 dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-200'
                          }`}
                        >
                          {allInChainSelected ? t.chainSelectedAll : t.chainSelectBtn}
                        </button>
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={() => {
                            triggerHaptic(5);
                            setExpandedChainId(isExpanded ? null : chain.id);
                          }}
                          className="tactile-press inline-flex h-10 w-10 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
                          aria-label={`${t.expandBranchesAria} ${chain.name}`}
                        >
                          <ChevronDown
                            className={`h-4 w-4 transition-transform duration-200 ${
                              isExpanded ? 'rotate-180' : ''
                            }`}
                          />
                        </button>
                      </div>
                    </div>

                    <SmoothAccordion open={isExpanded}>
                      <div className="divide-y divide-neutral-100 border-t border-neutral-100 bg-neutral-50/50 px-4 dark:divide-neutral-800 dark:border-neutral-800 dark:bg-neutral-900/40">
                        {sortedChainBranches.map((branch) =>
                          renderBranchRow(branch, true)
                        )}
                      </div>
                    </SmoothAccordion>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-800/30">
              {selectedBranchesSorted.length === 0 ? (
                <p className="px-4 py-8 text-center text-xs text-neutral-600 dark:text-neutral-400">
                  {t.branchNoSelectedYet}
                </p>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2 border-b border-neutral-100 bg-neutral-50/70 px-4 py-2 dark:border-neutral-800 dark:bg-neutral-900/50">
                    <span className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                      {footerBranchesLabel}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(8);
                        onClearAll();
                      }}
                      className="v2-hover-underline min-h-[36px] text-xs font-semibold text-rose-700 dark:text-rose-400"
                    >
                      {t.branchClearAllBtn}
                    </button>
                  </div>
                  <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
                    {selectedBranchesSorted.map((branch) => (
                      <SwipeToActionRow
                        key={branch.id}
                        actionLabel={t.removeShortLabel}
                        onAction={() => onToggleBranch(branch.id)}
                        className="rounded-none"
                      >
                        <div className="bg-white px-4 dark:bg-[#141414]">
                          {renderBranchRow(branch, true)}
                        </div>
                      </SwipeToActionRow>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Patička modálu */}
        <div className="safe-bottom-sheet flex items-center justify-between gap-3 border-t border-neutral-200 bg-neutral-50 px-4 pt-3 sm:px-5 dark:border-neutral-800 dark:bg-neutral-900">
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-xs text-neutral-700 dark:text-neutral-300">
              {footerBranchesLabel} ({footerZonesLabel})
            </span>
            <span className="font-mono text-[10px] tracking-wide text-neutral-500 dark:text-neutral-400">
              Cenový Kompas V2 · by jhej106
            </span>
          </div>
          <LiquidFillButton
            id="btn-confirm-branches"
            type="button"
            tone="emerald"
            onClick={onClose}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-lg border border-emerald-600/70 bg-emerald-50/70 px-4 text-xs font-semibold text-emerald-900 dark:border-emerald-500/50 dark:bg-emerald-950/35 dark:text-emerald-200"
          >
            {t.branchConfirmBtn}
          </LiquidFillButton>
        </div>
      </div>
    </div>
  );
}
