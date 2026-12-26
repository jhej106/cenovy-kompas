import { FilterX, MapPin } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';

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
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center dark:border-slate-700 dark:bg-slate-900">
      {noBranchesSelected ? (
        <>
          <MapPin className="mb-3 h-8 w-8 text-teal-700 dark:text-teal-400" />
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            {t.emptyNoBranchesTitle}
          </h3>
          <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
            {t.emptyNoBranchesDesc}
          </p>
          <button
            type="button"
            onClick={onOpenBranches}
            className="mt-4 rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800"
          >
            {t.emptySelectStoresBtn}
          </button>
        </>
      ) : (
        <>
          <FilterX className="mb-3 h-8 w-8 text-slate-400" />
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            {t.emptyNoResultsTitle}
          </h3>
          <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
            {t.emptyNoResultsDesc}
          </p>
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-4 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700 hover:border-teal-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            {t.emptyResetFiltersBtn}
          </button>
        </>
      )}
    </div>
  );
}
