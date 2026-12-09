'use client';

import React, { useEffect, useState, useMemo } from 'react';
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
import type {
  AssetType,
  PredictionHorizonDays,
  PredictionScorecardResponse,
  PredictionTrustGrade,
} from '@goldpulse/types';
import {
  Award,
  BarChart3,
  CheckCircle2,
  Coffee,
  Coins,
  Loader2,
  ShieldCheck,
  Target,
  TrendingUp,
} from 'lucide-react';
import { usePreferences } from './preferences-provider';
import { getSymbolLabel, isCoffeeSymbol } from '@/lib/market-constants';
import { fetchWithCache } from '@/lib/client-cache';

interface AiAccuracyScorecardProps {
  activeSymbol: string;
}

const GRADE_STYLE: Record<
  PredictionTrustGrade,
  { badge: string; labelVi: string; labelEn: string }
> = {
  A: {
    badge:
      'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30',
    labelVi: 'Hạng A · Tin cậy cao',
    labelEn: 'Grade A · High Trust',
  },
  B: {
    badge:
      'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-500/30',
    labelVi: 'Hạng B · Ổn định',
    labelEn: 'Grade B · Reliable',
  },
  C: {
    badge:
      'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-500/30',
    labelVi: 'Hạng C · Thận trọng',
    labelEn: 'Grade C · Cautious',
  },
  PENDING: {
    badge:
      'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700',
    labelVi: 'Đang thu thập mẫu',
    labelEn: 'Collecting Samples',
  },
};

export function AiAccuracyScorecard({ activeSymbol }: AiAccuracyScorecardProps) {
  const { locale, isDark } = usePreferences();
  const isEn = locale === 'en';

  const [assetFilter, setAssetFilter] = useState<'ALL' | AssetType>('ALL');
  const [horizonFilter, setHorizonFilter] = useState<'ALL' | PredictionHorizonDays>('ALL');
  const [selectedSymbol, setSelectedSymbol] = useState<string>(activeSymbol);
  const [scorecard, setScorecard] = useState<PredictionScorecardResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setSelectedSymbol(activeSymbol);
  }, [activeSymbol]);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams();
    params.set('assetType', assetFilter);
    if (horizonFilter !== 'ALL') {
      params.set('horizon', String(horizonFilter));
    }
    if (selectedSymbol) {
      params.set('symbol', selectedSymbol);
    }

    const url = `/api/prediction/scorecard?${params.toString()}`;
    setLoading(true);

    fetchWithCache<PredictionScorecardResponse>(url, {
      ttlMs: 60_000,
      signal: controller.signal,
    })
      .then((res) => {
        if (!controller.signal.aborted && res?.success) {
          setScorecard(res);
        }
      })
      .catch(() => {
        // Giữ nguyên state cũ nếu request bị hủy hoặc lỗi mạng tạm thời
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [assetFilter, horizonFilter, selectedSymbol]);

  const chartData = useMemo(() => {
    if (!scorecard?.timeline) return [];
    return scorecard.timeline.map((pt) => ({
      date: pt.targetDate.slice(5, 10),
      predictedPrice: pt.predictedPrice,
      actualPrice: pt.actualPrice,
      confidenceBand: [pt.lowerBound, pt.upperBound] as [number, number],
      horizonDays: pt.horizonDays,
      ape: pt.ape,
      directionCorrect: pt.directionCorrect,
      withinBand: pt.withinBand,
    }));
  }, [scorecard]);

  const overall = scorecard?.overall;
  const gradeMeta = GRADE_STYLE[overall?.trustGrade ?? 'PENDING'];
  const chartSymbol = scorecard?.timelineSymbol || selectedSymbol;
  const chartIsCoffee = isCoffeeSymbol(chartSymbol);

  return (
    <section
      aria-label={isEn ? 'AI Prediction Accuracy Scorecard' : 'Bảng Minh bạch Hiệu suất Dự báo AI'}
      className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-6"
    >
      {/* Header & Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              <span>
                {isEn
                  ? 'AI Prediction Accuracy Scorecard'
                  : 'Bảng Minh bạch Hiệu suất Dự báo AI Thực chiến'}
              </span>
            </h2>
            <span
              className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${gradeMeta.badge}`}
            >
              <Award className="w-3 h-3" />
              {isEn ? gradeMeta.labelEn : gradeMeta.labelVi}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {isEn
              ? 'Live out-of-sample audit comparing past AI forecasts against realized market prices and 95% confidence bands.'
              : 'Đối chiếu công khai giá AI đã dự báo trước đó với giá thị trường thực tế xảy ra và độ phủ dải tin cậy 95%.'}
          </p>
        </div>

        {/* Bộ lọc Tài sản & Chân trời */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs font-semibold">
            {(['ALL', 'GOLD', 'COFFEE'] as const).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setAssetFilter(item)}
                className={`px-2.5 py-1 rounded-lg transition-colors ${
                  assetFilter === item
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {item === 'ALL'
                  ? isEn
                    ? 'All'
                    : 'Tất cả'
                  : item === 'GOLD'
                  ? isEn
                    ? 'Gold'
                    : 'Vàng'
                  : isEn
                  ? 'Coffee'
                  : 'Cà phê'}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs font-semibold font-mono">
            {(['ALL', 7, 14, 30] as const).map((h) => (
              <button
                key={String(h)}
                type="button"
                onClick={() => setHorizonFilter(h)}
                className={`px-2.5 py-1 rounded-lg transition-colors ${
                  horizonFilter === h
                    ? 'bg-white dark:bg-slate-900 text-amber-700 dark:text-amber-400 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {h === 'ALL' ? (isEn ? 'All' : 'Tất cả') : `${h}D`}
              </button>
            ))}
          </div>
        </div>
      </div>

      {loading && !scorecard ? (
        <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin text-amber-500" />
          <span>{isEn ? 'Loading accuracy scorecard...' : 'Đang tải bảng hiệu suất AI...'}</span>
        </div>
      ) : (
        <>
          {/* 4 KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <span>{isEn ? 'Directional Accuracy' : 'Đúng xu hướng'}</span>
                <TrendingUp className="w-3.5 h-3.5 text-emerald-500" />
              </div>
              <div className="mt-1.5 text-2xl font-extrabold font-mono text-slate-900 dark:text-white">
                {overall?.directionalAccuracy !== null && overall?.directionalAccuracy !== undefined
                  ? `${overall.directionalAccuracy}%`
                  : '—'}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                {isEn ? 'Up/down trend hit rate' : 'Tỷ lệ đoán đúng chiều tăng/giảm'}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <span>{isEn ? 'Mean Error (MAPE)' : 'Sai số bình quân (MAPE)'}</span>
                <Target className="w-3.5 h-3.5 text-amber-500" />
              </div>
              <div className="mt-1.5 text-2xl font-extrabold font-mono text-slate-900 dark:text-white">
                {overall?.avgApe !== null && overall?.avgApe !== undefined
                  ? `${overall.avgApe}%`
                  : '—'}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                {isEn ? 'Lower is more accurate' : 'Càng thấp độ chính xác càng cao'}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <span>{isEn ? '95% Band Coverage' : 'Lọt dải tin cậy 95%'}</span>
                <CheckCircle2 className="w-3.5 h-3.5 text-blue-500" />
              </div>
              <div className="mt-1.5 text-2xl font-extrabold font-mono text-slate-900 dark:text-white">
                {overall?.bandHitRate !== null && overall?.bandHitRate !== undefined
                  ? `${overall.bandHitRate}%`
                  : '—'}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                {isEn ? 'Actual inside forecast band' : 'Giá thực tế nằm trong vùng dự báo'}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <span>{isEn ? 'Audited Samples' : 'Mẫu đã kiểm toán'}</span>
                <BarChart3 className="w-3.5 h-3.5 text-purple-500" />
              </div>
              <div className="mt-1.5 text-2xl font-extrabold font-mono text-slate-900 dark:text-white">
                {overall?.evaluatedCount ?? 0}
                <span className="text-sm font-semibold text-slate-400">
                  {' '}
                  / {overall?.totalLogged ?? 0}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                {overall?.pendingCount ?? 0}{' '}
                {isEn ? 'pending target date' : 'mẫu đang chờ đến hạn đối chiếu'}
              </p>
            </div>
          </div>

          {/* Predicted vs. Actual Chart + Horizon Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Biểu đồ Predicted vs. Actual */}
            <div className="lg:col-span-2 rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 bg-slate-50/40 dark:bg-slate-950/40">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div>
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                    {isEn ? 'Predicted vs. Realized Price' : 'So sánh Giá AI Dự báo vs. Giá Thực tế'}
                    {chartSymbol ? ` · ${getSymbolLabel(chartSymbol, locale)}` : ''}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isEn
                      ? 'Dashed amber = AI forecast, solid emerald = actual market price, shaded = 95% confidence band.'
                      : 'Nét đứt vàng = giá AI dự báo, nét liền xanh = giá thực tế, vùng mờ = dải tin cậy 95%.'}
                  </p>
                </div>
              </div>

              {chartData.length === 0 ? (
                <div className="h-56 flex flex-col items-center justify-center text-center px-4 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/50">
                  <ShieldCheck className="w-7 h-7 text-slate-300 dark:text-slate-600 mb-2" />
                  <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    {isEn
                      ? 'No matured forecasts for this symbol yet'
                      : 'Chưa có bản ghi dự báo nào đến hạn đối chiếu cho mã này'}
                  </p>
                  <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1 max-w-md">
                    {isEn
                      ? 'Each day GoldPulse snapshots AI forecasts into PredictionLog and automatically scores them once their 7D/14D/30D target date arrives.'
                      : 'Mỗi ngày GoldPulse lưu bản chụp dự báo vào PredictionLog và tự động đối chiếu chấm điểm ngay khi đến ngày đích (7D/14D/30D).'}
                  </p>
                </div>
              ) : (
                <div className="h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke={isDark ? '#1e293b' : '#e2e8f0'}
                      />
                      <XAxis
                        dataKey="date"
                        tick={{ fontSize: 11, fill: isDark ? '#94a3b8' : '#64748b' }}
                      />
                      <YAxis
                        domain={['auto', 'auto']}
                        tick={{ fontSize: 11, fill: isDark ? '#94a3b8' : '#64748b' }}
                        width={chartIsCoffee ? 62 : 48}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: isDark ? '#0f172a' : '#ffffff',
                          borderColor: isDark ? '#334155' : '#e2e8f0',
                          borderRadius: '12px',
                          fontSize: '12px',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                      <Area
                        type="monotone"
                        dataKey="confidenceBand"
                        name={isEn ? '95% Band' : 'Dải tin cậy 95%'}
                        fill="#f59e0b"
                        fillOpacity={0.14}
                        stroke="none"
                      />
                      <Line
                        type="monotone"
                        dataKey="predictedPrice"
                        name={isEn ? 'AI Predicted' : 'AI Dự báo'}
                        stroke="#f59e0b"
                        strokeWidth={2}
                        strokeDasharray="5 4"
                        dot={{ r: 3 }}
                      />
                      <Line
                        type="monotone"
                        dataKey="actualPrice"
                        name={isEn ? 'Actual Price' : 'Giá thực tế'}
                        stroke="#10b981"
                        strokeWidth={2.5}
                        dot={{ r: 3.5 }}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* Phân tích theo Chân trời 7D / 14D / 30D */}
            <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 bg-slate-50/40 dark:bg-slate-950/40 flex flex-col justify-between">
              <div>
                <h3 className="text-xs font-bold text-slate-900 dark:text-white mb-3">
                  {isEn ? 'Accuracy by Horizon' : 'Độ chính xác theo Chân trời'}
                </h3>
                <div className="space-y-3">
                  {(scorecard?.byHorizon ?? []).map((h) => {
                    const pct = h.directionalAccuracy ?? 0;
                    return (
                      <div
                        key={h.horizonDays}
                        className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800"
                      >
                        <div className="flex items-center justify-between text-xs mb-1.5">
                          <span className="font-mono font-bold text-slate-900 dark:text-white">
                            {h.horizonDays} {isEn ? 'Days' : 'Ngày'} ({h.horizonDays}D)
                          </span>
                          <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                            {h.directionalAccuracy !== null ? `${h.directionalAccuracy}%` : '—'}
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-amber-500 to-emerald-500 transition-all"
                            style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mt-1.5 font-mono">
                          <span>MAPE: {h.avgApe !== null ? `${h.avgApe}%` : '—'}</span>
                          <span>
                            {h.evaluatedCount}/{h.totalLogged} {isEn ? 'eval' : 'mẫu'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Cross-Symbol Leaderboard */}
          {scorecard && scorecard.leaderboard.length > 0 && (
            <div>
              <h3 className="text-xs font-bold text-slate-900 dark:text-white mb-2.5">
                {isEn
                  ? 'Symbol Transparency Leaderboard (click a row to inspect chart)'
                  : 'Bảng Xếp hạng Minh bạch theo Mã tài sản (nhấn để xem biểu đồ đối chiếu)'}
              </h3>
              <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-slate-800">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 text-[11px] text-slate-500 dark:text-slate-400 uppercase">
                    <tr>
                      <th className="py-2.5 px-3">{isEn ? 'Asset' : 'Mã tài sản'}</th>
                      <th className="py-2.5 px-3">{isEn ? 'Grade' : 'Xếp hạng'}</th>
                      <th className="py-2.5 px-3 text-right">{isEn ? 'Audited' : 'Đã chấm'}</th>
                      <th className="py-2.5 px-3 text-right">{isEn ? 'Direction %' : 'Đúng hướng'}</th>
                      <th className="py-2.5 px-3 text-right">MAPE</th>
                      <th className="py-2.5 px-3 text-right">{isEn ? '95% Band' : 'Lọt dải 95%'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {scorecard.leaderboard.map((row) => {
                      const rowGrade = GRADE_STYLE[row.trustGrade];
                      const isSelected = row.symbol === chartSymbol;
                      return (
                        <tr
                          key={row.symbol}
                          onClick={() => setSelectedSymbol(row.symbol)}
                          className={`cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-amber-50/70 dark:bg-amber-500/10'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                          }`}
                        >
                          <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-white">
                            <div className="flex items-center gap-2">
                              {row.assetType === 'COFFEE' ? (
                                <Coffee className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
                              ) : (
                                <Coins className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                              )}
                              <span>{getSymbolLabel(row.symbol, locale)}</span>
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold border ${rowGrade.badge}`}
                            >
                              {row.trustGrade}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-slate-600 dark:text-slate-300">
                            {row.evaluatedCount}/{row.totalLogged}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                            {row.directionalAccuracy !== null
                              ? `${row.directionalAccuracy}%`
                              : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-slate-700 dark:text-slate-200">
                            {row.avgApe !== null ? `${row.avgApe}%` : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-blue-600 dark:text-blue-400">
                            {row.bandHitRate !== null ? `${row.bandHitRate}%` : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
