import { useCallback, useEffect, useMemo, useState } from 'react';
import { STORAGE_KEYS } from '../constants/categories';
import type { BranchInfo, ChainId } from '../types';

function readStoredBranches(): string[] | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.SELECTED_BRANCHES);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : null;
  } catch {
    return null;
  }
}

export function useSelectedBranches(allBranches: BranchInfo[]) {
  const [selectedBranchIds, setSelectedBranchIds] = useState<string[]>(() => {
    return readStoredBranches() ?? [];
  });
  const [initializedDefaults, setInitializedDefaults] = useState<boolean>(
    () => readStoredBranches() !== null
  );

  // Při úplně prvním otevření předvybereme po 1 pobočce z každého z 5 řetězců v Praze,
  // aby uživatel ihned viděl živé srovnání všech 5 obchodů (a mohl si je 1 klikem změnit).
  useEffect(() => {
    if (!initializedDefaults && allBranches.length > 0) {
      const seenChains = new Set<ChainId>();
      const defaults: string[] = [];
      for (const b of allBranches) {
        if (b.city === 'Praha' && !seenChains.has(b.chain_id)) {
          seenChains.add(b.chain_id);
          defaults.push(b.id);
        }
      }
      const chosen = defaults.length > 0 ? defaults : allBranches.slice(0, 5).map((b) => b.id);
      setSelectedBranchIds(chosen);
      setInitializedDefaults(true);
      try {
        window.localStorage.setItem(STORAGE_KEYS.SELECTED_BRANCHES, JSON.stringify(chosen));
      } catch {
        // Ignorujeme případný plný localStorage v anonymním režimu
      }
    }
  }, [allBranches, initializedDefaults]);

  const persist = useCallback((nextIds: string[]) => {
    setSelectedBranchIds(nextIds);
    setInitializedDefaults(true);
    try {
      window.localStorage.setItem(STORAGE_KEYS.SELECTED_BRANCHES, JSON.stringify(nextIds));
    } catch {
      // Ignorujeme chybu zápisu
    }
  }, []);

  const toggleBranch = useCallback(
    (branchId: string) => {
      const exists = selectedBranchIds.includes(branchId);
      const next = exists
        ? selectedBranchIds.filter((id) => id !== branchId)
        : [...selectedBranchIds, branchId];
      persist(next);
    },
    [persist, selectedBranchIds]
  );

  const toggleWholeChain = useCallback(
    (chainId: ChainId) => {
      const chainBranchIds = allBranches
        .filter((b) => b.chain_id === chainId)
        .map((b) => b.id);
      const allSelected =
        chainBranchIds.length > 0 &&
        chainBranchIds.every((id) => selectedBranchIds.includes(id));

      if (allSelected) {
        persist(selectedBranchIds.filter((id) => !chainBranchIds.includes(id)));
      } else {
        const union = Array.from(new Set([...selectedBranchIds, ...chainBranchIds]));
        persist(union);
      }
    },
    [allBranches, persist, selectedBranchIds]
  );

  const toggleCityBranches = useCallback(
    (city: string) => {
      const cityBranchIds = allBranches
        .filter((b) => b.city === city)
        .map((b) => b.id);
      const allSelected =
        cityBranchIds.length > 0 &&
        cityBranchIds.every((id) => selectedBranchIds.includes(id));

      if (allSelected) {
        persist(selectedBranchIds.filter((id) => !cityBranchIds.includes(id)));
      } else {
        const union = Array.from(new Set([...selectedBranchIds, ...cityBranchIds]));
        persist(union);
      }
    },
    [allBranches, persist, selectedBranchIds]
  );

  const selectBranchesBatch = useCallback(
    (branchIds: string[]) => {
      const union = Array.from(new Set([...selectedBranchIds, ...branchIds]));
      persist(union);
    },
    [persist, selectedBranchIds]
  );

  const selectAllBranches = useCallback(() => {
    persist(allBranches.map((b) => b.id));
  }, [allBranches, persist]);

  const clearAllBranches = useCallback(() => {
    persist([]);
  }, [persist]);

  const selectedBranches = useMemo(() => {
    const idSet = new Set(selectedBranchIds);
    return allBranches.filter((b) => idSet.has(b.id));
  }, [allBranches, selectedBranchIds]);

  const activeZoneIds = useMemo(() => {
    return Array.from(new Set(selectedBranches.map((b) => b.price_zone_id))).sort();
  }, [selectedBranches]);

  const activeChainIds = useMemo(() => {
    return Array.from(new Set(selectedBranches.map((b) => b.chain_id)));
  }, [selectedBranches]);

  return {
    selectedBranchIds,
    selectedBranches,
    activeZoneIds,
    activeChainIds,
    setSelectedBranchIds: persist,
    toggleBranch,
    toggleWholeChain,
    toggleCityBranches,
    selectBranchesBatch,
    selectAllBranches,
    clearAllBranches,
  };
}
