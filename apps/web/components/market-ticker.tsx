'use client';

import React from 'react';
import { GoldPriceItem } from '@goldpulse/types';
import { formatCurrencyVND, formatDelta } from '@/lib/formatters';
import { getSymbolLabel } from '@/lib/market-constants';
import { usePreferences } from './preferences-provider';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';

interface MarketTickerProps {
  prices: GoldPriceItem[];
}

export function MarketTicker({ prices }: MarketTickerProps) {
  const { t, locale } = usePreferences();

  if (!prices || prices.length === 0) return null;

  // Lặp lại danh sách để hiệu ứng marquee mượt mà liên tục
  const tickerItems = [...prices, ...prices];

  return (
    <div className="w-full bg-slate-100/80 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-xs py-2 overflow-hidden select-none transition-colors">
      <div className="flex animate-marquee whitespace-nowrap">
        {tickerItems.map((item, index) => {
          const isUp = item.deltaSell > 0;
          const isDown = item.deltaSell < 0;

          return (
            <div
              key={`${item.symbol}-${index}`}
              className="inline-flex items-center space-x-2 mx-4 px-3 py-1 bg-white dark:bg-slate-800/90 rounded-full border border-slate-200 dark:border-slate-700 shadow-2xs"
            >
              <span className="font-semibold text-amber-800 dark:text-amber-400">
                {getSymbolLabel(item.symbol, locale, item.name)}
              </span>
              <span className="text-slate-900 dark:text-slate-100 font-mono font-bold">
                {formatCurrencyVND(item.sellPrice)}
              </span>
              <span
                className={`inline-flex items-center text-[11px] font-semibold font-mono ${
                  isUp
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : isDown
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {isUp && <TrendingUp className="w-3 h-3 mr-0.5 inline" />}
                {isDown && <TrendingDown className="w-3 h-3 mr-0.5 inline" />}
                {!isUp && !isDown && <Minus className="w-3 h-3 mr-0.5 inline" />}
                {formatDelta(item.deltaSell)} {t.common.millionShort}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
