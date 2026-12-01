'use client';

import React, { useState, useMemo } from 'react';
import { GoldPriceItem, PriceChangeDirection } from '@goldpulse/types';
import { formatCurrencyVND, formatDelta, formatDateVN } from '@/lib/formatters';
import { TrendingUp, TrendingDown, Minus, Clock, ShieldCheck, Bell, Search, ArrowUpDown, Download } from 'lucide-react';

type PriceSortKey = 'default' | 'sell_asc' | 'sell_desc' | 'spread_asc' | 'delta_desc';

interface PriceTableProps {
  prices: GoldPriceItem[];
  changedSymbols?: Record<string, PriceChangeDirection>;
  onOpenAlert?: (symbol: string) => void;
}

export function PriceTable({ prices, changedSymbols, onOpenAlert }: PriceTableProps) {
  const [selectedSource, setSelectedSource] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<PriceSortKey>('default');

  const sources = ['ALL', 'SJC', 'DOJI', 'PNJ', 'BTMC'];

  const filteredPrices = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();

    const filtered = prices.filter((p) => {
      if (selectedSource !== 'ALL' && p.source.toUpperCase() !== selectedSource) {
        return false;
      }
      if (
        normalizedQuery &&
        !p.name.toLowerCase().includes(normalizedQuery) &&
        !p.symbol.toLowerCase().includes(normalizedQuery) &&
        !p.source.toLowerCase().includes(normalizedQuery)
      ) {
        return false;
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
  }, [prices, selectedSource, searchQuery, sortBy]);

  const handleExportCsv = () => {
    const headers = [
      'Mã sản phẩm',
      'Loại vàng',
      'Đơn vị',
      'Giá mua (triệu VNĐ/lượng)',
      'Biến động mua',
      'Giá bán (triệu VNĐ/lượng)',
      'Biến động bán',
      'Chênh lệch Spread',
      'Cập nhật',
    ];

    const escapeCell = (val: string | number) => {
      const str = String(val);
      return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
    };

    const rows = filteredPrices.map((item) =>
      [
        item.symbol,
        item.name,
        item.source,
        item.buyPrice.toFixed(2),
        item.deltaBuy.toFixed(2),
        item.sellPrice.toFixed(2),
        item.deltaSell.toFixed(2),
        item.spread.toFixed(2),
        formatDateVN(item.updatedAt),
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
    <div className="bg-white border border-slate-200/90 rounded-2xl p-6 shadow-xs mb-8">
      {/* Table Header & Brand Filter Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-6 border-b border-slate-100 gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 tracking-tight flex items-center">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 mr-2.5"></span>
            Bảng Giá Thị Trường Chi Tiết
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Niêm yết giá mua vào - bán ra chính thức từ các doanh nghiệp kinh doanh vàng uy tín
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
              placeholder="Tìm loại vàng..."
              aria-label="Tìm kiếm theo tên loại vàng hoặc thương hiệu"
              className="pl-8 pr-3 py-1.5 w-44 sm:w-48 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-amber-500 transition-colors"
            />
          </div>

          <div className="inline-flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-2.5 py-1.5">
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <select
              aria-label="Sắp xếp bảng giá vàng"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as PriceSortKey)}
              className="bg-transparent text-xs font-medium text-slate-700 focus:outline-none"
            >
              <option value="default">Mặc định</option>
              <option value="sell_asc">Giá bán: Thấp → Cao</option>
              <option value="sell_desc">Giá bán: Cao → Thấp</option>
              <option value="spread_asc">Chênh lệch (Spread) thấp nhất</option>
              <option value="delta_desc">Tăng mạnh nhất</option>
            </select>
          </div>

          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-xs">
            {sources.map((src) => (
              <button
                key={src}
                type="button"
                onClick={() => setSelectedSource(src)}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-all ${
                  selectedSource === src
                    ? 'bg-amber-500 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {src === 'ALL' ? 'Tất cả nguồn' : src}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredPrices.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 transition-colors disabled:opacity-40"
            title="Xuất bảng giá đang hiển thị ra file CSV"
          >
            <Download className="w-3.5 h-3.5 text-amber-600" />
            <span>Xuất CSV</span>
          </button>
        </div>
      </div>

      {/* Table Content */}
      <div className="overflow-x-auto mt-4 rounded-xl border border-slate-100">
        <table className="w-full text-left text-xs whitespace-nowrap">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-600 uppercase tracking-wider font-semibold">
              <th className="py-3 px-4">Loại Vàng</th>
              <th className="py-3 px-4">Đơn Vị</th>
              <th className="py-3 px-4 text-right">Giá Mua Vào</th>
              <th className="py-3 px-4 text-right">Biến Động (Mua)</th>
              <th className="py-3 px-4 text-right">Giá Bán Ra</th>
              <th className="py-3 px-4 text-right">Biến Động (Bán)</th>
              <th className="py-3 px-4 text-right">Chênh Lệch</th>
              <th className="py-3 px-4 text-right">Cập Nhật</th>
              <th className="py-3 px-4 text-center">Cảnh Báo</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 font-mono">
            {filteredPrices.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-8 text-center text-slate-400 font-sans">
                  Không có dữ liệu giá nào phù hợp với bộ lọc
                </td>
              </tr>
            ) : (
              filteredPrices.map((item) => {
                const isBuyUp = item.deltaBuy > 0;
                const isBuyDown = item.deltaBuy < 0;

                const isSellUp = item.deltaSell > 0;
                const isSellDown = item.deltaSell < 0;
                const liveChange = changedSymbols?.[item.symbol];
                const rowHighlightClass =
                  liveChange === 'up'
                    ? 'bg-emerald-50/70'
                    : liveChange === 'down'
                    ? 'bg-rose-50/70'
                    : liveChange === 'changed'
                    ? 'bg-amber-50/60'
                    : '';

                return (
                  <tr
                    key={item.symbol}
                    className={`hover:bg-amber-50/20 transition-colors duration-500 group ${rowHighlightClass}`}
                  >
                    {/* Loại vàng */}
                    <td className="py-3.5 px-4 font-sans font-semibold text-slate-900 group-hover:text-amber-700 transition-colors">
                      {item.name}
                    </td>

                    {/* Đơn vị cung cấp */}
                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-sans font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                        <ShieldCheck className="w-3 h-3 mr-1 text-amber-600" />
                        {item.source}
                      </span>
                    </td>

                    {/* Giá Mua */}
                    <td className="py-3.5 px-4 text-right font-bold text-slate-800">
                      {formatCurrencyVND(item.buyPrice)}
                    </td>

                    {/* Biến Động Mua */}
                    <td className="py-3.5 px-4 text-right">
                      <span
                        className={`inline-flex items-center justify-end text-[11px] font-bold ${
                          isBuyUp
                            ? 'text-emerald-600'
                            : isBuyDown
                            ? 'text-rose-600'
                            : 'text-slate-400'
                        }`}
                      >
                        {isBuyUp && <TrendingUp className="w-3 h-3 mr-0.5" />}
                        {isBuyDown && <TrendingDown className="w-3 h-3 mr-0.5" />}
                        {!isBuyUp && !isBuyDown && <Minus className="w-3 h-3 mr-0.5" />}
                        {formatDelta(item.deltaBuy)} tr
                      </span>
                    </td>

                    {/* Giá Bán */}
                    <td className="py-3.5 px-4 text-right font-extrabold text-slate-900">
                      {formatCurrencyVND(item.sellPrice)}
                    </td>

                    {/* Biến Động Bán */}
                    <td className="py-3.5 px-4 text-right">
                      <span
                        className={`inline-flex items-center justify-end text-[11px] font-bold ${
                          isSellUp
                            ? 'text-emerald-600'
                            : isSellDown
                            ? 'text-rose-600'
                            : 'text-slate-400'
                        }`}
                      >
                        {isSellUp && <TrendingUp className="w-3 h-3 mr-0.5" />}
                        {isSellDown && <TrendingDown className="w-3 h-3 mr-0.5" />}
                        {!isSellUp && !isSellDown && <Minus className="w-3 h-3 mr-0.5" />}
                        {formatDelta(item.deltaSell)} tr
                      </span>
                    </td>

                    {/* Chênh Lệch Spread */}
                    <td className="py-3.5 px-4 text-right font-bold text-amber-700">
                      {formatCurrencyVND(item.spread)}
                    </td>

                    {/* Cập Nhật */}
                    <td className="py-3.5 px-4 text-right text-slate-500 font-sans text-[11px]">
                      <span className="inline-flex items-center text-slate-400">
                        <Clock className="w-3 h-3 mr-1 text-slate-400" />
                        {formatDateVN(item.updatedAt)}
                      </span>
                    </td>

                    {/* Nút Cảnh Báo Giá */}
                    <td className="py-3.5 px-4 text-center font-sans">
                      <button
                        type="button"
                        onClick={() => onOpenAlert?.(item.symbol)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200/80 transition-colors"
                        title={`Đặt cảnh báo giá cho ${item.name}`}
                      >
                        <Bell className="w-3 h-3 text-amber-600" />
                        <span>Đặt chuông</span>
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
