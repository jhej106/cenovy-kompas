import { Award, CheckCircle2, Minus, TrendingDown } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { getLocalizedGradeLabel } from '../i18n/translations';
import type { RatingGrade, RatingResult } from '../types';
import { PopBadge } from './MotionPrimitives';

interface RatingBadgeProps {
  rating: RatingResult;
  compact?: boolean;
  square?: boolean;
}

const GRADE_STYLES: Record<RatingGrade, string> = {
  A: 'bg-[#E7F5EC] text-[#13633D] border-solid border-[#1F7A4D]/60 dark:bg-[#112E20] dark:text-[#6EE7B7] dark:border-[#34D399]/50',
  B: 'bg-[#EBF3FA] text-[#1D4F85] border-solid border-[#2D6BA8]/50 dark:bg-[#13263B] dark:text-[#93C5FD] dark:border-[#60A5FA]/40',
  C: 'bg-[#F6F1E3] text-[#855812] border-dashed border-[#A67521]/60 dark:bg-[#2E2411] dark:text-[#FCD34D] dark:border-[#F59E0B]/50',
  D: 'bg-neutral-100 text-neutral-700 border-dashed border-neutral-400/80 dark:bg-neutral-800 dark:text-neutral-300 dark:border-neutral-600',
  INSUFFICIENT_DATA:
    'bg-neutral-100 text-neutral-600 border-dotted border-neutral-300 dark:bg-neutral-900 dark:text-neutral-400 dark:border-neutral-700',
};

function GradeIcon({ grade }: { grade: RatingGrade }) {
  if (grade === 'A') return <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />;
  if (grade === 'B') return <TrendingDown className="h-3 w-3 shrink-0" aria-hidden="true" />;
  if (grade === 'D') return <Minus className="h-3 w-3 shrink-0" aria-hidden="true" />;
  return null;
}

export function RatingBadge({
  rating,
  compact = false,
  square = false,
}: RatingBadgeProps) {
  const { lang, t } = useI18n();
  const localizedLabel = getLocalizedGradeLabel(rating, lang);
  const fullAria =
    rating.grade === 'INSUFFICIENT_DATA'
      ? localizedLabel
      : `${t.ratingWord} ${rating.grade}: ${localizedLabel} (${rating.score ?? 0}/100 ${t.pointsFull})`;

  if (square) {
    return (
      <PopBadge
        triggerKey={`${rating.grade}-${rating.score ?? 'na'}`}
        role="img"
        ariaLabel={fullAria}
        title={fullAria}
        className={`h-7 w-7 shrink-0 items-center justify-center rounded-md border font-mono text-xs ${
          rating.grade === 'A'
            ? 'font-extrabold ring-1 ring-inset ring-current/25'
            : 'font-bold'
        } ${GRADE_STYLES[rating.grade]} ${
          rating.is_yearly_low ? 'v2-pulse-glow-emerald' : ''
        }`}
      >
        {rating.grade === 'INSUFFICIENT_DATA' ? '—' : rating.grade}
      </PopBadge>
    );
  }

  if (rating.grade === 'INSUFFICIENT_DATA') {
    return (
      <span
        role="img"
        aria-label={fullAria}
        title={localizedLabel}
        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${GRADE_STYLES.INSUFFICIENT_DATA}`}
      >
        {t.collectingHistory}
      </span>
    );
  }

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      <PopBadge
        triggerKey={`${rating.grade}-${rating.score ?? 'na'}`}
        role="img"
        ariaLabel={fullAria}
        title={fullAria}
        className={`items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-xs font-bold tabular-nums ${GRADE_STYLES[rating.grade]}`}
      >
        <GradeIcon grade={rating.grade} />
        <span>{rating.grade}</span>
        {rating.score !== null && !compact && (
          <span className="font-normal opacity-85">
            · {Math.round(rating.score)} {t.pointsShort}
          </span>
        )}
      </PopBadge>

      {rating.is_yearly_low && !compact && (
        <span className="v2-pulse-glow-emerald inline-flex items-center gap-1 rounded-md border border-emerald-300/80 bg-emerald-50/80 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800 dark:border-emerald-700/80 dark:bg-emerald-950/60 dark:text-emerald-300">
          <Award className="h-3 w-3" aria-hidden="true" />
          <span>{t.yearlyLowBadge}</span>
        </span>
      )}
    </div>
  );
}
