'use client';

import React, { useState, useEffect } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { CoffeeHistoryPoint, CoffeeHistoryResponse, HistoryRange } from '@goldpulse/types';
import { COFFEE_SYMBOL_OPTIONS, getPriceUnitForSymbol, getSymbolLabel } from '@/lib/market-constants';
import { formatCoffeePrice } from '@/lib/formatters';
import { fetchWithCache, getCachedData, prefetchJson } from '@/lib/client-cache';
import { usePreferences } from './preferences-provider';
import { Calendar, Loader2, AlertCircle, RefreshCw } from 'lucide-react';

interface CoffeePriceChartProps {
  initialSymbol?: string;
  initialRange?: HistoryRange;
}

const RANGE_OPTIONS: HistoryRange[] = ['7d', '30d', '90d', '6m', '1y'];

export function CoffeePriceChart({
  initialSymbol = 'COFFEE_VN_AVG',
  initialRange = '30d',
}: CoffeePriceChartProps) {
  const { t, locale, isDark } = usePreferences();
  const [symbol, setSymbol] = useState(initialSymbol);
  const [range, setRange] = useState<HistoryRange>(initialRange);
  const initialCacheUrl = `/api/coffee/history?symbol=${encodeURIComponent(initialSymbol)}&range=${initialRange}`;
  const [data, setData] = useState<CoffeeHistoryPoint[]>(() => {
    const cached = getCachedData<CoffeeHistoryResponse>(initialCacheUrl);
    return cached?.data?.success && Array.isArray(cached.data.data) ? cached.data.data : [];
  });
  const [unit, setUnit] = useState<'VND_PER_KG' | 'USD_PER_TON' | 'USC_PER_LB'>(
    getPriceUnitForSymbol(initialSymbol) as 'VND_PER_KG' | 'USD_PER_TON' | 'USC_PER_LB'
  );
  const [loading, setLoading] = useState(() => {
    const cached = getCachedData<CoffeeHistoryResponse>(initialCacheUrl);
    return !(cached?.data?.success && Array.isArray(cached.data.data));
  });
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const url = `/api/coffee/history?symbol=${encodeURIComponent(symbol)}&range=${range}`;
    const forceRefresh = reloadKey > 0;
    const cached = !forceRefresh ? getCachedData<CoffeeHistoryResponse>(url) : null;

    if (cached?.data?.success && Array.isArray(cached.data.data)) {
      setData(cached.data.data);
      if (cached.data.unit) setUnit(cached.data.unit);
      setError(null);
      setLoading(false);
      if (cached.isFresh) {
        return () => controller.abort();
      }
    } else {
      setLoading(true);
      setError(null);
    }

    async function loadHistory() {
      try {
        const json = await fetchWithCache<CoffeeHistoryResponse>(url, {
          ttlMs: 60_000,
          forceRefresh,
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        if (json.success && Array.isArray(json.data)) {
          setData(json.data);
          if (json.unit) setUnit(json.unit);
        } else {
          setError(t.coffee.chartError);
        }
      } catch (err) {
        if (controller.signal.aborted || (err as Error).name === 'AbortError') return;
        setError(t.coffee.chartError);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadHistory();
    return () => {
      controller.abort();
    };
  }, [symbol, range, reloadKey, t.coffee.chartError]);

  const formatShortDate = (raw: string) => {
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return raw;
    return `${d.getDate()}/${d.getMonth() + 1}`;
  };

  const formatYAxis = (val: number) => {
    if (unit === 'VND_PER_KG') return `${Math.round(val / 1000)}k`;
    if (unit === 'USD_PER_TON') return `$${Math.round(val)}`;
    return `${val.toFixed(0)}¢`;
  };

  const gridColor = isDark ? '#334155' : '#E2E8F0';
  const tickColor = isDark ? '#94A3B8' : '#64748B';

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-6 shadow-xs mb-8 transition-colors">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-100 dark:border-slate-800">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
            {t.coffee.chartTitle}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {t.coffee.chartSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label={t.coffee.colProduct}
            value={symbol}
            onChange={(e) => setSymbol(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
          >
            {COFFEE_SYMBOL_OPTIONS.map((opt) => (
              <option key={opt.symbol} value={opt.symbol}>
                {locale === 'en' ? opt.labelEn : opt.label}
              </option>
            ))}
          </select>

          <div className="inline-flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200/80 dark:border-slate-700">
            <Calendar className="w-3.5 h-3.5 text-slate-400 mx-1.5 hidden sm:block" />
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt}
                type="button"
                onMouseEnter={() =>
                  void prefetchJson(
                    `/api/coffee/history?symbol=${encodeURIComponent(symbol)}&range=${opt}`
                  )
                }
                onClick={() => setRange(opt)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                  range === opt
                    ? 'bg-slate-900 dark:bg-emerald-500 text-white dark:text-slate-950 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {opt.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-6 h-80 w-full">
        {loading ? (
          <div className="h-full flex items-center justify-center text-slate-400 text-sm gap-2">
            <Loader2 className="w-5 h-5 animate-spin text-emerald-500" />
            <span>{t.common.loading}</span>
          </div>
        ) : error ? (
          <div className="h-full flex flex-col items-center justify-center text-center gap-2 text-rose-600 dark:text-rose-400 text-sm">
            <AlertCircle className="w-6 h-6" />
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setReloadKey((k) => k + 1)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {t.common.retry}
            </button>
          </div>
        ) : data.length === 0 ? (
          <div className="h-full flex items-center justify-center text-slate-400 text-sm">
            {t.coffee.chartEmpty}
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 10, right: 16, left: 4, bottom: 4 }}>
              <defs>
                <linearGradient id="coffeePriceGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10B981" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#10B981" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
              <XAxis
                dataKey="timestamp"
                tickFormatter={formatShortDate}
                tick={{ fontSize: 11, fill: tickColor }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                domain={['auto', 'auto']}
                tickFormatter={formatYAxis}
                tick={{ fontSize: 11, fill: tickColor }}
                axisLine={false}
                tickLine={false}
                width={56}
              />
              <Tooltip
                content={({ active, payload, label }) => {
                  if (!active || !payload || payload.length === 0) return null;
                  const val = Number(payload[0].value ?? 0);
                  const dateLabel = label
                    ? new Date(String(label)).toLocaleDateString(
                        locale === 'en' ? 'en-US' : 'vi-VN'
                      )
                    : '';
                  return (
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 shadow-lg text-xs">
                      <div className="font-semibold text-slate-500 dark:text-slate-400 mb-1">
                        {dateLabel}
                      </div>
                      <div className="font-bold text-slate-900 dark:text-white">
                        {getSymbolLabel(symbol, locale)}
                      </div>
                      <div className="font-mono font-extrabold text-emerald-600 dark:text-emerald-400 text-sm mt-0.5">
                        {formatCoffeePrice(val, unit, locale)}
                      </div>
                    </div>
                  );
                }}
              />
              <Area
                type="monotone"
                dataKey="price"
                stroke="#10B981"
                strokeWidth={2.5}
                fillOpacity={1}
                fill="url(#coffeePriceGradient)"
                activeDot={{ r: 5, fill: '#10B981', strokeWidth: 2, stroke: '#fff' }}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
