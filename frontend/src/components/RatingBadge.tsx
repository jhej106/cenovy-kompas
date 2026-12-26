import { Award } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { getLocalizedGradeLabel } from '../i18n/translations';
import type { RatingGrade, RatingResult } from '../types';

interface RatingBadgeProps {
  rating: RatingResult;
  compact?: boolean;
}

const GRADE_STYLES: Record<RatingGrade, string> = {
  A: 'bg-emerald-700 text-white border-emerald-800',
  B: 'bg-teal-700 text-white border-teal-800',
  C: 'bg-amber-100 text-amber-950 border-amber-300 dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-800',
  D: 'bg-slate-200 text-slate-800 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  INSUFFICIENT_DATA:
    'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800/80 dark:text-slate-400 dark:border-slate-700',
};

export function RatingBadge({ rating, compact = false }: RatingBadgeProps) {
  const { lang, t } = useI18n();
  const localizedLabel = getLocalizedGradeLabel(rating, lang);

  if (rating.grade === 'INSUFFICIENT_DATA') {
    return (
      <span
        title={localizedLabel}
        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-semibold ${GRADE_STYLES.INSUFFICIENT_DATA}`}
      >
        {t.collectingHistory}
      </span>
    );
  }

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      <span
        title={`${localizedLabel} (${rating.score ?? 0}/100 ${t.pointsFull})`}
        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-0.5 text-xs font-bold tabular-nums ${GRADE_STYLES[rating.grade]}`}
      >
        <span>
          {t.ratingWord} {rating.grade}
        </span>
        {rating.score !== null && !compact && (
          <span className="opacity-85">
            · {Math.round(rating.score)} {t.pointsShort}
          </span>
        )}
      </span>

      {rating.is_yearly_low && (
        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
          <Award className="h-3 w-3" />
          <span>{t.yearlyLowBadge}</span>
        </span>
      )}
    </div>
  );
}
