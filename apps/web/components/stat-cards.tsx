'use client';

import React from 'react';
import { GoldPriceItem } from '@goldpulse/types';
import { formatCurrencyVND, formatDelta } from '@/lib/formatters';
import { usePreferences } from './preferences-provider';
import { GoldBrandLogo } from './gold-brand-logo';
import { ArrowUpRight, ArrowDownRight, Scale, Activity } from 'lucide-react';

interface StatCardsProps {
  prices: GoldPriceItem[];
}

export function StatCards({ prices }: StatCardsProps) {
  const { t, locale } = usePreferences();

  // Lấy dữ liệu SJC miếng làm đại diện chuẩn của thị trường
  const sjc = prices.find((p) => p.symbol === 'SJC_1L') || prices[0];

  if (!sjc) return null;

  const oneChiLabel = locale === 'en' ? '1 chi' : '1 chỉ';
  const buyPerChi = (sjc.buyPrice / 10).toFixed(2);
  const sellPerChi = (sjc.sellPrice / 10).toFixed(2);
  const spreadPerChi = (sjc.spread / 10).toFixed(2);

  const isBuyUp = sjc.deltaBuy > 0;
  const isBuyDown = sjc.deltaBuy < 0;

  const isSellUp = sjc.deltaSell > 0;
  const isSellDown = sjc.deltaSell < 0;

  let trendText = t.statCards.trendStable;
  let trendColor =
    'text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700';

  if (sjc.deltaSell > 0.3) {
    trendText = t.statCards.trendStrongUp;
    trendColor =
      'text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30';
  } else if (sjc.deltaSell > 0) {
    trendText = t.statCards.trendMildUp;
    trendColor =
      'text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30';
  } else if (sjc.deltaSell < -0.3) {
    trendText = t.statCards.trendStrongDown;
    trendColor =
      'text-rose-800 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/30';
  } else if (sjc.deltaSell < 0) {
    trendText = t.statCards.trendMildDown;
    trendColor =
      'text-rose-800 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/30';
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 my-6">
      {/* 1. SJC Mua vào */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 shadow-xs hover:shadow-md hover:border-amber-300 dark:hover:border-amber-500/50 transition-all group">
        <div className="flex items-center justify-between">
          <span className="text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
            {t.statCards.sjcBuy}
          </span>
          <GoldBrandLogo brand={sjc.source} size="md" />
        </div>
        <div className="mt-3">
          <div className="text-2xl font-extrabold font-mono text-slate-900 dark:text-white tracking-tight">
            {formatCurrencyVND(sjc.buyPrice)}
          </div>
          <div className="mt-1 text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
            {oneChiLabel}:{' '}
            <span className="text-slate-800 dark:text-slate-200 font-bold">
              {buyPerChi} {t.common.millionShort}
            </span>
          </div>
          <div className="mt-2 flex items-center text-xs">
            <span
              className={`inline-flex items-center font-bold ${
                isBuyUp
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : isBuyDown
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {isBuyUp && <ArrowUpRight className="w-3.5 h-3.5 mr-0.5" />}
              {isBuyDown && <ArrowDownRight className="w-3.5 h-3.5 mr-0.5" />}
              {formatDelta(sjc.deltaBuy)} {t.common.millionPerTael}
            </span>
            <span className="text-slate-400 dark:text-slate-500 ml-2">{t.statCards.vsPrevious}</span>
          </div>
        </div>
      </div>

      {/* 2. SJC Bán ra */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 shadow-xs hover:shadow-md hover:border-amber-300 dark:hover:border-amber-500/50 transition-all group">
        <div className="flex items-center justify-between">
          <span className="text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
            {t.statCards.sjcSell}
          </span>
          <GoldBrandLogo brand={sjc.source} size="md" />
        </div>
        <div className="mt-3">
          <div className="text-2xl font-extrabold font-mono text-slate-900 dark:text-white tracking-tight">
            {formatCurrencyVND(sjc.sellPrice)}
          </div>
          <div className="mt-1 text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
            {oneChiLabel}:{' '}
            <span className="text-amber-700 dark:text-amber-400 font-bold">
              {sellPerChi} {t.common.millionShort}
            </span>
          </div>
          <div className="mt-2 flex items-center text-xs">
            <span
              className={`inline-flex items-center font-bold ${
                isSellUp
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : isSellDown
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {isSellUp && <ArrowUpRight className="w-3.5 h-3.5 mr-0.5" />}
              {isSellDown && <ArrowDownRight className="w-3.5 h-3.5 mr-0.5" />}
              {formatDelta(sjc.deltaSell)} {t.common.millionPerTael}
            </span>
            <span className="text-slate-400 dark:text-slate-500 ml-2">{t.statCards.vsPrevious}</span>
          </div>
        </div>
      </div>

      {/* 3. Chênh lệch Mua - Bán (Spread) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 shadow-xs hover:shadow-md hover:border-amber-300 dark:hover:border-amber-500/50 transition-all group">
        <div className="flex items-center justify-between">
          <span className="text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
            {t.statCards.spread}
          </span>
          <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300">
            <Scale className="w-4 h-4" />
          </div>
        </div>
        <div className="mt-3">
          <div className="text-2xl font-extrabold font-mono text-amber-700 dark:text-amber-400 tracking-tight">
            {formatCurrencyVND(sjc.spread)}
          </div>
          <div className="mt-1 text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
            {oneChiLabel}:{' '}
            <span className="text-amber-700 dark:text-amber-400 font-bold">
              {spreadPerChi} {t.common.millionShort}
            </span>
          </div>
          <div className="mt-2 flex items-center text-xs text-slate-500 dark:text-slate-400">
            <span>{t.statCards.spreadDesc}</span>
          </div>
        </div>
      </div>

      {/* 4. Trạng thái thị trường */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 shadow-xs hover:shadow-md hover:border-amber-300 dark:hover:border-amber-500/50 transition-all group">
        <div className="flex items-center justify-between">
          <span className="text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
            {t.statCards.marketStatus}
          </span>
          <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300">
            <Activity className="w-4 h-4" />
          </div>
        </div>
        <div className="mt-3">
          <div className="text-base font-bold text-slate-900 dark:text-white tracking-tight mt-1">
            <span className={`inline-block px-3 py-1 rounded-md text-xs font-semibold border ${trendColor}`}>
              {trendText}
            </span>
          </div>
          <div className="mt-3 text-xs text-slate-400 dark:text-slate-500">
            {t.statCards.standardDataNote}
          </div>
        </div>
      </div>
    </div>
  );
}
