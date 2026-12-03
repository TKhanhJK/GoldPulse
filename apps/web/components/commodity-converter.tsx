'use client';

import React, { useState, useMemo } from 'react';
import type {
  CoffeePriceItem,
  CoffeeWeightInputUnit,
  GoldPriceItem,
  GoldWeightInputUnit,
} from '@goldpulse/types';
import {
  applyImpurityDeduction,
  convertCoffeeWeight,
  convertGoldWeight,
  LBS_PER_KG_PORTFOLIO,
} from '@/lib/portfolio-math';
import { getSymbolLabel } from '@/lib/market-constants';
import { formatCoffeePrice } from '@/lib/formatters';
import { usePreferences } from './preferences-provider';
import { Calculator, Coins, Coffee, Scale, ArrowRightLeft } from 'lucide-react';

interface CommodityConverterProps {
  goldPrices: GoldPriceItem[];
  coffeePrices: CoffeePriceItem[];
  usdVndRate: number;
  initialAsset?: 'GOLD' | 'COFFEE';
}

function formatExactVnd(vnd: number): string {
  return `${Math.round(vnd).toLocaleString('vi-VN')} ₫`;
}

export function CommodityConverter({
  goldPrices,
  coffeePrices,
  usdVndRate,
  initialAsset = 'GOLD',
}: CommodityConverterProps) {
  const { t, locale } = usePreferences();
  const [mode, setMode] = useState<'GOLD' | 'COFFEE'>(initialAsset);

  // Gold state
  const [goldSymbol, setGoldSymbol] = useState<string>(goldPrices[0]?.symbol || 'SJC_1L');
  const [goldAmount, setGoldAmount] = useState<string>('1');
  const [goldUnit, setGoldUnit] = useState<GoldWeightInputUnit>('TAEL');

  // Coffee state
  const domesticCoffeePrices = useMemo(
    () => coffeePrices.filter((c) => c.unit === 'VND_PER_KG'),
    [coffeePrices]
  );
  const [coffeeSymbol, setCoffeeSymbol] = useState<string>(
    domesticCoffeePrices[0]?.symbol || 'COFFEE_VN_AVG'
  );
  const [coffeeAmount, setCoffeeAmount] = useState<string>('500');
  const [coffeeUnit, setCoffeeUnit] = useState<CoffeeWeightInputUnit>('KG');
  const [impurityPct, setImpurityPct] = useState<number>(0);

  const selectedGold =
    goldPrices.find((g) => g.symbol === goldSymbol) || goldPrices[0];
  const selectedCoffee =
    domesticCoffeePrices.find((c) => c.symbol === coffeeSymbol) || domesticCoffeePrices[0];

  const goldCalc = useMemo(() => {
    const qty = Number.parseFloat(goldAmount) || 0;
    const taels = convertGoldWeight(qty, goldUnit, 'TAEL');
    const chi = convertGoldWeight(qty, goldUnit, 'CHI');
    const grams = convertGoldWeight(qty, goldUnit, 'GRAM');
    const oz = convertGoldWeight(qty, goldUnit, 'OZ');

    const buyPrice = selectedGold?.buyPrice ?? 87.5;
    const sellPrice = selectedGold?.sellPrice ?? 89.5;
    const buyValueVnd = taels * buyPrice * 1_000_000;
    const sellValueVnd = taels * sellPrice * 1_000_000;
    const spreadVnd = Math.max(0, sellValueVnd - buyValueVnd);

    return { taels, chi, grams, oz, buyPrice, sellPrice, buyValueVnd, sellValueVnd, spreadVnd };
  }, [goldAmount, goldUnit, selectedGold]);

  const coffeeCalc = useMemo(() => {
    const qty = Number.parseFloat(coffeeAmount) || 0;
    const grossKg = convertCoffeeWeight(qty, coffeeUnit, 'KG');
    const cleanKg = applyImpurityDeduction(grossKg, impurityPct);
    const quintals = convertCoffeeWeight(cleanKg, 'KG', 'QUINTAL');
    const tons = convertCoffeeWeight(cleanKg, 'KG', 'TON');
    const bags = convertCoffeeWeight(cleanKg, 'KG', 'BAG_60KG');
    const lbs = convertCoffeeWeight(cleanKg, 'KG', 'LB');

    const pricePerKg = selectedCoffee?.price ?? 124500;
    const totalVnd = cleanKg * pricePerKg;
    const equivUsdPerTon = usdVndRate > 0 ? (pricePerKg * 1000) / usdVndRate : 0;
    const equivUscPerLb =
      usdVndRate > 0 ? ((pricePerKg / usdVndRate) / LBS_PER_KG_PORTFOLIO) * 100 : 0;

    return {
      grossKg,
      cleanKg,
      quintals,
      tons,
      bags,
      lbs,
      pricePerKg,
      totalVnd,
      equivUsdPerTon,
      equivUscPerLb,
    };
  }, [coffeeAmount, coffeeUnit, impurityPct, selectedCoffee, usdVndRate]);

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-6 transition-colors">
      {/* Header + Switch */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Calculator className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            <span>{t.portfolio.converterTitle}</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {t.portfolio.converterSubtitle}
          </p>
        </div>

        <div className="inline-flex self-start rounded-xl p-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold">
          <button
            type="button"
            onClick={() => setMode('GOLD')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg transition-all ${
              mode === 'GOLD'
                ? 'bg-slate-900 dark:bg-amber-500 text-amber-400 dark:text-slate-950 shadow-2xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Coins className="w-3.5 h-3.5" />
            <span>{t.portfolio.converterGoldTab}</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('COFFEE')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg transition-all ${
              mode === 'COFFEE'
                ? 'bg-emerald-600 dark:bg-emerald-500 text-white dark:text-slate-950 shadow-2xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Coffee className="w-3.5 h-3.5" />
            <span>{t.portfolio.converterCoffeeTab}</span>
          </button>
        </div>
      </div>

      {mode === 'GOLD' ? (
        <div className="space-y-6">
          {/* Gold Inputs */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                {t.portfolio.symbolLabel}
              </label>
              <select
                value={goldSymbol}
                onChange={(e) => setGoldSymbol(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
              >
                {goldPrices.map((g) => (
                  <option key={g.symbol} value={g.symbol}>
                    {getSymbolLabel(g.symbol, locale, g.name)} ({g.buyPrice.toFixed(2)} / {g.sellPrice.toFixed(2)} tr)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                {t.portfolio.amountInputLabel}
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={goldAmount}
                onChange={(e) => setGoldAmount(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                {t.portfolio.unitLabel}
              </label>
              <select
                value={goldUnit}
                onChange={(e) => setGoldUnit(e.target.value as GoldWeightInputUnit)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
              >
                <option value="TAEL">{locale === 'en' ? 'Tael / Cây (37.5g)' : 'Lượng / Cây (37,5g)'}</option>
                <option value="CHI">{locale === 'en' ? 'Chi (3.75g)' : 'Chỉ (3,75g)'}</option>
                <option value="GRAM">Gram (g)</option>
                <option value="OZ">Troy Ounce (31.103g)</option>
              </select>
            </div>
          </div>

          {/* Gold Valuation Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-2xl p-4 bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/30">
              <div className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                {t.portfolio.shopBuyEstimate}
              </div>
              <div className="mt-1.5 font-mono text-2xl font-black text-emerald-900 dark:text-emerald-200">
                {formatExactVnd(goldCalc.buyValueVnd)}
              </div>
              <div className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 mt-1">
                {goldCalc.buyPrice.toFixed(2)} {t.common.millionPerTael}
              </div>
            </div>

            <div className="rounded-2xl p-4 bg-amber-50/70 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/30">
              <div className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                {t.portfolio.shopSellEstimate}
              </div>
              <div className="mt-1.5 font-mono text-2xl font-black text-amber-900 dark:text-amber-200">
                {formatExactVnd(goldCalc.sellValueVnd)}
              </div>
              <div className="text-[11px] font-mono text-amber-700 dark:text-amber-400 mt-1">
                {goldCalc.sellPrice.toFixed(2)} {t.common.millionPerTael}
              </div>
            </div>

            <div className="rounded-2xl p-4 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                <Scale className="w-3.5 h-3.5 text-slate-500" />
                <span>{t.portfolio.spreadEstimate}</span>
              </div>
              <div className="mt-1.5 font-mono text-2xl font-black text-slate-900 dark:text-white">
                {formatExactVnd(goldCalc.spreadVnd)}
              </div>
              <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-1">
                {(goldCalc.sellPrice - goldCalc.buyPrice).toFixed(2)} {t.common.millionPerTael}
              </div>
            </div>
          </div>

          {/* Equivalent Gold Units */}
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/70 p-4">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3 flex items-center gap-1.5">
              <ArrowRightLeft className="w-3.5 h-3.5 text-amber-500" />
              <span>{t.portfolio.equivalentsTitle}</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-sm">
              <div className="bg-white dark:bg-slate-900 rounded-xl p-3 border border-slate-100 dark:border-slate-800">
                <div className="text-[11px] font-sans text-slate-400">{locale === 'en' ? 'Tael' : 'Lượng'}</div>
                <div className="font-extrabold text-slate-900 dark:text-white mt-0.5">{goldCalc.taels.toFixed(4)}</div>
              </div>
              <div className="bg-white dark:bg-slate-900 rounded-xl p-3 border border-slate-100 dark:border-slate-800">
                <div className="text-[11px] font-sans text-slate-400">{locale === 'en' ? 'Chi' : 'Chỉ'}</div>
                <div className="font-extrabold text-slate-900 dark:text-white mt-0.5">{goldCalc.chi.toFixed(3)}</div>
              </div>
              <div className="bg-white dark:bg-slate-900 rounded-xl p-3 border border-slate-100 dark:border-slate-800">
                <div className="text-[11px] font-sans text-slate-400">Gram</div>
                <div className="font-extrabold text-slate-900 dark:text-white mt-0.5">{goldCalc.grams.toFixed(2)} g</div>
              </div>
              <div className="bg-white dark:bg-slate-900 rounded-xl p-3 border border-slate-100 dark:border-slate-800">
                <div className="text-[11px] font-sans text-slate-400">Troy Ounce</div>
                <div className="font-extrabold text-slate-900 dark:text-white mt-0.5">{goldCalc.oz.toFixed(4)} oz</div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Coffee Inputs */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                {t.portfolio.symbolLabel}
              </label>
              <select
                value={coffeeSymbol}
                onChange={(e) => setCoffeeSymbol(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
              >
                {domesticCoffeePrices.map((c) => (
                  <option key={c.symbol} value={c.symbol}>
                    {c.region} ({formatCoffeePrice(c.price, 'VND_PER_KG', locale)})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                {t.portfolio.amountInputLabel}
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={coffeeAmount}
                onChange={(e) => setCoffeeAmount(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                {t.portfolio.unitLabel}
              </label>
              <select
                value={coffeeUnit}
                onChange={(e) => setCoffeeUnit(e.target.value as CoffeeWeightInputUnit)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
              >
                <option value="KG">Kilogram (kg)</option>
                <option value="QUINTAL">{locale === 'en' ? 'Quintal (100 kg)' : 'Tạ (100 kg)'}</option>
                <option value="TON">{locale === 'en' ? 'Metric Ton (1,000 kg)' : 'Tấn (1.000 kg)'}</option>
                <option value="BAG_60KG">{locale === 'en' ? 'Export Bag (60 kg)' : 'Bao xuất khẩu (60 kg)'}</option>
                <option value="LB">Pound (lb)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                {t.portfolio.impurityLabel}: <strong className="text-emerald-600 dark:text-emerald-400">{impurityPct}%</strong>
              </label>
              <input
                type="range"
                min="0"
                max="15"
                step="0.5"
                value={impurityPct}
                onChange={(e) => setImpurityPct(Number(e.target.value))}
                className="w-full accent-emerald-600 mt-2.5"
              />
              <div className="flex justify-between text-[10px] text-slate-400 font-mono">
                <span>0%</span>
                <span>5%</span>
                <span>10%</span>
                <span>15%</span>
              </div>
            </div>
          </div>

          {/* Coffee Valuation Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-2xl p-4 bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/30">
              <div className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                {t.portfolio.coffeeTotalEstimate}
              </div>
              <div className="mt-1.5 font-mono text-2xl font-black text-emerald-900 dark:text-emerald-200">
                {formatExactVnd(coffeeCalc.totalVnd)}
              </div>
              <div className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 mt-1">
                {formatCoffeePrice(coffeeCalc.pricePerKg, 'VND_PER_KG', locale)}
              </div>
            </div>

            <div className="rounded-2xl p-4 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                {t.portfolio.cleanWeightLabel}
              </div>
              <div className="mt-1.5 font-mono text-2xl font-black text-slate-900 dark:text-white">
                {coffeeCalc.cleanKg.toLocaleString('vi-VN', { maximumFractionDigits: 2 })} kg
              </div>
              <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-1">
                {impurityPct > 0
                  ? `${coffeeCalc.grossKg.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} kg (-${impurityPct}%)`
                  : `${coffeeCalc.bags.toFixed(2)} ${locale === 'en' ? 'bags (60kg)' : 'bao (60kg)'}`}
              </div>
            </div>

            <div className="rounded-2xl p-4 bg-blue-50/70 dark:bg-blue-500/10 border border-blue-200/80 dark:border-blue-500/30">
              <div className="text-xs font-semibold text-blue-800 dark:text-blue-300">
                {locale === 'en' ? 'Global ICE Equivalent' : 'Quy đổi tương đương sàn ICE'}
              </div>
              <div className="mt-1.5 font-mono text-xl font-black text-blue-900 dark:text-blue-200">
                ${Math.round(coffeeCalc.equivUsdPerTon).toLocaleString('en-US')}/{locale === 'en' ? 'MT' : 'tấn'}
              </div>
              <div className="text-[11px] font-mono text-blue-700 dark:text-blue-300 mt-1">
                {coffeeCalc.equivUscPerLb.toFixed(2)} ¢/lb · FX {usdVndRate.toLocaleString('vi-VN')} ₫
              </div>
            </div>
          </div>

          {/* Equivalent Coffee Units */}
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/70 p-4">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3 flex items-center gap-1.5">
              <ArrowRightLeft className="w-3.5 h-3.5 text-emerald-500" />
              <span>{t.portfolio.equivalentsTitle}</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono text-sm">
              <div className="bg-white dark:bg-slate-900 rounded-xl p-3 border border-slate-100 dark:border-slate-800">
                <div className="text-[11px] font-sans text-slate-400">Kilogram</div>
                <div className="font-extrabold text-slate-900 dark:text-white mt-0.5">{coffeeCalc.cleanKg.toFixed(1)} kg</div>
              </div>
              <div className="bg-white dark:bg-slate-900 rounded-xl p-3 border border-slate-100 dark:border-slate-800">
                <div className="text-[11px] font-sans text-slate-400">{locale === 'en' ? 'Quintal' : 'Tạ'}</div>
                <div className="font-extrabold text-slate-900 dark:text-white mt-0.5">{coffeeCalc.quintals.toFixed(2)}</div>
              </div>
              <div className="bg-white dark:bg-slate-900 rounded-xl p-3 border border-slate-100 dark:border-slate-800">
                <div className="text-[11px] font-sans text-slate-400">{locale === 'en' ? 'Metric Ton' : 'Tấn'}</div>
                <div className="font-extrabold text-slate-900 dark:text-white mt-0.5">{coffeeCalc.tons.toFixed(3)}</div>
              </div>
              <div className="bg-white dark:bg-slate-900 rounded-xl p-3 border border-slate-100 dark:border-slate-800">
                <div className="text-[11px] font-sans text-slate-400">{locale === 'en' ? 'Bag 60kg' : 'Bao 60kg'}</div>
                <div className="font-extrabold text-slate-900 dark:text-white mt-0.5">{coffeeCalc.bags.toFixed(2)}</div>
              </div>
              <div className="bg-white dark:bg-slate-900 rounded-xl p-3 border border-slate-100 dark:border-slate-800">
                <div className="text-[11px] font-sans text-slate-400">Pound (lb)</div>
                <div className="font-extrabold text-slate-900 dark:text-white mt-0.5">{coffeeCalc.lbs.toFixed(1)} lb</div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
