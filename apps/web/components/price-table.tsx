'use client';

import React, { useState, useMemo } from 'react';
import { GoldPriceItem, PriceChangeDirection } from '@goldpulse/types';
import { formatCurrencyVND, formatDelta, formatDateLocalized } from '@/lib/formatters';
import { getSymbolLabel } from '@/lib/market-constants';
import { usePreferences } from './preferences-provider';
import { GoldBrandLogo } from './gold-brand-logo';
import { TrendingUp, TrendingDown, Minus, Clock, Bell, Search, ArrowUpDown, Download } from 'lucide-react';

type PriceSortKey = 'default' | 'sell_asc' | 'sell_desc' | 'spread_asc' | 'delta_desc';
type GoldDisplayUnit = 'TAEL' | 'CHI';

interface PriceTableProps {
  prices: GoldPriceItem[];
  changedSymbols?: Record<string, PriceChangeDirection>;
  onOpenAlert?: (symbol: string) => void;
}

export function PriceTable({ prices, changedSymbols, onOpenAlert }: PriceTableProps) {
  const { t, locale } = usePreferences();
  const [selectedSource, setSelectedSource] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<PriceSortKey>('default');
  const [displayUnit, setDisplayUnit] = useState<GoldDisplayUnit>('TAEL');

  const unitDivisor = displayUnit === 'CHI' ? 10 : 1;
  const primaryUnitSuffix =
    displayUnit === 'CHI'
      ? locale === 'en'
        ? 'M/chi'
        : 'tr/chỉ'
      : locale === 'en'
        ? 'M/tael'
        : 'tr/lượng';
  const secondaryUnitPrefix =
    displayUnit === 'CHI'
      ? locale === 'en'
        ? '1 tael:'
        : '1 lượng:'
      : locale === 'en'
        ? '1 chi:'
        : '1 chỉ:';

  const sources = ['ALL', 'SJC', 'DOJI', 'PNJ', 'BTMC'];

  const filteredPrices = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();

    const filtered = prices.filter((p) => {
      if (selectedSource !== 'ALL' && p.source.toUpperCase() !== selectedSource) {
        return false;
      }
      if (normalizedQuery) {
        const localizedName = getSymbolLabel(p.symbol, locale, p.name).toLowerCase();
        if (
          !p.name.toLowerCase().includes(normalizedQuery) &&
          !localizedName.includes(normalizedQuery) &&
          !p.symbol.toLowerCase().includes(normalizedQuery) &&
          !p.source.toLowerCase().includes(normalizedQuery)
        ) {
          return false;
        }
      }
      return true;
    });

    if (sortBy === 'default') return filtered;

    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'sell_asc':
          return a.sellPrice - b.sellPrice;
        case 'sell_desc':
          return b.sellPrice - a.sellPrice;
        case 'spread_asc':
          return a.spread - b.spread;
        case 'delta_desc':
          return b.deltaSell - a.deltaSell;
        default:
          return 0;
      }
    });
  }, [prices, selectedSource, searchQuery, sortBy, locale]);

  const handleExportCsv = () => {
    const headers = [...t.priceTable.csvHeaders];

    const escapeCell = (val: string | number) => {
      const str = String(val);
      return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
    };

    const rows = filteredPrices.map((item) =>
      [
        item.symbol,
        getSymbolLabel(item.symbol, locale, item.name),
        item.source,
        item.buyPrice.toFixed(2),
        item.deltaBuy.toFixed(2),
        item.sellPrice.toFixed(2),
        item.deltaSell.toFixed(2),
        item.spread.toFixed(2),
        formatDateLocalized(item.updatedAt, locale),
      ]
        .map(escapeCell)
        .join(',')
    );

    const csvContent = `\uFEFF${headers.map(escapeCell).join(',')}\n${rows.join('\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `goldpulse-prices-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-6 shadow-xs mb-8 transition-colors">
      {/* Table Header & Brand Filter Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-6 border-b border-slate-100 dark:border-slate-800 gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight flex items-center">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 mr-2.5"></span>
            {t.priceTable.title}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {t.priceTable.subtitle}
          </p>
        </div>

        {/* Source Filter Tabs + Search & Sort */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.priceTable.searchPlaceholder}
              aria-label={t.priceTable.searchAria}
              className="pl-8 pr-3 py-1.5 w-44 sm:w-48 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-amber-500 transition-colors"
            />
          </div>

          <div className="inline-flex items-center gap-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5">
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <select
              aria-label={t.priceTable.sortAria}
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as PriceSortKey)}
              className="bg-transparent text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none dark:[&>option]:bg-slate-900"
            >
              <option value="default">{t.priceTable.sortDefault}</option>
              <option value="sell_asc">{t.priceTable.sortSellAsc}</option>
              <option value="sell_desc">{t.priceTable.sortSellDesc}</option>
              <option value="spread_asc">{t.priceTable.sortSpreadAsc}</option>
              <option value="delta_desc">{t.priceTable.sortDeltaDesc}</option>
            </select>
          </div>

          {/* Chuyển đổi nhanh đơn vị Lượng / Chỉ */}
          <div
            role="group"
            aria-label={locale === 'en' ? 'Gold price unit' : 'Đơn vị hiển thị giá vàng'}
            className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 p-0.5 text-xs"
          >
            <button
              type="button"
              onClick={() => setDisplayUnit('TAEL')}
              className={`px-2.5 py-1.5 rounded-lg font-bold transition-all ${
                displayUnit === 'TAEL'
                  ? 'bg-slate-900 dark:bg-amber-500 text-amber-400 dark:text-slate-950 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {locale === 'en' ? '1 Tael' : '1 Lượng'}
            </button>
            <button
              type="button"
              onClick={() => setDisplayUnit('CHI')}
              className={`px-2.5 py-1.5 rounded-lg font-bold transition-all ${
                displayUnit === 'CHI'
                  ? 'bg-slate-900 dark:bg-amber-500 text-amber-400 dark:text-slate-950 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {locale === 'en' ? '1 Chi' : '1 Chỉ'}
            </button>
          </div>

          <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 p-0.5 text-xs">
            {sources.map((src) => (
              <button
                key={src}
                type="button"
                onClick={() => setSelectedSource(src)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg font-semibold transition-all ${
                  selectedSource === src
                    ? 'bg-amber-500 text-white dark:text-slate-950 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {src !== 'ALL' && <GoldBrandLogo brand={src} size="xs" />}
                <span>{src === 'ALL' ? t.priceTable.allSources : src}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredPrices.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition-colors disabled:opacity-40"
            title={t.priceTable.exportCsvTitle}
          >
            <Download className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>{t.priceTable.exportCsv}</span>
          </button>
        </div>
      </div>

      {/* Table Content */}
      <div className="overflow-x-auto mt-4 rounded-xl border border-slate-100 dark:border-slate-800">
        <table className="w-full text-left text-xs whitespace-nowrap">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 uppercase tracking-wider font-semibold">
              <th className="py-3 px-4">{t.priceTable.headers.goldType}</th>
              <th className="py-3 px-4">{t.priceTable.headers.brand}</th>
              <th className="py-3 px-4 text-right">{t.priceTable.headers.buyPrice}</th>
              <th className="py-3 px-4 text-right">{t.priceTable.headers.buyChange}</th>
              <th className="py-3 px-4 text-right">{t.priceTable.headers.sellPrice}</th>
              <th className="py-3 px-4 text-right">{t.priceTable.headers.sellChange}</th>
              <th className="py-3 px-4 text-right">{t.priceTable.headers.spread}</th>
              <th className="py-3 px-4 text-right">{t.priceTable.headers.updated}</th>
              <th className="py-3 px-4 text-center">{t.priceTable.headers.alert}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
            {filteredPrices.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-8 text-center text-slate-400 font-sans">
                  {t.priceTable.emptyFilter}
                </td>
              </tr>
            ) : (
              filteredPrices.map((item) => {
                const isBuyUp = item.deltaBuy > 0;
                const isBuyDown = item.deltaBuy < 0;

                const isSellUp = item.deltaSell > 0;
                const isSellDown = item.deltaSell < 0;
                const liveChange = changedSymbols?.[item.symbol];
                const displayName = getSymbolLabel(item.symbol, locale, item.name);
                const rowHighlightClass =
                  liveChange === 'up'
                    ? 'bg-emerald-50/70 dark:bg-emerald-500/10'
                    : liveChange === 'down'
                    ? 'bg-rose-50/70 dark:bg-rose-500/10'
                    : liveChange === 'changed'
                    ? 'bg-amber-50/60 dark:bg-amber-500/10'
                    : '';

                return (
                  <tr
                    key={item.symbol}
                    className={`hover:bg-amber-50/20 dark:hover:bg-amber-500/5 transition-colors duration-500 group ${rowHighlightClass}`}
                  >
                    {/* Loại vàng */}
                    <td className="py-3.5 px-4 font-sans font-semibold text-slate-900 dark:text-slate-100 group-hover:text-amber-700 dark:group-hover:text-amber-400 transition-colors">
                      <div className="flex items-center gap-2.5">
                        <GoldBrandLogo brand={item.source} size="sm" />
                        <span>{displayName}</span>
                      </div>
                    </td>

                    {/* Đơn vị cung cấp */}
                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-[11px] font-sans font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                        <GoldBrandLogo brand={item.source} size="xs" />
                        <span>{item.source}</span>
                      </span>
                    </td>

                    {/* Giá Mua (+ dòng phụ 1 chỉ / 1 lượng) */}
                    <td className="py-3.5 px-4 text-right">
                      <div className="font-bold text-slate-800 dark:text-slate-200">
                        {(item.buyPrice / unitDivisor).toFixed(2)}{' '}
                        <span className="text-[10px] font-medium text-slate-400">{primaryUnitSuffix}</span>
                      </div>
                      <div className="text-[10px] text-slate-400 dark:text-slate-500 font-medium mt-0.5">
                        {secondaryUnitPrefix}{' '}
                        <span className="font-semibold text-slate-500 dark:text-slate-400">
                          {displayUnit === 'CHI'
                            ? formatCurrencyVND(item.buyPrice)
                            : `${(item.buyPrice / 10).toFixed(2)} ${t.common.millionShort}`}
                        </span>
                      </div>
                    </td>

                    {/* Biến Động Mua */}
                    <td className="py-3.5 px-4 text-right">
                      <span
                        className={`inline-flex items-center justify-end text-[11px] font-bold ${
                          isBuyUp
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : isBuyDown
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {isBuyUp && <TrendingUp className="w-3 h-3 mr-0.5" />}
                        {isBuyDown && <TrendingDown className="w-3 h-3 mr-0.5" />}
                        {!isBuyUp && !isBuyDown && <Minus className="w-3 h-3 mr-0.5" />}
                        {formatDelta(item.deltaBuy / unitDivisor)} {t.common.millionShort}
                      </span>
                    </td>

                    {/* Giá Bán (+ dòng phụ 1 chỉ / 1 lượng) */}
                    <td className="py-3.5 px-4 text-right">
                      <div className="font-extrabold text-slate-900 dark:text-white">
                        {(item.sellPrice / unitDivisor).toFixed(2)}{' '}
                        <span className="text-[10px] font-medium text-slate-400">{primaryUnitSuffix}</span>
                      </div>
                      <div className="text-[10px] text-slate-400 dark:text-slate-500 font-medium mt-0.5">
                        {secondaryUnitPrefix}{' '}
                        <span className="font-semibold text-amber-700 dark:text-amber-400">
                          {displayUnit === 'CHI'
                            ? formatCurrencyVND(item.sellPrice)
                            : `${(item.sellPrice / 10).toFixed(2)} ${t.common.millionShort}`}
                        </span>
                      </div>
                    </td>

                    {/* Biến Động Bán */}
                    <td className="py-3.5 px-4 text-right">
                      <span
                        className={`inline-flex items-center justify-end text-[11px] font-bold ${
                          isSellUp
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : isSellDown
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {isSellUp && <TrendingUp className="w-3 h-3 mr-0.5" />}
                        {isSellDown && <TrendingDown className="w-3 h-3 mr-0.5" />}
                        {!isSellUp && !isSellDown && <Minus className="w-3 h-3 mr-0.5" />}
                        {formatDelta(item.deltaSell / unitDivisor)} {t.common.millionShort}
                      </span>
                    </td>

                    {/* Chênh Lệch Spread */}
                    <td className="py-3.5 px-4 text-right font-bold text-amber-700 dark:text-amber-400">
                      <div>{(item.spread / unitDivisor).toFixed(2)} {t.common.millionShort}</div>
                      {displayUnit === 'TAEL' && (
                        <div className="text-[10px] font-medium text-slate-400 dark:text-slate-500 mt-0.5">
                          {(item.spread / 10).toFixed(2)} /chỉ
                        </div>
                      )}
                    </td>

                    {/* Cập Nhật */}
                    <td className="py-3.5 px-4 text-right text-slate-500 dark:text-slate-400 font-sans text-[11px]">
                      <span className="inline-flex items-center text-slate-400 dark:text-slate-500">
                        <Clock className="w-3 h-3 mr-1 text-slate-400 dark:text-slate-500" />
                        {formatDateLocalized(item.updatedAt, locale)}
                      </span>
                    </td>

                    {/* Nút Cảnh Báo Giá */}
                    <td className="py-3.5 px-4 text-center font-sans">
                      <button
                        type="button"
                        onClick={() => onOpenAlert?.(item.symbol)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-100 dark:hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 border border-amber-200/80 dark:border-amber-500/30 transition-colors"
                        title={`${t.priceTable.setAlertTitlePrefix} ${displayName}`}
                      >
                        <Bell className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                        <span>{t.priceTable.setAlert}</span>
                      </button>
                    </td>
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
