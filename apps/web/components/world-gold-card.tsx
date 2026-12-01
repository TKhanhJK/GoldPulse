'use client';

import React, { useEffect, useState, useMemo, useRef } from 'react';
import { WorldGoldConversion } from '@goldpulse/types';
import { formatCurrencyVND } from '@/lib/formatters';
import {
  DEFAULT_REFERENCE_USD_VND,
  DEFAULT_REFERENCE_XAU_USD,
} from '@/lib/market-constants';
import { usePreferences } from './preferences-provider';
import { Globe, Calculator, ArrowRightLeft, RotateCcw, Wifi, WifiOff } from 'lucide-react';

const TROY_OZ_PER_TAEL = 37.5 / 31.1034768;

interface WorldGoldCardProps {
  sjcSellPrice: number;
  liveSnapshot?: WorldGoldConversion | null;
}

export function WorldGoldCard({ sjcSellPrice, liveSnapshot }: WorldGoldCardProps) {
  const { t, locale } = usePreferences();
  const isStreamManaged = liveSnapshot !== undefined;
  const [snapshot, setSnapshot] = useState<WorldGoldConversion | null>(liveSnapshot ?? null);
  const [loading, setLoading] = useState(!liveSnapshot);
  const [simulatorOpen, setSimulatorOpen] = useState(false);
  const [customXau, setCustomXau] = useState<string>(
    liveSnapshot ? String(liveSnapshot.xauUsdPrice) : String(DEFAULT_REFERENCE_XAU_USD)
  );
  const [customUsdVnd, setCustomUsdVnd] = useState<string>(
    liveSnapshot ? String(liveSnapshot.usdVndRate) : String(DEFAULT_REFERENCE_USD_VND)
  );
  const userModifiedRef = useRef(false);

  // Đồng bộ dữ liệu trực tiếp từ luồng SSE / Polling mà không ghi đè khi người dùng đang mô phỏng
  useEffect(() => {
    if (!isStreamManaged) return;
    if (liveSnapshot) {
      setSnapshot(liveSnapshot);
      setLoading(false);
      if (!userModifiedRef.current) {
        setCustomXau(String(liveSnapshot.xauUsdPrice));
        setCustomUsdVnd(String(liveSnapshot.usdVndRate));
      }
    }
  }, [isStreamManaged, liveSnapshot]);

  // Nếu component được dùng độc lập (không nhận liveSnapshot), tự fetch API /api/prices/world
  useEffect(() => {
    if (isStreamManaged) return;
    let mounted = true;
    fetch('/api/prices/world')
      .then((res) => res.json())
      .then((json) => {
        if (mounted && json.success && json.data) {
          const data: WorldGoldConversion = json.data;
          setSnapshot(data);
          if (!userModifiedRef.current) {
            setCustomXau(String(data.xauUsdPrice));
            setCustomUsdVnd(String(data.usdVndRate));
          }
        }
      })
      .catch(() => {
        // Giữ giá trị tham chiếu mặc định để người dùng vẫn mô phỏng được
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [isStreamManaged]);

  const computed = useMemo(() => {
    const xau = Number.parseFloat(customXau);
    const fx = Number.parseFloat(customUsdVnd);
    const validXau =
      Number.isFinite(xau) && xau > 0 ? xau : snapshot?.xauUsdPrice ?? DEFAULT_REFERENCE_XAU_USD;
    const validFx =
      Number.isFinite(fx) && fx > 0 ? fx : snapshot?.usdVndRate ?? DEFAULT_REFERENCE_USD_VND;

    const converted =
      Math.round(((validXau * TROY_OZ_PER_TAEL * validFx) / 1_000_000) * 100) / 100;
    const premiumVnd = Math.round((sjcSellPrice - converted) * 100) / 100;
    const premiumPercent =
      converted > 0 ? Math.round(((sjcSellPrice - converted) / converted) * 10000) / 100 : 0;

    return {
      xauUsdPrice: validXau,
      usdVndRate: validFx,
      convertedVndPerTael: converted,
      premiumVnd,
      premiumPercent,
    };
  }, [customXau, customUsdVnd, sjcSellPrice, snapshot]);

  const isCustomModified =
    snapshot !== null &&
    (Number.parseFloat(customXau) !== snapshot.xauUsdPrice ||
      Number.parseFloat(customUsdVnd) !== snapshot.usdVndRate);

  const handleReset = () => {
    userModifiedRef.current = false;
    if (snapshot) {
      setCustomXau(String(snapshot.xauUsdPrice));
      setCustomUsdVnd(String(snapshot.usdVndRate));
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 shadow-xs mb-8 transition-colors">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-500/15 border border-blue-100 dark:border-blue-500/30 flex items-center justify-center text-blue-600 dark:text-blue-400">
            <Globe className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white tracking-tight">
                {t.worldGold.title}
              </h2>
              {!loading && (
                <span
                  className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                    snapshot?.isLive && !isCustomModified
                      ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {snapshot?.isLive && !isCustomModified ? (
                    <>
                      <Wifi className="w-2.5 h-2.5" />
                      {t.worldGold.live}
                    </>
                  ) : (
                    <>
                      <WifiOff className="w-2.5 h-2.5" />
                      {isCustomModified ? t.worldGold.simulating : t.worldGold.reference}
                    </>
                  )}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {t.worldGold.formulaNote}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setSimulatorOpen((prev) => !prev)}
          className="inline-flex items-center gap-1.5 self-start sm:self-auto px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors"
        >
          <Calculator className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          <span>{simulatorOpen ? t.worldGold.hideSimulator : t.worldGold.simulateRate}</span>
        </button>
      </div>

      {/* 4 Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
        <div className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700/70">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {t.worldGold.worldSpot}
          </span>
          <div className="mt-1.5 text-lg font-extrabold font-mono text-slate-900 dark:text-white">
            $
            {computed.xauUsdPrice.toLocaleString('en-US', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
            <span className="text-xs font-sans font-medium text-slate-400 ml-1">/oz</span>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700/70">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {t.worldGold.usdVndRate}
          </span>
          <div className="mt-1.5 text-lg font-extrabold font-mono text-slate-900 dark:text-white">
            {computed.usdVndRate.toLocaleString(locale === 'en' ? 'en-US' : 'vi-VN')}
            <span className="text-xs font-sans font-medium text-slate-400 ml-1">
              {locale === 'en' ? 'VND' : 'đ'}
            </span>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-blue-50/50 dark:bg-blue-500/10 border border-blue-100 dark:border-blue-500/25">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-300">
            {t.worldGold.convertedWorld}
          </span>
          <div className="mt-1.5 text-lg font-extrabold font-mono text-blue-900 dark:text-blue-200">
            {formatCurrencyVND(computed.convertedVndPerTael)}
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-amber-50/60 dark:bg-amber-500/10 border border-amber-200/70 dark:border-amber-500/25">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-800 dark:text-amber-300 flex items-center gap-1">
            <ArrowRightLeft className="w-3 h-3" />
            {t.worldGold.premiumTitle}
          </span>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span
              className={`text-lg font-extrabold font-mono ${
                computed.premiumVnd >= 0
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {computed.premiumVnd >= 0 ? '+' : ''}
              {computed.premiumVnd.toFixed(2)} {t.common.millionShort}
            </span>
            <span className="text-xs font-mono font-semibold text-slate-600 dark:text-slate-300">
              ({computed.premiumPercent >= 0 ? '+' : ''}
              {computed.premiumPercent.toFixed(2)}%)
            </span>
          </div>
        </div>
      </div>

      {/* Interactive Rate Simulator */}
      {simulatorOpen && (
        <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-end gap-3">
          <div className="w-full sm:w-48">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
              {t.worldGold.xauInputLabel}
            </label>
            <input
              type="number"
              step="1"
              min="500"
              value={customXau}
              onChange={(e) => {
                userModifiedRef.current = true;
                setCustomXau(e.target.value);
              }}
              className="w-full px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="w-full sm:w-48">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
              {t.worldGold.fxInputLabel}
            </label>
            <input
              type="number"
              step="50"
              min="10000"
              value={customUsdVnd}
              onChange={(e) => {
                userModifiedRef.current = true;
                setCustomUsdVnd(e.target.value);
              }}
              className="w-full px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
            />
          </div>

          {isCustomModified && (
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t.worldGold.resetDefault}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
