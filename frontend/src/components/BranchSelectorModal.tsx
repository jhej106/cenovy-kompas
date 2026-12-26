import { Check, ChevronDown, ChevronUp, Loader2, Navigation, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useI18n } from '../i18n/I18nContext';
import type { BranchInfo, ChainId, ChainInfo, PriceZoneInfo } from '../types';
import {
  formatDistanceKm,
  haversineDistanceKm,
  normalizeCzechSearch,
} from '../utils/formatters';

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
  onSelectAll: () => void;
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
  onSelectAll,
}: BranchSelectorModalProps) {
  const { lang, t } = useI18n();
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedChainId, setExpandedChainId] = useState<ChainId | null>('albert');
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
      return withDist.slice(0, 8);
    }
    // Pokud uživatel bydlí dále než 15 km od nejbližší evidované pobočky, ukážeme top 5 nejbližších
    return branches
      .map((branch) => ({
        branch,
        dist: distanceByBranchId.get(branch.id) ?? Number.POSITIVE_INFINITY,
      }))
      .filter((item) => Number.isFinite(item.dist))
      .sort((a, b) => a.dist - b.dist)
      .slice(0, 5);
  }, [branches, distanceByBranchId, userCoords]);

  const selectedSet = useMemo(() => new Set(selectedBranchIds), [selectedBranchIds]);
  const normQuery = normalizeCzechSearch(searchQuery);

  const handleFindNearest = () => {
    setGeoError(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoError(t.nearestUnsupportedError);
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
        });
        setLocating(false);
      },
      () => {
        setGeoError(t.nearestDeniedError);
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    );
  };

  const handleSelectNearbyAll = () => {
    for (const item of nearbyBranches) {
      if (!selectedSet.has(item.branch.id)) {
        onToggleBranch(item.branch.id);
      }
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="branch-modal-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
        {/* Záhlaví modálu */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div>
            <h2
              id="branch-modal-title"
              className="text-base font-bold text-slate-900 dark:text-white"
            >
              {t.branchModalTitle}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t.branchModalSubtitlePrefix} ({activeZoneIds.length}{' '}
              {t.branchModalActiveZones}).
            </p>
          </div>
          <button
            id="btn-close-branch-modal"
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            aria-label={t.branchModalCloseAria}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Vyhledávání města či ulice + lokální GPS vyhledání nejbližších + hromadný výběr */}
        <div className="space-y-2 border-b border-slate-100 bg-slate-50/70 px-5 py-3 dark:border-slate-800 dark:bg-slate-900/60">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                id="input-branch-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.branchSearchPlaceholder}
                className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-9 pr-3 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <button
              id="btn-find-nearest-branches"
              type="button"
              disabled={locating}
              onClick={handleFindNearest}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                userCoords
                  ? 'border-teal-600 bg-teal-50 text-teal-800 dark:border-teal-500 dark:bg-teal-950/60 dark:text-teal-300'
                  : 'border-slate-300 bg-white text-slate-700 hover:border-teal-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              {locating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Navigation className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
              )}
              <span>{locating ? t.locatingBtn : t.findNearestBtn}</span>
            </button>

            <button
              type="button"
              onClick={onSelectAll}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-teal-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {t.branchSelectAll}
            </button>
          </div>

          {userCoords && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-teal-800 dark:text-teal-300">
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

        {/* Seznam nejbližších (pokud je aktivní GPS) + 5 řetězců */}
        <div className="flex-1 space-y-3 overflow-y-auto p-5">
          {userCoords && nearbyBranches.length > 0 && !normQuery && (
            <div className="overflow-hidden rounded-xl border border-teal-200 bg-teal-50/40 dark:border-teal-900/60 dark:bg-teal-950/20">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-teal-100 px-4 py-2.5 dark:border-teal-900/50">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-900 dark:text-teal-200">
                  <Navigation className="h-3.5 w-3.5" />
                  <span>{t.nearestSectionTitle}</span>
                </span>
                <button
                  type="button"
                  onClick={handleSelectNearbyAll}
                  className="rounded-lg bg-teal-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-teal-800"
                >
                  {t.nearestSelectNearbyBtn}
                </button>
              </div>
              <div className="divide-y divide-teal-100/80 px-4 py-1 dark:divide-teal-900/40">
                {nearbyBranches.map(({ branch, dist }) => {
                  const checked = selectedSet.has(branch.id);
                  const chain = chainsById.get(branch.chain_id);
                  return (
                    <label
                      key={`near-${branch.id}`}
                      className="flex cursor-pointer items-center justify-between gap-3 py-2 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white"
                          style={{ backgroundColor: chain?.accent_color ?? '#475569' }}
                        >
                          {chain?.short_code ?? 'OB'}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-800 dark:text-slate-100">
                            {branch.city} – {branch.name}
                          </p>
                          <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                            {branch.street} ·{' '}
                            <span className="font-semibold text-teal-700 dark:text-teal-400">
                              {formatDistanceKm(dist, lang)}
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
                            ? 'border-teal-700 bg-teal-700 text-white'
                            : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-800'
                        }`}
                      >
                        {checked && <Check className="h-3.5 w-3.5" />}
                      </button>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {chains.map((chain) => {
            const chainBranches = branches.filter((b) => b.chain_id === chain.id);
            let filteredBranches = normQuery
              ? chainBranches.filter((b) =>
                  normalizeCzechSearch(`${b.city} ${b.name} ${b.street}`).includes(
                    normQuery
                  )
                )
              : chainBranches;

            if (userCoords) {
              filteredBranches = [...filteredBranches].sort((a, b) => {
                const da = distanceByBranchId.get(a.id) ?? Number.POSITIVE_INFINITY;
                const db = distanceByBranchId.get(b.id) ?? Number.POSITIVE_INFINITY;
                return da - db;
              });
            }

            if (normQuery && filteredBranches.length === 0) {
              return null;
            }

            const selectedInChain = chainBranches.filter((b) => selectedSet.has(b.id));
            const allInChainSelected =
              chainBranches.length > 0 && selectedInChain.length === chainBranches.length;
            const isExpanded = normQuery.length > 0 || expandedChainId === chain.id;

            return (
              <div
                key={chain.id}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-800/40"
              >
                <div className="flex items-center justify-between gap-3 px-4 py-3">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedChainId(isExpanded && !normQuery ? null : chain.id)
                    }
                    className="flex flex-1 items-center gap-3 text-left"
                  >
                    {/* Neutrální kruhový štítek s iniciálami řetězce (žádná cizí loga!) */}
                    <span
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                      style={{ backgroundColor: chain.accent_color }}
                    >
                      {chain.short_code}
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-slate-900 dark:text-white">
                          {chain.name}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          ({selectedInChain.length}/{chainBranches.length}{' '}
                          {t.branchCountSuffix})
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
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
                          ? 'bg-teal-700 text-white hover:bg-teal-800'
                          : 'border border-slate-300 bg-slate-50 text-slate-700 hover:border-teal-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {allInChainSelected ? t.chainSelectedAll : t.chainSelectBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedChainId(isExpanded && !normQuery ? null : chain.id)
                      }
                      className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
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
                  <div className="divide-y divide-slate-100 border-t border-slate-100 bg-slate-50/50 px-4 py-1 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900/40">
                    {filteredBranches.map((branch) => {
                      const checked = selectedSet.has(branch.id);
                      const zone = zonesById.get(branch.price_zone_id);
                      const dist = distanceByBranchId.get(branch.id);
                      return (
                        <label
                          key={branch.id}
                          className="flex cursor-pointer items-center justify-between gap-3 py-2.5 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="font-semibold text-slate-800 dark:text-slate-100">
                                {branch.city} – {branch.name}
                              </p>
                              {dist !== undefined && (
                                <span className="rounded bg-teal-50 px-1.5 py-0.5 text-[10px] font-bold text-teal-800 dark:bg-teal-950/60 dark:text-teal-300">
                                  {formatDistanceKm(dist, lang)}
                                </span>
                              )}
                            </div>
                            <p className="truncate text-slate-500 dark:text-slate-400">
                              {branch.street}, {branch.postal_code} ·{' '}
                              <span className="text-slate-600 dark:text-slate-300">
                                {zone?.zone_name ?? branch.price_zone_id}
                              </span>
                            </p>
                          </div>
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={checked}
                            onClick={() => onToggleBranch(branch.id)}
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border transition ${
                              checked
                                ? 'border-teal-700 bg-teal-700 text-white'
                                : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-800'
                            }`}
                          >
                            {checked && <Check className="h-3.5 w-3.5" />}
                          </button>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Patička modálu */}
        <div className="flex items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col">
            <span className="text-xs text-slate-600 dark:text-slate-400">
              {t.branchFooterSummary.replace(
                '{branches}',
                String(selectedBranchIds.length)
              )}{' '}
              ({t.branchFooterZones.replace('{zones}', String(activeZoneIds.length))})
            </span>
            <span className="text-[10px] tracking-wide text-slate-400/80 dark:text-slate-500/80">
              Cenový Kompas v1.4.1 · by jhej106
            </span>
          </div>
          <button
            id="btn-confirm-branches"
            type="button"
            onClick={onClose}
            className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-teal-800"
          >
            {t.branchConfirmBtn}
          </button>
        </div>
      </div>
    </div>
  );
}
