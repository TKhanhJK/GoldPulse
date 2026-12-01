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
  BrandComparisonResponse,
  HistoryRange,
  MarketInsightsResponse,
  WorldGoldConversion,
} from '@goldpulse/types';
import { SiteNavbar } from './site-navbar';
import { WorldGoldCard } from './world-gold-card';
import { GOLD_SYMBOL_OPTIONS, DEFAULT_FALLBACK_SJC_SELL } from '@/lib/market-constants';
import { formatCurrencyVND, formatDateVN } from '@/lib/formatters';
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
} from 'lucide-react';

interface AnalyticsDashboardProps {
  initialHistory: AnalyticsHistoryResponse;
  initialComparison: BrandComparisonResponse;
  initialInsights: MarketInsightsResponse;
  initialWorldGold: WorldGoldConversion | null;
}

const RANGE_OPTIONS: Array<{ value: HistoryRange; label: string }> = [
  { value: '7d', label: '7 Ngày' },
  { value: '30d', label: '30 Ngày' },
  { value: '90d', label: '90 Ngày' },
  { value: '6m', label: '6 Tháng' },
  { value: '1y', label: '1 Năm' },
];

const COMPARE_PRESETS = [
  { symbol: 'SJC_1L', label: 'SJC 1L', color: '#D97706' },
  { symbol: 'DOJI_HN', label: 'DOJI HN', color: '#2563EB' },
  { symbol: 'PNJ_24K', label: 'PNJ 24K', color: '#059669' },
  { symbol: 'BTMC_SJC', label: 'BTMC SJC', color: '#7C3AED' },
  { symbol: 'SJC_NHAN', label: 'Nhẫn SJC', color: '#E11D48' },
  { symbol: 'BTMC_NHAN', label: 'Nhẫn BTMC', color: '#0891B2' },
];

export function AnalyticsDashboard({
  initialHistory,
  initialComparison,
  initialInsights,
  initialWorldGold,
}: AnalyticsDashboardProps) {
  const [selectedSymbol, setSelectedSymbol] = useState(initialHistory.symbol);
  const [selectedRange, setSelectedRange] = useState<HistoryRange>(initialHistory.range);
  const [historyData, setHistoryData] = useState<AnalyticsHistoryResponse>(initialHistory);
  const [insightsData, setInsightsData] = useState<MarketInsightsResponse>(initialInsights);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const [compareSymbols, setCompareSymbols] = useState<string[]>(initialComparison.symbols);
  const [compareRange, setCompareRange] = useState<HistoryRange>(initialComparison.range);
  const [comparisonData, setComparisonData] = useState<BrandComparisonResponse>(initialComparison);
  const [loadingCompare, setLoadingCompare] = useState(false);

  // Tải lại lịch sử + Market Insights khi đổi symbol hoặc khoảng thời gian
  useEffect(() => {
    if (selectedSymbol === initialHistory.symbol && selectedRange === initialHistory.range) {
      return;
    }
    let mounted = true;
    setLoadingHistory(true);
    Promise.all([
      fetch(`/api/analytics/history?symbol=${selectedSymbol}&range=${selectedRange}`).then((r) => r.json()),
      fetch(`/api/analytics/insights?symbol=${selectedSymbol}`).then((r) => r.json()),
    ])
      .then(([histJson, insJson]) => {
        if (!mounted) return;
        if (histJson?.success) setHistoryData(histJson);
        if (insJson?.success) setInsightsData(insJson);
      })
      .catch((err) => console.error('[ANALYTICS LOAD ERROR]', err))
      .finally(() => {
        if (mounted) setLoadingHistory(false);
      });

    return () => {
      mounted = false;
    };
  }, [selectedSymbol, selectedRange, initialHistory.symbol, initialHistory.range]);

  // Tải lại so sánh thương hiệu
  useEffect(() => {
    const joined = compareSymbols.join(',');
    if (joined === initialComparison.symbols.join(',') && compareRange === initialComparison.range) {
      return;
    }
    if (compareSymbols.length === 0) return;

    let mounted = true;
    setLoadingCompare(true);
    fetch(`/api/analytics/compare?symbols=${encodeURIComponent(joined)}&range=${compareRange}`)
      .then((r) => r.json())
      .then((json) => {
        if (mounted && json?.success) {
          setComparisonData(json);
        }
      })
      .catch((err) => console.error('[COMPARE LOAD ERROR]', err))
      .finally(() => {
        if (mounted) setLoadingCompare(false);
      });

    return () => {
      mounted = false;
    };
  }, [compareSymbols, compareRange, initialComparison.symbols, initialComparison.range]);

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

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <SiteNavbar />

      <main id="main-content" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full flex-1 space-y-8">
        {/* Hero */}
        <section className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-slate-200">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full bg-slate-900 text-amber-400 mb-3">
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Advanced Gold Market Analytics</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              Phân Tích Chuyên Sâu Thị Trường Vàng Việt Nam
            </h1>
            <p className="text-sm text-slate-600 mt-1.5 max-w-2xl">
              Theo dõi lịch sử dài hạn, so sánh trực tiếp đa thương hiệu (SJC, DOJI, PNJ, Bảo Tín Minh Châu), đối chiếu giá quốc tế XAU/USD và phát hiện biến động bất thường bằng Z-score.
            </p>
          </div>
          <Link
            href="/prediction"
            className="inline-flex items-center gap-2 self-start md:self-auto px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs shadow-sm transition-all"
          >
            <Brain className="w-4 h-4" />
            <span>Mở Phòng Dự Báo AI (7/14/30N)</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </section>

        {/* SECTION 2.1: HISTORICAL GOLD PRICE */}
        <section className="bg-white border border-slate-200/90 rounded-2xl p-6 shadow-xs space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Activity className="w-5 h-5 text-amber-500" />
                <span>2.1. Lịch Sử Giá Vàng & Thống Kê Biên Độ</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Phân tích giá mua vào – bán ra, đỉnh – đáy, giá trung bình và tỷ lệ thay đổi theo khung thời gian
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Chọn sản phẩm vàng phân tích lịch sử"
                value={selectedSymbol}
                onChange={(e) => setSelectedSymbol(e.target.value)}
                className="bg-white border border-slate-200 text-slate-800 text-xs font-semibold rounded-xl px-3 py-1.5 focus:outline-none focus:border-amber-500"
              >
                {GOLD_SYMBOL_OPTIONS.map((opt) => (
                  <option key={opt.symbol} value={opt.symbol}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-xs">
                {RANGE_OPTIONS.map((r) => (
                  <button
                    key={r.value}
                    type="button"
                    onClick={() => setSelectedRange(r.value)}
                    className={`px-2.5 py-1 rounded-lg font-semibold transition-all ${
                      selectedRange === r.value
                        ? 'bg-slate-900 text-amber-400 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Minh bạch khi DB chưa đủ số ngày yêu cầu */}
          {summary.isPartialData && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-50/80 border border-amber-200 text-xs text-amber-900">
              <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <strong>Lưu ý dữ liệu thực tế:</strong> Bạn đang chọn khung{' '}
                <strong>{summary.requestedDays} ngày</strong>, hiện cơ sở dữ liệu GoldPulse đang lưu{' '}
                <strong className="font-mono">{summary.actualDaysAvailable} phiên ngày thực tế</strong> cho mã{' '}
                <strong className="font-mono">{selectedSymbol}</strong>. Hệ thống không tự tạo dữ liệu lịch sử giả; biểu đồ sẽ tự mở rộng đầy đủ khi crawler tiếp tục tích lũy theo thời gian.
              </div>
            </div>
          )}

          {/* 6 KPI Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Mua vào mới nhất</span>
              <div className="mt-1 font-mono text-base font-extrabold text-slate-900 tabular-nums">
                {summary.latestBuy > 0 ? formatCurrencyVND(summary.latestBuy) : '—'}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Bán ra mới nhất</span>
              <div className="mt-1 font-mono text-base font-extrabold text-amber-700 tabular-nums">
                {summary.latestSell > 0 ? formatCurrencyVND(summary.latestSell) : '—'}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-100">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">Cao nhất kỳ</span>
              <div className="mt-1 font-mono text-base font-extrabold text-emerald-800 tabular-nums">
                {summary.highestSell > 0 ? formatCurrencyVND(summary.highestSell) : '—'}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-rose-50/60 border border-rose-100">
              <span className="text-[10px] font-bold uppercase tracking-wider text-rose-700">Thấp nhất kỳ</span>
              <div className="mt-1 font-mono text-base font-extrabold text-rose-800 tabular-nums">
                {summary.lowestSell > 0 ? formatCurrencyVND(summary.lowestSell) : '—'}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Trung bình kỳ</span>
              <div className="mt-1 font-mono text-base font-extrabold text-slate-900 tabular-nums">
                {summary.averageSell > 0 ? formatCurrencyVND(summary.averageSell) : '—'}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-900 text-white">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Thay đổi kỳ (%)</span>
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
                {summary.changeVnd > 0 ? '+' : ''}
                {summary.changeVnd.toFixed(2)} tr
              </div>
            </div>
          </div>

          {/* Historical Chart */}
          <div className="w-full h-80 relative">
            {loadingHistory && (
              <div className="absolute inset-0 bg-white/75 z-10 flex items-center justify-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-5 h-5 animate-spin text-amber-500" />
                <span>Đang tải chuỗi lịch sử giá...</span>
              </div>
            )}
            {historyData.data.length === 0 ? (
              <div className="w-full h-full flex items-center justify-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
                Chưa có bản ghi lịch sử thực tế cho mã {selectedSymbol} trong cơ sở dữ liệu.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={historyData.data} margin={{ top: 10, right: 20, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
                  <XAxis dataKey="timestamp" tickFormatter={formatShortDate} stroke="#94A3B8" fontSize={11} />
                  <YAxis stroke="#94A3B8" fontSize={11} domain={['auto', 'auto']} />
                  <Tooltip
                    labelFormatter={(label) => formatDateVN(String(label))}
                    formatter={(val) => [`${Number(val).toFixed(2)} tr/lượng`]}
                  />
                  <Legend verticalAlign="top" align="right" wrapperStyle={{ fontSize: 12 }} />
                  <Line
                    name="Giá Bán ra"
                    type="monotone"
                    dataKey="sellPrice"
                    stroke="#D97706"
                    strokeWidth={2.5}
                    dot={{ r: 2.5 }}
                  />
                  <Line
                    name="Giá Mua vào"
                    type="monotone"
                    dataKey="buyPrice"
                    stroke="#059669"
                    strokeWidth={2.2}
                    dot={{ r: 2.5 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        {/* SECTION 2.2: GOLD BRAND COMPARISON */}
        <section className="bg-white border border-slate-200/90 rounded-2xl p-6 shadow-xs space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Layers className="w-5 h-5 text-blue-600" />
                <span>2.2. So Sánh Giá Giữa Các Thương Hiệu Vàng</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Đối chiếu song song giá mua vào, bán ra, chênh lệch Spread và biểu đồ biến động nhiều thương hiệu trên cùng một trục
              </p>
            </div>

            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-xs self-start">
              {RANGE_OPTIONS.slice(0, 3).map((r) => (
                <button
                  key={r.value}
                  type="button"
                  onClick={() => setCompareRange(r.value)}
                  className={`px-2.5 py-1 rounded-lg font-semibold transition-all ${
                    compareRange === r.value
                      ? 'bg-slate-900 text-amber-400'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>

          {/* Brand Checkboxes */}
          <div className="flex flex-wrap items-center gap-2">
            {COMPARE_PRESETS.map((preset) => {
              const active = compareSymbols.includes(preset.symbol);
              return (
                <button
                  key={preset.symbol}
                  type="button"
                  onClick={() => toggleCompareSymbol(preset.symbol)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900 shadow-2xs'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-slate-400'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: preset.color }}
                  />
                  <span>{preset.label}</span>
                </button>
              );
            })}
          </div>

          {comparisonData.missingSymbols.length > 0 && (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center gap-2">
              <Info className="w-4 h-4 text-slate-400 shrink-0" />
              <span>
                Chưa có bản ghi thực tế trong DB cho: <strong>{comparisonData.missingSymbols.join(', ')}</strong> (chạy Crawler trong trang Quản trị để thu thập dữ liệu mới từ nguồn BTMC/SJC/DOJI/PNJ).
              </span>
            </div>
          )}

          {/* Brand Comparison Table */}
          <div className="overflow-x-auto rounded-xl border border-slate-100">
            <table className="w-full text-left text-xs whitespace-nowrap">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase tracking-wider font-semibold">
                  <th className="py-3 px-4">Thương Hiệu</th>
                  <th className="py-3 px-4">Sản Phẩm</th>
                  <th className="py-3 px-4 text-right">Giá Mua Vào</th>
                  <th className="py-3 px-4 text-right">Giá Bán Ra</th>
                  <th className="py-3 px-4 text-right">Chênh Lệch (Spread)</th>
                  <th className="py-3 px-4 text-right">Biến Động Bán</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono">
                {comparisonData.brands.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400 font-sans">
                      Chưa có dữ liệu so sánh cho các thương hiệu đã chọn.
                    </td>
                  </tr>
                ) : (
                  comparisonData.brands.map((b) => (
                    <tr key={b.symbol} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-sans font-bold text-slate-900">{b.source}</td>
                      <td className="py-3 px-4 font-sans text-slate-700">{b.name}</td>
                      <td className="py-3 px-4 text-right font-semibold text-slate-800">
                        {formatCurrencyVND(b.buyPrice)}
                      </td>
                      <td className="py-3 px-4 text-right font-extrabold text-amber-700">
                        {formatCurrencyVND(b.sellPrice)}
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-slate-900">
                        {b.spread.toFixed(2)} tr
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-bold ${
                          b.deltaSell > 0
                            ? 'text-emerald-600'
                            : b.deltaSell < 0
                            ? 'text-rose-600'
                            : 'text-slate-400'
                        }`}
                      >
                        {b.deltaSell > 0 ? '+' : ''}
                        {b.deltaSell.toFixed(2)} tr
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
              <div className="absolute inset-0 bg-white/75 z-10 flex items-center justify-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
                <span>Đang đồng bộ biểu đồ đa thương hiệu...</span>
              </div>
            )}
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={comparisonData.series} margin={{ top: 10, right: 20, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
                <XAxis dataKey="date" tickFormatter={formatShortDate} stroke="#94A3B8" fontSize={11} />
                <YAxis stroke="#94A3B8" fontSize={11} domain={['auto', 'auto']} />
                <Tooltip formatter={(val) => [`${Number(val).toFixed(2)} tr/lượng`]} />
                <Legend verticalAlign="top" align="right" wrapperStyle={{ fontSize: 12 }} />
                {COMPARE_PRESETS.filter((p) => compareSymbols.includes(p.symbol)).map((preset) => (
                  <Line
                    key={preset.symbol}
                    name={preset.label}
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

        {/* SECTION 2.3: GLOBAL VS VIETNAM GOLD PRICE */}
        <section className="space-y-3">
          <WorldGoldCard sjcSellPrice={sjcCurrentSell} liveSnapshot={initialWorldGold ?? undefined} />
          <div className="bg-slate-900 text-slate-200 rounded-2xl p-5 text-xs leading-relaxed flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="font-bold text-amber-400 flex items-center gap-1.5">
                <Scale className="w-4 h-4" />
                <span>Công thức quy đổi & Giả định minh bạch</span>
              </div>
              <p>
                <strong>Giá quy đổi (triệu VNĐ/lượng)</strong> = (Giá XAU/USD × 1,205653 troy oz/lượng × Tỷ giá USD/VND) ÷ 1.000.000.
                Đơn vị: 1 lượng vàng Việt Nam = 37,5 gram; 1 troy ounce = 31,1034768 gram.
              </p>
              <p className="text-slate-400">
                Lưu ý: Con số quy đổi <strong>chưa bao gồm</strong> thuế nhập khẩu, thuế VAT, phí bảo hiểm vận chuyển, chi phí dập vàng miếng SJC và biên độ chênh lệch cung – cầu nội địa.
              </p>
            </div>
          </div>
        </section>

        {/* SECTION 2.4: MARKET INSIGHTS */}
        <section className="bg-white border border-slate-200/90 rounded-2xl p-6 shadow-xs space-y-5">
          <div className="pb-4 border-b border-slate-100">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-emerald-600" />
              <span>2.4. Market Insights & Phát Hiện Biến Động Bất Thường ({insightsData.symbol})</span>
            </h2>
            <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{insightsData.summaryText}</p>
          </div>

          {/* Daily / Weekly / Monthly Performance */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              { title: 'Biến động Ngày (1 phiên)', data: insightsData.performance.daily },
              { title: 'Biến động Tuần (7 phiên)', data: insightsData.performance.weekly },
              { title: 'Biến động Tháng (30 phiên)', data: insightsData.performance.monthly },
            ].map((block) => {
              const pct = block.data.changePercent;
              const isUp = pct !== null && pct > 0;
              const isDown = pct !== null && pct < 0;
              return (
                <div key={block.title} className="p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                    <span>{block.title}</span>
                    {isUp ? (
                      <TrendingUp className="w-4 h-4 text-emerald-600" />
                    ) : isDown ? (
                      <TrendingDown className="w-4 h-4 text-rose-600" />
                    ) : (
                      <Minus className="w-4 h-4 text-slate-400" />
                    )}
                  </div>
                  <div
                    className={`mt-2 font-mono text-xl font-black ${
                      isUp ? 'text-emerald-600' : isDown ? 'text-rose-600' : 'text-slate-700'
                    }`}
                  >
                    {pct !== null ? `${pct > 0 ? '+' : ''}${pct.toFixed(2)}%` : 'Chưa đủ dữ liệu'}
                  </div>
                  <div className="text-xs font-mono text-slate-500 mt-0.5">
                    {block.data.changeVnd !== null
                      ? `${block.data.changeVnd > 0 ? '+' : ''}${block.data.changeVnd.toFixed(2)} tr/lượng`
                      : '—'}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Spread Stats + Anomaly List */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2.5 text-xs">
              <h3 className="font-bold text-slate-900 uppercase tracking-wider text-[11px]">
                Thống Kê Biên Độ Chênh Lệch Mua – Bán (Spread)
              </h3>
              <div className="grid grid-cols-2 gap-3 font-mono">
                <div className="bg-white p-3 rounded-lg border border-slate-100">
                  <span className="text-slate-400 font-sans text-[11px]">Spread hiện tại</span>
                  <div className="text-base font-extrabold text-amber-700 mt-0.5">
                    {insightsData.spreadStats.currentSpread.toFixed(2)} tr
                  </div>
                </div>
                <div className="bg-white p-3 rounded-lg border border-slate-100">
                  <span className="text-slate-400 font-sans text-[11px]">Trung bình 30 ngày</span>
                  <div className="text-base font-extrabold text-slate-900 mt-0.5">
                    {insightsData.spreadStats.averageSpread.toFixed(2)} tr
                  </div>
                </div>
              </div>
              {insightsData.spreadStats.narrowestBrand && insightsData.spreadStats.widestBrand && (
                <div className="text-slate-600 space-y-1 pt-1">
                  <p>
                    • Biên độ hẹp nhất thị trường:{' '}
                    <strong>
                      {insightsData.spreadStats.narrowestBrand.source} ({insightsData.spreadStats.narrowestBrand.symbol})
                    </strong>{' '}
                    — <span className="font-mono font-bold text-emerald-700">{insightsData.spreadStats.narrowestBrand.spread.toFixed(2)} tr</span>
                  </p>
                  <p>
                    • Biên độ rộng nhất thị trường:{' '}
                    <strong>
                      {insightsData.spreadStats.widestBrand.source} ({insightsData.spreadStats.widestBrand.symbol})
                    </strong>{' '}
                    — <span className="font-mono font-bold text-amber-700">{insightsData.spreadStats.widestBrand.spread.toFixed(2)} tr</span>
                  </p>
                </div>
              )}
            </div>

            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2.5 text-xs">
              <h3 className="font-bold text-slate-900 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                <span>Phát Hiện Biến Động Bất Thường (Z-Score ≥ 1.8)</span>
              </h3>
              {insightsData.anomalies.length === 0 ? (
                <p className="text-slate-500 py-4">
                  Không phát hiện phiên biến động bất thường nào vượt ngưỡng thống kê trong 30 ngày gần nhất.
                </p>
              ) : (
                <ul className="space-y-2">
                  {insightsData.anomalies.map((a) => (
                    <li
                      key={`${a.date}-${a.symbol}`}
                      className="p-2.5 rounded-lg bg-white border border-slate-200 flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="font-mono font-bold text-slate-900">
                          {a.date} · {a.sellPrice.toFixed(2)} tr
                        </div>
                        <div className="text-[11px] text-slate-600">{a.note}</div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                          a.direction === 'SPIKE_UP'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-rose-50 text-rose-700 border border-rose-200'
                        }`}
                      >
                        Z = {a.zScore}
                      </span>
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
