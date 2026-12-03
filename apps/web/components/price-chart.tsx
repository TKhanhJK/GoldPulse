'use client';

import React, { useState, useEffect } from 'react';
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
import { PriceHistoryPoint, PriceHistoryResponse } from '@goldpulse/types';
import { Calendar, Loader2, AlertCircle, RefreshCw } from 'lucide-react';
import { GOLD_SYMBOL_OPTIONS } from '@/lib/market-constants';
import { fetchWithCache, getCachedData, prefetchJson } from '@/lib/client-cache';
import { usePreferences } from './preferences-provider';

interface PriceChartProps {
  initialSymbol?: string;
  initialRange?: '7d' | '30d';
}

interface ChartTooltipEntry {
  name?: string;
  value?: number;
  color?: string;
}

interface CustomPriceTooltipProps {
  active?: boolean;
  payload?: ChartTooltipEntry[];
  label?: string;
}

const AVAILABLE_SYMBOLS = GOLD_SYMBOL_OPTIONS;

export function PriceChart({
  initialSymbol = 'SJC_1L',
  initialRange = '7d',
}: PriceChartProps) {
  const { t, locale, isDark } = usePreferences();
  const [symbol, setSymbol] = useState(initialSymbol);
  const [range, setRange] = useState<'7d' | '30d'>(initialRange);
  const initialCacheUrl = `/api/prices/history?symbol=${initialSymbol}&range=${initialRange}`;
  const [data, setData] = useState<PriceHistoryPoint[]>(() => {
    const cached = getCachedData<PriceHistoryResponse>(initialCacheUrl);
    return cached?.data?.success && cached.data.data ? cached.data.data : [];
  });
  const [loading, setLoading] = useState(() => {
    const cached = getCachedData<PriceHistoryResponse>(initialCacheUrl);
    return !(cached?.data?.success && cached.data.data);
  });
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const url = `/api/prices/history?symbol=${symbol}&range=${range}`;
    const forceRefresh = reloadKey > 0;
    const cached = !forceRefresh ? getCachedData<PriceHistoryResponse>(url) : null;

    if (cached?.data?.success && cached.data.data) {
      setData(cached.data.data);
      setError(null);
      setLoading(false);
      if (cached.isFresh) {
        return () => controller.abort();
      }
    } else {
      setLoading(true);
      setError(null);
    }

    async function fetchHistory() {
      try {
        const json = await fetchWithCache<PriceHistoryResponse>(url, {
          ttlMs: 60_000,
          forceRefresh,
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        if (json.success && json.data) {
          setData(json.data);
        } else {
          setError(t.priceChart.errorLoad);
        }
      } catch (err) {
        if (controller.signal.aborted || (err as Error).name === 'AbortError') return;
        console.error('Lỗi khi tải lịch sử giá:', err);
        setError(t.priceChart.errorConnect);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void fetchHistory();
    return () => {
      controller.abort();
    };
  }, [symbol, range, reloadKey, t.priceChart.errorConnect, t.priceChart.errorLoad]);

  // Format hiển thị ngày trên trục X
  const formatXAxis = (tickItem: string) => {
    try {
      const d = new Date(tickItem);
      return `${d.getDate()}/${d.getMonth() + 1}`;
    } catch {
      return tickItem;
    }
  };

  // Tooltip tùy biến hỗ trợ sáng & tối
  const CustomTooltip = ({ active, payload, label }: CustomPriceTooltipProps) => {
    if (active && payload && payload.length && label) {
      const date = new Date(label);
      const formattedDate = `${date.getDate()}/${date.getMonth() + 1}/${date.getFullYear()}`;

      return (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-3 rounded-xl shadow-lg text-xs space-y-1.5">
          <p className="text-slate-500 dark:text-slate-400 font-semibold">{formattedDate}</p>
          {payload.map((entry, index) => (
            <p key={`tooltip-${index}`} style={{ color: entry.color }} className="font-mono font-bold">
              {entry.name}: {entry.value?.toFixed(2)} {t.common.millionVndPerTael}
            </p>
          ))}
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
      {/* Chart Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-6 border-b border-slate-100 dark:border-slate-800 gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight flex items-center">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500 mr-2.5"></span>
            {t.priceChart.title}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {t.priceChart.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Symbol Selector */}
          <select
            aria-label={t.priceChart.symbolAria}
            value={symbol}
            onChange={(e) => setSymbol(e.target.value)}
            className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs font-medium rounded-xl px-3 py-1.5 focus:outline-none focus:border-amber-500 shadow-2xs transition-colors"
          >
            {AVAILABLE_SYMBOLS.map((s) => (
              <option key={s.symbol} value={s.symbol}>
                {locale === 'en' ? s.labelEn : s.label}
              </option>
            ))}
          </select>

          {/* Range Buttons */}
          <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 p-0.5 text-xs">
            <button
              type="button"
              onMouseEnter={() => void prefetchJson(`/api/prices/history?symbol=${symbol}&range=7d`)}
              onClick={() => setRange('7d')}
              className={`px-3 py-1 rounded-lg font-semibold transition-all ${
                range === '7d'
                  ? 'bg-amber-500 text-white dark:text-slate-950 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t.priceChart.days7}
            </button>
            <button
              type="button"
              onMouseEnter={() => void prefetchJson(`/api/prices/history?symbol=${symbol}&range=30d`)}
              onClick={() => setRange('30d')}
              className={`px-3 py-1 rounded-lg font-semibold transition-all ${
                range === '30d'
                  ? 'bg-amber-500 text-white dark:text-slate-950 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t.priceChart.days30}
            </button>
          </div>
        </div>
      </div>

      {/* Chart Canvas */}
      <div className="w-full h-80 mt-6 relative">
        {loading && (
          <div className="absolute inset-0 bg-white/70 dark:bg-slate-900/75 backdrop-blur-2xs z-10 flex flex-col items-center justify-center text-slate-500 dark:text-slate-300 text-xs">
            <Loader2 className="w-6 h-6 animate-spin text-amber-500 mb-2" />
            <span>{t.priceChart.loading}</span>
          </div>
        )}

        {error && !loading ? (
          <div className="w-full h-full flex flex-col items-center justify-center text-slate-500 dark:text-slate-400 text-xs gap-3">
            <AlertCircle className="w-7 h-7 text-rose-500" />
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setReloadKey((k) => k + 1)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-100 dark:hover:bg-amber-500/25 text-amber-900 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30 font-semibold transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{t.common.retry}</span>
            </button>
          </div>
        ) : data.length === 0 && !loading ? (
          <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 text-xs">
            <Calendar className="w-8 h-8 mb-2 opacity-50" />
            {t.priceChart.emptyData}
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 10, right: 20, left: -10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
              <XAxis
                dataKey="timestamp"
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
              <Tooltip content={<CustomTooltip />} />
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
              <Line
                name={t.priceChart.sellLine}
                type="monotone"
                dataKey="sellPrice"
                stroke="#F59E0B"
                strokeWidth={2.5}
                dot={{ r: 3, fill: '#F59E0B', strokeWidth: 0 }}
                activeDot={{ r: 5, stroke: isDark ? '#0F172A' : '#FFF', strokeWidth: 2 }}
              />
              <Line
                name={t.priceChart.buyLine}
                type="monotone"
                dataKey="buyPrice"
                stroke="#10B981"
                strokeWidth={2.5}
                dot={{ r: 3, fill: '#10B981', strokeWidth: 0 }}
                activeDot={{ r: 5, stroke: isDark ? '#0F172A' : '#FFF', strokeWidth: 2 }}
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
