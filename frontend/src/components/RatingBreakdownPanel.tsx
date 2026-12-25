import { BookOpen, Info } from 'lucide-react';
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
  const comp = rating.components;

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <RatingBadge rating={rating} />
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            {rating.label_cz}
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenMethodology}
          className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline dark:text-teal-400"
        >
          <BookOpen className="h-3.5 w-3.5" />
          <span>Metodika výpočtu</span>
        </button>
      </div>

      {/* Faktické věty s přesnými čísly */}
      <ul className="mt-3 space-y-1 text-xs text-slate-700 dark:text-slate-300">
        {rating.explanations.map((sentence, idx) => (
          <li key={idx} className="flex items-start gap-1.5">
            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-600" />
            <span>{sentence}</span>
          </li>
        ))}
      </ul>

      {/* Vizuální lišty 4 složek */}
      {comp && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <MetricBar
            label="1. Pokles pod 180d medián (váha 45 %)"
            score={comp.median_score}
            sublabel={`180d medián: ${formatUnitCzk(comp.median_180d_unit_price_czk, baseUnit)}`}
          />
          <MetricBar
            label="2. Vzácnost ceny za 26 týdnů (váha 25 %)"
            score={comp.rarity_score}
            sublabel={`Výskyt v letácích: ${Math.round(comp.promo_weeks_ratio_26w * 26)} z 26 týdnů`}
          />
          <MetricBar
            label="3. Roční historický percentil (váha 20 %)"
            score={comp.percentile_score}
            sublabel={`12M minimum: ${formatUnitCzk(comp.min_365d_unit_price_czk, baseUnit)}`}
          />
          {comp.market_score !== null ? (
            <MetricBar
              label="4. Srovnání s ostatními řetězci (váha 10 %)"
              score={comp.market_score}
              sublabel={
                comp.other_chains_median_unit_price_czk
                  ? `Medián jinde: ${formatUnitCzk(comp.other_chains_median_unit_price_czk, baseUnit)}`
                  : 'Srovnání aktivních nabídek'
              }
            />
          ) : (
            <div className="rounded-lg border border-slate-200 bg-white p-2.5 text-xs dark:border-slate-700 dark:bg-slate-900">
              <p className="font-semibold text-slate-700 dark:text-slate-300">
                4. Srovnání s ostatními řetězci
              </p>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Produkt není tento týden v letáku jiného řetězce – zbylé 3 váhy byly
                proporcionálně přeškálovány na 100 %.
              </p>
            </div>
          )}
        </div>
      )}

      {comp?.sanity_cap_applied && (
        <p className="mt-3 flex items-center gap-1.5 rounded-lg bg-amber-50 px-3 py-1.5 text-[11px] font-medium text-amber-950 dark:bg-amber-950/50 dark:text-amber-200">
          <Info className="h-3.5 w-3.5 shrink-0" />
          <span>
            Aktivní ochranný strop (Sanity Cap): cena není nižší než 180denní medián,
            skóre je proto omezeno na max. 35 bodů.
          </span>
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
    <div className="rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-900">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-slate-800 dark:text-slate-200">{label}</span>
        <span className="font-bold tabular-nums text-teal-700 dark:text-teal-400">
          {clamped}/100
        </span>
      </div>
      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
        <div
          className="h-full rounded-full bg-teal-600 transition-all"
          style={{ width: `${clamped}%` }}
        />
      </div>
      <p className="mt-1 text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
        {sublabel}
      </p>
    </div>
  );
}
