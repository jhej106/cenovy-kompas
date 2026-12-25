import { FilterX, MapPin } from 'lucide-react';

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
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center dark:border-slate-700 dark:bg-slate-900">
      {noBranchesSelected ? (
        <>
          <MapPin className="mb-3 h-8 w-8 text-teal-700 dark:text-teal-400" />
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Nemáte vybranou žádnou prodejnu
          </h3>
          <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
            Vyberte si alespoň jeden z 5 českých řetězců (Albert, Lidl, Kaufland, Penny,
            Billa) nebo konkrétní pobočku ve vašem okolí.
          </p>
          <button
            type="button"
            onClick={onOpenBranches}
            className="mt-4 rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800"
          >
            Vybrat moje prodejny
          </button>
        </>
      ) : (
        <>
          <FilterX className="mb-3 h-8 w-8 text-slate-400" />
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Žádná nabídka neodpovídá zvoleným filtrům
          </h3>
          <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
            Zkuste upravit hledaný výraz nebo vypnout některý z rychlých filtrů (např.
            12M minima nebo Změna gramáže).
          </p>
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-4 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700 hover:border-teal-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            Zrušit všechny filtry
          </button>
        </>
      )}
    </div>
  );
}
