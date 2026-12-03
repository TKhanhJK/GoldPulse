'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { UserSession, GoldPriceItem, CoffeePriceItem, PriceUnit } from '@goldpulse/types';
import { getPriceUnitForSymbol, getSymbolLabel, isCoffeeSymbol } from '@/lib/market-constants';
import {
  formatCoffeePrice,
  formatDateOnlyLocalized,
  formatPriceByUnit,
  getShortUnitLabel,
} from '@/lib/formatters';
import { usePreferences } from './preferences-provider';
import {
  Bell,
  X,
  Plus,
  Trash2,
  ArrowUpRight,
  ArrowDownRight,
  TrendingUp,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Clock,
} from 'lucide-react';

interface PriceAlertItemData {
  id: string;
  symbol: string;
  assetType?: 'GOLD' | 'COFFEE';
  unit?: PriceUnit;
  targetPrice: number;
  condition: 'ABOVE' | 'BELOW' | 'PERCENT_UP' | 'PERCENT_DOWN';
  channel: string;
  isActive: boolean;
  lastTriggeredAt: string | null;
  createdAt: string;
  logs?: Array<{
    id: string;
    sentPrice: number;
    status: string;
    createdAt: string;
  }>;
}

interface PriceAlertModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: UserSession | null;
  onRequestLogin: () => void;
  latestPrices: GoldPriceItem[];
  latestCoffeePrices?: CoffeePriceItem[];
  defaultSymbol?: string;
}

export function PriceAlertModal({
  isOpen,
  onClose,
  user,
  onRequestLogin,
  latestPrices,
  latestCoffeePrices = [],
  defaultSymbol,
}: PriceAlertModalProps) {
  const { t, locale } = usePreferences();
  const [alerts, setAlerts] = useState<PriceAlertItemData[]>([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const initialSymbol =
    defaultSymbol || latestPrices[0]?.symbol || latestCoffeePrices[0]?.symbol || 'SJC_1L';
  const [selectedSymbol, setSelectedSymbol] = useState(initialSymbol);
  const [condition, setCondition] = useState<'ABOVE' | 'BELOW'>('ABOVE');
  const [targetPrice, setTargetPrice] = useState<string>('');

  useEffect(() => {
    if (isOpen && defaultSymbol) {
      setSelectedSymbol(defaultSymbol);
    }
  }, [isOpen, defaultSymbol]);

  const isSelectedCoffee = isCoffeeSymbol(selectedSymbol);
  const currentCoffeeItem = latestCoffeePrices.find((c) => c.symbol === selectedSymbol);
  const currentItem = !isSelectedCoffee
    ? latestPrices.find((p) => p.symbol === selectedSymbol) || latestPrices[0]
    : undefined;
  const selectedUnit = getPriceUnitForSymbol(selectedSymbol);

  useEffect(() => {
    if (!isOpen) return;
    if (isSelectedCoffee && currentCoffeeItem) {
      const step =
        currentCoffeeItem.unit === 'VND_PER_KG'
          ? 1000
          : currentCoffeeItem.unit === 'USD_PER_TON'
          ? 50
          : 5;
      const base =
        condition === 'ABOVE'
          ? currentCoffeeItem.price + step
          : Math.max(1, currentCoffeeItem.price - step);
      setTargetPrice(
        currentCoffeeItem.unit === 'VND_PER_KG'
          ? String(Math.round(base))
          : String(Math.round(base * 100) / 100)
      );
      return;
    }
    if (currentItem) {
      const base = condition === 'ABOVE' ? currentItem.sellPrice + 0.5 : currentItem.buyPrice - 0.5;
      setTargetPrice((Math.round(base * 10) / 10).toString());
    }
  }, [isOpen, selectedSymbol, condition, currentItem, currentCoffeeItem, isSelectedCoffee]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const fetchAlerts = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/alerts');
      const data = await res.json();
      if (res.ok && data.success) {
        setAlerts(data.data);
      } else {
        setError(data.error || t.priceAlertModal.errLoad);
      }
    } catch {
      setError(t.priceAlertModal.errLoadConn);
    } finally {
      setLoading(false);
    }
  }, [user, t.priceAlertModal.errLoad, t.priceAlertModal.errLoadConn]);

  useEffect(() => {
    if (isOpen && user) {
      fetchAlerts();
    }
  }, [isOpen, user, fetchAlerts]);

  if (!isOpen) return null;

  const handleCreateAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequestLogin();
      return;
    }

    const priceNum = parseFloat(targetPrice);
    if (isNaN(priceNum) || priceNum <= 0) {
      setError(t.priceAlertModal.errInvalidPrice);
      return;
    }

    setCreating(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const res = await fetch('/api/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol: selectedSymbol,
          targetPrice: priceNum,
          condition,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || t.priceAlertModal.errCreate);
      }

      setSuccessMsg(t.priceAlertModal.successCreated);
      setTimeout(() => setSuccessMsg(null), 3000);
      fetchAlerts();
    } catch (err: unknown) {
      setError((err as Error).message);
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteAlert = async (id: string) => {
    setError(null);
    try {
      const res = await fetch(`/api/alerts?id=${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (res.ok && data.success) {
        setAlerts((prev) => prev.filter((a) => a.id !== id));
      } else {
        setError(data.error || t.priceAlertModal.errDelete);
      }
    } catch {
      setError(t.priceAlertModal.errDeleteConn);
    }
  };

  const handleToggleAlert = async (id: string, currentActive: boolean) => {
    setError(null);
    try {
      const res = await fetch(`/api/alerts?id=${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !currentActive }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setAlerts((prev) =>
          prev.map((a) => (a.id === id ? { ...a, isActive: !currentActive } : a))
        );
      } else {
        setError(data.error || t.priceAlertModal.errToggle);
      }
    } catch {
      setError(t.priceAlertModal.errToggleConn);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/60">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200/60 dark:border-amber-500/30 text-amber-600 dark:text-amber-400">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-slate-800 dark:text-white text-lg">
                {t.priceAlertModal.title}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.priceAlertModal.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {!user ? (
            <div className="p-8 text-center bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 space-y-4">
              <div className="w-12 h-12 mx-auto rounded-full bg-amber-100 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                <Bell className="w-6 h-6" />
              </div>
              <div className="max-w-sm mx-auto">
                <h4 className="font-semibold text-slate-900 dark:text-white text-base">
                  {t.priceAlertModal.loginRequiredTitle}
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {t.priceAlertModal.loginRequiredDesc}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onRequestLogin();
                }}
                className="px-5 py-2.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-xl text-sm transition-all shadow-sm"
              >
                {t.priceAlertModal.loginRequiredBtn}
              </button>
            </div>
          ) : (
            <>
              <form
                onSubmit={handleCreateAlert}
                className="p-4 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 rounded-xl space-y-4"
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white border-b border-slate-200/80 dark:border-slate-700 pb-2">
                  <Plus className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>{t.priceAlertModal.createTitle}</span>
                </div>

                {error && (
                  <div className="p-3 bg-red-50 dark:bg-rose-500/15 border border-red-200 dark:border-rose-500/30 rounded-lg text-xs text-red-600 dark:text-rose-300 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                {successMsg && (
                  <div className="p-3 bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 rounded-lg text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{successMsg}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                      {t.priceAlertModal.productLabel}
                    </label>
                    <select
                      value={selectedSymbol}
                      onChange={(e) => setSelectedSymbol(e.target.value)}
                      className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-800 dark:text-slate-100 font-medium focus:outline-none focus:border-amber-500"
                    >
                      {latestPrices.length > 0 && (
                        <optgroup label={t.coffee.marketSwitchGold}>
                          {latestPrices.map((p) => (
                            <option key={p.symbol} value={p.symbol}>
                              {getSymbolLabel(p.symbol, locale, p.name)} ({p.source})
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {latestCoffeePrices.length > 0 && (
                        <optgroup label={t.coffee.marketSwitchCoffee}>
                          {latestCoffeePrices.map((c) => (
                            <option key={c.symbol} value={c.symbol}>
                              {getSymbolLabel(c.symbol, locale, c.name)} ({c.region})
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                      {t.priceAlertModal.conditionLabel}
                    </label>
                    <select
                      value={condition}
                      onChange={(e) => setCondition(e.target.value as 'ABOVE' | 'BELOW')}
                      className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-800 dark:text-slate-100 font-medium focus:outline-none focus:border-amber-500"
                    >
                      <option value="ABOVE">{t.priceAlertModal.condAbove}</option>
                      <option value="BELOW">{t.priceAlertModal.condBelow}</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                      {t.priceAlertModal.priceLabel}
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        step={
                          selectedUnit === 'VND_PER_KG'
                            ? '100'
                            : selectedUnit === 'USD_PER_TON'
                            ? '1'
                            : '0.05'
                        }
                        required
                        value={targetPrice}
                        onChange={(e) => setTargetPrice(e.target.value)}
                        placeholder={t.priceAlertModal.pricePlaceholder}
                        className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-mono font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-amber-500"
                      />
                      <span className="absolute right-2.5 top-2 text-xs text-slate-400 font-medium">
                        {getShortUnitLabel(selectedUnit, locale)}
                      </span>
                    </div>
                  </div>
                </div>

                {currentCoffeeItem && isSelectedCoffee && (
                  <div className="flex flex-wrap items-center justify-between text-xs text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900 p-2.5 rounded-lg border border-slate-100 dark:border-slate-700">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <TrendingUp className="w-3.5 h-3.5 text-emerald-500" />
                      <span>
                        {t.priceAlertModal.currentPricePrefix}{' '}
                        <strong className="text-slate-800 dark:text-slate-200">
                          {getSymbolLabel(currentCoffeeItem.symbol, locale, currentCoffeeItem.name)}
                        </strong>
                        :
                      </span>
                      <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                        {formatCoffeePrice(currentCoffeeItem.price, currentCoffeeItem.unit, locale)}
                      </span>
                    </div>
                  </div>
                )}

                {currentItem && !isSelectedCoffee && (
                  <div className="flex flex-wrap items-center justify-between text-xs text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900 p-2.5 rounded-lg border border-slate-100 dark:border-slate-700">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <TrendingUp className="w-3.5 h-3.5 text-amber-500" />
                      <span>
                        {t.priceAlertModal.currentPricePrefix}{' '}
                        <strong className="text-slate-800 dark:text-slate-200">
                          {getSymbolLabel(currentItem.symbol, locale, currentItem.name)}
                        </strong>
                        :
                      </span>
                      <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                        {t.common.buy} {currentItem.buyPrice.toFixed(2)} - {t.common.sell}{' '}
                        {currentItem.sellPrice.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 mt-1 sm:mt-0">
                      <button
                        type="button"
                        onClick={() =>
                          setTargetPrice((Math.round((currentItem.sellPrice + 0.5) * 10) / 10).toString())
                        }
                        className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-[11px]"
                      >
                        +0.5{t.common.millionShort}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setTargetPrice((Math.round((currentItem.sellPrice + 1.0) * 10) / 10).toString())
                        }
                        className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-[11px]"
                      >
                        +1.0{t.common.millionShort}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setTargetPrice((Math.round((currentItem.buyPrice - 0.5) * 10) / 10).toString())
                        }
                        className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-[11px]"
                      >
                        -0.5{t.common.millionShort}
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={creating}
                    className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-lg text-sm transition-all shadow-sm flex items-center gap-2 disabled:opacity-50"
                  >
                    {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Bell className="w-4 h-4" />}
                    <span>{t.priceAlertModal.activateBtn}</span>
                  </button>
                </div>
              </form>

              <div>
                <div className="flex items-center justify-between mb-3">
                  <h4 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    {t.priceAlertModal.yourAlertsTitle} ({alerts.length})
                  </h4>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {t.priceAlertModal.sentTo} {user.email}
                  </span>
                </div>

                {loading ? (
                  <div className="py-8 text-center text-slate-400 flex items-center justify-center gap-2 text-sm">
                    <Loader2 className="w-4 h-4 animate-spin text-amber-500" />
                    <span>{t.priceAlertModal.loadingAlerts}</span>
                  </div>
                ) : alerts.length === 0 ? (
                  <div className="py-6 text-center text-slate-400 bg-slate-50/50 dark:bg-slate-800/40 rounded-xl border border-dashed border-slate-200 dark:border-slate-700 text-xs">
                    {t.priceAlertModal.emptyAlerts}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {alerts.map((item) => {
                      const matchedCurrent = latestPrices.find((p) => p.symbol === item.symbol);
                      const isAbove = item.condition === 'ABOVE';

                      return (
                        <div
                          key={item.id}
                          className={`p-3.5 rounded-xl border transition-all flex items-center justify-between gap-3 ${
                            item.isActive
                              ? 'bg-white dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 shadow-sm'
                              : 'bg-slate-50/60 dark:bg-slate-900/50 border-slate-100 dark:border-slate-800 opacity-60'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <div
                              className={`p-2 rounded-lg ${
                                isAbove
                                  ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                  : 'bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {isAbove ? (
                                <ArrowUpRight className="w-4 h-4" />
                              ) : (
                                <ArrowDownRight className="w-4 h-4" />
                              )}
                            </div>
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-semibold text-slate-800 dark:text-slate-100 text-sm">
                                  {getSymbolLabel(item.symbol, locale, matchedCurrent?.name)}
                                </span>
                                <span
                                  className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                                    isAbove
                                      ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30'
                                      : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30'
                                  }`}
                                >
                                  {isAbove ? '≥' : '≤'}{' '}
                                  {formatPriceByUnit(
                                    item.targetPrice,
                                    item.unit ?? getPriceUnitForSymbol(item.symbol),
                                    locale
                                  )}
                                </span>
                              </div>
                              <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex-wrap">
                                {matchedCurrent && (
                                  <span>
                                    {isAbove
                                      ? t.priceAlertModal.currentSellLabel
                                      : t.priceAlertModal.currentBuyLabel}{' '}
                                    <strong className="font-mono text-slate-700 dark:text-slate-200">
                                      {(isAbove
                                        ? matchedCurrent.sellPrice
                                        : matchedCurrent.buyPrice
                                      ).toFixed(2)}{' '}
                                      {t.common.millionShort}
                                    </strong>
                                  </span>
                                )}
                                {item.lastTriggeredAt && (
                                  <span className="flex items-center gap-1 text-slate-400">
                                    <Clock className="w-3 h-3" />
                                    {t.priceAlertModal.lastSentLabel}{' '}
                                    {formatDateOnlyLocalized(item.lastTriggeredAt, locale)}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleToggleAlert(item.id, item.isActive)}
                              className={`text-xs px-2.5 py-1 rounded-md font-semibold transition-colors ${
                                item.isActive
                                  ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-500/25'
                                  : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-600'
                              }`}
                            >
                              {item.isActive ? t.priceAlertModal.active : t.priceAlertModal.paused}
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDeleteAlert(item.id)}
                              className="p-1.5 text-slate-400 hover:text-red-500 dark:hover:text-rose-400 hover:bg-red-50 dark:hover:bg-rose-500/10 rounded-lg transition-colors"
                              title={t.priceAlertModal.deleteTitle}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <Link
            href="/alerts"
            onClick={onClose}
            className="font-bold text-amber-700 dark:text-amber-400 hover:text-amber-800 dark:hover:text-amber-300 underline"
          >
            {t.priceAlertModal.openFullManager}
          </Link>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 font-medium transition-colors"
          >
            {t.common.close}
          </button>
        </div>
      </div>
    </div>
  );
}
