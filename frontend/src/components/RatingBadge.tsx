import { Award } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { getLocalizedGradeLabel } from '../i18n/translations';
import type { RatingGrade, RatingResult } from '../types';

interface RatingBadgeProps {
  rating: RatingResult;
  compact?: boolean;
  square?: boolean;
}

const GRADE_STYLES: Record<RatingGrade, string> = {
  A: 'bg-[#E7F5EC] text-[#13633D] border-[#C6E8D2] dark:bg-[#112E20] dark:text-[#6EE7B7] dark:border-[#1E4D37]',
  B: 'bg-[#EBF3FA] text-[#1D4F85] border-[#CDE0F5] dark:bg-[#13263B] dark:text-[#93C5FD] dark:border-[#213F61]',
  C: 'bg-[#F6F1E3] text-[#855812] border-[#E8DBB8] dark:bg-[#2E2411] dark:text-[#FCD34D] dark:border-[#4A3A1C]',
  D: 'bg-neutral-100 text-neutral-600 border-neutral-200 dark:bg-neutral-800 dark:text-neutral-300 dark:border-neutral-700',
  INSUFFICIENT_DATA:
    'bg-neutral-100 text-neutral-500 border-neutral-200 dark:bg-neutral-900 dark:text-neutral-400 dark:border-neutral-800',
};

export function RatingBadge({
  rating,
  compact = false,
  square = false,
}: RatingBadgeProps) {
  const { lang, t } = useI18n();
  const localizedLabel = getLocalizedGradeLabel(rating, lang);

  if (square) {
    if (rating.grade === 'INSUFFICIENT_DATA') {
      return (
        <span
          title={localizedLabel}
          className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border font-mono text-xs font-semibold ${GRADE_STYLES.INSUFFICIENT_DATA}`}
        >
          —
        </span>
      );
    }
    return (
      <span
        title={`${localizedLabel} (${rating.score ?? 0}/100 ${t.pointsFull})`}
        className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border font-mono text-xs font-bold ${GRADE_STYLES[rating.grade]}`}
      >
        {rating.grade}
      </span>
    );
  }

  if (rating.grade === 'INSUFFICIENT_DATA') {
    return (
      <span
        title={localizedLabel}
        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${GRADE_STYLES.INSUFFICIENT_DATA}`}
      >
        {t.collectingHistory}
      </span>
    );
  }

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      <span
        title={`${localizedLabel} (${rating.score ?? 0}/100 ${t.pointsFull})`}
        className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-xs font-bold tabular-nums ${GRADE_STYLES[rating.grade]}`}
      >
        <span>{rating.grade}</span>
        {rating.score !== null && !compact && (
          <span className="font-normal opacity-80">
            · {Math.round(rating.score)} {t.pointsShort}
          </span>
        )}
      </span>

      {rating.is_yearly_low && !compact && (
        <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200/80 bg-emerald-50/70 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300">
          <Award className="h-3 w-3" />
          <span>{t.yearlyLowBadge}</span>
        </span>
      )}
    </div>
  );
}
