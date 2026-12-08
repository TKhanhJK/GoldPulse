'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import {
  AnalyticsHistoryResponse,
  AssetType,
  BrandComparisonResponse,
  HistoryRange,
  MarketInsightsResponse,
  PriceUnit,
  WorldCoffeeConversion,
  WorldGoldConversion,
} from '@goldpulse/types';
import { SiteNavbar } from './site-navbar';
import { WorldGoldCard } from './world-gold-card';
import { WorldCoffeeCard } from './world-coffee-card';
import { usePreferences } from './preferences-provider';
import {
  fetchWithCache,
  getCachedData,
  prefetchJson,
  setCachedData,
} from '@/lib/client-cache';
import {
  COFFEE_SYMBOL_OPTIONS,
  DEFAULT_FALLBACK_COFFEE_VN_AVG,
  DEFAULT_FALLBACK_SJC_SELL,
  GOLD_SYMBOL_OPTIONS,
  getPriceUnitForSymbol,
  getSymbolLabel,
} from '@/lib/market-constants';
import {
  formatCurrencyVND,
  formatDateLocalized,
  formatPriceByUnit,
  getShortUnitLabel,
} from '@/lib/formatters';
import {
  BarChart3,
  TrendingUp,
  TrendingDown,
  Minus,
  AlertTriangle,
  Info,
  Layers,
  Activity,
  Loader2,
  Brain,
  ArrowRight,
  Scale,
  Coffee,
  Coins,
} from 'lucide-react';

interface AnalyticsDashboardProps {
  initialAsset?: AssetType;
  initialHistory: AnalyticsHistoryResponse;
  initialComparison: BrandComparisonResponse;
  initialInsights: MarketInsightsResponse;
  initialWorldGold: WorldGoldConversion | null;
  initialWorldCoffee?: WorldCoffeeConversion | null;
}

const GOLD_COMPARE_PRESETS = [
  { symbol: 'SJC_1L', label: 'SJC 1L', labelEn: 'SJC 1L', color: '#F59E0B' },
  { symbol: 'DOJI_HN', label: 'DOJI HN', labelEn: 'DOJI HN', color: '#3B82F6' },
  { symbol: 'PNJ_24K', label: 'PNJ 24K', labelEn: 'PNJ 24K', color: '#10B981' },
  { symbol: 'BTMC_SJC', label: 'BTMC SJC', labelEn: 'BTMC SJC', color: '#8B5CF6' },
  { symbol: 'SJC_NHAN', label: 'Nhẫn SJC', labelEn: 'SJC Ring', color: '#F43F5E' },
  { symbol: 'BTMC_NHAN', label: 'Nhẫn BTMC', labelEn: 'BTMC Ring', color: '#06B6D4' },
];

const COFFEE_COMPARE_PRESETS = [
  { symbol: 'COFFEE_DAK_LAK', label: 'Đắk Lắk', labelEn: 'Dak Lak', color: '#10B981' },
  { symbol: 'COFFEE_DAK_NONG', label: 'Đắk Nông', labelEn: 'Dak Nong', color: '#F59E0B' },
  { symbol: 'COFFEE_GIA_LAI', label: 'Gia Lai', labelEn: 'Gia Lai', color: '#3B82F6' },
  { symbol: 'COFFEE_LAM_DONG', label: 'Lâm Đồng', labelEn: 'Lam Dong', color: '#8B5CF6' },
  { symbol: 'COFFEE_VN_AVG', label: 'TB Tây Nguyên', labelEn: 'VN Avg', color: '#F43F5E' },
];

export function AnalyticsDashboard({
  initialAsset = 'GOLD',
  initialHistory,
  initialComparison,
  initialInsights,
  initialWorldGold,
  initialWorldCoffee = null,
}: AnalyticsDashboardProps) {
  const { t, locale, isDark } = usePreferences();
  const [assetMode, setAssetMode] = useState<AssetType>(initialAsset);
  const [selectedSymbol, setSelectedSymbol] = useState(initialHistory.symbol);
  const [selectedRange, setSelectedRange] = useState<HistoryRange>(initialHistory.range);
  const [historyData, setHistoryData] = useState<AnalyticsHistoryResponse>(initialHistory);
  const [insightsData, setInsightsData] = useState<MarketInsightsResponse>(initialInsights);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const [compareSymbols, setCompareSymbols] = useState<string[]>(initialComparison.symbols);
  const [compareRange, setCompareRange] = useState<HistoryRange>(initialComparison.range);
  const [comparisonData, setComparisonData] = useState<BrandComparisonResponse>(initialComparison);
  const [loadingCompare, setLoadingCompare] = useState(false);

  const isCoffeeMode = assetMode === 'COFFEE';
  const activeSymbolOptions = isCoffeeMode ? COFFEE_SYMBOL_OPTIONS : GOLD_SYMBOL_OPTIONS;
  const activeComparePresets = isCoffeeMode ? COFFEE_COMPARE_PRESETS : GOLD_COMPARE_PRESETS;
  const activeUnit: PriceUnit =
    historyData.unit ?? getPriceUnitForSymbol(selectedSymbol);

  const handleSwitchAsset = (next: AssetType) => {
    if (next === assetMode) return;
    setAssetMode(next);
    if (next === 'COFFEE') {
      setSelectedSymbol('COFFEE_VN_AVG');
      setCompareSymbols(['COFFEE_DAK_LAK', 'COFFEE_DAK_NONG', 'COFFEE_GIA_LAI', 'COFFEE_LAM_DONG']);
    } else {
      setSelectedSymbol('SJC_1L');
      setCompareSymbols(['SJC_1L', 'DOJI_HN', 'PNJ_24K', 'BTMC_SJC']);
    }
  };

  const formatMetricPrice = (val: number, unit: PriceUnit = activeUnit) => {
    if (unit === 'MILLION_VND_PER_TAEL') {
      return formatCurrencyVND(val);
    }
    return formatPriceByUnit(val, unit, locale);
  };

  const formatMetricDelta = (val: number, unit: PriceUnit = activeUnit) => {
    const sign = val > 0 ? '+' : '';
    if (unit === 'VND_PER_KG') {
      return `${sign}${Math.round(val).toLocaleString('vi-VN')} ${getShortUnitLabel(unit, locale)}`;
    }
    return `${sign}${val.toFixed(2)} ${getShortUnitLabel(unit, locale)}`;
  };

  const rangeOptions: Array<{ value: HistoryRange; label: string }> = [
    { value: '7d', label: t.analytics.ranges['7d'] },
    { value: '30d', label: t.analytics.ranges['30d'] },
    { value: '90d', label: t.analytics.ranges['90d'] },
    { value: '6m', label: t.analytics.ranges['6m'] },
    { value: '1y', label: t.analytics.ranges['1y'] },
  ];

  // Nạp sẵn dữ liệu SSR ban đầu vào SWR cache để chuyển qua lại giữa các mốc thời gian đạt 0ms
  useEffect(() => {
    setCachedData(
      `/api/analytics/history?symbol=${initialHistory.symbol}&range=${initialHistory.range}`,
      initialHistory,
      60_000
    );
    setCachedData(`/api/analytics/insights?symbol=${initialInsights.symbol}`, initialInsights, 60_000);
    setCachedData(
      `/api/analytics/compare?symbols=${encodeURIComponent(
        initialComparison.symbols.join(',')
      )}&range=${initialComparison.range}`,
      initialComparison,
      60_000
    );
  }, [initialHistory, initialInsights, initialComparison]);

  useEffect(() => {
    const controller = new AbortController();
    const histUrl = `/api/analytics/history?symbol=${selectedSymbol}&range=${selectedRange}`;
    const insUrl = `/api/analytics/insights?symbol=${selectedSymbol}`;

    const cachedHist = getCachedData<AnalyticsHistoryResponse>(histUrl);
    const cachedIns = getCachedData<MarketInsightsResponse>(insUrl);

    if (cachedHist?.data?.success) setHistoryData(cachedHist.data);
    if (cachedIns?.data?.success) setInsightsData(cachedIns.data);

    if (cachedHist?.isFresh && cachedIns?.isFresh) {
      setLoadingHistory(false);
      return () => controller.abort();
    }

    setLoadingHistory(!(cachedHist?.data?.success && cachedIns?.data?.success));
    Promise.all([
      fetchWithCache<AnalyticsHistoryResponse>(histUrl, {
        ttlMs: 60_000,
        signal: controller.signal,
      }),
      fetchWithCache<MarketInsightsResponse>(insUrl, {
        ttlMs: 60_000,
        signal: controller.signal,
      }),
    ])
      .then(([histJson, insJson]) => {
        if (controller.signal.aborted) return;
        if (histJson?.success) setHistoryData(histJson);
        if (insJson?.success) setInsightsData(insJson);
      })
      .catch((err) => {
        if (controller.signal.aborted || (err as Error).name === 'AbortError') return;
        console.error('[ANALYTICS LOAD ERROR]', err);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingHistory(false);
      });

    return () => {
      controller.abort();
    };
  }, [selectedSymbol, selectedRange]);

  useEffect(() => {
    const joined = compareSymbols.join(',');
    if (compareSymbols.length === 0) return;

    const controller = new AbortController();
    const compareUrl = `/api/analytics/compare?symbols=${encodeURIComponent(
      joined
    )}&range=${compareRange}`;
    const cachedCompare = getCachedData<BrandComparisonResponse>(compareUrl);

    if (cachedCompare?.data?.success) {
      setComparisonData(cachedCompare.data);
      if (cachedCompare.isFresh) {
        setLoadingCompare(false);
        return () => controller.abort();
      }
    } else {
      setLoadingCompare(true);
    }

    fetchWithCache<BrandComparisonResponse>(compareUrl, {
      ttlMs: 60_000,
      signal: controller.signal,
    })
      .then((json) => {
        if (!controller.signal.aborted && json?.success) {
          setComparisonData(json);
        }
      })
      .catch((err) => {
        if (controller.signal.aborted || (err as Error).name === 'AbortError') return;
        console.error('[COMPARE LOAD ERROR]', err);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingCompare(false);
      });

    return () => {
      controller.abort();
    };
  }, [compareSymbols, compareRange]);

  const toggleCompareSymbol = (symbol: string) => {
    setCompareSymbols((prev) => {
      if (prev.includes(symbol)) {
        if (prev.length <= 1) return prev;
        return prev.filter((s) => s !== symbol);
      }
      return [...prev, symbol];
    });
  };

  const formatShortDate = (raw: string) => {
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return raw;
    return `${d.getDate()}/${d.getMonth() + 1}`;
  };

  const summary = historyData.summary;
  const sjcCurrentSell =
    comparisonData.brands.find((b) => b.symbol === 'SJC_1L')?.sellPrice ??
    summary.latestSell ??
    DEFAULT_FALLBACK_SJC_SELL;

  const gridStroke = isDark ? '#1E293B' : '#F1F5F9';
  const tickStroke = isDark ? '#94A3B8' : '#64748B';
  const tooltipStyle = {
    backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
    borderColor: isDark ? '#334155' : '#E2E8F0',
    borderRadius: '12px',
    color: isDark ? '#F1F5F9' : '#0F172A',
    fontSize: '12px',
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 transition-colors">
      <SiteNavbar />

      <main
        id="main-content"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full flex-1 space-y-8"
      >
        {/* Hero */}
        <section className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full bg-slate-900 dark:bg-amber-500/15 text-amber-400 border border-transparent dark:border-amber-500/30 mb-3">
              <BarChart3 className="w-3.5 h-3.5" />
              <span>{t.analytics.badge}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              {t.analytics.title}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 max-w-2xl">
              {t.analytics.subtitle}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto">
            <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1 text-xs shadow-2xs">
              <button
                type="button"
                onClick={() => handleSwitchAsset('GOLD')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold transition-all ${
                  !isCoffeeMode
                    ? 'bg-slate-900 dark:bg-amber-500 text-amber-400 dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Coins className="w-3.5 h-3.5" />
                <span>{t.coffee.marketSwitchGold}</span>
              </button>
              <button
                type="button"
                onMouseEnter={() => {
                  void prefetchJson('/api/analytics/history?symbol=COFFEE_VN_AVG&range=30d');
                  void prefetchJson('/api/analytics/insights?symbol=COFFEE_VN_AVG');
                }}
                onClick={() => handleSwitchAsset('COFFEE')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold transition-all ${
                  isCoffeeMode
                    ? 'bg-slate-900 dark:bg-emerald-500 text-emerald-400 dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Coffee className="w-3.5 h-3.5" />
                <span>{t.coffee.marketSwitchCoffee}</span>
              </button>
            </div>

            <Link
              href={`/prediction?symbol=${encodeURIComponent(selectedSymbol)}`}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs shadow-sm transition-all"
            >
              <Brain className="w-4 h-4" />
              <span>{t.analytics.openPredictionBtn}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </section>

        {/* SECTION 2.1: HISTORICAL GOLD PRICE */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-5 transition-colors">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Activity className="w-5 h-5 text-amber-500" />
                <span>{t.analytics.sec1Title}</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {t.analytics.sec1Subtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <select
                aria-label={t.analytics.sec1SymbolAria}
                value={selectedSymbol}
                onChange={(e) => setSelectedSymbol(e.target.value)}
                className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold rounded-xl px-3 py-1.5 focus:outline-none focus:border-amber-500"
              >
                {activeSymbolOptions.map((opt) => (
                  <option key={opt.symbol} value={opt.symbol}>
                    {locale === 'en' ? opt.labelEn : opt.label}
                  </option>
                ))}
              </select>

              <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 p-0.5 text-xs">
                {rangeOptions.map((r) => (
                  <button
                    key={r.value}
                    type="button"
                    onMouseEnter={() =>
                      void prefetchJson(
                        `/api/analytics/history?symbol=${selectedSymbol}&range=${r.value}`
                      )
                    }
                    onClick={() => setSelectedRange(r.value)}
                    className={`px-2.5 py-1 rounded-lg font-semibold transition-all ${
                      selectedRange === r.value
                        ? 'bg-slate-900 dark:bg-amber-500 text-amber-400 dark:text-slate-950 shadow-2xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {summary.isPartialData && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-50/80 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-xs text-amber-900 dark:text-amber-200">
              <Info className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div>
                <strong>{t.analytics.partialNoticeTitle}</strong> {t.analytics.partialNoticePart1}{' '}
                <strong>
                  {summary.requestedDays} {t.analytics.partialNoticeDays}
                </strong>
                {t.analytics.partialNoticePart2}{' '}
                <strong className="font-mono">
                  {summary.actualDaysAvailable} {t.analytics.partialNoticeSessions}
                </strong>{' '}
                {t.analytics.partialNoticePart3}{' '}
                <strong className="font-mono">{selectedSymbol}</strong>.{' '}
                {t.analytics.partialNoticePart4}
              </div>
            </div>
          )}

          {/* KPI Summary Cards */}
          <div className={`grid grid-cols-2 sm:grid-cols-3 ${isCoffeeMode ? 'lg:grid-cols-5' : 'lg:grid-cols-6'} gap-3`}>
            {!isCoffeeMode && (
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700/70">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {t.analytics.kpiLatestBuy}
                </span>
                <div className="mt-1 font-mono text-base font-extrabold text-slate-900 dark:text-white tabular-nums">
                  {summary.latestBuy > 0 ? formatMetricPrice(summary.latestBuy) : '—'}
                </div>
              </div>
            )}
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700/70">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {isCoffeeMode ? t.coffee.colPrice : t.analytics.kpiLatestSell}
              </span>
              <div className="mt-1 font-mono text-base font-extrabold text-amber-700 dark:text-amber-400 tabular-nums">
                {summary.latestSell > 0 ? formatMetricPrice(summary.latestSell) : '—'}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-emerald-50/60 dark:bg-emerald-500/10 border border-emerald-100 dark:border-emerald-500/25">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                {t.analytics.kpiHighest}
              </span>
              <div className="mt-1 font-mono text-base font-extrabold text-emerald-800 dark:text-emerald-300 tabular-nums">
                {summary.highestSell > 0 ? formatMetricPrice(summary.highestSell) : '—'}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-rose-50/60 dark:bg-rose-500/10 border border-rose-100 dark:border-rose-500/25">
              <span className="text-[10px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300">
                {t.analytics.kpiLowest}
              </span>
              <div className="mt-1 font-mono text-base font-extrabold text-rose-800 dark:text-rose-300 tabular-nums">
                {summary.lowestSell > 0 ? formatMetricPrice(summary.lowestSell) : '—'}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700/70">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {t.analytics.kpiAverage}
              </span>
              <div className="mt-1 font-mono text-base font-extrabold text-slate-900 dark:text-white tabular-nums">
                {summary.averageSell > 0 ? formatMetricPrice(summary.averageSell) : '—'}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-900 dark:bg-slate-950 text-white border border-slate-800">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {t.analytics.kpiChangePct}
              </span>
              <div
                className={`mt-1 font-mono text-base font-extrabold tabular-nums ${
                  summary.changePercent > 0
                    ? 'text-emerald-400'
                    : summary.changePercent < 0
                    ? 'text-rose-400'
                    : 'text-slate-200'
                }`}
              >
                {summary.changePercent > 0 ? '+' : ''}
                {summary.changePercent.toFixed(2)}%
              </div>
              <div className="text-[10px] font-mono text-slate-400">
                {formatMetricDelta(summary.changeVnd)}
              </div>
            </div>
          </div>

          {/* Historical Chart */}
          <div className="w-full h-80 relative">
            {loadingHistory && (
              <div className="absolute inset-0 bg-white/75 dark:bg-slate-900/75 z-10 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-300">
                <Loader2 className="w-5 h-5 animate-spin text-amber-500" />
                <span>{t.analytics.loadingHistory}</span>
              </div>
            )}
            {historyData.data.length === 0 ? (
              <div className="w-full h-full flex items-center justify-center text-xs text-slate-400 border border-dashed border-slate-200 dark:border-slate-700 rounded-xl">
                {t.analytics.noHistoryPrefix} {selectedSymbol} {t.analytics.noHistorySuffix}
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={historyData.data} margin={{ top: 10, right: 20, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis dataKey="timestamp" tickFormatter={formatShortDate} stroke={tickStroke} fontSize={11} />
                  <YAxis stroke={tickStroke} fontSize={11} domain={['auto', 'auto']} />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    labelFormatter={(label) => formatDateLocalized(String(label), locale)}
                    formatter={(val) => [formatPriceByUnit(Number(val), activeUnit, locale)]}
                  />
                  <Legend
                    verticalAlign="top"
                    align="right"
                    wrapperStyle={{ fontSize: 12, color: isDark ? '#CBD5E1' : '#334155' }}
                  />
                  <Line
                    name={isCoffeeMode ? t.coffee.colPrice : t.priceChart.sellLine}
                    type="monotone"
                    dataKey="sellPrice"
                    stroke={isCoffeeMode ? '#10B981' : '#F59E0B'}
                    strokeWidth={2.5}
                    dot={{ r: 2.5 }}
                  />
                  {!isCoffeeMode && (
                    <Line
                      name={t.priceChart.buyLine}
                      type="monotone"
                      dataKey="buyPrice"
                      stroke="#10B981"
                      strokeWidth={2.2}
                      dot={{ r: 2.5 }}
                    />
                  )}
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        {/* SECTION 2.2: GOLD BRAND COMPARISON */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-5 transition-colors">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Layers className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                <span>{t.analytics.sec2Title}</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {t.analytics.sec2Subtitle}
              </p>
            </div>

            <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 p-0.5 text-xs self-start">
              {rangeOptions.slice(0, 3).map((r) => (
                <button
                  key={r.value}
                  type="button"
                  onClick={() => setCompareRange(r.value)}
                  className={`px-2.5 py-1 rounded-lg font-semibold transition-all ${
                    compareRange === r.value
                      ? 'bg-slate-900 dark:bg-amber-500 text-amber-400 dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>

          {/* Brand / Region Checkboxes */}
          <div className="flex flex-wrap items-center gap-2">
            {activeComparePresets.map((preset) => {
              const active = compareSymbols.includes(preset.symbol);
              return (
                <button
                  key={preset.symbol}
                  type="button"
                  onClick={() => toggleCompareSymbol(preset.symbol)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                    active
                      ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 border-slate-900 dark:border-slate-100 shadow-2xs'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-500'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: preset.color }}
                  />
                  <span>{locale === 'en' ? preset.labelEn : preset.label}</span>
                </button>
              );
            })}
          </div>

          {comparisonData.missingSymbols.length > 0 && (
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2">
              <Info className="w-4 h-4 text-slate-400 shrink-0" />
              <span>
                {t.analytics.missingBrandsPrefix}{' '}
                <strong>{comparisonData.missingSymbols.join(', ')}</strong>{' '}
                {t.analytics.missingBrandsSuffix}
              </span>
            </div>
          )}

          {/* Brand Comparison Table */}
          <div className="overflow-x-auto rounded-xl border border-slate-100 dark:border-slate-800">
            <table className="w-full text-left text-xs whitespace-nowrap">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 uppercase tracking-wider font-semibold">
                  <th className="py-3 px-4">{t.analytics.compareHeaders.brand}</th>
                  <th className="py-3 px-4">{t.analytics.compareHeaders.product}</th>
                  <th className="py-3 px-4 text-right">{t.analytics.compareHeaders.buyPrice}</th>
                  <th className="py-3 px-4 text-right">{t.analytics.compareHeaders.sellPrice}</th>
                  <th className="py-3 px-4 text-right">{t.analytics.compareHeaders.spread}</th>
                  <th className="py-3 px-4 text-right">{t.analytics.compareHeaders.sellChange}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                {comparisonData.brands.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400 font-sans">
                      {t.analytics.noCompareData}
                    </td>
                  </tr>
                ) : (
                  comparisonData.brands.map((b) => (
                    <tr
                      key={b.symbol}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <td className="py-3 px-4 font-sans font-bold text-slate-900 dark:text-white">
                        {b.source}
                      </td>
                      <td className="py-3 px-4 font-sans text-slate-700 dark:text-slate-300">
                        {getSymbolLabel(b.symbol, locale, b.name)}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-slate-800 dark:text-slate-200">
                        {formatMetricPrice(b.buyPrice, b.unit ?? activeUnit)}
                      </td>
                      <td className="py-3 px-4 text-right font-extrabold text-amber-700 dark:text-amber-400">
                        {formatMetricPrice(b.sellPrice, b.unit ?? activeUnit)}
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-slate-900 dark:text-slate-100">
                        {isCoffeeMode ? '—' : `${b.spread.toFixed(2)} ${t.common.millionShort}`}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-bold ${
                          b.deltaSell > 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : b.deltaSell < 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-400'
                        }`}
                      >
                        {formatMetricDelta(b.deltaSell, b.unit ?? activeUnit)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Multi-Brand Overlay Chart */}
          <div className="w-full h-80 relative">
            {loadingCompare && (
              <div className="absolute inset-0 bg-white/75 dark:bg-slate-900/75 z-10 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-300">
                <Loader2 className="w-5 h-5 animate-spin text-blue-600 dark:text-blue-400" />
                <span>{t.analytics.loadingCompare}</span>
              </div>
            )}
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={comparisonData.series} margin={{ top: 10, right: 20, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis dataKey="date" tickFormatter={formatShortDate} stroke={tickStroke} fontSize={11} />
                <YAxis stroke={tickStroke} fontSize={11} domain={['auto', 'auto']} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(val) => [
                    formatPriceByUnit(Number(val), comparisonData.unit ?? activeUnit, locale),
                  ]}
                />
                <Legend
                  verticalAlign="top"
                  align="right"
                  wrapperStyle={{ fontSize: 12, color: isDark ? '#CBD5E1' : '#334155' }}
                />
                {activeComparePresets
                  .filter((p) => compareSymbols.includes(p.symbol))
                  .map((preset) => (
                    <Line
                      key={preset.symbol}
                      name={locale === 'en' ? preset.labelEn : preset.label}
                      type="monotone"
                      dataKey={preset.symbol}
                      stroke={preset.color}
                      strokeWidth={2.2}
                      dot={false}
                      connectNulls
                    />
                  ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* SECTION 2.3: GLOBAL VS VIETNAM CONVERSION */}
        {isCoffeeMode ? (
          <section className="space-y-3">
            <WorldCoffeeCard
              domesticAvgVndPerKg={
                activeUnit === 'VND_PER_KG' && summary.latestSell > 0
                  ? summary.latestSell
                  : DEFAULT_FALLBACK_COFFEE_VN_AVG
              }
              initialSnapshot={initialWorldCoffee}
            />
          </section>
        ) : (
          <section className="space-y-3">
            <WorldGoldCard sjcSellPrice={sjcCurrentSell} liveSnapshot={initialWorldGold ?? undefined} />
            <div className="bg-slate-900 dark:bg-slate-900 border border-slate-800 text-slate-200 rounded-2xl p-5 text-xs leading-relaxed flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="font-bold text-amber-400 flex items-center gap-1.5">
                  <Scale className="w-4 h-4" />
                  <span>{t.analytics.formulaTitle}</span>
                </div>
                <p>{t.analytics.formulaBody}</p>
                <p className="text-slate-400">{t.analytics.formulaNote}</p>
              </div>
            </div>
          </section>
        )}

        {/* SECTION 2.4: MARKET INSIGHTS */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-5 transition-colors">
          <div className="pb-4 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              <span>
                {t.analytics.sec4Title} ({insightsData.symbol})
              </span>
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
              {insightsData.summaryText}
            </p>
          </div>

          {/* Daily / Weekly / Monthly Performance */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              { title: t.analytics.perfDaily, data: insightsData.performance.daily },
              { title: t.analytics.perfWeekly, data: insightsData.performance.weekly },
              { title: t.analytics.perfMonthly, data: insightsData.performance.monthly },
            ].map((block) => {
              const pct = block.data.changePercent;
              const isUp = pct !== null && pct > 0;
              const isDown = pct !== null && pct < 0;
              return (
                <div
                  key={block.title}
                  className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80"
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                    <span>{block.title}</span>
                    {isUp ? (
                      <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    ) : isDown ? (
                      <TrendingDown className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                    ) : (
                      <Minus className="w-4 h-4 text-slate-400" />
                    )}
                  </div>
                  <div
                    className={`mt-2 font-mono text-xl font-black ${
                      isUp
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : isDown
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {pct !== null
                      ? `${pct > 0 ? '+' : ''}${pct.toFixed(2)}%`
                      : t.analytics.insufficientData}
                  </div>
                  <div className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                    {block.data.changeVnd !== null
                      ? formatMetricDelta(block.data.changeVnd, insightsData.unit ?? activeUnit)
                      : '—'}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Spread Stats + Anomaly List */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 space-y-2.5 text-xs">
              <h3 className="font-bold text-slate-900 dark:text-white uppercase tracking-wider text-[11px]">
                {t.analytics.spreadStatsTitle}
              </h3>
              <div className="grid grid-cols-2 gap-3 font-mono">
                <div className="bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-100 dark:border-slate-800">
                  <span className="text-slate-400 font-sans text-[11px]">
                    {t.analytics.currentSpread}
                  </span>
                  <div className="text-base font-extrabold text-amber-700 dark:text-amber-400 mt-0.5">
                    {insightsData.spreadStats.currentSpread.toFixed(2)} {t.common.millionShort}
                  </div>
                </div>
                <div className="bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-100 dark:border-slate-800">
                  <span className="text-slate-400 font-sans text-[11px]">
                    {t.analytics.avgSpread30d}
                  </span>
                  <div className="text-base font-extrabold text-slate-900 dark:text-white mt-0.5">
                    {insightsData.spreadStats.averageSpread.toFixed(2)} {t.common.millionShort}
                  </div>
                </div>
              </div>
              {insightsData.spreadStats.narrowestBrand && insightsData.spreadStats.widestBrand && (
                <div className="text-slate-600 dark:text-slate-400 space-y-1 pt-1">
                  <p>
                    • {t.analytics.narrowestSpread}{' '}
                    <strong className="text-slate-900 dark:text-slate-200">
                      {insightsData.spreadStats.narrowestBrand.source} (
                      {insightsData.spreadStats.narrowestBrand.symbol})
                    </strong>{' '}
                    —{' '}
                    <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                      {insightsData.spreadStats.narrowestBrand.spread.toFixed(2)}{' '}
                      {t.common.millionShort}
                    </span>
                  </p>
                  <p>
                    • {t.analytics.widestSpread}{' '}
                    <strong className="text-slate-900 dark:text-slate-200">
                      {insightsData.spreadStats.widestBrand.source} (
                      {insightsData.spreadStats.widestBrand.symbol})
                    </strong>{' '}
                    —{' '}
                    <span className="font-mono font-bold text-amber-700 dark:text-amber-400">
                      {insightsData.spreadStats.widestBrand.spread.toFixed(2)}{' '}
                      {t.common.millionShort}
                    </span>
                  </p>
                </div>
              )}
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 space-y-2.5 text-xs">
              <h3 className="font-bold text-slate-900 dark:text-white uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>{t.analytics.anomaliesTitle}</span>
              </h3>
              {insightsData.anomalies.length === 0 ? (
                <p className="text-slate-500 dark:text-slate-400 py-4">{t.analytics.noAnomalies}</p>
              ) : (
                <ul className="space-y-2">
                  {insightsData.anomalies.map((a) => (
                    <li
                      key={`${a.date}-${a.symbol}`}
                      className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <div className="font-mono font-bold text-slate-900 dark:text-white">
                            {a.date} · {formatPriceByUnit(a.sellPrice, insightsData.unit ?? activeUnit, locale)}
                          </div>
                          <div className="text-[11px] text-slate-600 dark:text-slate-400">{a.note}</div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                            a.direction === 'SPIKE_UP'
                              ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30'
                              : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30'
                          }`}
                        >
                          Z = {a.zScore}
                        </span>
                      </div>
                      {a.aiAttribution && (
                        <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 text-[11px] text-purple-800 dark:text-purple-300 leading-relaxed">
                          <span className="font-semibold">AI Attribution: </span>
                          {a.aiAttribution}
                        </div>
                      )}
                      {a.relatedNews && a.relatedNews.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {a.relatedNews.map((rn, idx) => (
                            <a
                              key={`${a.date}-news-${idx}`}
                              href={rn.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-amber-50 dark:hover:bg-amber-500/15 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 max-w-full truncate"
                            >
                              <span className="font-semibold text-amber-700 dark:text-amber-400">
                                [{rn.source}]
                              </span>
                              <span className="truncate">{rn.title}</span>
                            </a>
                          ))}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
