import { FilterX, MapPin } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { LiquidFillButton } from './LiquidFill';

interface EmptyStateProps {
  noBranchesSelected: boolean;
  onResetFilters: () => void;
  onOpenBranches: () => void;
}

export function EmptyState({
  noBranchesSelected,
  onResetFilters,
  onOpenBranches,
}: EmptyStateProps) {
  const { t } = useI18n();

  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-neutral-300 bg-white px-6 py-14 text-center dark:border-neutral-700 dark:bg-[#141414]">
      {noBranchesSelected ? (
        <>
          <MapPin className="mb-3 h-8 w-8 text-neutral-900 dark:text-neutral-100" />
          <h3 className="text-base font-bold text-neutral-950 dark:text-white">
            {t.emptyNoBranchesTitle}
          </h3>
          <p className="mt-1 max-w-md text-xs text-neutral-600 dark:text-neutral-400">
            {t.emptyNoBranchesDesc}
          </p>
          <LiquidFillButton
            type="button"
            tone="emerald"
            onClick={onOpenBranches}
            className="mt-4 inline-flex min-h-[44px] items-center rounded-xl border border-emerald-600/70 bg-emerald-50/70 px-4 text-xs font-semibold text-emerald-900 dark:border-emerald-500/50 dark:bg-emerald-950/35 dark:text-emerald-200"
          >
            {t.emptySelectStoresBtn}
          </LiquidFillButton>
        </>
      ) : (
        <>
          <FilterX className="mb-3 h-8 w-8 text-neutral-500 dark:text-neutral-400" />
          <h3 className="text-base font-bold text-neutral-950 dark:text-white">
            {t.emptyNoResultsTitle}
          </h3>
          <p className="mt-1 max-w-md text-xs text-neutral-600 dark:text-neutral-400">
            {t.emptyNoResultsDesc}
          </p>
          <LiquidFillButton
            type="button"
            tone="emerald"
            onClick={onResetFilters}
            className="mt-4 inline-flex min-h-[44px] items-center rounded-xl border border-neutral-300 bg-neutral-50 px-4 text-xs font-bold text-neutral-800 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
          >
            {t.emptyResetFiltersBtn}
          </LiquidFillButton>
        </>
      )}
    </div>
  );
}
