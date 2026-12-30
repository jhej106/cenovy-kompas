import {
  Check,
  ChevronDown,
  ChevronUp,
  Loader2,
  MapPin,
  Navigation,
  Search,
  Store,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useI18n } from '../i18n/I18nContext';
import type { BranchInfo, ChainId, ChainInfo, PriceZoneInfo } from '../types';
import {
  formatDistanceKm,
  getChainBadgeStyle,
  haversineDistanceKm,
  normalizeCzechSearch,
} from '../utils/formatters';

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
  const [activeTab, setActiveTab] = useState<SelectorTab>('city');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCity, setSelectedCity] = useState<string>('');
  const [expandedChainId, setExpandedChainId] = useState<ChainId | null>(null);
  const [userCoords, setUserCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);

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

  // Seznam měst s počtem vybraných poboček a nejbližší vzdáleností (při aktivní GPS)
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

  // Výchozí aktivní město při otevření: město první vybrané pobočky (nebo Praha / první město)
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
    setGeoError(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoError(t.nearestUnsupportedError);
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
        // Automaticky přepneme čip na nejbližší město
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
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    );
  };

  const handleSelectNearbyAll = () => {
    onSelectBranchesBatch(nearbyBranches.map((item) => item.branch.id));
  };

  const renderBranchRow = (branch: BranchInfo, showCity = false) => {
    const checked = selectedSet.has(branch.id);
    const chain = chainsById.get(branch.chain_id);
    const zone = zonesById.get(branch.price_zone_id);
    const dist = distanceByBranchId.get(branch.id);

    return (
      <label
        key={branch.id}
        className="flex cursor-pointer items-center justify-between gap-3 py-2.5 text-xs transition hover:bg-neutral-50/80 dark:hover:bg-neutral-800/40"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          {/* Neutrální kruhový štítek s iniciálami řetězce (žádná cizí loga!) */}
          <span
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold tracking-tight ring-1 ring-black/10"
            style={getChainBadgeStyle(branch.chain_id, chain?.accent_color)}
          >
            {chain?.short_code ?? 'OB'}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <p className="font-semibold text-neutral-800 dark:text-neutral-100">
                {showCity ? `${branch.city} – ${branch.name}` : branch.name}
              </p>
              {dist !== undefined && (
                <span className="rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-neutral-700 dark:bg-neutral-800 dark:text-neutral-200">
                  {formatDistanceKm(dist, lang)}
                </span>
              )}
            </div>
            <p className="truncate text-[11px] text-neutral-500 dark:text-neutral-400">
              {branch.street}, {branch.postal_code} ·{' '}
              <span className="text-neutral-600 dark:text-neutral-300">
                {zone?.zone_name ?? branch.price_zone_id}
              </span>
            </p>
          </div>
        </div>
        <button
          type="button"
          role="checkbox"
          aria-checked={checked}
          onClick={() => onToggleBranch(branch.id)}
          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border transition ${
            checked
              ? 'border-neutral-950 bg-neutral-950 text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-950'
              : 'border-neutral-300 bg-white dark:border-neutral-600 dark:bg-neutral-800'
          }`}
        >
          {checked && <Check className="h-3.5 w-3.5" />}
        </button>
      </label>
    );
  };

  if (!isOpen) return null;

  const activeCitySelectedCount = activeCityBranches.filter((b) =>
    selectedSet.has(b.id)
  ).length;
  const allInActiveCitySelected =
    activeCityBranches.length > 0 &&
    activeCitySelectedCount === activeCityBranches.length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/60 p-3 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="branch-modal-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-xl dark:border-neutral-800 dark:bg-neutral-900">
        {/* Záhlaví modálu */}
        <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4 dark:border-neutral-800">
          <div>
            <h2
              id="branch-modal-title"
              className="text-base font-bold text-neutral-900 dark:text-white"
            >
              {t.branchModalTitle}
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {t.branchModalSubtitlePrefix} ({activeZoneIds.length}{' '}
              {t.branchModalActiveZones}).
            </p>
          </div>
          <button
            id="btn-close-branch-modal"
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800"
            aria-label={t.branchModalCloseAria}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Vyhledávání + GPS + přepínač 3 režimů (Podle města / Podle řetězce / Moje vybrané) */}
        <div className="space-y-2.5 border-b border-neutral-100 bg-neutral-50/70 px-5 py-3 dark:border-neutral-800 dark:bg-neutral-900/60">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-neutral-400" />
              <input
                id="input-branch-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.branchSearchPlaceholder}
                className="w-full rounded-lg border border-neutral-300 bg-white py-1.5 pl-9 pr-3 text-sm text-neutral-900 focus:border-neutral-500 focus:outline-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
              />
            </div>

            <button
              id="btn-find-nearest-branches"
              type="button"
              disabled={locating}
              onClick={handleFindNearest}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                userCoords
                  ? 'border-neutral-900 bg-neutral-100 text-neutral-950 dark:border-neutral-300 dark:bg-neutral-800 dark:text-white'
                  : 'border-neutral-300 bg-white text-neutral-700 hover:border-neutral-500 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200'
              }`}
            >
              {locating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Navigation className="h-3.5 w-3.5 text-neutral-900 dark:text-neutral-100" />
              )}
              <span>{locating ? t.locatingBtn : t.findNearestBtn}</span>
            </button>
          </div>

          {!normQuery && (
            <div
              role="tablist"
              className="grid grid-cols-3 gap-1 rounded-xl bg-neutral-200/70 p-1 dark:bg-neutral-800"
            >
              <button
                id="tab-branches-by-city"
                type="button"
                role="tab"
                aria-selected={activeTab === 'city'}
                onClick={() => setActiveTab('city')}
                className={`inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-lg px-1.5 py-1.5 text-[11px] font-semibold transition sm:gap-1.5 sm:px-2.5 sm:text-xs ${
                  activeTab === 'city'
                    ? 'bg-white text-neutral-950 shadow-sm dark:bg-neutral-900 dark:text-white'
                    : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-300 dark:hover:text-white'
                }`}
              >
                <MapPin className="hidden h-3.5 w-3.5 sm:block" />
                <span>{t.branchTabByCity}</span>
              </button>

              <button
                id="tab-branches-by-chain"
                type="button"
                role="tab"
                aria-selected={activeTab === 'chain'}
                onClick={() => setActiveTab('chain')}
                className={`inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-lg px-1.5 py-1.5 text-[11px] font-semibold transition sm:gap-1.5 sm:px-2.5 sm:text-xs ${
                  activeTab === 'chain'
                    ? 'bg-white text-neutral-950 shadow-sm dark:bg-neutral-900 dark:text-white'
                    : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-300 dark:hover:text-white'
                }`}
              >
                <Store className="hidden h-3.5 w-3.5 sm:block" />
                <span>{t.branchTabByChain}</span>
              </button>

              <button
                id="tab-branches-selected"
                type="button"
                role="tab"
                aria-selected={activeTab === 'selected'}
                onClick={() => setActiveTab('selected')}
                className={`inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-lg px-1.5 py-1.5 text-[11px] font-semibold transition sm:gap-1.5 sm:px-2.5 sm:text-xs ${
                  activeTab === 'selected'
                    ? 'bg-white text-neutral-950 shadow-sm dark:bg-neutral-900 dark:text-white'
                    : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-300 dark:hover:text-white'
                }`}
              >
                <span>{t.branchTabSelected}</span>
                <span className="rounded-full bg-neutral-200 px-1.5 py-0.2 font-mono text-[10px] font-bold text-neutral-900 dark:bg-neutral-700 dark:text-neutral-100">
                  {selectedBranchIds.length}
                </span>
              </button>
            </div>
          )}

          {userCoords && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-900 dark:text-neutral-100">
              <span>
                <strong>{t.nearestActiveBadge}</strong> · {t.nearestPrivacyNote}
              </span>
              <button
                type="button"
                onClick={() => setUserCoords(null)}
                className="font-semibold underline hover:no-underline"
              >
                {t.nearestClearBtn}
              </button>
            </div>
          )}

          {geoError && (
            <p className="text-[11px] font-medium text-amber-800 dark:text-amber-300">
              {geoError}
            </p>
          )}
        </div>

        {/* Hlavní obsah podle hledání nebo vybrané záložky */}
        <div className="flex-1 space-y-3 overflow-y-auto p-5">
          {normQuery ? (
            /* Přímé výsledky hledání bez nutnosti rozklikávat akordeony */
            <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-800/30">
              <div className="border-b border-neutral-100 px-4 py-2 text-xs font-semibold text-neutral-600 dark:border-neutral-800 dark:text-neutral-300">
                {t.branchSearchResultsTitle.replace(
                  '{count}',
                  String(searchMatchingBranches.length)
                )}
              </div>
              {searchMatchingBranches.length === 0 ? (
                <p className="px-4 py-6 text-center text-xs text-neutral-500 dark:text-neutral-400">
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
              {/* Volitelný blok nejbližších prodejen při aktivní GPS */}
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
                      className="rounded-lg bg-neutral-950 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-neutral-800 dark:bg-neutral-100 dark:text-neutral-950 dark:hover:bg-white"
                    >
                      {t.nearestSelectNearbyBtn}
                    </button>
                  </div>
                  <div className="divide-y divide-neutral-200/70 px-4 dark:divide-neutral-800">
                    {nearbyBranches.map(({ branch }) => renderBranchRow(branch, true))}
                  </div>
                </div>
              )}

              {/* Kompaktní čipy 21 českých měst */}
              <div>
                <p className="mb-2 text-[11px] text-neutral-500 dark:text-neutral-400">
                  {t.branchCityHint}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {citiesList.map((item) => {
                    const isActive = item.city === selectedCity;
                    return (
                      <button
                        key={item.city}
                        type="button"
                        onClick={() => setSelectedCity(item.city)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                          isActive
                            ? 'border-neutral-950 bg-neutral-950 text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-950 shadow-sm'
                            : item.selected > 0
                              ? 'border-neutral-400 bg-neutral-100 text-neutral-950 hover:border-neutral-600 dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-100'
                              : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-500 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200'
                        }`}
                      >
                        <span>{item.city}</span>
                        {item.selected > 0 && (
                          <span
                            className={`rounded-full px-1.5 text-[10px] font-bold ${
                              isActive
                                ? 'bg-white/20 text-white'
                                : 'bg-neutral-900/10 text-neutral-900 dark:bg-white/15 dark:text-neutral-100'
                            }`}
                          >
                            {item.selected}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Prodejny pouze ve vybraném městě (typicky 4–8 řádků – nulové dlouhé scrollování) */}
              {selectedCity && (
                <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-800/30">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 bg-neutral-50/70 px-4 py-2.5 dark:border-neutral-800 dark:bg-neutral-900/50">
                    <div className="flex items-center gap-2">
                      <MapPin className="h-4 w-4 text-neutral-900 dark:text-neutral-100" />
                      <span className="text-sm font-bold text-neutral-900 dark:text-white">
                        {selectedCity}
                      </span>
                      <span className="text-xs text-neutral-500 dark:text-neutral-400">
                        ({activeCitySelectedCount}/{activeCityBranches.length}{' '}
                        {t.branchCountSuffix})
                      </span>
                    </div>
                    <button
                      id="btn-toggle-city-all"
                      type="button"
                      onClick={() => onToggleCityBranches(selectedCity)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                        allInActiveCitySelected
                          ? 'bg-neutral-950 text-white hover:bg-neutral-800 dark:bg-neutral-100 dark:text-neutral-950 dark:hover:bg-white'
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
            /* Režim podle 6 řetězců (pro rychlý výběr celého řetězce jedním klikem) */
            <div className="space-y-2.5">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={onSelectAll}
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 hover:border-neutral-500 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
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
                    <div className="flex items-center justify-between gap-3 px-4 py-3">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedChainId(isExpanded ? null : chain.id)
                        }
                        className="flex flex-1 items-center gap-3 text-left"
                      >
                        <span
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold tracking-tight ring-1 ring-black/10"
                          style={getChainBadgeStyle(chain.id, chain.accent_color)}
                        >
                          {chain.short_code}
                        </span>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-neutral-900 dark:text-white">
                              {chain.name}
                            </span>
                            <span className="text-xs text-neutral-500 dark:text-neutral-400">
                              ({selectedInChain.length}/{chainBranches.length}{' '}
                              {t.branchCountSuffix})
                            </span>
                          </div>
                          <p className="text-xs text-neutral-500 dark:text-neutral-400">
                            {t.loyaltyProgramPrefix} {chain.loyalty_program_name}
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onToggleWholeChain(chain.id)}
                          className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                            allInChainSelected
                              ? 'bg-neutral-950 text-white hover:bg-neutral-800 dark:bg-neutral-100 dark:text-neutral-950 dark:hover:bg-white'
                              : 'border border-neutral-300 bg-neutral-50 text-neutral-700 hover:border-neutral-500 dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-200'
                          }`}
                        >
                          {allInChainSelected ? t.chainSelectedAll : t.chainSelectBtn}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedChainId(isExpanded ? null : chain.id)
                          }
                          className="p-1 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
                          aria-label={`${t.expandBranchesAria} ${chain.name}`}
                        >
                          {isExpanded ? (
                            <ChevronUp className="h-4 w-4" />
                          ) : (
                            <ChevronDown className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="divide-y divide-neutral-100 border-t border-neutral-100 bg-neutral-50/50 px-4 dark:divide-neutral-800 dark:border-neutral-800 dark:bg-neutral-900/40">
                        {sortedChainBranches.map((branch) =>
                          renderBranchRow(branch, true)
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            /* Záložka „Moje vybrané“ */
            <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-800/30">
              {selectedBranchesSorted.length === 0 ? (
                <p className="px-4 py-8 text-center text-xs text-neutral-500 dark:text-neutral-400">
                  {t.branchNoSelectedYet}
                </p>
              ) : (
                <>
                  <div className="flex items-center justify-between border-b border-neutral-100 bg-neutral-50/70 px-4 py-2 dark:border-neutral-800 dark:bg-neutral-900/50">
                    <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-300">
                      {t.branchFooterSummary.replace(
                        '{branches}',
                        String(selectedBranchesSorted.length)
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={onClearAll}
                      className="text-xs font-semibold text-rose-700 hover:underline dark:text-rose-400"
                    >
                      {t.branchClearAllBtn}
                    </button>
                  </div>
                  <div className="divide-y divide-neutral-100 px-4 dark:divide-neutral-800">
                    {selectedBranchesSorted.map((branch) =>
                      renderBranchRow(branch, true)
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Patička modálu */}
        <div className="flex items-center justify-between gap-2 border-t border-neutral-200 bg-neutral-50 px-5 py-3 dark:border-neutral-800 dark:bg-neutral-900">
          <div className="flex flex-col">
            <span className="text-xs text-neutral-600 dark:text-neutral-400">
              {t.branchFooterSummary.replace(
                '{branches}',
                String(selectedBranchIds.length)
              )}{' '}
              ({t.branchFooterZones.replace('{zones}', String(activeZoneIds.length))})
            </span>
            <span className="font-mono text-[10px] tracking-wide text-neutral-400/80 dark:text-neutral-500/80">
              Cenový Kompas V2 · by jhej106
            </span>
          </div>
          <button
            id="btn-confirm-branches"
            type="button"
            onClick={onClose}
            className="btn-ink-fill tactile-press rounded-lg bg-neutral-950 px-4 py-2 text-xs font-semibold text-white hover:bg-neutral-800 dark:bg-neutral-100 dark:text-neutral-950 dark:hover:bg-white"
          >
            <span>{t.branchConfirmBtn}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
