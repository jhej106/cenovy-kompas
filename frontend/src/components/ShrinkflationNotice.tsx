import { Scale } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { getLocalizedShrinkflationSummary } from '../i18n/translations';
import type { ShrinkflationEvent } from '../types';
import {
  formatDateShort,
  formatPackageSize,
  formatUnitCzk,
  sanitizeDisplayText,
} from '../utils/formatters';

interface ShrinkflationNoticeProps {
  events: ShrinkflationEvent[];
}

export function ShrinkflationNotice({ events }: ShrinkflationNoticeProps) {
  const { lang, t } = useI18n();
  if (events.length === 0) return null;
  const latest = events[0];

  const oldPkgLabel = formatPackageSize(
    latest.old_package_size,
    latest.package_unit,
    false,
    lang
  );
  const newPkgLabel = formatPackageSize(
    latest.new_package_size,
    latest.package_unit,
    false,
    lang
  );

  return (
    <div className="v2-pulse-glow-amber rounded-xl border border-amber-300 bg-amber-50/90 p-4 text-xs text-amber-950 dark:border-amber-800/80 dark:bg-amber-950/40 dark:text-amber-100">
      <div className="flex items-start gap-2.5">
        <Scale className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
        <div className="min-w-0 space-y-1">
          <p className="font-bold">
            {t.shrinkTitlePrefix} ({formatDateShort(latest.new_valid_from, lang)})
          </p>
          <p>{sanitizeDisplayText(getLocalizedShrinkflationSummary(latest, lang))}</p>
          <p className="text-[11px] opacity-85">
            {t.shrinkOldPkg} {oldPkgLabel} (
            {formatUnitCzk(latest.old_unit_price_czk, latest.base_unit, lang)}) →{' '}
            {t.shrinkNewPkg} {newPkgLabel} (
            {formatUnitCzk(latest.new_unit_price_czk, latest.base_unit, lang)}).
          </p>
        </div>
      </div>
    </div>
  );
}
