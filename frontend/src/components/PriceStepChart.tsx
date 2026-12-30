import { LineChart, ScatterChart, type LineSeriesOption, type ScatterSeriesOption } from 'echarts/charts';
import {
  GridComponent,
  LegendComponent,
  MarkLineComponent,
  TooltipComponent,
  type GridComponentOption,
  type LegendComponentOption,
  type MarkLineComponentOption,
  type TooltipComponentOption,
} from 'echarts/components';
import * as echarts from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { Star } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../i18n/I18nContext';
import type {
  BaseUnit,
  PriceHistoryEvent,
  PriceZoneInfo,
  ShrinkflationEvent,
} from '../types';
import {
  formatBaseUnit,
  formatCzk,
  formatDateShort,
  formatPackageSize,
  formatUnitCzk,
} from '../utils/formatters';
import { triggerHaptic } from '../utils/tactile';
import { RubberBandStrip } from './MotionPrimitives';
import { SlidingSegmentedControl } from './TactileControls';

// Registrujeme pouze skutečně používané moduly ECharts (ušetří přes 800 kB v mobilní PWA)
echarts.use([
  LineChart,
  ScatterChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  MarkLineComponent,
  CanvasRenderer,
]);

type StepChartOption = echarts.ComposeOption<
  | LineSeriesOption
  | ScatterSeriesOption
  | GridComponentOption
  | TooltipComponentOption
  | LegendComponentOption
  | MarkLineComponentOption
>;

type PeriodKey = '1M' | '3M' | '6M' | '1R' | 'ALL';
type YAxisMode = 'unit' | 'package';

const PERIOD_DAYS: Record<Exclude<PeriodKey, 'ALL'>, number> = {
  '1M': 31,
  '3M': 92,
  '6M': 183,
  '1R': 365,
};

interface VariantSeriesData {
  sizeKey: string;
  label: string;
  stepPoints: [string, number][];
  latestUnitPrice: number;
  latestPackagePrice: number;
  latestValidFrom: string;
  color: string;
}

interface PriceStepChartProps {
  historyByZone: Record<string, PriceHistoryEvent[]>;
  selectedZoneId: string;
  onSelectZoneId: (zoneId: string) => void;
  zonesMap: Map<string, PriceZoneInfo>;
  baseUnit: BaseUnit;
  loyaltyMode: boolean;
  median180dUnitPrice: number | null;
  shrinkflationEvents: ShrinkflationEvent[];
  darkMode: boolean;
  amoledMode?: boolean;
  asOfDate: string;
}

function getEffectiveEventUnit(ev: PriceHistoryEvent, loyaltyMode: boolean): number {
  return loyaltyMode &&
    ev.loyalty_unit_price_czk !== null &&
    Number.isFinite(ev.loyalty_unit_price_czk)
    ? ev.loyalty_unit_price_czk
    : Number.isFinite(ev.unit_price_czk)
      ? ev.unit_price_czk
      : 0;
}

function getEffectiveEventPkg(ev: PriceHistoryEvent, loyaltyMode: boolean): number {
  return loyaltyMode &&
    ev.loyalty_price_czk !== null &&
    Number.isFinite(ev.loyalty_price_czk)
    ? ev.loyalty_price_czk
    : Number.isFinite(ev.price_czk)
      ? ev.price_czk
      : 0;
}

function makeSizeKey(ev: PriceHistoryEvent): string {
  const normSize = Number.isInteger(ev.package_size)
    ? String(ev.package_size)
    : ev.package_size.toFixed(1);
  return `${normSize}_${ev.package_unit}_${ev.is_per_100g ? 1 : 0}`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function PriceStepChart({
  historyByZone,
  selectedZoneId,
  onSelectZoneId,
  zonesMap,
  baseUnit,
  loyaltyMode,
  median180dUnitPrice,
  shrinkflationEvents,
  darkMode,
  amoledMode = false,
  asOfDate,
}: PriceStepChartProps) {
  const { lang, t } = useI18n();
  const chartContainerRef = useRef<HTMLDivElement | null>(null);
  const chartInstanceRef = useRef<echarts.ECharts | null>(null);

  const [period, setPeriod] = useState<PeriodKey>('6M');
  const [yAxisMode, setYAxisMode] = useState<YAxisMode>('unit');
  const [selectedSizeKey, setSelectedSizeKey] = useState<string>('ALL');

  const availableZones = useMemo(
    () => Object.keys(historyByZone).filter((z) => (historyByZone[z]?.length ?? 0) > 0),
    [historyByZone]
  );

  const activeZone = availableZones.includes(selectedZoneId)
    ? selectedZoneId
    : (availableZones[0] ?? selectedZoneId);

  useEffect(() => {
    setSelectedSizeKey('ALL');
  }, [activeZone]);

  const { variants, receiptPoints } = useMemo(() => {
    const rawEvents = historyByZone[activeZone] ?? [];
    const anchor = new Date(`${asOfDate.slice(0, 10)}T12:00:00Z`);
    const cutoffMs =
      period === 'ALL'
        ? 0
        : anchor.getTime() - PERIOD_DAYS[period] * 24 * 60 * 60 * 1000;

    const primaryColor = darkMode ? '#f5f5f5' : '#111111';
    const palette = [
      primaryColor,
      '#0284c7',
      '#059669',
      '#d97706',
      '#7c3aed',
      '#e11d48',
    ];

    const groupedBySize = new Map<
      string,
      { label: string; events: PriceHistoryEvent[] }
    >();
    const receipts: [string, number][] = [];

    const sortedAll = [...rawEvents].sort((a, b) =>
      a.valid_from.localeCompare(b.valid_from)
    );

    for (const ev of sortedAll) {
      const endIso = (ev.valid_to ?? asOfDate).slice(0, 10);
      const endMs = new Date(`${endIso}T12:00:00Z`).getTime();
      if (period !== 'ALL' && endMs < cutoffMs) {
        continue;
      }

      if (ev.price_type !== 'flyer_promo') {
        const val =
          yAxisMode === 'unit'
            ? getEffectiveEventUnit(ev, loyaltyMode)
            : getEffectiveEventPkg(ev, loyaltyMode);
        if (val > 0) {
          receipts.push([ev.valid_from.slice(0, 10), val]);
        }
        continue;
      }

      const key = makeSizeKey(ev);
      const label = formatPackageSize(
        ev.package_size,
        ev.package_unit,
        ev.is_per_100g,
        lang
      );
      const existing = groupedBySize.get(key);
      if (existing) {
        existing.events.push(ev);
      } else {
        groupedBySize.set(key, { label, events: [ev] });
      }
    }

    const builtVariants: VariantSeriesData[] = [];
    for (const [sizeKey, group] of groupedBySize.entries()) {
      const dedupByStart = new Map<
        string,
        {
          startIso: string;
          endIso: string;
          unitPrice: number;
          pkgPrice: number;
        }
      >();

      for (const ev of group.events) {
        const startIso = ev.valid_from.slice(0, 10);
        const endIso = (ev.valid_to ?? asOfDate).slice(0, 10);
        const unitPrice = getEffectiveEventUnit(ev, loyaltyMode);
        const pkgPrice = getEffectiveEventPkg(ev, loyaltyMode);
        if (unitPrice <= 0 || pkgPrice <= 0) continue;
        const prev = dedupByStart.get(startIso);
        if (!prev) {
          dedupByStart.set(startIso, { startIso, endIso, unitPrice, pkgPrice });
        } else {
          const keepPrice = unitPrice < prev.unitPrice;
          dedupByStart.set(startIso, {
            startIso,
            endIso: endIso > prev.endIso ? endIso : prev.endIso,
            unitPrice: keepPrice ? unitPrice : prev.unitPrice,
            pkgPrice: keepPrice ? pkgPrice : prev.pkgPrice,
          });
        }
      }

      const timeline = Array.from(dedupByStart.values()).sort((a, b) =>
        a.startIso.localeCompare(b.startIso)
      );
      if (timeline.length === 0) continue;

      const stepPoints: [string, number][] = [];
      for (const entry of timeline) {
        const val = yAxisMode === 'unit' ? entry.unitPrice : entry.pkgPrice;
        stepPoints.push([entry.startIso, val]);
        if (entry.endIso !== entry.startIso) {
          stepPoints.push([entry.endIso, val]);
        }
      }

      const latest = timeline[timeline.length - 1];
      builtVariants.push({
        sizeKey,
        label: group.label,
        stepPoints,
        latestUnitPrice: latest.unitPrice,
        latestPackagePrice: latest.pkgPrice,
        latestValidFrom: latest.startIso,
        color: primaryColor,
      });
    }

    builtVariants.sort((a, b) => a.latestUnitPrice - b.latestUnitPrice);
    builtVariants.forEach((v, idx) => {
      v.color = palette[idx % palette.length];
    });

    return { variants: builtVariants, receiptPoints: receipts };
  }, [activeZone, asOfDate, darkMode, historyByZone, lang, loyaltyMode, period, yAxisMode]);

  const effectiveSizeKey =
    selectedSizeKey !== 'ALL' && variants.some((v) => v.sizeKey === selectedSizeKey)
      ? selectedSizeKey
      : 'ALL';

  const visibleVariants = useMemo(
    () =>
      effectiveSizeKey === 'ALL'
        ? variants
        : variants.filter((v) => v.sizeKey === effectiveSizeKey),
    [effectiveSizeKey, variants]
  );

  const hasChartData = visibleVariants.length > 0 || receiptPoints.length > 0;

  const bestVariantSummary = useMemo(() => {
    if (variants.length < 2) return null;
    const best = variants[0];
    const worst = variants[variants.length - 1];
    const savingsPct =
      worst.latestUnitPrice > 0
        ? Math.round(
            ((worst.latestUnitPrice - best.latestUnitPrice) / worst.latestUnitPrice) *
              100
          )
        : 0;
    return { best, worst, savingsPct };
  }, [variants]);

  const zoneShrinkEvents = useMemo(
    () => shrinkflationEvents.filter((s) => s.price_zone_id === activeZone),
    [activeZone, shrinkflationEvents]
  );

  useEffect(() => {
    const el = chartContainerRef.current;
    if (!el || !hasChartData) return;

    const chart = echarts.init(el);
    chartInstanceRef.current = chart;

    const observer = new ResizeObserver(() => {
      chart.resize();
    });
    observer.observe(el);

    return () => {
      observer.disconnect();
      chart.dispose();
      chartInstanceRef.current = null;
    };
  }, [hasChartData]);

  useEffect(() => {
    const chart = chartInstanceRef.current;
    if (!chart || !hasChartData) return;

    const textColor = darkMode ? '#a3a3a3' : '#525252';
    const gridColor = darkMode ? (amoledMode ? '#1c1c1c' : '#222222') : '#efefef';
    const medianColor = darkMode ? '#737373' : '#8a8a8a';
    const receiptColor = '#d97706';
    const tooltipBg = darkMode ? (amoledMode ? '#090909' : '#141414') : '#ffffff';
    const tooltipBorder = darkMode ? (amoledMode ? '#262626' : '#2e2e2e') : '#e5e5e5';

    const markLineData: Record<string, unknown>[] = [];
    if (yAxisMode === 'unit' && median180dUnitPrice && median180dUnitPrice > 0) {
      markLineData.push({
        yAxis: median180dUnitPrice,
        name: t.chartMedianLabel,
        lineStyle: { color: medianColor, type: 'dashed', width: 1.4 },
        label: {
          position: 'insideEndTop',
          distance: 4,
          formatter: `${t.chartMedianLabel}: ${formatUnitCzk(median180dUnitPrice, baseUnit, lang)}`,
          color: textColor,
          fontSize: 10,
          backgroundColor: darkMode
            ? amoledMode
              ? 'rgba(0, 0, 0, 0.90)'
              : 'rgba(20, 20, 20, 0.88)'
            : 'rgba(255, 255, 255, 0.92)',
          padding: [2, 5],
          borderRadius: 4,
        },
      });
    }

    for (const sh of zoneShrinkEvents) {
      markLineData.push({
        xAxis: sh.new_valid_from,
        name: t.chartShrinkLabel,
        lineStyle: { color: '#b45309', type: 'dotted', width: 1.6 },
        label: { show: false },
      });
    }

    const currency = lang === 'en' ? 'CZK' : 'Kč';
    const unitLabel = formatBaseUnit(baseUnit, lang);
    const unitSuffix = yAxisMode === 'unit' ? `${currency}/${unitLabel}` : currency;
    const singleSeriesVisible = visibleVariants.length === 1;

    const lineSeries: LineSeriesOption[] = visibleVariants.map((variant, idx) => ({
      name:
        variants.length > 1
          ? variant.label
          : loyaltyMode
            ? t.chartSeriesFlyerLoyalty
            : t.chartSeriesFlyer,
      type: 'line',
      step: 'end',
      showSymbol: true,
      symbolSize: 6,
      lineStyle: { width: singleSeriesVisible ? 2.2 : 2, color: variant.color },
      itemStyle: { color: variant.color },
      areaStyle: singleSeriesVisible
        ? {
            color: darkMode
              ? 'rgba(245, 245, 245, 0.06)'
              : 'rgba(17, 17, 17, 0.05)',
          }
        : undefined,
      data: variant.stepPoints,
      markLine:
        idx === 0 && markLineData.length > 0
          ? {
              silent: true,
              symbol: 'none',
              data: markLineData as never,
            }
          : undefined,
    }));

    const option: StepChartOption = {
      animationDuration: 220,
      // containLabel: true zabraňuje ořezu 4ciferných jednotkových cen (např. 2 700 Kč/kg)
      grid: { left: 8, right: 14, top: 18, bottom: 22, containLabel: true },
      tooltip: {
        trigger: 'axis',
        confine: true,
        backgroundColor: tooltipBg,
        borderColor: tooltipBorder,
        textStyle: { color: darkMode ? '#f5f5f5' : '#111111', fontSize: 12 },
        formatter: (params: unknown) => {
          const items = Array.isArray(params) ? params : [params];
          if (items.length === 0) return '';
          const first = items[0] as { axisValue?: string };
          const dateLabel = first.axisValue
            ? escapeHtml(formatDateShort(String(first.axisValue), lang))
            : '';
          const lines = items.map((entry) => {
            const e = entry as {
              seriesName?: string;
              data?: [string, number];
              color?: string;
            };
            const val = Array.isArray(e.data) ? e.data[1] : 0;
            const formatted = escapeHtml(
              yAxisMode === 'unit'
                ? formatUnitCzk(val, baseUnit, lang)
                : formatCzk(val, lang)
            );
            const safeSeries = escapeHtml(String(e.seriesName ?? ''));
            const safeColor = escapeHtml(String(e.color ?? '#525252'));
            return `<div><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${safeColor};margin-right:6px;"></span>${safeSeries}: <strong>${formatted}</strong></div>`;
          });
          return `<div style="font-weight:700;margin-bottom:4px;">${dateLabel}</div>${lines.join('')}`;
        },
      },
      legend: { show: false },
      xAxis: {
        type: 'time',
        // minInterval = 1 den zabraňuje duplicitním datumům u krátké historie (1–2 záznamy)
        minInterval: 24 * 3600 * 1000,
        axisLabel: {
          color: textColor,
          fontSize: 11,
          hideOverlap: true,
          formatter: lang === 'en' ? '{M}/{d}' : '{d}. {M}.',
        },
        axisLine: { lineStyle: { color: gridColor } },
        splitLine: { show: false },
      },
      yAxis: {
        type: 'value',
        scale: true,
        boundaryGap: ['10%', '16%'],
        axisLabel: {
          color: textColor,
          fontSize: 11,
          formatter: (val: number) => `${Math.round(val)}\u00A0${unitSuffix}`,
        },
        splitLine: { lineStyle: { color: gridColor } },
      },
      series: [
        ...lineSeries,
        ...(receiptPoints.length > 0
          ? [
              {
                name: t.chartSeriesReceipt,
                type: 'scatter' as const,
                symbol: 'diamond',
                symbolSize: 10,
                itemStyle: { color: receiptColor },
                data: receiptPoints,
              },
            ]
          : []),
      ],
    };

    chart.setOption(option, { notMerge: true });
  }, [
    amoledMode,
    baseUnit,
    darkMode,
    hasChartData,
    lang,
    loyaltyMode,
    median180dUnitPrice,
    receiptPoints,
    t,
    variants.length,
    visibleVariants,
    yAxisMode,
    zoneShrinkEvents,
  ]);

  const currencyShort = lang === 'en' ? 'CZK' : 'Kč';

  return (
    <div className="space-y-3 rounded-xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#141414]">
      {/* Ovládací lišta grafu: Zóna + Osa Y + Období */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {availableZones.length > 1 && (
            <select
              value={activeZone}
              onChange={(e) => {
                triggerHaptic(6);
                onSelectZoneId(e.target.value);
              }}
              aria-label={t.chartZoneAria}
              className="min-h-[38px] max-w-full rounded-lg border border-neutral-200 bg-neutral-50 px-2.5 py-1 text-xs font-medium text-neutral-700 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200"
            >
              {availableZones.map((zId) => (
                <option key={zId} value={zId}>
                  {zonesMap.get(zId)?.zone_name ?? zId}
                </option>
              ))}
            </select>
          )}

          <SlidingSegmentedControl<YAxisMode>
            ariaLabel={t.chartAxisUnit}
            value={yAxisMode}
            onChange={setYAxisMode}
            options={[
              {
                value: 'unit',
                label: `${currencyShort}/${formatBaseUnit(baseUnit, lang)}`,
                ariaLabel: `${t.chartAxisUnit} (${currencyShort}/${formatBaseUnit(baseUnit, lang)})`,
              },
              {
                value: 'package',
                label: t.chartAxisPackage,
              },
            ]}
          />
        </div>

        <SlidingSegmentedControl<PeriodKey>
          ariaLabel={t.chartHeading}
          value={period}
          onChange={setPeriod}
          tone="contrast"
          className="w-full sm:w-auto"
          options={(['1M', '3M', '6M', '1R', 'ALL'] as PeriodKey[]).map((key) => ({
            value: key,
            label: (
              <span className="font-mono text-[11px] font-semibold">
                {key === 'ALL' ? t.chartPeriodAll : key === '1R' ? t.chartPeriod1Y : key}
              </span>
            ),
          }))}
        />
      </div>

      {/* Faktické zvýraznění nejvýhodnějšího balení + RubberBand výběr velikostí */}
      {bestVariantSummary && (
        <div className="space-y-2 rounded-lg border border-emerald-200/80 bg-emerald-50/70 p-3 dark:border-emerald-900/60 dark:bg-emerald-950/30">
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-emerald-900 dark:text-emerald-200">
            <Star className="h-3.5 w-3.5 shrink-0 fill-emerald-600 text-emerald-600 dark:fill-emerald-400 dark:text-emerald-400" />
            <span className="font-semibold">{t.bestValuePackPrefix}</span>
            <span className="font-bold">{bestVariantSummary.best.label}</span>
            <span className="font-mono font-semibold tabular-nums">
              ({formatUnitCzk(bestVariantSummary.best.latestUnitPrice, baseUnit, lang)})
            </span>
            {bestVariantSummary.savingsPct >= 3 && (
              <span className="text-emerald-800/90 dark:text-emerald-300/90">
                ·{' '}
                {t.bestValueLessPerUnit
                  .replace('{pct}', String(bestVariantSummary.savingsPct))
                  .replace('{unit}', formatBaseUnit(baseUnit, lang))
                  .replace('{other}', bestVariantSummary.worst.label)}
              </span>
            )}
          </div>

          <RubberBandStrip innerClassName="gap-1.5 pb-0.5">
            <button
              type="button"
              onClick={() => {
                triggerHaptic(6);
                setSelectedSizeKey('ALL');
              }}
              className={`tactile-press min-h-[36px] shrink-0 rounded-full border px-3 py-1 text-[11px] font-medium ${
                effectiveSizeKey === 'ALL'
                  ? 'border-neutral-950 bg-neutral-950 text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-950'
                  : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-400 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300'
              }`}
            >
              {t.chartAllVariantsLabel} ({variants.length})
            </button>
            {variants.map((variant, idx) => {
              const isSelected = effectiveSizeKey === variant.sizeKey;
              return (
                <button
                  key={variant.sizeKey}
                  type="button"
                  onClick={() => {
                    triggerHaptic(6);
                    setSelectedSizeKey(isSelected ? 'ALL' : variant.sizeKey);
                  }}
                  className={`tactile-press inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium ${
                    isSelected
                      ? 'border-neutral-950 bg-neutral-950 text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-950'
                      : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-400 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300'
                  }`}
                >
                  <span
                    className="inline-block h-2 w-2 rounded-full"
                    style={{ backgroundColor: variant.color }}
                  />
                  <span className="font-semibold">
                    {variant.label}
                    {idx === 0 ? ' ★' : ''}
                  </span>
                  <span className="font-mono text-[10px] tabular-nums opacity-80">
                    {formatUnitCzk(variant.latestUnitPrice, baseUnit, lang)}
                  </span>
                </button>
              );
            })}
          </RubberBandStrip>
        </div>
      )}

      {/* Responzivní legenda mimo plátno grafu – nikdy nepřekrývá body ani osu Y */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-neutral-600 dark:text-neutral-400">
        {variants.length <= 1 && (
          <span className="inline-flex items-center gap-1.5">
            <span className="relative flex h-2.5 w-4 items-center justify-center">
              <span className="h-0.5 w-full bg-neutral-950 dark:bg-neutral-100" />
              <span className="absolute h-2 w-2 rounded-full border-[1.5px] border-neutral-950 bg-white dark:border-neutral-100 dark:bg-[#141414]" />
            </span>
            <span>{loyaltyMode ? t.chartSeriesFlyerLoyalty : t.chartSeriesFlyer}</span>
          </span>
        )}

        {receiptPoints.length > 0 && (
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rotate-45 bg-amber-600" />
            <span>{t.chartSeriesReceipt}</span>
          </span>
        )}

        {yAxisMode === 'unit' && median180dUnitPrice && median180dUnitPrice > 0 && (
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-4 border-t-[1.5px] border-dashed border-neutral-500 dark:border-neutral-400" />
            <span>
              {t.chartMedianLabel}:{' '}
              <span className="font-mono">
                {formatUnitCzk(median180dUnitPrice, baseUnit, lang)}
              </span>
            </span>
          </span>
        )}

        {zoneShrinkEvents.map((sh) => (
          <span
            key={`${sh.new_valid_from}-${sh.old_package_size}-${sh.new_package_size}`}
            className="inline-flex items-center gap-1 rounded-full border border-amber-300/80 bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-900 dark:border-amber-800/80 dark:bg-amber-950/50 dark:text-amber-200"
          >
            <span className="inline-block h-2 w-0.5 rounded bg-amber-600" />
            <span>
              {t.chartShrinkLabel}:{' '}
              {formatPackageSize(sh.old_package_size, sh.package_unit, false, lang)} →{' '}
              {formatPackageSize(sh.new_package_size, sh.package_unit, false, lang)} (
              {formatDateShort(sh.new_valid_from, lang)})
            </span>
          </span>
        ))}
      </div>

      {hasChartData ? (
        <div
          ref={chartContainerRef}
          className="h-60 w-full sm:h-64"
          aria-label={t.chartContainerAria}
        />
      ) : (
        <div className="flex h-48 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-neutral-200 bg-neutral-50/70 px-4 text-center text-xs text-neutral-600 dark:border-neutral-800 dark:bg-neutral-900/40 dark:text-neutral-400">
          <p>{t.chartNoDataInPeriod}</p>
          {period !== 'ALL' && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic(6);
                setPeriod('ALL');
              }}
              className="tactile-press min-h-[36px] rounded-lg border border-neutral-300 bg-white px-3 text-xs font-semibold text-neutral-800 hover:border-neutral-500 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
            >
              {t.chartShowAllBtn}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
