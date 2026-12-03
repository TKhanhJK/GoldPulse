'use client';

import React from 'react';
import { CoffeePriceItem, WorldCoffeeConversion } from '@goldpulse/types';
import { formatCoffeeDelta, formatCoffeePrice } from '@/lib/formatters';
import { usePreferences } from './preferences-provider';
import { ArrowUpRight, ArrowDownRight, Coffee, Globe, Scale, TrendingUp } from 'lucide-react';

interface CoffeeStatCardsProps {
  prices: CoffeePriceItem[];
  worldCoffee: WorldCoffeeConversion | null;
}

export function CoffeeStatCards({ prices, worldCoffee }: CoffeeStatCardsProps) {
  const { t, locale } = usePreferences();

  const vnAvg =
    prices.find((p) => p.symbol === 'COFFEE_VN_AVG') ||
    prices.find((p) => p.unit === 'VND_PER_KG') ||
    prices[0];
  const robusta = prices.find((p) => p.symbol === 'COFFEE_ROBUSTA_LONDON');
  const arabica = prices.find((p) => p.symbol === 'COFFEE_ARABICA_NY');

  if (!vnAvg && !robusta && !arabica) return null;

  const renderDeltaBadge = (
    delta: number,
    deltaPercent: number,
    unit: 'VND_PER_KG' | 'USD_PER_TON' | 'USC_PER_LB'
  ) => {
    const isUp = delta > 0;
    const isDown = delta < 0;
    return (
      <div className="mt-2 flex items-center text-xs flex-wrap gap-1">
        <span
          className={`inline-flex items-center font-bold font-mono ${
            isUp
              ? 'text-emerald-600 dark:text-emerald-400'
              : isDown
              ? 'text-rose-600 dark:text-rose-400'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          {isUp && <ArrowUpRight className="w-3.5 h-3.5 mr-0.5" />}
          {isDown && <ArrowDownRight className="w-3.5 h-3.5 mr-0.5" />}
          {formatCoffeeDelta(delta, unit)}
          {deltaPercent !== 0 && ` (${deltaPercent > 0 ? '+' : ''}${deltaPercent.toFixed(2)}%)`}
        </span>
        <span className="text-slate-400 dark:text-slate-500">{t.coffee.vsPrevious}</span>
      </div>
    );
  };

  const premiumVnd = worldCoffee?.premiumVnd ?? 0;
  const premiumPct = worldCoffee?.premiumPercent ?? 0;
  const isPremiumPositive = premiumVnd >= 0;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 my-6">
      {/* 1. Trung bình Tây Nguyên */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 shadow-xs hover:shadow-md hover:border-emerald-300 dark:hover:border-emerald-500/50 transition-all">
        <div className="flex items-center justify-between">
          <span className="text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
            {t.coffee.kpiVnAvg}
          </span>
          <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
            <Coffee className="w-4 h-4" />
          </div>
        </div>
        <div className="mt-3">
          <div className="text-2xl font-extrabold font-mono text-slate-900 dark:text-white tracking-tight">
            {vnAvg ? formatCoffeePrice(vnAvg.price, vnAvg.unit, locale) : '--'}
          </div>
          {vnAvg && renderDeltaBadge(vnAvg.delta, vnAvg.deltaPercent, vnAvg.unit)}
        </div>
      </div>

      {/* 2. Robusta London */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 shadow-xs hover:shadow-md hover:border-amber-300 dark:hover:border-amber-500/50 transition-all">
        <div className="flex items-center justify-between">
          <span className="text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
            {t.coffee.kpiRobusta}
          </span>
          <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-500/15 flex items-center justify-center text-amber-600 dark:text-amber-400">
            <Globe className="w-4 h-4" />
          </div>
        </div>
        <div className="mt-3">
          <div className="text-2xl font-extrabold font-mono text-slate-900 dark:text-white tracking-tight">
            {robusta
              ? formatCoffeePrice(robusta.price, 'USD_PER_TON', locale)
              : worldCoffee
              ? formatCoffeePrice(worldCoffee.robustaUsdPerTon, 'USD_PER_TON', locale)
              : '--'}
          </div>
          {robusta && renderDeltaBadge(robusta.delta, robusta.deltaPercent, 'USD_PER_TON')}
        </div>
      </div>

      {/* 3. Arabica New York */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 shadow-xs hover:shadow-md hover:border-blue-300 dark:hover:border-blue-500/50 transition-all">
        <div className="flex items-center justify-between">
          <span className="text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
            {t.coffee.kpiArabica}
          </span>
          <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-500/15 flex items-center justify-center text-blue-600 dark:text-blue-400">
            <TrendingUp className="w-4 h-4" />
          </div>
        </div>
        <div className="mt-3">
          <div className="text-2xl font-extrabold font-mono text-slate-900 dark:text-white tracking-tight">
            {arabica
              ? formatCoffeePrice(arabica.price, 'USC_PER_LB', locale)
              : worldCoffee
              ? formatCoffeePrice(worldCoffee.arabicaUscPerLb, 'USC_PER_LB', locale)
              : '--'}
          </div>
          {arabica && renderDeltaBadge(arabica.delta, arabica.deltaPercent, 'USC_PER_LB')}
        </div>
      </div>

      {/* 4. Chênh lệch nội - ngoại */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 shadow-xs hover:shadow-md hover:border-purple-300 dark:hover:border-purple-500/50 transition-all">
        <div className="flex items-center justify-between">
          <span className="text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
            {t.coffee.kpiDiff}
          </span>
          <div className="w-9 h-9 rounded-xl bg-purple-50 dark:bg-purple-500/15 flex items-center justify-center text-purple-600 dark:text-purple-400">
            <Scale className="w-4 h-4" />
          </div>
        </div>
        <div className="mt-3">
          <div
            className={`text-2xl font-extrabold font-mono tracking-tight ${
              isPremiumPositive
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-rose-700 dark:text-rose-400'
            }`}
          >
            {worldCoffee
              ? `${isPremiumPositive ? '+' : ''}${new Intl.NumberFormat('vi-VN').format(
                  premiumVnd
                )} ₫/kg`
              : '--'}
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="truncate">{t.coffee.kpiDiffSub}</span>
            {worldCoffee && (
              <span className="font-mono font-bold ml-1 shrink-0">
                {isPremiumPositive ? '+' : ''}
                {premiumPct.toFixed(2)}%
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
