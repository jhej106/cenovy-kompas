import { BookOpen, Info } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import {
  getLocalizedGradeLabel,
  getLocalizedRatingExplanations,
} from '../i18n/translations';
import type { BaseUnit, RatingResult } from '../types';
import { formatUnitCzk } from '../utils/formatters';
import { RatingBadge } from './RatingBadge';

interface RatingBreakdownPanelProps {
  rating: RatingResult;
  baseUnit: BaseUnit;
  onOpenMethodology: () => void;
}

export function RatingBreakdownPanel({
  rating,
  baseUnit,
  onOpenMethodology,
}: RatingBreakdownPanelProps) {
  const { lang, t } = useI18n();
  const comp = rating.components;
  const explanations = getLocalizedRatingExplanations(rating, baseUnit, lang);

  return (
    <div className="rounded-xl border border-neutral-200 bg-neutral-50/70 p-4 dark:border-neutral-800 dark:bg-neutral-800/40">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <RatingBadge rating={rating} />
          <span className="text-xs font-semibold text-neutral-700 dark:text-neutral-200">
            {getLocalizedGradeLabel(rating, lang)}
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenMethodology}
          className="inline-flex items-center gap-1 text-xs font-semibold text-neutral-900 hover:underline dark:text-neutral-100"
        >
          <BookOpen className="h-3.5 w-3.5" />
          <span>{t.methodologyBtn}</span>
        </button>
      </div>

      {/* Faktické věty s přesnými čísly */}
      <ul className="mt-3 space-y-1 text-xs text-neutral-700 dark:text-neutral-300">
        {explanations.map((sentence, idx) => (
          <li key={idx} className="flex items-start gap-1.5">
            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-neutral-900" />
            <span>{sentence}</span>
          </li>
        ))}
      </ul>

      {/* Vizuální lišty 4 složek */}
      {comp && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <MetricBar
            label={t.metric1Label}
            score={comp.median_score}
            sublabel={`${t.metric1SubPrefix} ${formatUnitCzk(comp.median_180d_unit_price_czk, baseUnit, lang)}`}
          />
          <MetricBar
            label={t.metric2Label}
            score={comp.rarity_score}
            sublabel={`${t.metric2SubPrefix} ${Math.round(comp.promo_weeks_ratio_26w * 26)} ${t.metric2SubMid}`}
          />
          <MetricBar
            label={t.metric3Label}
            score={comp.percentile_score}
            sublabel={`${t.metric3SubPrefix} ${formatUnitCzk(comp.min_365d_unit_price_czk, baseUnit, lang)}`}
          />
          {comp.market_score !== null ? (
            <MetricBar
              label={t.metric4Label}
              score={comp.market_score}
              sublabel={
                comp.other_chains_median_unit_price_czk
                  ? `${t.metric4SubPrefix} ${formatUnitCzk(comp.other_chains_median_unit_price_czk, baseUnit, lang)}`
                  : t.metric4SubFallback
              }
            />
          ) : (
            <div className="rounded-lg border border-neutral-200 bg-white p-2.5 text-xs dark:border-neutral-700 dark:bg-neutral-900">
              <p className="font-semibold text-neutral-700 dark:text-neutral-300">
                {t.metric4TitleNoWeight}
              </p>
              <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
                {t.metric4NoCompetitorNote}
              </p>
            </div>
          )}
        </div>
      )}

      {comp?.sanity_cap_applied && (
        <p className="mt-3 flex items-center gap-1.5 rounded-lg bg-amber-50 px-3 py-1.5 text-[11px] font-medium text-amber-950 dark:bg-amber-950/50 dark:text-amber-200">
          <Info className="h-3.5 w-3.5 shrink-0" />
          <span>{t.sanityCapNotice}</span>
        </p>
      )}
    </div>
  );
}

function MetricBar({
  label,
  score,
  sublabel,
}: {
  label: string;
  score: number;
  sublabel: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  return (
    <div className="rounded-lg border border-neutral-200 bg-white p-2.5 dark:border-neutral-700 dark:bg-neutral-900">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-neutral-800 dark:text-neutral-200">{label}</span>
        <span className="font-bold tabular-nums text-neutral-900 dark:text-neutral-100">
          {clamped}/100
        </span>
      </div>
      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800">
        <div
          className="h-full rounded-full bg-neutral-900 transition-all"
          style={{ width: `${clamped}%` }}
        />
      </div>
      <p className="mt-1 text-[11px] tabular-nums text-neutral-500 dark:text-neutral-400">
        {sublabel}
      </p>
    </div>
  );
}
