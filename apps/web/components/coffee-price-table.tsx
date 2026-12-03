'use client';

import React, { useState, useMemo } from 'react';
import { CoffeePriceItem } from '@goldpulse/types';
import {
  formatCoffeeDelta,
  formatCoffeePrice,
  formatDateLocalized,
} from '@/lib/formatters';
import { getSymbolLabel } from '@/lib/market-constants';
import { usePreferences } from './preferences-provider';
import {
  TrendingUp,
  TrendingDown,
  Minus,
  Search,
  Download,
  Bell,
  Clock,
  ArrowUpDown,
} from 'lucide-react';

type CoffeeMarketFilter = 'ALL' | 'DOMESTIC' | 'INTERNATIONAL';
type CoffeeSortKey = 'default' | 'price_desc' | 'price_asc' | 'delta_desc';

interface CoffeePriceTableProps {
  prices: CoffeePriceItem[];
  onOpenAlert?: (symbol: string) => void;
}

export function CoffeePriceTable({ prices, onOpenAlert }: CoffeePriceTableProps) {
  const { t, locale } = usePreferences();
  const [marketFilter, setMarketFilter] = useState<CoffeeMarketFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<CoffeeSortKey>('default');

  const filteredPrices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = prices.filter((item) => {
      const isDomestic = item.unit === 'VND_PER_KG';
      if (marketFilter === 'DOMESTIC' && !isDomestic) return false;
      if (marketFilter === 'INTERNATIONAL' && isDomestic) return false;
      if (q) {
        const localized = getSymbolLabel(item.symbol, locale, item.name).toLowerCase();
        if (
          !localized.includes(q) &&
          !item.name.toLowerCase().includes(q) &&
          !item.region.toLowerCase().includes(q) &&
          !item.coffeeType.toLowerCase().includes(q) &&
          !item.symbol.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });

    if (sortBy === 'default') return list;
    return [...list].sort((a, b) => {
      switch (sortBy) {
        case 'price_desc':
          return b.price - a.price;
        case 'price_asc':
          return a.price - b.price;
        case 'delta_desc':
          return b.deltaPercent - a.deltaPercent;
        default:
          return 0;
      }
    });
  }, [prices, marketFilter, searchQuery, sortBy, locale]);

  const handleExportCsv = () => {
    const headers = [
      'Symbol',
      t.coffee.colProduct,
      t.coffee.colRegion,
      t.coffee.colType,
      t.coffee.colPrice,
      t.common.unit,
      t.coffee.colChange,
      t.coffee.colUpdated,
    ];
    const escapeCell = (val: string | number) => {
      const str = String(val);
      return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
    };
    const rows = filteredPrices.map((item) =>
      [
        item.symbol,
        getSymbolLabel(item.symbol, locale, item.name),
        item.region,
        item.coffeeType,
        item.price,
        item.unit,
        formatCoffeeDelta(item.delta, item.unit),
        formatDateLocalized(item.updatedAt, locale),
      ]
        .map(escapeCell)
        .join(',')
    );
    const csv = `\uFEFF${headers.map(escapeCell).join(',')}\n${rows.join('\n')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `goldpulse-coffee-prices-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-xs mb-8 overflow-hidden transition-colors">
      <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
            {t.coffee.tableTitle}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {t.coffee.tableSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.coffee.searchPlaceholder}
              className="pl-8 pr-3 py-1.5 w-48 sm:w-56 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 border border-slate-200/80 dark:border-slate-700 text-xs font-semibold">
            {(
              [
                ['ALL', t.coffee.filterAll],
                ['DOMESTIC', t.coffee.filterDomestic],
                ['INTERNATIONAL', t.coffee.filterInternational],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setMarketFilter(val)}
                className={`px-2.5 py-1 rounded-lg transition-all ${
                  marketFilter === val
                    ? 'bg-slate-900 dark:bg-emerald-500 text-white dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center gap-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5">
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as CoffeeSortKey)}
              className="bg-transparent text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none dark:[&>option]:bg-slate-900"
            >
              <option value="default">{t.coffee.sortDefault}</option>
              <option value="price_desc">{t.coffee.sortPriceDesc}</option>
              <option value="price_asc">{t.coffee.sortPriceAsc}</option>
              <option value="delta_desc">{t.coffee.sortDeltaDesc}</option>
            </select>
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white border border-slate-700 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t.coffee.exportCsv}</span>
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50/90 dark:bg-slate-950/60 border-b border-slate-100 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-bold">
              <th className="py-3.5 px-6">{t.coffee.colProduct}</th>
              <th className="py-3.5 px-4">{t.coffee.colRegion}</th>
              <th className="py-3.5 px-4">{t.coffee.colType}</th>
              <th className="py-3.5 px-4 text-right">{t.coffee.colPrice}</th>
              <th className="py-3.5 px-4 text-right">{t.coffee.colChange}</th>
              <th className="py-3.5 px-4">{t.coffee.colUpdated}</th>
              {onOpenAlert && <th className="py-3.5 px-6 text-right">{t.coffee.colAction}</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
            {filteredPrices.length === 0 ? (
              <tr>
                <td
                  colSpan={onOpenAlert ? 7 : 6}
                  className="py-10 text-center text-xs text-slate-500 dark:text-slate-400"
                >
                  {t.coffee.emptyFilter}
                </td>
              </tr>
            ) : (
              filteredPrices.map((item) => {
                const isUp = item.delta > 0;
                const isDown = item.delta < 0;
                const isDomestic = item.unit === 'VND_PER_KG';
                return (
                  <tr
                    key={item.symbol}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3.5 px-6">
                      <div className="font-bold text-slate-900 dark:text-white text-sm">
                        {getSymbolLabel(item.symbol, locale, item.name)}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                        {item.symbol}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                          isDomestic
                            ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                            : 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-500/30'
                        }`}
                      >
                        {item.region}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-xs font-semibold text-slate-600 dark:text-slate-300">
                      {item.coffeeType === 'DOMESTIC_AVG'
                        ? 'Robusta (AVG)'
                        : item.coffeeType === 'ROBUSTA'
                        ? 'Robusta'
                        : 'Arabica'}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-extrabold text-slate-900 dark:text-white">
                      {formatCoffeePrice(item.price, item.unit, locale)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs font-bold">
                      <span
                        className={`inline-flex items-center justify-end gap-1 ${
                          isUp
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : isDown
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-400'
                        }`}
                      >
                        {isUp ? (
                          <TrendingUp className="w-3.5 h-3.5" />
                        ) : isDown ? (
                          <TrendingDown className="w-3.5 h-3.5" />
                        ) : (
                          <Minus className="w-3.5 h-3.5" />
                        )}
                        <span>{formatCoffeeDelta(item.delta, item.unit)}</span>
                        {item.deltaPercent !== 0 && (
                          <span className="opacity-80">
                            ({item.deltaPercent > 0 ? '+' : ''}
                            {item.deltaPercent.toFixed(2)}%)
                          </span>
                        )}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {formatDateLocalized(item.updatedAt, locale)}
                      </span>
                    </td>
                    {onOpenAlert && (
                      <td className="py-3.5 px-6 text-right">
                        <button
                          type="button"
                          onClick={() => onOpenAlert(item.symbol)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 text-emerald-800 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/30 transition-colors"
                        >
                          <Bell className="w-3 h-3" />
                          <span>{t.priceTable.setAlert}</span>
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
