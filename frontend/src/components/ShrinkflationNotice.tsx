import { Scale } from 'lucide-react';
import type { ShrinkflationEvent } from '../types';
import { formatDateShortCz, formatUnitCzk } from '../utils/formatters';

interface ShrinkflationNoticeProps {
  events: ShrinkflationEvent[];
}

export function ShrinkflationNotice({ events }: ShrinkflationNoticeProps) {
  if (events.length === 0) return null;
  const latest = events[0];

  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50/90 p-3.5 text-xs text-amber-950 dark:border-amber-800/80 dark:bg-amber-950/40 dark:text-amber-100">
      <div className="flex items-start gap-2.5">
        <Scale className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
        <div className="space-y-1">
          <p className="font-bold">
            Zaznamenaná změna velikosti balení ({formatDateShortCz(latest.new_valid_from)})
          </p>
          <p>{latest.factual_summary_cz}</p>
          <p className="text-[11px] opacity-80">
            Původní balení: {latest.old_package_size} {latest.package_unit} (
            {formatUnitCzk(latest.old_unit_price_czk, latest.base_unit)}) → Nové balení:{' '}
            {latest.new_package_size} {latest.package_unit} (
            {formatUnitCzk(latest.new_unit_price_czk, latest.base_unit)}).
          </p>
        </div>
      </div>
    </div>
  );
}
