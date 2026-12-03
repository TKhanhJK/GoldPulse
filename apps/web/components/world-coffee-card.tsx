'use client';

import React, { useState, useMemo } from 'react';
import { WorldCoffeeConversion } from '@goldpulse/types';
import { calculateWorldCoffeeConversion } from '@/lib/world-coffee-service';
import { formatCoffeePrice } from '@/lib/formatters';
import { usePreferences } from './preferences-provider';
import { Globe, SlidersHorizontal, RotateCcw, ArrowRightLeft } from 'lucide-react';

interface WorldCoffeeCardProps {
  domesticAvgVndPerKg: number;
  initialSnapshot: WorldCoffeeConversion | null;
}

export function WorldCoffeeCard({
  domesticAvgVndPerKg,
  initialSnapshot,
}: WorldCoffeeCardProps) {
  const { t, locale } = usePreferences();
  const [simulating, setSimulating] = useState(false);

  const baseRobusta = initialSnapshot?.robustaUsdPerTon ?? 4850;
  const baseArabica = initialSnapshot?.arabicaUscPerLb ?? 295;
  const baseFx = initialSnapshot?.usdVndRate ?? 25400;

  const [simRobusta, setSimRobusta] = useState<string>(String(baseRobusta));
  const [simArabica, setSimArabica] = useState<string>(String(baseArabica));
  const [simFx, setSimFx] = useState<string>(String(baseFx));

  const effectiveRobusta = simulating ? Number(simRobusta) || baseRobusta : baseRobusta;
  const effectiveArabica = simulating ? Number(simArabica) || baseArabica : baseArabica;
  const effectiveFx = simulating ? Number(simFx) || baseFx : baseFx;

  const conversion = useMemo(
    () =>
      calculateWorldCoffeeConversion(
        effectiveRobusta,
        effectiveArabica,
        effectiveFx,
        domesticAvgVndPerKg
      ),
    [effectiveRobusta, effectiveArabica, effectiveFx, domesticAvgVndPerKg]
  );

  const handleReset = () => {
    setSimRobusta(String(baseRobusta));
    setSimArabica(String(baseArabica));
    setSimFx(String(baseFx));
  };

  const isLive = Boolean(initialSnapshot?.isLive);

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-6 shadow-xs mb-8 transition-colors">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <Globe className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight">
              {t.coffee.worldTitle}
            </h2>
            <span
              className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                simulating
                  ? 'bg-purple-50 dark:bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-500/30'
                  : isLive
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                  : 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-500/30'
              }`}
            >
              {simulating
                ? t.coffee.worldSimulating
                : isLive
                ? t.coffee.worldLive
                : t.coffee.worldReference}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            {t.coffee.worldFormulaNote}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setSimulating((v) => !v)}
          className="inline-flex items-center gap-1.5 self-start md:self-auto px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>{simulating ? t.coffee.hideSimulatorBtn : t.coffee.simulateBtn}</span>
        </button>
      </div>

      {/* 4 Conversion Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-5">
        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {t.coffee.robustaConverted}
          </div>
          <div className="text-xl font-extrabold font-mono text-slate-900 dark:text-white mt-1.5">
            {formatCoffeePrice(conversion.robustaVndPerKg, 'VND_PER_KG', locale)}
          </div>
          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-1">
            {formatCoffeePrice(effectiveRobusta, 'USD_PER_TON', locale)}
          </div>
        </div>

        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {t.coffee.arabicaConverted}
          </div>
          <div className="text-xl font-extrabold font-mono text-slate-900 dark:text-white mt-1.5">
            {formatCoffeePrice(conversion.arabicaVndPerKg, 'VND_PER_KG', locale)}
          </div>
          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-1">
            {formatCoffeePrice(effectiveArabica, 'USC_PER_LB', locale)}
          </div>
        </div>

        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {t.coffee.usdVndRate}
          </div>
          <div className="text-xl font-extrabold font-mono text-slate-900 dark:text-white mt-1.5">
            {new Intl.NumberFormat('vi-VN').format(Math.round(effectiveFx))} ₫
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
            {initialSnapshot?.source || 'Open ER-API'}
          </div>
        </div>

        <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/30 p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
            <span>{t.coffee.domesticVsLondon}</span>
            <ArrowRightLeft className="w-3.5 h-3.5" />
          </div>
          <div className="text-xl font-extrabold font-mono text-emerald-900 dark:text-emerald-200 mt-1.5">
            {conversion.premiumVnd >= 0 ? '+' : ''}
            {new Intl.NumberFormat('vi-VN').format(conversion.premiumVnd)} ₫/kg
          </div>
          <div className="text-[11px] font-mono font-semibold text-emerald-700 dark:text-emerald-300 mt-1">
            {conversion.premiumPercent >= 0 ? '+' : ''}
            {conversion.premiumPercent.toFixed(2)}% ({formatCoffeePrice(domesticAvgVndPerKg, 'VND_PER_KG', locale)})
          </div>
        </div>
      </div>

      {/* Simulator Controls */}
      {simulating && (
        <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
              {t.coffee.robustaInputLabel}
            </label>
            <input
              type="number"
              step="10"
              value={simRobusta}
              onChange={(e) => setSimRobusta(e.target.value)}
              className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
              {t.coffee.arabicaInputLabel}
            </label>
            <input
              type="number"
              step="1"
              value={simArabica}
              onChange={(e) => setSimArabica(e.target.value)}
              className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
              {t.coffee.fxInputLabel}
            </label>
            <input
              type="number"
              step="50"
              value={simFx}
              onChange={(e) => setSimFx(e.target.value)}
              className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-white"
            />
          </div>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-900 dark:bg-slate-700 text-white hover:bg-slate-800 dark:hover:bg-slate-600 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t.coffee.resetDefault}</span>
          </button>
        </div>
      )}
    </div>
  );
}
