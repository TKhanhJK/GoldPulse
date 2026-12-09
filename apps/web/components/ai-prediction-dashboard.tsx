'use client';

import React, { useState, useEffect, useMemo } from 'react';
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
import { AiPredictionResponse, PredictionHorizonDays } from '@goldpulse/types';
import { SiteNavbar } from './site-navbar';
import { AiAccuracyScorecard } from './ai-accuracy-scorecard';
import { usePreferences } from './preferences-provider';
import {
  fetchWithCache,
  getCachedData,
  prefetchJson,
  setCachedData,
} from '@/lib/client-cache';
import {
  COFFEE_SYMBOL_OPTIONS,
  PREDICTION_SYMBOL_OPTIONS,
  getSymbolLabel,
  isCoffeeSymbol,
} from '@/lib/market-constants';
import {
  Brain,
  Sparkles,
  TrendingUp,
  TrendingDown,
  Minus,
  AlertTriangle,
  ShieldAlert,
  Lightbulb,
  CheckCircle2,
  Loader2,
  Info,
  BarChart3,
  Gauge,
  Coffee,
  Coins,
} from 'lucide-react';

interface AiPredictionDashboardProps {
  initialPrediction: AiPredictionResponse;
}

interface PredictionChartDatum {
  date: string;
  actualPrice: number | null;
  forecastPrice: number | null;
  confidenceRange: [number, number] | null;
  lowerBound: number | null;
  upperBound: number | null;
  kind: 'actual' | 'forecast';
}

const HORIZON_OPTIONS: PredictionHorizonDays[] = [7, 14, 30];

export function AiPredictionDashboard({ initialPrediction }: AiPredictionDashboardProps) {
  const { t, locale, isDark } = usePreferences();
  const [symbol, setSymbol] = useState(initialPrediction.symbol);
  const [days, setDays] = useState<PredictionHorizonDays>(initialPrediction.horizonDays);
  const [data, setData] = useState<AiPredictionResponse>(initialPrediction);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setCachedData(
      `/api/prediction?symbol=${encodeURIComponent(initialPrediction.symbol)}&days=${initialPrediction.horizonDays}`,
      initialPrediction,
      60_000
    );
  }, [initialPrediction]);

  useEffect(() => {
    const controller = new AbortController();
    const url = `/api/prediction?symbol=${encodeURIComponent(symbol)}&days=${days}`;
    const cached = getCachedData<AiPredictionResponse>(url);

    if (cached?.data?.success) {
      setData(cached.data);
      setError(null);
      setLoading(false);
      if (cached.isFresh) {
        return () => controller.abort();
      }
    } else {
      setLoading(true);
      setError(null);
    }

    fetchWithCache<AiPredictionResponse>(url, {
      ttlMs: 60_000,
      signal: controller.signal,
    })
      .then((json) => {
        if (controller.signal.aborted) return;
        if (json?.success) {
          setData(json);
        } else {
          setError(t.prediction.errLoad);
        }
      })
      .catch((err) => {
        if (controller.signal.aborted || (err as Error).name === 'AbortError') return;
        setError(t.prediction.errConnect);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [symbol, days, t.prediction.errConnect, t.prediction.errLoad]);

  const chartData = useMemo<PredictionChartDatum[]>(() => {
    const hist = data.historicalPoints.slice(-30);
    const rows: PredictionChartDatum[] = [];

    hist.forEach((p, idx) => {
      const isLast = idx === hist.length - 1;
      rows.push({
        date: p.timestamp,
        actualPrice: p.sellPrice,
        forecastPrice: isLast ? p.sellPrice : null,
        confidenceRange: isLast ? [p.sellPrice, p.sellPrice] : null,
        lowerBound: isLast ? p.sellPrice : null,
        upperBound: isLast ? p.sellPrice : null,
        kind: 'actual',
      });
    });

    data.forecastPoints.forEach((p) => {
      rows.push({
        date: p.timestamp,
        actualPrice: null,
        forecastPrice: p.forecastPrice,
        confidenceRange: [p.lowerBound, p.upperBound],
        lowerBound: p.lowerBound,
        upperBound: p.upperBound,
        kind: 'forecast',
      });
    });

    return rows;
  }, [data]);

  const formatShortDate = (raw: string) => {
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return raw;
    return `${d.getDate()}/${d.getMonth() + 1}`;
  };

  const formatUnitPrice = (val: number) => {
    if (data.unit === 'USD/oz') {
      return `$${val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
    if (data.unit === 'VNĐ/kg') {
      return `${Math.round(val).toLocaleString('vi-VN')} ₫/kg`;
    }
    if (data.unit === 'USD/tấn') {
      return `$${val.toLocaleString('en-US', { maximumFractionDigits: 2 })}/${locale === 'en' ? 'MT' : 'tấn'}`;
    }
    if (data.unit === 'USc/lb') {
      return `${val.toFixed(2)} ¢/lb`;
    }
    return `${val.toFixed(2)} ${t.common.millionShort}`;
  };

  const isCoffeeAsset = isCoffeeSymbol(symbol);
  const symbolOptions = isCoffeeAsset ? COFFEE_SYMBOL_OPTIONS : PREDICTION_SYMBOL_OPTIONS;

  const handleSwitchPredictionAsset = (target: 'GOLD' | 'COFFEE') => {
    if (target === 'COFFEE' && !isCoffeeAsset) {
      setSymbol('COFFEE_VN_AVG');
    } else if (target === 'GOLD' && isCoffeeAsset) {
      setSymbol('SJC_1L');
    }
  };

  const trendBadge =
    data.trend === 'UP'
      ? {
          label: t.prediction.trendUp,
          cls: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30',
          Icon: TrendingUp,
        }
      : data.trend === 'DOWN'
      ? {
          label: t.prediction.trendDown,
          cls: 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30',
          Icon: TrendingDown,
        }
      : {
          label: t.prediction.trendSideways,
          cls: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700',
          Icon: Minus,
        };

  const TrendIcon = trendBadge.Icon;
  const gridStroke = isDark ? '#1E293B' : '#F1F5F9';
  const tickStroke = isDark ? '#94A3B8' : '#64748B';
  const localizedDisplayName = getSymbolLabel(data.symbol, locale, data.displayName);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 transition-colors">
      <SiteNavbar />

      <main
        id="main-content"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full flex-1 space-y-8"
      >
        {/* Header & Filter Bar */}
        <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full bg-purple-950 text-amber-400 border border-purple-800/60 mb-3">
              <Brain className="w-3.5 h-3.5" />
              <span>{t.prediction.badge}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              {t.prediction.title}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 max-w-2xl">
              {t.prediction.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-1 text-xs shadow-2xs">
              <button
                type="button"
                onClick={() => handleSwitchPredictionAsset('GOLD')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold transition-all ${
                  !isCoffeeAsset
                    ? 'bg-slate-900 dark:bg-amber-500 text-amber-400 dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Coins className="w-3.5 h-3.5" />
                <span>{t.coffee.marketSwitchGold}</span>
              </button>
              <button
                type="button"
                onClick={() => handleSwitchPredictionAsset('COFFEE')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold transition-all ${
                  isCoffeeAsset
                    ? 'bg-slate-900 dark:bg-emerald-500 text-emerald-400 dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Coffee className="w-3.5 h-3.5" />
                <span>{t.coffee.marketSwitchCoffee}</span>
              </button>
            </div>

            <select
              aria-label={t.prediction.symbolAria}
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
              className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs font-semibold rounded-xl px-3.5 py-2 focus:outline-none focus:border-purple-500 shadow-2xs"
            >
              {symbolOptions.map((opt) => (
                <option key={opt.symbol} value={opt.symbol}>
                  {locale === 'en' ? opt.labelEn : opt.label}
                </option>
              ))}
            </select>

            <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-1 text-xs shadow-2xs">
              {HORIZON_OPTIONS.map((h) => (
                <button
                  key={h}
                  type="button"
                  onMouseEnter={() =>
                    void prefetchJson(
                      `/api/prediction?symbol=${encodeURIComponent(symbol)}&days=${h}`
                    )
                  }
                  onClick={() => setDays(h)}
                  className={`px-3 py-1 rounded-lg font-bold transition-all ${
                    days === h
                      ? 'bg-slate-900 dark:bg-amber-500 text-amber-400 dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {h} {t.prediction.daySuffix}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Transparent DEMO / Data Notice Banner */}
        {(data.isDemoData || data.dataNotice) && (
          <div
            className={`p-4 rounded-2xl border flex items-start gap-3 text-xs leading-relaxed ${
              data.isDemoData
                ? 'bg-amber-50 dark:bg-amber-500/10 border-amber-300 dark:border-amber-500/30 text-amber-950 dark:text-amber-200'
                : 'bg-blue-50 dark:bg-blue-500/10 border-blue-200 dark:border-blue-500/30 text-blue-900 dark:text-blue-200'
            }`}
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <div>
              {data.isDemoData && (
                <span className="inline-block mr-2 px-2 py-0.5 rounded bg-amber-500 text-slate-950 font-black uppercase text-[10px]">
                  DEMO MODE
                </span>
              )}
              <span>{data.dataNotice}</span>
            </div>
          </div>
        )}

        {error && (
          <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        {/* 4 Summary Analysis Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-2xs">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {t.prediction.cardTrendPrefix} ({data.horizonDays}D)
            </span>
            <div className="mt-2.5">
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold border ${trendBadge.cls}`}
              >
                <TrendIcon className="w-4 h-4" />
                {trendBadge.label}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-2 truncate">{data.modelName}</p>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-2xs">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {t.prediction.cardEndPrice}
            </span>
            <div className="mt-2 font-mono text-2xl font-black text-purple-700 dark:text-purple-400 tabular-nums">
              {formatUnitPrice(data.predictedEndPrice)}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono">
              {t.prediction.currentLabel}{' '}
              <strong className="text-slate-800 dark:text-slate-200">
                {formatUnitPrice(data.currentPrice)}
              </strong>
            </p>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-2xs">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {t.prediction.cardExpectedChange}
            </span>
            <div
              className={`mt-2 font-mono text-2xl font-black tabular-nums ${
                data.expectedChangePercent > 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : data.expectedChangePercent < 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-slate-700 dark:text-slate-200'
              }`}
            >
              {data.expectedChangePercent > 0 ? '+' : ''}
              {data.expectedChangePercent.toFixed(2)}%
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono">
              {data.expectedChange > 0 ? '+' : ''}
              {data.unit === 'VNĐ/kg'
                ? Math.round(data.expectedChange).toLocaleString('vi-VN')
                : data.expectedChange.toFixed(2)}{' '}
              {data.unit}
            </p>
          </div>

          <div className="bg-slate-900 dark:bg-slate-900 text-white rounded-2xl p-5 border border-slate-800 shadow-2xs">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Gauge className="w-3.5 h-3.5 text-amber-400" />
              {t.prediction.cardUncertainty} (CI {data.confidenceLevel}%)
            </span>
            <div className="mt-2 font-mono text-2xl font-black text-amber-400 tabular-nums">
              ±{data.uncertaintyPercent.toFixed(2)}%
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              RSI(14): <strong className="font-mono text-white">{data.indicators.rsi}</strong> ·{' '}
              {t.prediction.signalLabel}{' '}
              <strong className="text-amber-300">{data.indicators.trendSignal}</strong>
            </p>
          </div>
        </section>

        {/* Main Prediction Chart */}
        <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                {locale === 'en'
                  ? `${t.prediction.chartTitlePrefix} ${data.horizonDays}${t.prediction.chartTitleDays} (${localizedDisplayName})`
                  : `${t.prediction.chartTitlePrefix} ${data.horizonDays} ${t.prediction.chartTitleDays} (${localizedDisplayName})`}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {t.prediction.chartSubtitle}
              </p>
            </div>
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              {t.prediction.unitLabel}{' '}
              <strong className="text-slate-900 dark:text-slate-100">{data.unit}</strong>
            </span>
          </div>

          <div className="w-full h-96 relative">
            {loading && (
              <div className="absolute inset-0 bg-white/75 dark:bg-slate-900/75 z-10 flex items-center justify-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <Loader2 className="w-5 h-5 animate-spin text-purple-600 dark:text-purple-400" />
                <span>{t.prediction.loadingChart}</span>
              </div>
            )}

            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 10, right: 20, left: -5, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis dataKey="date" tickFormatter={formatShortDate} stroke={tickStroke} fontSize={11} />
                <YAxis stroke={tickStroke} fontSize={11} domain={['auto', 'auto']} />
                <Tooltip
                  content={({ active, payload, label }) => {
                    if (!active || !payload?.length || !label) return null;
                    const row = payload[0]?.payload as PredictionChartDatum;
                    const d = new Date(String(label));
                    const dateStr = Number.isNaN(d.getTime())
                      ? String(label)
                      : `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
                    return (
                      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-3 rounded-xl shadow-lg text-xs space-y-1">
                        <div className="flex items-center justify-between gap-3 pb-1 border-b border-slate-100 dark:border-slate-800">
                          <span className="font-bold text-slate-700 dark:text-slate-200">{dateStr}</span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                              row.kind === 'forecast'
                                ? 'bg-purple-50 dark:bg-purple-500/20 text-purple-700 dark:text-purple-300'
                                : 'bg-amber-50 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300'
                            }`}
                          >
                            {row.kind === 'forecast'
                              ? t.prediction.tooltipForecast
                              : data.isDemoData
                              ? t.prediction.tooltipDemo
                              : t.prediction.tooltipActual}
                          </span>
                        </div>
                        {row.actualPrice !== null && (
                          <div className="font-mono text-slate-800 dark:text-slate-200">
                            {t.prediction.tooltipActualPrice}{' '}
                            <strong>{formatUnitPrice(row.actualPrice)}</strong>
                          </div>
                        )}
                        {row.kind === 'forecast' && row.forecastPrice !== null && (
                          <>
                            <div className="font-mono text-purple-700 dark:text-purple-300 font-bold">
                              {t.prediction.tooltipForecastPrice} {formatUnitPrice(row.forecastPrice)}
                            </div>
                            <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                              {t.prediction.tooltipRange95} {row.lowerBound?.toFixed(2)} –{' '}
                              {row.upperBound?.toFixed(2)}
                            </div>
                          </>
                        )}
                      </div>
                    );
                  }}
                />
                <Legend
                  verticalAlign="top"
                  align="right"
                  wrapperStyle={{ fontSize: 12, color: isDark ? '#CBD5E1' : '#334155' }}
                />
                <Area
                  name={t.prediction.legendConfidence}
                  type="monotone"
                  dataKey="confidenceRange"
                  stroke="none"
                  fill="#8B5CF6"
                  fillOpacity={isDark ? 0.24 : 0.15}
                  connectNulls
                />
                <Line
                  name={data.isDemoData ? t.prediction.legendDemo : t.prediction.legendActual}
                  type="monotone"
                  dataKey="actualPrice"
                  stroke="#F59E0B"
                  strokeWidth={2.5}
                  dot={{ r: 2.5 }}
                  connectNulls={false}
                />
                <Line
                  name={
                    locale === 'en'
                      ? `${data.horizonDays}${t.prediction.legendForecastSuffix}`
                      : `${t.prediction.legendForecastPrefix} ${data.horizonDays} ${t.prediction.legendForecastSuffix}`
                  }
                  type="monotone"
                  dataKey="forecastPrice"
                  stroke="#A78BFA"
                  strokeWidth={2.5}
                  strokeDasharray="6 6"
                  dot={{ r: 3 }}
                  connectNulls
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Walk-Forward Backtest Validation Metrics */}
        <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-slate-700 dark:text-amber-400" />
                <span>{t.prediction.validationTitle}</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {data.validation.method}
              </p>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border ${
                data.validation.verified
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                  : 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-500/30'
              }`}
            >
              {data.validation.verified ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {t.prediction.verifiedPrefix} {data.validation.sampleSize}{' '}
                  {t.prediction.verifiedSuffix}
                </>
              ) : (
                <>
                  <Info className="w-3.5 h-3.5" />
                  {t.prediction.unverifiedLabel}
                </>
              )}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 font-mono">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80">
              <span className="text-[11px] font-sans font-semibold text-slate-500 dark:text-slate-400">
                {t.prediction.maeLabel}
              </span>
              <div className="text-xl font-black text-slate-900 dark:text-white mt-1">
                {data.validation.mae !== null
                  ? `${data.validation.mae} ${data.unit}`
                  : t.prediction.unavailable}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80">
              <span className="text-[11px] font-sans font-semibold text-slate-500 dark:text-slate-400">
                {t.prediction.rmseLabel}
              </span>
              <div className="text-xl font-black text-slate-900 dark:text-white mt-1">
                {data.validation.rmse !== null
                  ? `${data.validation.rmse} ${data.unit}`
                  : t.prediction.unavailable}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80">
              <span className="text-[11px] font-sans font-semibold text-slate-500 dark:text-slate-400">
                {t.prediction.mapeLabel}
              </span>
              <div className="text-xl font-black text-slate-900 dark:text-white mt-1">
                {data.validation.mape !== null
                  ? `${data.validation.mape}%`
                  : t.prediction.unavailable}
              </div>
            </div>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            {data.validation.note}
          </p>
        </section>

        {/* AI Explanation Panel */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-2xs space-y-2.5">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-purple-600 dark:text-purple-400" />
              <span>{t.prediction.whyTitle}</span>
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {data.explanation.whySummary}
            </p>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-2xs space-y-2.5">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Lightbulb className="w-4 h-4 text-amber-500" />
              <span>{t.prediction.driversTitle}</span>
            </h3>
            <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {data.explanation.drivers.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-1.5 shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-rose-200/80 dark:border-rose-500/30 p-5 shadow-2xs space-y-2.5">
            <h3 className="text-sm font-bold text-rose-900 dark:text-rose-300 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400" />
              <span>{t.prediction.risksTitle}</span>
            </h3>
            <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {data.explanation.risks.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-500 mt-1.5 shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Explainable AI Feature Importance */}
        {data.featureImportance && data.featureImportance.length > 0 && (
          <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4">
            <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Brain className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                <span>{t.prediction.featureTitle}</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {t.prediction.featureSubtitle}
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {data.featureImportance.map((feat) => (
                <div
                  key={feat.key}
                  className="p-4 rounded-xl bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-slate-800 dark:text-slate-100">{feat.label}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                          feat.impact === 'POSITIVE'
                            ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : feat.impact === 'NEGATIVE'
                              ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300'
                              : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {feat.impact}
                      </span>
                      <span className="font-mono font-black text-purple-700 dark:text-purple-300">
                        {feat.weightPercent}%
                      </span>
                    </div>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        feat.impact === 'POSITIVE'
                          ? 'bg-emerald-500'
                          : feat.impact === 'NEGATIVE'
                            ? 'bg-rose-500'
                            : 'bg-purple-500'
                      }`}
                      style={{ width: `${Math.min(100, Math.max(4, feat.weightPercent))}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{feat.detail}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* AI Prediction Accuracy Scorecard & Leaderboard */}
        <AiAccuracyScorecard activeSymbol={symbol} />

        {/* Real-World Prediction Audit Log */}
        {data.auditSummary && (
          <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                  <span>{t.prediction.auditTitle}</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {t.prediction.auditSubtitle}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200">
                  {t.prediction.auditAccuracy}:{' '}
                  <strong>
                    {data.auditSummary.directionalAccuracy !== null
                      ? `${data.auditSummary.directionalAccuracy}%`
                      : '—'}
                  </strong>
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200">
                  {t.prediction.auditAvgApe}:{' '}
                  <strong>
                    {data.auditSummary.avgApe !== null ? `${data.auditSummary.avgApe}%` : '—'}
                  </strong>
                </span>
              </div>
            </div>

            {data.auditSummary.recentLogs.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
                {t.prediction.auditEmpty}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-[11px] uppercase text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-2 pr-3">Snapshot</th>
                      <th className="py-2 px-3">Horizon</th>
                      <th className="py-2 px-3">Target Date</th>
                      <th className="py-2 px-3 text-right">Predicted</th>
                      <th className="py-2 px-3 text-right">Actual</th>
                      <th className="py-2 pl-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                    {data.auditSummary.recentLogs.map((row) => (
                      <tr key={row.id} className="text-slate-700 dark:text-slate-200">
                        <td className="py-2 pr-3">{row.snapshotDate}</td>
                        <td className="py-2 px-3">{row.horizonDays}D</td>
                        <td className="py-2 px-3">{row.targetDate.slice(0, 10)}</td>
                        <td className="py-2 px-3 text-right font-semibold">
                          {formatUnitPrice(row.predictedPrice)}
                        </td>
                        <td className="py-2 px-3 text-right font-semibold">
                          {row.actualPrice !== null ? formatUnitPrice(row.actualPrice) : '—'}
                        </td>
                        <td className="py-2 pl-3 text-right font-sans">
                          {row.actualPrice === null ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                              {t.prediction.auditPending}
                            </span>
                          ) : row.directionCorrect ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                              {t.prediction.auditHit} ({row.ape ?? 0}%)
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300">
                              {t.prediction.auditMiss} ({row.ape ?? 0}%)
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        <div className="flex justify-end">
          <Link
            href="/analytics"
            className="text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-amber-700 dark:hover:text-amber-400 underline"
          >
            {t.prediction.analyticsLink}
          </Link>
        </div>
      </main>
    </div>
  );
}
