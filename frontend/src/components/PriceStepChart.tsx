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
  formatUnitCzk,
} from '../utils/formatters';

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
  asOfDate: string;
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
  asOfDate,
}: PriceStepChartProps) {
  const { lang, t } = useI18n();
  const chartContainerRef = useRef<HTMLDivElement | null>(null);
  const chartInstanceRef = useRef<echarts.ECharts | null>(null);

  const [period, setPeriod] = useState<PeriodKey>('6M');
  const [yAxisMode, setYAxisMode] = useState<YAxisMode>('unit');

  const availableZones = useMemo(
    () => Object.keys(historyByZone).filter((z) => (historyByZone[z]?.length ?? 0) > 0),
    [historyByZone]
  );

  const activeZone = availableZones.includes(selectedZoneId)
    ? selectedZoneId
    : (availableZones[0] ?? selectedZoneId);

  const filteredData = useMemo(() => {
    const rawEvents = historyByZone[activeZone] ?? [];
    const anchor = new Date(`${asOfDate.slice(0, 10)}T12:00:00Z`);
    const cutoffMs =
      period === 'ALL'
        ? 0
        : anchor.getTime() - PERIOD_DAYS[period] * 24 * 60 * 60 * 1000;

    const stepPoints: [string, number][] = [];
    const receiptPoints: [string, number][] = [];

    const sorted = [...rawEvents].sort((a, b) =>
      a.valid_from.localeCompare(b.valid_from)
    );

    for (const ev of sorted) {
      const endIso = (ev.valid_to ?? asOfDate).slice(0, 10);
      const endMs = new Date(`${endIso}T12:00:00Z`).getTime();
      if (period !== 'ALL' && endMs < cutoffMs) {
        continue;
      }

      const val =
        yAxisMode === 'unit'
          ? loyaltyMode && ev.loyalty_unit_price_czk !== null
            ? ev.loyalty_unit_price_czk
            : ev.unit_price_czk
          : loyaltyMode && ev.loyalty_price_czk !== null
            ? ev.loyalty_price_czk
            : ev.price_czk;

      const startIso = ev.valid_from.slice(0, 10);
      if (ev.price_type === 'flyer_promo') {
        stepPoints.push([startIso, val]);
        if (endIso !== startIso) {
          stepPoints.push([endIso, val]);
        }
      } else {
        receiptPoints.push([startIso, val]);
      }
    }

    return { stepPoints, receiptPoints };
  }, [activeZone, asOfDate, historyByZone, loyaltyMode, period, yAxisMode]);

  const zoneShrinkEvents = useMemo(
    () => shrinkflationEvents.filter((s) => s.price_zone_id === activeZone),
    [activeZone, shrinkflationEvents]
  );

  useEffect(() => {
    const el = chartContainerRef.current;
    if (!el) return;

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
  }, []);

  useEffect(() => {
    const chart = chartInstanceRef.current;
    if (!chart) return;

    const textColor = darkMode ? '#a3a3a3' : '#525252';
    const gridColor = darkMode ? '#222222' : '#efefef';
    const primaryLineColor = darkMode ? '#f5f5f5' : '#111111';
    const medianColor = darkMode ? '#737373' : '#8a8a8a';
    const receiptColor = '#d97706';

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
          backgroundColor: darkMode ? 'rgba(20, 20, 20, 0.88)' : 'rgba(255, 255, 255, 0.90)',
          padding: [2, 5],
          borderRadius: 4,
        },
      });
    }

    for (const sh of zoneShrinkEvents) {
      const shUnit = lang === 'en' && sh.package_unit === 'ks' ? 'pcs' : sh.package_unit;
      markLineData.push({
        xAxis: sh.new_valid_from,
        name: t.chartShrinkLabel,
        lineStyle: { color: '#b45309', type: 'dotted', width: 1.5 },
        label: {
          position: 'insideStartTop',
          formatter: `${sh.old_package_size} -> ${sh.new_package_size} ${shUnit}`,
          color: darkMode ? '#fcd34d' : '#92400e',
          fontSize: 10,
        },
      });
    }

    const currency = lang === 'en' ? 'CZK' : 'Kč';
    const unitLabel = formatBaseUnit(baseUnit, lang);
    const unitSuffix = yAxisMode === 'unit' ? `${currency}/${unitLabel}` : currency;

    const option: StepChartOption = {
      animationDuration: 220,
      grid: { left: 64, right: 14, top: 16, bottom: 26 },
      tooltip: {
        trigger: 'axis',
        confine: true,
        backgroundColor: darkMode ? '#141414' : '#ffffff',
        borderColor: darkMode ? '#2e2e2e' : '#e5e5e5',
        textStyle: { color: darkMode ? '#f5f5f5' : '#111111', fontSize: 12 },
        formatter: (params: unknown) => {
          const items = Array.isArray(params) ? params : [params];
          if (items.length === 0) return '';
          const first = items[0] as { axisValue?: string };
          const dateLabel = first.axisValue
            ? formatDateShort(String(first.axisValue), lang)
            : '';
          const lines = items.map((entry) => {
            const e = entry as {
              seriesName?: string;
              data?: [string, number];
              color?: string;
            };
            const val = Array.isArray(e.data) ? e.data[1] : 0;
            const formatted =
              yAxisMode === 'unit'
                ? formatUnitCzk(val, baseUnit, lang)
                : formatCzk(val, lang);
            return `<div><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${e.color};margin-right:6px;"></span>${e.seriesName}: <strong>${formatted}</strong></div>`;
          });
          return `<div style="font-weight:700;margin-bottom:4px;">${dateLabel}</div>${lines.join('')}`;
        },
      },
      // Legenda je vykreslena jako nativní responzivní HTML nad grafem, takže se na mobilu nikdy nepřekrývá s body ani osou Y
      legend: { show: false },
      xAxis: {
        type: 'time',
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
        boundaryGap: ['8%', '14%'],
        axisLabel: {
          color: textColor,
          fontSize: 11,
          formatter: (val: number) => `${Math.round(val)} ${unitSuffix}`,
        },
        splitLine: { lineStyle: { color: gridColor } },
      },
      series: [
        {
          name: loyaltyMode ? t.chartSeriesFlyerLoyalty : t.chartSeriesFlyer,
          type: 'line',
          step: 'end',
          showSymbol: true,
          symbolSize: 6,
          lineStyle: { width: 2.2, color: primaryLineColor },
          itemStyle: { color: primaryLineColor },
          areaStyle: {
            color: darkMode ? 'rgba(245, 245, 245, 0.06)' : 'rgba(17, 17, 17, 0.05)',
          },
          data: filteredData.stepPoints,
          markLine:
            markLineData.length > 0
              ? {
                  silent: true,
                  symbol: 'none',
                  data: markLineData as never,
                }
              : undefined,
        },
        ...(filteredData.receiptPoints.length > 0
          ? [
              {
                name: t.chartSeriesReceipt,
                type: 'scatter' as const,
                symbol: 'diamond',
                symbolSize: 10,
                itemStyle: { color: receiptColor },
                data: filteredData.receiptPoints,
              },
            ]
          : []),
      ],
    };

    chart.setOption(option, { notMerge: true });
  }, [
    baseUnit,
    darkMode,
    filteredData,
    lang,
    loyaltyMode,
    median180dUnitPrice,
    t,
    yAxisMode,
    zoneShrinkEvents,
  ]);

  const currencyShort = lang === 'en' ? 'CZK' : 'Kč';

  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#141414]">
      {/* Ovládací lišta grafu: Zóna + Osa Y + Období */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {availableZones.length > 1 && (
            <select
              value={activeZone}
              onChange={(e) => onSelectZoneId(e.target.value)}
              aria-label={t.chartZoneAria}
              className="max-w-full rounded-lg border border-neutral-200 bg-neutral-50 px-2.5 py-1 text-xs font-medium text-neutral-700 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200"
            >
              {availableZones.map((zId) => (
                <option key={zId} value={zId}>
                  {zonesMap.get(zId)?.zone_name ?? zId}
                </option>
              ))}
            </select>
          )}

          <div className="inline-flex rounded-lg border border-neutral-200 bg-neutral-100/80 p-0.5 dark:border-neutral-800 dark:bg-neutral-900">
            <button
              type="button"
              onClick={() => setYAxisMode('unit')}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                yAxisMode === 'unit'
                  ? 'bg-white text-neutral-950 shadow-sm dark:bg-neutral-800 dark:text-white'
                  : 'text-neutral-500 dark:text-neutral-400'
              }`}
            >
              {t.chartAxisUnit} ({currencyShort}/{formatBaseUnit(baseUnit, lang)})
            </button>
            <button
              type="button"
              onClick={() => setYAxisMode('package')}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                yAxisMode === 'package'
                  ? 'bg-white text-neutral-950 shadow-sm dark:bg-neutral-800 dark:text-white'
                  : 'text-neutral-500 dark:text-neutral-400'
              }`}
            >
              {t.chartAxisPackage}
            </button>
          </div>
        </div>

        <div className="inline-flex rounded-lg border border-neutral-200 bg-neutral-100/80 p-0.5 dark:border-neutral-800 dark:bg-neutral-900">
          {(['1M', '3M', '6M', '1R', 'ALL'] as PeriodKey[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setPeriod(key)}
              className={`rounded-md px-2 py-1 font-mono text-xs font-semibold transition ${
                period === key
                  ? 'bg-neutral-950 text-white dark:bg-neutral-100 dark:text-neutral-950'
                  : 'text-neutral-500 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white'
              }`}
            >
              {key === 'ALL' ? t.chartPeriodAll : key === '1R' ? t.chartPeriod1Y : key}
            </button>
          ))}
        </div>
      </div>

      {/* Responzivní legenda mimo plátno grafu – nikdy nepřekrývá body ani osu Y */}
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-neutral-600 dark:text-neutral-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="relative flex h-2.5 w-4 items-center justify-center">
            <span className="h-0.5 w-full bg-neutral-950 dark:bg-neutral-100" />
            <span className="absolute h-2 w-2 rounded-full border-[1.5px] border-neutral-950 bg-white dark:border-neutral-100 dark:bg-[#141414]" />
          </span>
          <span>{loyaltyMode ? t.chartSeriesFlyerLoyalty : t.chartSeriesFlyer}</span>
        </span>

        {filteredData.receiptPoints.length > 0 && (
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rotate-45 bg-amber-600" />
            <span>{t.chartSeriesReceipt}</span>
          </span>
        )}

        {yAxisMode === 'unit' && median180dUnitPrice && median180dUnitPrice > 0 && (
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-4 border-t-[1.5px] border-dashed border-neutral-400 dark:border-neutral-500" />
            <span>
              {t.chartMedianLabel}:{' '}
              <span className="font-mono">
                {formatUnitCzk(median180dUnitPrice, baseUnit, lang)}
              </span>
            </span>
          </span>
        )}
      </div>

      <div
        ref={chartContainerRef}
        className="h-60 w-full sm:h-64"
        aria-label={t.chartContainerAria}
      />
    </div>
  );
}
