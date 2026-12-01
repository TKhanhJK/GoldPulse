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
import { PREDICTION_SYMBOL_OPTIONS } from '@/lib/market-constants';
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
  const [symbol, setSymbol] = useState(initialPrediction.symbol);
  const [days, setDays] = useState<PredictionHorizonDays>(initialPrediction.horizonDays);
  const [data, setData] = useState<AiPredictionResponse>(initialPrediction);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (symbol === initialPrediction.symbol && days === initialPrediction.horizonDays) {
      return;
    }
    let mounted = true;
    setLoading(true);
    setError(null);
    fetch(`/api/prediction?symbol=${encodeURIComponent(symbol)}&days=${days}`)
      .then((res) => res.json())
      .then((json) => {
        if (!mounted) return;
        if (json?.success) {
          setData(json);
        } else {
          setError(json?.error || 'Không thể tải dự báo AI.');
        }
      })
      .catch(() => {
        if (mounted) setError('Mất kết nối tới máy chủ khi tải dự báo AI.');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [symbol, days, initialPrediction.symbol, initialPrediction.horizonDays]);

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

  const formatUnitPrice = (val: number) =>
    data.unit === 'USD/oz' ? `$${val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : `${val.toFixed(2)} tr`;

  const trendBadge =
    data.trend === 'UP'
      ? {
          label: 'XU HƯỚNG TĂNG',
          cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
          Icon: TrendingUp,
        }
      : data.trend === 'DOWN'
      ? {
          label: 'XU HƯỚNG GIẢM',
          cls: 'bg-rose-50 text-rose-700 border-rose-200',
          Icon: TrendingDown,
        }
      : {
          label: 'ĐI NGANG / TÍCH LŨY',
          cls: 'bg-slate-100 text-slate-700 border-slate-200',
          Icon: Minus,
        };

  const TrendIcon = trendBadge.Icon;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <SiteNavbar />

      <main id="main-content" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full flex-1 space-y-8">
        {/* Header & Filter Bar */}
        <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-6 border-b border-slate-200">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full bg-purple-950 text-amber-400 mb-3">
              <Brain className="w-3.5 h-3.5" />
              <span>AI Gold Price Prediction Engine</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              Dự Báo Giá Vàng Định Lượng & Kiểm Định Sai Số
            </h1>
            <p className="text-sm text-slate-600 mt-1.5 max-w-2xl">
              Mô hình chuỗi thời gian độc lập hỗ trợ SJC, DOJI, PNJ, Bảo Tín Minh Châu và XAU/USD với chân trời 7 / 14 / 30 ngày, khoảng dự báo 95% và kiểm định Walk-Forward (MAE, RMSE, MAPE).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Chọn sản phẩm dự báo AI"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
              className="bg-white border border-slate-200 text-slate-900 text-xs font-semibold rounded-xl px-3.5 py-2 focus:outline-none focus:border-purple-500 shadow-2xs"
            >
              {PREDICTION_SYMBOL_OPTIONS.map((opt) => (
                <option key={opt.symbol} value={opt.symbol}>
                  {opt.label}
                </option>
              ))}
            </select>

            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 text-xs shadow-2xs">
              {HORIZON_OPTIONS.map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => setDays(h)}
                  className={`px-3 py-1 rounded-lg font-bold transition-all ${
                    days === h
                      ? 'bg-slate-900 text-amber-400'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {h} Ngày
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
                ? 'bg-amber-50 border-amber-300 text-amber-950'
                : 'bg-blue-50 border-blue-200 text-blue-900'
            }`}
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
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
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {error}
          </div>
        )}

        {/* 4 Summary Analysis Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Xu Hướng Dự Báo ({data.horizonDays}N)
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

          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Giá Dự Báo Cuối Kỳ
            </span>
            <div className="mt-2 font-mono text-2xl font-black text-purple-700 tabular-nums">
              {formatUnitPrice(data.predictedEndPrice)}
            </div>
            <p className="text-xs text-slate-500 mt-1 font-mono">
              Hiện tại: <strong className="text-slate-800">{formatUnitPrice(data.currentPrice)}</strong>
            </p>
          </div>

          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Biến Động Dự Kiến (%)
            </span>
            <div
              className={`mt-2 font-mono text-2xl font-black tabular-nums ${
                data.expectedChangePercent > 0
                  ? 'text-emerald-600'
                  : data.expectedChangePercent < 0
                  ? 'text-rose-600'
                  : 'text-slate-700'
              }`}
            >
              {data.expectedChangePercent > 0 ? '+' : ''}
              {data.expectedChangePercent.toFixed(2)}%
            </div>
            <p className="text-xs text-slate-500 mt-1 font-mono">
              {data.expectedChange > 0 ? '+' : ''}
              {data.expectedChange.toFixed(2)} {data.unit}
            </p>
          </div>

          <div className="bg-slate-900 text-white rounded-2xl p-5 border border-slate-800 shadow-2xs">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Gauge className="w-3.5 h-3.5 text-amber-400" />
              Độ Bất Định (CI {data.confidenceLevel}%)
            </span>
            <div className="mt-2 font-mono text-2xl font-black text-amber-400 tabular-nums">
              ±{data.uncertaintyPercent.toFixed(2)}%
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              RSI(14): <strong className="font-mono text-white">{data.indicators.rsi}</strong> · Tín hiệu:{' '}
              <strong className="text-amber-300">{data.indicators.trendSignal}</strong>
            </p>
          </div>
        </section>

        {/* Main Prediction Chart */}
        <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                Biểu Đồ Giá Thực Tế vs Dự Báo {data.horizonDays} Ngày ({data.displayName})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Đường liền màu vàng hổ phách: Giá thực tế · Đường nét đứt tím + vùng bóng mờ: Giá dự báo & khoảng bất định 95%
              </p>
            </div>
            <span className="text-[11px] font-mono text-slate-500">
              Đơn vị: <strong>{data.unit}</strong>
            </span>
          </div>

          <div className="w-full h-96 relative">
            {loading && (
              <div className="absolute inset-0 bg-white/75 z-10 flex items-center justify-center gap-2 text-xs text-slate-600">
                <Loader2 className="w-5 h-5 animate-spin text-purple-600" />
                <span>Đang chạy mô hình dự báo & kiểm định Walk-Forward...</span>
              </div>
            )}

            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 10, right: 20, left: -5, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
                <XAxis dataKey="date" tickFormatter={formatShortDate} stroke="#94A3B8" fontSize={11} />
                <YAxis stroke="#94A3B8" fontSize={11} domain={['auto', 'auto']} />
                <Tooltip
                  content={({ active, payload, label }) => {
                    if (!active || !payload?.length || !label) return null;
                    const row = payload[0]?.payload as PredictionChartDatum;
                    const d = new Date(String(label));
                    const dateStr = Number.isNaN(d.getTime())
                      ? String(label)
                      : `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
                    return (
                      <div className="bg-white border border-slate-200 p-3 rounded-xl shadow-lg text-xs space-y-1">
                        <div className="flex items-center justify-between gap-3 pb-1 border-b border-slate-100">
                          <span className="font-bold text-slate-700">{dateStr}</span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                              row.kind === 'forecast'
                                ? 'bg-purple-50 text-purple-700'
                                : 'bg-amber-50 text-amber-800'
                            }`}
                          >
                            {row.kind === 'forecast' ? 'Dự báo' : data.isDemoData ? 'Demo' : 'Thực tế'}
                          </span>
                        </div>
                        {row.actualPrice !== null && (
                          <div className="font-mono text-slate-800">
                            Giá thực tế: <strong>{formatUnitPrice(row.actualPrice)}</strong>
                          </div>
                        )}
                        {row.kind === 'forecast' && row.forecastPrice !== null && (
                          <>
                            <div className="font-mono text-purple-700 font-bold">
                              Dự báo: {formatUnitPrice(row.forecastPrice)}
                            </div>
                            <div className="font-mono text-[11px] text-slate-500">
                              Khoảng 95%: {row.lowerBound?.toFixed(2)} – {row.upperBound?.toFixed(2)}
                            </div>
                          </>
                        )}
                      </div>
                    );
                  }}
                />
                <Legend verticalAlign="top" align="right" wrapperStyle={{ fontSize: 12 }} />
                <Area
                  name="Khoảng dự báo 95%"
                  type="monotone"
                  dataKey="confidenceRange"
                  stroke="none"
                  fill="#8B5CF6"
                  fillOpacity={0.15}
                  connectNulls
                />
                <Line
                  name={data.isDemoData ? 'Chuỗi tham chiếu (DEMO)' : 'Giá thực tế'}
                  type="monotone"
                  dataKey="actualPrice"
                  stroke="#D97706"
                  strokeWidth={2.5}
                  dot={{ r: 2.5 }}
                  connectNulls={false}
                />
                <Line
                  name={`Dự báo ${data.horizonDays} ngày`}
                  type="monotone"
                  dataKey="forecastPrice"
                  stroke="#7C3AED"
                  strokeWidth={2.5}
                  strokeDasharray="6 6"
                  dot={{ r: 3 }}
                  connectNulls
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Walk-Forward Backtest Validation Metrics (MAE, RMSE, MAPE) */}
        <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-slate-700" />
                <span>Kiểm Định Chất Lượng Mô Hình (Walk-Forward Backtest)</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">{data.validation.method}</p>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border ${
                data.validation.verified
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              {data.validation.verified ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Đã kiểm định trên {data.validation.sampleSize} phiên
                </>
              ) : (
                <>
                  <Info className="w-3.5 h-3.5" />
                  Chưa đủ mẫu kiểm định độc lập
                </>
              )}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 font-mono">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80">
              <span className="text-[11px] font-sans font-semibold text-slate-500">
                MAE (Sai số tuyệt đối trung bình)
              </span>
              <div className="text-xl font-black text-slate-900 mt-1">
                {data.validation.mae !== null ? `${data.validation.mae} ${data.unit}` : 'Chưa khả dụng'}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80">
              <span className="text-[11px] font-sans font-semibold text-slate-500">
                RMSE (Căn sai số bình phương TB)
              </span>
              <div className="text-xl font-black text-slate-900 mt-1">
                {data.validation.rmse !== null ? `${data.validation.rmse} ${data.unit}` : 'Chưa khả dụng'}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80">
              <span className="text-[11px] font-sans font-semibold text-slate-500">
                MAPE (Sai số phần trăm trung bình)
              </span>
              <div className="text-xl font-black text-slate-900 mt-1">
                {data.validation.mape !== null ? `${data.validation.mape}%` : 'Chưa khả dụng'}
              </div>
            </div>
          </div>

          <p className="text-xs text-slate-500 leading-relaxed">{data.validation.note}</p>
        </section>

        {/* AI Explanation Panel */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-2.5">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-purple-600" />
              <span>Vì sao hệ thống dự báo xu hướng này?</span>
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">{data.explanation.whySummary}</p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-2.5">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Lightbulb className="w-4 h-4 text-amber-500" />
              <span>Các yếu tố ảnh hưởng chính</span>
            </h3>
            <ul className="space-y-2 text-xs text-slate-600 leading-relaxed">
              {data.explanation.drivers.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-1.5 shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-white rounded-2xl border border-rose-200/80 p-5 shadow-2xs space-y-2.5">
            <h3 className="text-sm font-bold text-rose-900 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-600" />
              <span>Rủi ro & Miễn trừ trách nhiệm</span>
            </h3>
            <ul className="space-y-2 text-xs text-slate-600 leading-relaxed">
              {data.explanation.risks.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-500 mt-1.5 shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <div className="flex justify-end">
          <Link
            href="/analytics"
            className="text-xs font-semibold text-slate-600 hover:text-amber-700 underline"
          >
            Xem phân tích lịch sử & so sánh thương hiệu tại /analytics →
          </Link>
        </div>
      </main>
    </div>
  );
}
