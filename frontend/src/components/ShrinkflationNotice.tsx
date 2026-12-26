import { Scale } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { getLocalizedShrinkflationSummary } from '../i18n/translations';
import type { ShrinkflationEvent } from '../types';
import { formatDateShort, formatUnitCzk } from '../utils/formatters';

interface ShrinkflationNoticeProps {
  events: ShrinkflationEvent[];
}

export function ShrinkflationNotice({ events }: ShrinkflationNoticeProps) {
  const { lang, t } = useI18n();
  if (events.length === 0) return null;
  const latest = events[0];
  const pkgUnit =
    lang === 'en' && latest.package_unit === 'ks' ? 'pcs' : latest.package_unit;

  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50/90 p-3.5 text-xs text-amber-950 dark:border-amber-800/80 dark:bg-amber-950/40 dark:text-amber-100">
      <div className="flex items-start gap-2.5">
        <Scale className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
        <div className="space-y-1">
          <p className="font-bold">
            {t.shrinkTitlePrefix} ({formatDateShort(latest.new_valid_from, lang)})
          </p>
          <p>{getLocalizedShrinkflationSummary(latest, lang)}</p>
          <p className="text-[11px] opacity-80">
            {t.shrinkOldPkg} {latest.old_package_size} {pkgUnit} (
            {formatUnitCzk(latest.old_unit_price_czk, latest.base_unit, lang)}) →{' '}
            {t.shrinkNewPkg} {latest.new_package_size} {pkgUnit} (
            {formatUnitCzk(latest.new_unit_price_czk, latest.base_unit, lang)}).
          </p>
        </div>
      </div>
    </div>
  );
}
