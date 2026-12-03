'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import { PriceForecastResponse } from '@goldpulse/types';
import { formatCurrencyVND } from '@/lib/formatters';
import { GOLD_SYMBOL_OPTIONS } from '@/lib/market-constants';
import { fetchWithCache, getCachedData, prefetchJson } from '@/lib/client-cache';
import { usePreferences } from './preferences-provider';
import {
  Brain,
  Sparkles,
  TrendingUp,
  Info,
  Loader2,
  Sliders,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';

interface ForecastChartDatum {
  date: string;
  actualPrice: number | null;
  forecastPrice: number | null;
  lowerBound: number | null;
  upperBound: number | null;
  confidenceRange: [number, number] | null;
  type: 'historical' | 'forecast';
}

interface ForecastTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: ForecastChartDatum }>;
  label?: string;
}

const FORECAST_SYMBOLS = GOLD_SYMBOL_OPTIONS;

export function AiForecastPanel() {
  const { t, locale, isDark } = usePreferences();
  const [symbol, setSymbol] = useState('SJC_1L');
  const [days, setDays] = useState(5);
  const initialForecastUrl = '/api/forecast?symbol=SJC_1L&days=5';
  const [forecastData, setForecastData] = useState<PriceForecastResponse | null>(() => {
    const cached = getCachedData<PriceForecastResponse>(initialForecastUrl);
    return cached?.data?.success ? cached.data : null;
  });
  const [loading, setLoading] = useState(() => {
    const cached = getCachedData<PriceForecastResponse>(initialForecastUrl);
    return !cached?.data?.success;
  });
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const url = `/api/forecast?symbol=${symbol}&days=${days}`;
    const forceRefresh = reloadKey > 0;
    const cached = !forceRefresh ? getCachedData<PriceForecastResponse>(url) : null;

    if (cached?.data?.success) {
      setForecastData(cached.data);
      setError(null);
      setLoading(false);
      if (cached.isFresh) {
        return () => controller.abort();
      }
    } else {
      setLoading(true);
      setError(null);
    }

    async function loadForecast() {
      try {
        const json = await fetchWithCache<PriceForecastResponse>(url, {
          ttlMs: 60_000,
          forceRefresh,
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        if (json.success) {
          setForecastData(json);
        } else {
          setError(t.aiForecast.errorLoad);
        }
      } catch (err) {
        if (controller.signal.aborted || (err as Error).name === 'AbortError') return;
        console.error('Lỗi khi tải dự báo AI:', err);
        setError(t.aiForecast.errorConnect);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadForecast();
    return () => {
      controller.abort();
    };
  }, [symbol, days, reloadKey, t.aiForecast.errorConnect, t.aiForecast.errorLoad]);

  // Chuẩn bị dữ liệu hiển thị nối liền giữa quá khứ và tương lai
  const chartData = React.useMemo(() => {
    if (!forecastData) return [];

    const result: ForecastChartDatum[] = [];
    const hist = forecastData.historicalPoints.slice(-14);

    hist.forEach((p, idx) => {
      const isLast = idx === hist.length - 1;
      result.push({
        date: p.timestamp,
        actualPrice: p.sellPrice,
        forecastPrice: isLast ? p.sellPrice : null,
        lowerBound: isLast ? p.sellPrice : null,
        upperBound: isLast ? p.sellPrice : null,
        confidenceRange: isLast ? [p.sellPrice, p.sellPrice] : null,
        type: 'historical',
      });
    });

    forecastData.forecastPoints.forEach((p) => {
      result.push({
        date: p.timestamp,
        actualPrice: null,
        forecastPrice: p.forecastPrice,
        lowerBound: p.lowerBound,
        upperBound: p.upperBound,
        confidenceRange: [p.lowerBound, p.upperBound],
        type: 'forecast',
      });
    });

    return result;
  }, [forecastData]);

  const indicators = forecastData?.indicators || {
    rsi: 50,
    sma7: 0,
    sma20: 0,
    trendSignal: 'NEUTRAL',
    signalReason: t.aiForecast.loadingCalc,
    volatility: 0,
  };

  const isAccumulate = indicators.trendSignal === 'ACCUMULATE';
  const isTakeProfit = indicators.trendSignal === 'TAKE_PROFIT';

  const formatXAxis = (tickItem: string) => {
    try {
      const d = new Date(tickItem);
      return `${d.getDate()}/${d.getMonth() + 1}`;
    } catch {
      return tickItem;
    }
  };

  const CustomForecastTooltip = ({ active, payload, label }: ForecastTooltipProps) => {
    if (active && payload && payload.length && label) {
      const date = new Date(label);
      const formattedDate = `${date.getDate()}/${date.getMonth() + 1}/${date.getFullYear()}`;
      const item = payload[0]?.payload;
      if (!item) return null;

      return (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-3 rounded-xl shadow-lg text-xs space-y-1.5 font-sans">
          <div className="flex items-center justify-between text-[11px] pb-1 border-b border-slate-100 dark:border-slate-800 gap-2">
            <span className="font-semibold text-slate-600 dark:text-slate-300">{formattedDate}</span>
            <span
              className={`px-1.5 py-0.5 rounded font-bold uppercase text-[9px] ${
                item.type === 'forecast'
                  ? 'bg-purple-50 dark:bg-purple-500/20 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-500/30'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              {item.type === 'forecast' ? t.aiForecast.tooltipForecast : t.aiForecast.tooltipActual}
            </span>
          </div>

          {item.actualPrice !== null && (
            <p className="font-mono text-slate-800 dark:text-slate-200">
              {t.aiForecast.tooltipActualPrice} <strong>{item.actualPrice.toFixed(2)}</strong>{' '}
              {t.common.millionPerTael}
            </p>
          )}

          {item.type === 'forecast' && item.forecastPrice !== null && (
            <>
              <p className="font-mono text-purple-700 dark:text-purple-300 font-bold">
                {t.aiForecast.tooltipExpected} <strong>{item.forecastPrice.toFixed(2)}</strong>{' '}
                {t.common.millionPerTael}
              </p>
              <p className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                {t.aiForecast.tooltipBand95} {item.lowerBound?.toFixed(2)} — {item.upperBound?.toFixed(2)}{' '}
                {t.common.millionShort}
              </p>
            </>
          )}
        </div>
      );
    }
    return null;
  };

  const gridStroke = isDark ? '#1E293B' : '#F1F5F9';
  const axisStroke = isDark ? '#334155' : '#E2E8F0';
  const tickStroke = isDark ? '#94A3B8' : '#64748B';

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-6 shadow-xs mb-8 transition-colors">
      {/* Header Panel */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-6 border-b border-slate-100 dark:border-slate-800 gap-4">
        <div className="flex items-start space-x-3">
          <div className="w-10 h-10 rounded-xl bg-purple-50 dark:bg-purple-500/15 border border-purple-100 dark:border-purple-500/30 flex items-center justify-center text-purple-600 dark:text-purple-400 shadow-2xs mt-0.5 shrink-0">
            <Brain className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center flex-wrap gap-2">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                {t.aiForecast.title}
              </h2>
              <span className="inline-flex items-center text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-purple-50 dark:bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-500/30">
                <Sparkles className="w-3 h-3 mr-1" />
                {t.aiForecast.badge}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {t.aiForecast.subtitle}
            </p>
          </div>
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label={t.aiForecast.symbolAria}
            value={symbol}
            onChange={(e) => setSymbol(e.target.value)}
            className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold rounded-xl px-3 py-1.5 focus:outline-none focus:border-purple-500 shadow-2xs"
          >
            {FORECAST_SYMBOLS.map((s) => (
              <option key={s.symbol} value={s.symbol}>
                {locale === 'en' ? s.labelEn : s.label}
              </option>
            ))}
          </select>

          <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 p-0.5 text-xs">
            {[3, 5, 7].map((d) => (
              <button
                key={d}
                type="button"
                onMouseEnter={() => void prefetchJson(`/api/forecast?symbol=${symbol}&days=${d}`)}
                onClick={() => setDays(d)}
                className={`px-3 py-1 rounded-lg font-semibold transition-all ${
                  days === d
                    ? 'bg-purple-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {d} {t.aiForecast.daySuffix}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Indicator Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 my-6">
        {/* Card 1: AI Market Signal */}
        <div className="p-4 rounded-xl border bg-slate-50/60 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700/80 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-semibold uppercase tracking-wider">
            <span>{t.aiForecast.actionSignal}</span>
            <Sliders className="w-3.5 h-3.5 text-slate-400" />
          </div>
          <div className="my-2">
            <span
              className={`inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-bold border ${
                isAccumulate
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                  : isTakeProfit
                  ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-500/30'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600'
              }`}
            >
              {isAccumulate && <CheckCircle2 className="w-4 h-4 mr-1.5 text-emerald-600 dark:text-emerald-400" />}
              {isTakeProfit && <TrendingUp className="w-4 h-4 mr-1.5 text-amber-600 dark:text-amber-400" />}
              {!isAccumulate && !isTakeProfit && <Info className="w-4 h-4 mr-1.5 text-slate-500 dark:text-slate-400" />}
              {isAccumulate
                ? t.aiForecast.recAccumulate
                : isTakeProfit
                ? t.aiForecast.recTakeProfit
                : t.aiForecast.recNeutral}
            </span>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
            {indicators.signalReason}
          </div>
        </div>

        {/* Card 2: RSI 14 Days Gauge */}
        <div className="p-4 rounded-xl border bg-slate-50/60 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700/80 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-semibold uppercase tracking-wider">
            <span>{t.aiForecast.rsiLabel}</span>
            <span className="font-mono font-bold text-slate-800 dark:text-white text-sm">
              {indicators.rsi}
            </span>
          </div>
          {/* Progress bar */}
          <div className="my-3">
            <div className="w-full bg-slate-200 dark:bg-slate-700 h-2 rounded-full overflow-hidden relative">
              <div
                className={`h-full transition-all duration-500 ${
                  indicators.rsi > 70
                    ? 'bg-rose-500'
                    : indicators.rsi < 35
                    ? 'bg-emerald-500'
                    : 'bg-purple-500'
                }`}
                style={{ width: `${Math.min(100, Math.max(0, indicators.rsi))}%` }}
              ></div>
            </div>
            <div className="flex justify-between text-[10px] text-slate-400 dark:text-slate-500 font-mono mt-1">
              <span>{t.aiForecast.oversold}</span>
              <span>{t.aiForecast.balanced}</span>
              <span>{t.aiForecast.overbought}</span>
            </div>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {indicators.rsi < 35
              ? t.aiForecast.rsiLowDesc
              : indicators.rsi > 70
              ? t.aiForecast.rsiHighDesc
              : t.aiForecast.rsiNormalDesc}
          </div>
        </div>

        {/* Card 3: Moving Averages & Volatility */}
        <div className="p-4 rounded-xl border bg-slate-50/60 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700/80 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-semibold uppercase tracking-wider">
            <span>{t.aiForecast.smaTitle}</span>
            <span className="text-[11px] text-slate-400 dark:text-slate-500 font-mono">
              {t.aiForecast.volatilityLabel} ±{indicators.volatility}%
            </span>
          </div>
          <div className="my-2 space-y-1.5 font-mono text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">{t.aiForecast.smaShort}</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {formatCurrencyVND(indicators.sma7)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">{t.aiForecast.smaMedium}</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {formatCurrencyVND(indicators.sma20)}
              </span>
            </div>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {indicators.sma7 >= indicators.sma20
              ? t.aiForecast.goldenCrossDesc
              : t.aiForecast.accumulationDesc}
          </div>
        </div>
      </div>

      {/* Chart Canvas: Actual Price vs AI Forecast */}
      <div className="w-full h-80 relative">
        {loading && (
          <div className="absolute inset-0 bg-white/70 dark:bg-slate-900/75 backdrop-blur-2xs z-10 flex flex-col items-center justify-center text-slate-500 dark:text-slate-300 text-xs">
            <Loader2 className="w-6 h-6 animate-spin text-purple-600 dark:text-purple-400 mb-2" />
            <span>{t.aiForecast.loadingChart}</span>
          </div>
        )}

        {error && !loading ? (
          <div className="w-full h-full flex flex-col items-center justify-center text-slate-500 dark:text-slate-400 text-xs gap-3">
            <AlertCircle className="w-7 h-7 text-rose-500" />
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setReloadKey((k) => k + 1)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-50 dark:bg-purple-500/15 hover:bg-purple-100 dark:hover:bg-purple-500/25 text-purple-900 dark:text-purple-300 border border-purple-200 dark:border-purple-500/30 font-semibold transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{t.aiForecast.retryCalc}</span>
            </button>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 10, right: 20, left: -10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
              <XAxis
                dataKey="date"
                tickFormatter={formatXAxis}
                stroke={tickStroke}
                fontSize={11}
                tickLine={false}
                axisLine={{ stroke: axisStroke }}
              />
              <YAxis
                stroke={tickStroke}
                fontSize={11}
                tickLine={false}
                axisLine={false}
                domain={['auto', 'auto']}
                tickFormatter={(val) => `${val}`}
              />
              <Tooltip content={<CustomForecastTooltip />} />
              <Legend
                verticalAlign="top"
                align="right"
                wrapperStyle={{
                  paddingBottom: 10,
                  fontSize: 12,
                  fontWeight: 500,
                  color: isDark ? '#CBD5E1' : '#334155',
                }}
                iconType="circle"
              />
              <Area
                name={t.aiForecast.legendConfidence}
                type="monotone"
                dataKey="confidenceRange"
                stroke="none"
                fill="#8B5CF6"
                fillOpacity={isDark ? 0.22 : 0.14}
                connectNulls={true}
              />
              <Line
                name={t.aiForecast.legendActual}
                type="monotone"
                dataKey="actualPrice"
                stroke="#F59E0B"
                strokeWidth={2.5}
                dot={{ r: 3, fill: '#F59E0B', strokeWidth: 0 }}
                connectNulls={false}
              />
              <Line
                name={t.aiForecast.legendForecast}
                type="monotone"
                dataKey="forecastPrice"
                stroke="#A78BFA"
                strokeWidth={2.5}
                strokeDasharray="6 6"
                dot={{ r: 4, fill: '#8B5CF6', strokeWidth: 2, stroke: isDark ? '#0F172A' : '#FFF' }}
                activeDot={{ r: 6, fill: '#8B5CF6', stroke: isDark ? '#0F172A' : '#FFF', strokeWidth: 2 }}
                connectNulls={true}
              />
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </div>

      <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between text-[11px] text-slate-400 dark:text-slate-500 gap-2">
        <span className="flex items-center">
          <Info className="w-3.5 h-3.5 mr-1 text-slate-400 shrink-0" />
          {t.aiForecast.disclaimer}
        </span>
        <span className="font-mono text-purple-700 dark:text-purple-400 font-semibold shrink-0 flex items-center gap-3">
          <span>Confidence: 95%</span>
          <Link
            href="/prediction"
            className="font-sans text-xs font-bold text-slate-900 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 underline"
          >
            {t.aiForecast.fullPredictionLink}
          </Link>
        </span>
      </div>
    </div>
  );
}
