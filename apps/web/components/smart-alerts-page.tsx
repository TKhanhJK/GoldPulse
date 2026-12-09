'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  AlertChannel,
  AlertCondition,
  AssetType,
  CoffeePriceItem,
  GoldPriceItem,
  InAppNotificationItem,
  PriceUnit,
  UserSession,
} from '@goldpulse/types';
import {
  BrowserNotificationPermission,
  getBrowserNotificationPermission,
  isBrowserPushEnabled,
  requestBrowserNotificationPermission,
  setBrowserPushEnabled,
  showBrowserNotification,
} from '@/lib/browser-notifications';
import { SiteNavbar } from './site-navbar';
import { PwaPushManager } from './pwa-push-manager';
import { usePreferences } from './preferences-provider';
import {
  getPriceUnitForSymbol,
  getSymbolLabel,
  isCoffeeSymbol,
} from '@/lib/market-constants';
import {
  formatCoffeePrice,
  formatDateLocalized,
  formatPriceByUnit,
  getShortUnitLabel,
} from '@/lib/formatters';
import {
  Bell,
  Plus,
  Trash2,
  Edit3,
  Check,
  X,
  ArrowUpRight,
  ArrowDownRight,
  Percent,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Clock,
  Mail,
  BellRing,
  CheckCheck,
  Coffee,
  Coins,
  Send,
} from 'lucide-react';

interface AlertWithLogs {
  id: string;
  symbol: string;
  assetType?: AssetType;
  unit?: PriceUnit;
  targetPrice: number;
  condition: AlertCondition;
  percentThreshold?: number | null;
  baselinePrice?: number | null;
  channel?: AlertChannel;
  isActive: boolean;
  lastTriggeredAt: string | null;
  createdAt: string;
  logs: Array<{
    id: string;
    sentPrice: number;
    status: string;
    message?: string | null;
    createdAt: string;
  }>;
}

interface SmartAlertsPageProps {
  initialPrices: GoldPriceItem[];
  initialCoffeePrices?: CoffeePriceItem[];
}

const BRAND_FILTERS = ['ALL', 'SJC', 'DOJI', 'PNJ', 'BTMC'] as const;
const COFFEE_MARKET_FILTERS = ['ALL', 'DOMESTIC', 'INTERNATIONAL'] as const;

export function SmartAlertsPage({
  initialPrices,
  initialCoffeePrices = [],
}: SmartAlertsPageProps) {
  const { t, locale } = usePreferences();
  const [user, setUser] = useState<UserSession | null>(null);
  const [alerts, setAlerts] = useState<AlertWithLogs[]>([]);
  const [notifications, setNotifications] = useState<InAppNotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [assetMode, setAssetMode] = useState<AssetType>('GOLD');
  const [brandFilter, setBrandFilter] = useState<string>('ALL');
  const [coffeeFilter, setCoffeeFilter] = useState<string>('ALL');
  const [symbol, setSymbol] = useState<string>(initialPrices[0]?.symbol || 'SJC_1L');
  const [condition, setCondition] = useState<AlertCondition>('ABOVE');
  const [channel, setChannel] = useState<AlertChannel>('EMAIL');
  const [targetPrice, setTargetPrice] = useState<string>('90.0');
  const [percentThreshold, setPercentThreshold] = useState<string>('1.5');
  const [pushPerm, setPushPerm] = useState<BrowserNotificationPermission>('default');
  const [pushOn, setPushOn] = useState(false);

  useEffect(() => {
    setPushPerm(getBrowserNotificationPermission());
    setPushOn(isBrowserPushEnabled());
  }, []);

  const handleTogglePush = async () => {
    if (pushPerm === 'unsupported') return;
    if (pushOn) {
      setBrowserPushEnabled(false);
      setPushOn(false);
      return;
    }
    if (pushPerm === 'granted') {
      setBrowserPushEnabled(true);
      setPushOn(true);
      return;
    }
    const perm = await requestBrowserNotificationPermission();
    setPushPerm(perm);
    setPushOn(perm === 'granted');
  };

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editCondition, setEditCondition] = useState<AlertCondition>('ABOVE');
  const [editTargetPrice, setEditTargetPrice] = useState<string>('');
  const [editPercent, setEditPercent] = useState<string>('');

  const filteredProducts = useMemo(() => {
    if (brandFilter === 'ALL') return initialPrices;
    return initialPrices.filter((p) => p.source.toUpperCase() === brandFilter);
  }, [initialPrices, brandFilter]);

  const filteredCoffeeProducts = useMemo(() => {
    if (coffeeFilter === 'ALL') return initialCoffeePrices;
    if (coffeeFilter === 'DOMESTIC') {
      return initialCoffeePrices.filter((c) => c.unit === 'VND_PER_KG');
    }
    return initialCoffeePrices.filter((c) => c.unit !== 'VND_PER_KG');
  }, [initialCoffeePrices, coffeeFilter]);

  useEffect(() => {
    if (assetMode === 'GOLD') {
      if (filteredProducts.length > 0 && !filteredProducts.some((p) => p.symbol === symbol)) {
        setSymbol(filteredProducts[0].symbol);
      }
    } else if (
      filteredCoffeeProducts.length > 0 &&
      !filteredCoffeeProducts.some((c) => c.symbol === symbol)
    ) {
      setSymbol(filteredCoffeeProducts[0].symbol);
    }
  }, [assetMode, filteredProducts, filteredCoffeeProducts, symbol]);

  const currentProduct = initialPrices.find((p) => p.symbol === symbol) || initialPrices[0];
  const currentCoffeeProduct =
    initialCoffeePrices.find((c) => c.symbol === symbol) || initialCoffeePrices[0];

  useEffect(() => {
    if (condition !== 'ABOVE' && condition !== 'BELOW') return;

    if (assetMode === 'COFFEE' && currentCoffeeProduct) {
      const step =
        currentCoffeeProduct.unit === 'VND_PER_KG'
          ? 1000
          : currentCoffeeProduct.unit === 'USD_PER_TON'
          ? 50
          : 5;
      const suggested =
        condition === 'ABOVE'
          ? currentCoffeeProduct.price + step
          : Math.max(1, currentCoffeeProduct.price - step);
      setTargetPrice(
        currentCoffeeProduct.unit === 'VND_PER_KG'
          ? String(Math.round(suggested))
          : String(Math.round(suggested * 100) / 100)
      );
      return;
    }

    if (assetMode === 'GOLD' && currentProduct) {
      const suggested =
        condition === 'ABOVE' ? currentProduct.sellPrice + 0.5 : currentProduct.buyPrice - 0.5;
      setTargetPrice((Math.round(suggested * 10) / 10).toString());
    }
  }, [assetMode, currentProduct, currentCoffeeProduct, condition]);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [alertsRes, notifRes] = await Promise.all([
        fetch('/api/alerts', { cache: 'no-store' }),
        fetch('/api/notifications', { cache: 'no-store' }),
      ]);
      if (alertsRes.ok) {
        const aJson = await alertsRes.json();
        if (aJson.success) setAlerts(aJson.data || []);
      }
      if (notifRes.ok) {
        const nJson = await notifRes.json();
        if (nJson.success) {
          setNotifications(nJson.data || []);
          setUnreadCount(nJson.unreadCount || 0);
        }
      }
    } catch {
      setError(t.alertsPage.errLoad);
    } finally {
      setLoading(false);
    }
  }, [user, t.alertsPage.errLoad]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);

    try {
      const isPct = condition === 'PERCENT_UP' || condition === 'PERCENT_DOWN';
      const baselineForRequest =
        assetMode === 'COFFEE'
          ? currentCoffeeProduct?.price
          : condition === 'PERCENT_UP'
          ? currentProduct?.sellPrice
          : currentProduct?.buyPrice;
      const payload = isPct
        ? {
            symbol,
            assetType: assetMode,
            unit: getPriceUnitForSymbol(symbol),
            condition,
            channel,
            percentThreshold: Number.parseFloat(percentThreshold),
            baselinePrice: baselineForRequest,
          }
        : {
            symbol,
            assetType: assetMode,
            unit: getPriceUnitForSymbol(symbol),
            condition,
            channel,
            targetPrice: Number.parseFloat(targetPrice),
          };

      const res = await fetch('/api/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || t.alertsPage.errCreate);
      }

      setSuccessMsg(t.alertsPage.successCreate);
      void loadData();
    } catch (err: unknown) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const startEdit = (item: AlertWithLogs) => {
    setEditingId(item.id);
    setEditCondition(item.condition);
    setEditTargetPrice(String(item.targetPrice));
    setEditPercent(String(item.percentThreshold ?? 1.5));
  };

  const saveEdit = async (id: string) => {
    setError(null);
    const isPct = editCondition === 'PERCENT_UP' || editCondition === 'PERCENT_DOWN';
    try {
      const res = await fetch(`/api/alerts?id=${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          isPct
            ? {
                condition: editCondition,
                percentThreshold: Number.parseFloat(editPercent),
              }
            : {
                condition: editCondition,
                targetPrice: Number.parseFloat(editTargetPrice),
              }
        ),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || t.alertsPage.errUpdate);
      }
      setEditingId(null);
      setSuccessMsg(t.alertsPage.successUpdate);
      void loadData();
    } catch (err: unknown) {
      setError((err as Error).message);
    }
  };

  const handleToggle = async (id: string, isActive: boolean) => {
    setError(null);
    const res = await fetch(`/api/alerts?id=${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: !isActive }),
    });
    if (res.ok) {
      setAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, isActive: !isActive } : a)));
    }
  };

  const handleDelete = async (id: string) => {
    setError(null);
    const res = await fetch(`/api/alerts?id=${id}`, { method: 'DELETE' });
    if (res.ok) {
      setAlerts((prev) => prev.filter((a) => a.id !== id));
    }
  };

  const handleMarkAllRead = async () => {
    const res = await fetch('/api/notifications', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ markAll: true }),
    });
    if (res.ok) {
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    }
  };

  const allTriggeredLogs = useMemo(() => {
    return alerts
      .flatMap((a) =>
        (a.logs || []).map((log) => ({
          ...log,
          symbol: a.symbol,
          condition: a.condition,
        }))
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [alerts]);

  const formatConditionBadge = (item: AlertWithLogs) => {
    const unit: PriceUnit = item.unit ?? getPriceUnitForSymbol(item.symbol);
    const fmt = (v: number) => formatPriceByUnit(v, unit, locale);
    if (item.condition === 'ABOVE') return `≥ ${fmt(item.targetPrice)}`;
    if (item.condition === 'BELOW') return `≤ ${fmt(item.targetPrice)}`;
    if (item.condition === 'PERCENT_UP') {
      return `↑ +${item.percentThreshold ?? 0}% (${t.alertsPage.baselineLabel} ${fmt(
        item.baselinePrice ?? item.targetPrice
      )})`;
    }
    return `↓ -${item.percentThreshold ?? 0}% (${t.alertsPage.baselineLabel} ${fmt(
      item.baselinePrice ?? item.targetPrice
    )})`;
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 transition-colors">
      <SiteNavbar onUserChange={setUser} />

      <main
        id="main-content"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full flex-1 space-y-8"
      >
        <section className="pb-6 border-b border-slate-200 dark:border-slate-800">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full bg-amber-100 dark:bg-amber-500/15 text-amber-900 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30 mb-3">
            <Bell className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
            <span>{t.alertsPage.badge}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            {t.alertsPage.title}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 max-w-2xl">
            {t.alertsPage.subtitle}
          </p>
        </section>

        {!user ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-10 text-center space-y-3 shadow-xs">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Bell className="w-7 h-7" />
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {t.alertsPage.loginTitle}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              {t.alertsPage.loginDesc}
            </p>
          </div>
        ) : (
          <>
            {error && (
              <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
            {successMsg && (
              <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}

            {/* 3.1 Form Tạo Cảnh Báo Thông Minh */}
            <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Plus className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>{t.alertsPage.createTitle}</span>
                </h2>

                {initialCoffeePrices.length > 0 && (
                  <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 p-1 text-xs">
                    <button
                      type="button"
                      onClick={() => setAssetMode('GOLD')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg font-bold transition-all ${
                        assetMode === 'GOLD'
                          ? 'bg-slate-900 dark:bg-amber-500 text-amber-400 dark:text-slate-950'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Coins className="w-3.5 h-3.5" />
                      <span>{t.coffee.marketSwitchGold}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setAssetMode('COFFEE')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg font-bold transition-all ${
                        assetMode === 'COFFEE'
                          ? 'bg-slate-900 dark:bg-emerald-500 text-emerald-400 dark:text-slate-950'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Coffee className="w-3.5 h-3.5" />
                      <span>{t.coffee.marketSwitchCoffee}</span>
                    </button>
                  </div>
                )}
              </div>

              <form onSubmit={handleCreate} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                      {assetMode === 'COFFEE' ? t.coffee.colRegion : t.alertsPage.brandLabel}
                    </label>
                    {assetMode === 'COFFEE' ? (
                      <select
                        value={coffeeFilter}
                        onChange={(e) => setCoffeeFilter(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
                      >
                        {COFFEE_MARKET_FILTERS.map((f) => (
                          <option key={f} value={f}>
                            {f === 'ALL'
                              ? t.coffee.filterAll
                              : f === 'DOMESTIC'
                              ? t.coffee.filterDomestic
                              : t.coffee.filterInternational}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <select
                        value={brandFilter}
                        onChange={(e) => setBrandFilter(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-amber-500"
                      >
                        {BRAND_FILTERS.map((b) => (
                          <option key={b} value={b}>
                            {b === 'ALL' ? t.alertsPage.allBrands : b}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                      {t.alertsPage.productLabel}
                    </label>
                    <select
                      value={symbol}
                      onChange={(e) => setSymbol(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-amber-500"
                    >
                      {assetMode === 'COFFEE'
                        ? filteredCoffeeProducts.map((c) => (
                            <option key={c.symbol} value={c.symbol}>
                              {getSymbolLabel(c.symbol, locale, c.name)} ({c.region})
                            </option>
                          ))
                        : filteredProducts.map((p) => (
                            <option key={p.symbol} value={p.symbol}>
                              {getSymbolLabel(p.symbol, locale, p.name)} ({p.source})
                            </option>
                          ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                      {t.alertsPage.conditionLabel}
                    </label>
                    <select
                      value={condition}
                      onChange={(e) => setCondition(e.target.value as AlertCondition)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-amber-500"
                    >
                      <option value="ABOVE">{t.alertsPage.condAbove}</option>
                      <option value="BELOW">{t.alertsPage.condBelow}</option>
                      <option value="PERCENT_UP">{t.alertsPage.condPctUp}</option>
                      <option value="PERCENT_DOWN">{t.alertsPage.condPctDown}</option>
                    </select>
                  </div>

                  <div>
                    {condition === 'PERCENT_UP' || condition === 'PERCENT_DOWN' ? (
                      <>
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                          {t.alertsPage.percentThresholdLabel}
                        </label>
                        <div className="relative">
                          <input
                            type="number"
                            step="0.1"
                            min="0.1"
                            max="100"
                            required
                            value={percentThreshold}
                            onChange={(e) => setPercentThreshold(e.target.value)}
                            className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                          />
                          <Percent className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-2.5" />
                        </div>
                      </>
                    ) : (
                      <>
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                          {t.alertsPage.targetPriceLabel} ({getShortUnitLabel(getPriceUnitForSymbol(symbol), locale)})
                        </label>
                        <input
                          type="number"
                          step={
                            getPriceUnitForSymbol(symbol) === 'VND_PER_KG'
                              ? '100'
                              : getPriceUnitForSymbol(symbol) === 'USD_PER_TON'
                              ? '1'
                              : '0.05'
                          }
                          min="1"
                          required
                          value={targetPrice}
                          onChange={(e) => setTargetPrice(e.target.value)}
                          className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                        />
                      </>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2.5 p-3 rounded-xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/70 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-slate-700 dark:text-slate-200">
                      {t.alertsPage.channelLabel}:
                    </span>
                    <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5">
                      {(
                        [
                          { id: 'EMAIL', label: t.alertsPage.channelEmail },
                          { id: 'TELEGRAM', label: t.alertsPage.channelTelegram },
                          { id: 'BOTH', label: t.alertsPage.channelBoth },
                        ] as Array<{ id: AlertChannel; label: string }>
                      ).map((opt) => {
                        const needsTg = opt.id !== 'EMAIL' && !user.telegramChatId;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            disabled={needsTg}
                            title={needsTg ? t.alertsPage.channelNeedTelegram : undefined}
                            onClick={() => setChannel(opt.id)}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all disabled:opacity-45 disabled:cursor-not-allowed ${
                              channel === opt.id
                                ? 'bg-slate-900 dark:bg-amber-500 text-amber-400 dark:text-slate-950'
                                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-semibold ${
                        user.telegramChatId
                          ? 'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-500/30'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      <Send className="w-3 h-3" />
                      <span>
                        {user.telegramChatId
                          ? t.alertsPage.telegramConnectedStatus
                          : t.alertsPage.telegramNotConnectedStatus}
                      </span>
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full font-semibold ${
                        user.dailyDigestEnabled
                          ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {user.dailyDigestEnabled
                        ? t.alertsPage.digestActiveStatus
                        : t.alertsPage.digestOffStatus}
                    </span>
                    {pushPerm !== 'unsupported' && pushPerm !== 'denied' && (
                      <button
                        type="button"
                        onClick={() => void handleTogglePush()}
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-semibold transition-colors ${
                          pushOn
                            ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-500/30'
                            : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-amber-400'
                        }`}
                      >
                        <BellRing className="w-3 h-3" />
                        <span>
                          {pushOn
                            ? t.notifications.browserPushEnabled
                            : t.notifications.browserPushEnable}
                        </span>
                      </button>
                    )}
                    {pushOn && (
                      <button
                        type="button"
                        onClick={() =>
                          showBrowserNotification({
                            title: t.notifications.browserPushTestTitle,
                            body: t.notifications.browserPushTestBody,
                            tag: 'goldpulse-alerts-test',
                          })
                        }
                        className="px-2 py-0.5 rounded-full text-[11px] font-semibold text-amber-700 dark:text-amber-300 hover:underline"
                      >
                        {t.alertsPage.browserPushTestBtn}
                      </button>
                    )}
                  </div>
                </div>

                {(assetMode === 'COFFEE' ? currentCoffeeProduct : currentProduct) && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60 px-3.5 py-2.5 rounded-xl border border-slate-100 dark:border-slate-700">
                    {assetMode === 'COFFEE' && currentCoffeeProduct ? (
                      <span>
                        {t.alertsPage.currentMarketPrice} (
                        <strong className="text-slate-900 dark:text-slate-100">
                          {currentCoffeeProduct.symbol}
                        </strong>
                        ):{' '}
                        <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                          {formatCoffeePrice(
                            currentCoffeeProduct.price,
                            currentCoffeeProduct.unit,
                            locale
                          )}
                        </strong>
                      </span>
                    ) : (
                      currentProduct && (
                        <span>
                          {t.alertsPage.currentMarketPrice} (
                          <strong className="text-slate-900 dark:text-slate-100">
                            {currentProduct.symbol}
                          </strong>
                          ): {t.common.buy}{' '}
                          <strong className="font-mono text-slate-900 dark:text-white">
                            {currentProduct.buyPrice.toFixed(2)}
                          </strong>{' '}
                          — {t.common.sell}{' '}
                          <strong className="font-mono text-amber-700 dark:text-amber-400">
                            {currentProduct.sellPrice.toFixed(2)}
                          </strong>{' '}
                          {t.common.millionPerTael}
                        </span>
                      )
                    )}
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs shadow-2xs transition-all disabled:opacity-50"
                    >
                      {submitting ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Bell className="w-3.5 h-3.5" />
                      )}
                      <span>{t.alertsPage.createBtn}</span>
                    </button>
                  </div>
                )}
              </form>
            </section>

            {/* 3.3 Danh Sách Quản Lý Cảnh Báo */}
            <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
              <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  {t.alertsPage.listTitle} ({alerts.length})
                </h2>
                <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                  {t.alertsPage.recipientEmail} {user.email}
                </span>
              </div>

              {loading ? (
                <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-400">
                  <Loader2 className="w-4 h-4 animate-spin text-amber-500" />
                  <span>{t.alertsPage.loadingAlerts}</span>
                </div>
              ) : alerts.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  {t.alertsPage.emptyAlerts}
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {alerts.map((item) => {
                    const isEditing = editingId === item.id;
                    const isUpward = item.condition === 'ABOVE' || item.condition === 'PERCENT_UP';
                    const matched = initialPrices.find((p) => p.symbol === item.symbol);
                    const matchedCoffee = initialCoffeePrices.find((c) => c.symbol === item.symbol);
                    const isCoffeeItem = item.assetType === 'COFFEE' || isCoffeeSymbol(item.symbol);
                    void matchedCoffee;
                    void isCoffeeItem;

                    return (
                      <div
                        key={item.id}
                        className={`p-4 sm:px-6 flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                          item.isActive
                            ? 'bg-white dark:bg-slate-900'
                            : 'bg-slate-50/70 dark:bg-slate-950/60 opacity-70'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <div
                            className={`p-2 rounded-xl shrink-0 ${
                              isUpward
                                ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                : 'bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {isUpward ? (
                              <ArrowUpRight className="w-4 h-4" />
                            ) : (
                              <ArrowDownRight className="w-4 h-4" />
                            )}
                          </div>

                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-sm text-slate-900 dark:text-white">
                                {getSymbolLabel(item.symbol, locale, matched?.name)}
                              </span>
                              {!isEditing && (
                                <span
                                  className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded-full border ${
                                    isUpward
                                      ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                                      : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30'
                                  }`}
                                >
                                  {formatConditionBadge(item)}
                                </span>
                              )}
                              {!isEditing && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                  {item.channel === 'TELEGRAM'
                                    ? t.alertsPage.channelTelegram
                                    : item.channel === 'BOTH'
                                    ? t.alertsPage.channelBoth
                                    : t.alertsPage.channelEmail}
                                </span>
                              )}
                            </div>

                            {isEditing ? (
                              <div className="flex flex-wrap items-center gap-2 pt-1">
                                <select
                                  value={editCondition}
                                  onChange={(e) => setEditCondition(e.target.value as AlertCondition)}
                                  className="px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-xs bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                                >
                                  <option value="ABOVE">{t.alertsPage.condShortAbove}</option>
                                  <option value="BELOW">{t.alertsPage.condShortBelow}</option>
                                  <option value="PERCENT_UP">{t.alertsPage.condShortPctUp}</option>
                                  <option value="PERCENT_DOWN">{t.alertsPage.condShortPctDown}</option>
                                </select>
                                {editCondition === 'PERCENT_UP' || editCondition === 'PERCENT_DOWN' ? (
                                  <input
                                    type="number"
                                    step="0.1"
                                    value={editPercent}
                                    onChange={(e) => setEditPercent(e.target.value)}
                                    className="w-24 px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-mono"
                                    placeholder="%"
                                  />
                                ) : (
                                  <input
                                    type="number"
                                    step="0.05"
                                    value={editTargetPrice}
                                    onChange={(e) => setEditTargetPrice(e.target.value)}
                                    className="w-28 px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-mono"
                                    placeholder={t.common.millionPerTael}
                                  />
                                )}
                                <button
                                  type="button"
                                  onClick={() => void saveEdit(item.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-bold"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  {t.common.save}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingId(null)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold"
                                >
                                  <X className="w-3.5 h-3.5" />
                                  {t.common.cancel}
                                </button>
                              </div>
                            ) : (
                              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                                {matched && (
                                  <span>
                                    {isUpward
                                      ? t.priceAlertModal.currentSellLabel
                                      : t.priceAlertModal.currentBuyLabel}{' '}
                                    <strong className="font-mono text-slate-800 dark:text-slate-200">
                                      {(isUpward ? matched.sellPrice : matched.buyPrice).toFixed(2)}{' '}
                                      {t.common.millionShort}
                                    </strong>
                                  </span>
                                )}
                                {item.lastTriggeredAt && (
                                  <span className="inline-flex items-center gap-1 text-slate-400">
                                    <Clock className="w-3 h-3" />
                                    {t.alertsPage.lastTriggered}{' '}
                                    {formatDateLocalized(item.lastTriggeredAt, locale)}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 self-end md:self-auto">
                          <button
                            type="button"
                            onClick={() => void handleToggle(item.id, item.isActive)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                              item.isActive
                                ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-500/25'
                                : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-600'
                            }`}
                          >
                            {item.isActive ? t.alertsPage.active : t.alertsPage.paused}
                          </button>
                          <button
                            type="button"
                            onClick={() => startEdit(item)}
                            className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-amber-700 dark:hover:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-500/10 transition-colors"
                            title={t.alertsPage.editTitle}
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(item.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors"
                            title={t.alertsPage.deleteTitle}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* 3.2 & 3.3 Grid: In-App Notifications + Lịch sử kích hoạt AlertLog */}
            <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* In-App Notifications */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
                <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <BellRing className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>
                      {t.alertsPage.inAppTitle} ({unreadCount} {t.alertsPage.unreadSuffix})
                    </span>
                  </h3>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={() => void handleMarkAllRead()}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-400 hover:text-amber-800 dark:hover:text-amber-300"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      {t.alertsPage.markAllRead}
                    </button>
                  )}
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-80 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-400">
                      {t.alertsPage.emptyInApp}
                    </div>
                  ) : (
                    notifications.map((n) => (
                      <div
                        key={n.id}
                        className={`p-4 text-xs ${
                          n.isRead
                            ? 'bg-white dark:bg-slate-900'
                            : 'bg-amber-50/60 dark:bg-amber-500/10'
                        }`}
                      >
                        <div className="font-bold text-slate-900 dark:text-white">{n.title}</div>
                        <p className="text-slate-600 dark:text-slate-400 mt-1">{n.message}</p>
                        <div className="text-[10px] font-mono text-slate-400 mt-1">
                          {formatDateLocalized(n.createdAt, locale)}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Lịch sử kích hoạt Email (AlertLog) */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
                <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Mail className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                    <span>
                      {t.alertsPage.historyTitle} ({allTriggeredLogs.length})
                    </span>
                  </h3>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-80 overflow-y-auto">
                  {allTriggeredLogs.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-400">
                      {t.alertsPage.emptyHistory}
                    </div>
                  ) : (
                    allTriggeredLogs.map((log) => (
                      <div key={log.id} className="p-4 text-xs flex items-start justify-between gap-3">
                        <div>
                          <div className="font-bold text-slate-900 dark:text-white font-mono">
                            {log.symbol} · {log.sentPrice.toFixed(2)} {t.common.millionPerTael}
                          </div>
                          <p className="text-slate-600 dark:text-slate-400 mt-0.5">
                            {log.message || t.alertsPage.defaultTriggeredMsg}
                          </p>
                          <div className="text-[10px] font-mono text-slate-400 mt-1">
                            {formatDateLocalized(log.createdAt, locale)}
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                            log.status === 'SUCCESS'
                              ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30'
                              : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30'
                          }`}
                        >
                          {log.status}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </section>
            <PwaPushManager authenticated={Boolean(user)} />
          </>
        )}
      </main>
    </div>
  );
}
