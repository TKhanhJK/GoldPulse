'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import {
  CoffeePriceItem,
  GoldPriceItem,
  NewsPaginationResponse,
  UserSession,
  WorldCoffeeConversion,
} from '@goldpulse/types';
import { SiteNavbar } from './site-navbar';
import { CoffeeStatCards } from './coffee-stat-cards';
import { WorldCoffeeCard } from './world-coffee-card';
import { CoffeePriceTable } from './coffee-price-table';
import { NewsHub } from './news-hub';
import { usePreferences } from './preferences-provider';
import { formatDateLocalized } from '@/lib/formatters';
import { DEFAULT_FALLBACK_COFFEE_VN_AVG } from '@/lib/market-constants';
import { Coffee, RefreshCw, Brain, BarChart3, Bell, Clock, Calculator } from 'lucide-react';

const CoffeePriceChart = dynamic(
  () => import('./coffee-price-chart').then((mod) => mod.CoffeePriceChart),
  {
    ssr: false,
    loading: () => (
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-6 shadow-xs mb-8 animate-pulse">
        <div className="h-6 w-56 rounded bg-slate-200 dark:bg-slate-800 mb-4" />
        <div className="h-80 w-full rounded-xl bg-slate-100 dark:bg-slate-800/40" />
      </div>
    ),
  }
);

const AuthModal = dynamic(
  () => import('./auth-modal').then((mod) => mod.AuthModal),
  { ssr: false }
);

const PriceAlertModal = dynamic(
  () => import('./price-alert-modal').then((mod) => mod.PriceAlertModal),
  { ssr: false }
);

interface CoffeeDashboardShellProps {
  initialPrices: CoffeePriceItem[];
  initialWorldCoffee: WorldCoffeeConversion | null;
  initialNews: NewsPaginationResponse;
  updatedAt: string;
  goldPrices?: GoldPriceItem[];
}

export function CoffeeDashboardShell({
  initialPrices,
  initialWorldCoffee,
  initialNews,
  updatedAt,
  goldPrices = [],
}: CoffeeDashboardShellProps) {
  const { t, locale } = usePreferences();
  const [prices, setPrices] = useState<CoffeePriceItem[]>(initialPrices);
  const [worldCoffee, setWorldCoffee] = useState<WorldCoffeeConversion | null>(initialWorldCoffee);
  const [liveUpdatedAt, setLiveUpdatedAt] = useState(updatedAt);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [user, setUser] = useState<UserSession | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [alertModalOpen, setAlertModalOpen] = useState(false);
  const [selectedAlertSymbol, setSelectedAlertSymbol] = useState<string>('COFFEE_VN_AVG');

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      const [latestRes, worldRes] = await Promise.all([
        fetch('/api/coffee/latest', { cache: 'no-store' }),
        fetch('/api/coffee/world?fresh=1', { cache: 'no-store' }),
      ]);
      if (latestRes.ok) {
        const latestJson = await latestRes.json();
        if (latestJson.success && Array.isArray(latestJson.data)) {
          setPrices(latestJson.data);
          setLiveUpdatedAt(latestJson.updatedAt || new Date().toISOString());
        }
      }
      if (worldRes.ok) {
        const worldJson = await worldRes.json();
        if (worldJson.success && worldJson.data) {
          setWorldCoffee(worldJson.data);
        }
      }
    } catch (err) {
      console.error('[COFFEE REFRESH ERROR]', err);
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleOpenAlert = (symbol: string) => {
    setSelectedAlertSymbol(symbol);
    setAlertModalOpen(true);
  };

  const vnAvg =
    prices.find((p) => p.symbol === 'COFFEE_VN_AVG')?.price ??
    prices.find((p) => p.unit === 'VND_PER_KG')?.price ??
    DEFAULT_FALLBACK_COFFEE_VN_AVG;

  return (
    <div className="flex flex-col min-h-screen bg-slate-50 dark:bg-slate-950 transition-colors">
      <SiteNavbar
        externalUser={user}
        onUserChange={setUser}
        rightSlot={
          <button
            type="button"
            onClick={() => handleOpenAlert('COFFEE_VN_AVG')}
            title={t.coffee.setAlertBtn}
            className="inline-flex items-center justify-center gap-1.5 h-9 px-2.5 xl:px-3.5 rounded-xl text-[13px] xl:text-sm font-semibold leading-none whitespace-nowrap shrink-0 bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 text-emerald-900 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/30 transition-all shadow-2xs"
          >
            <Bell className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="hidden 2xl:inline">{t.coffee.setAlertBtn}</span>
          </button>
        }
      />

      <main id="main-content" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full flex-1">
        {/* Hero */}
        <section className="mb-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
            <div>
              <div className="inline-flex items-center text-xs font-semibold px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 mb-3 shadow-2xs">
                <Coffee className="w-3.5 h-3.5 mr-1.5 text-emerald-600 dark:text-emerald-400" />
                {t.coffee.pageBadge}
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                {t.coffee.pageTitle}
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 max-w-2xl leading-relaxed">
                {t.coffee.pageSubtitle}
              </p>

              <div className="flex flex-wrap items-center gap-2 mt-4">
                <Link
                  href="/prediction?symbol=COFFEE_VN_AVG"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-900 dark:bg-emerald-500 text-white dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-emerald-400 transition-colors shadow-2xs"
                >
                  <Brain className="w-3.5 h-3.5" />
                  <span>{t.coffee.aiPredictionCta}</span>
                </Link>
                <Link
                  href="/analytics?asset=coffee"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-emerald-400 transition-colors"
                >
                  <BarChart3 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>{t.coffee.analyticsCta}</span>
                </Link>
                <Link
                  href="/portfolio?tab=converter"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-emerald-400 transition-colors"
                >
                  <Calculator className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>{t.portfolio.quickConverterBtn}</span>
                </Link>
              </div>
            </div>

            <div className="flex items-center gap-3 self-start lg:self-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-3 text-xs shadow-xs">
              <div className="pr-3 border-r border-slate-200 dark:border-slate-800">
                <div className="text-[11px] text-slate-400 font-medium flex items-center gap-1">
                  <Clock className="w-3 h-3 text-emerald-500" />
                  <span>{t.coffee.latestSession}</span>
                </div>
                <div className="font-mono font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                  {formatDateLocalized(liveUpdatedAt, locale)}
                </div>
              </div>

              <button
                type="button"
                onClick={() => void handleRefresh()}
                disabled={isRefreshing}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 text-emerald-900 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/30 transition-colors disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                <span>{isRefreshing ? t.coffee.refreshing : t.coffee.refresh}</span>
              </button>
            </div>
          </div>
        </section>

        {/* KPI Cards */}
        <section id="coffee-stats">
          <CoffeeStatCards prices={prices} worldCoffee={worldCoffee} />
        </section>

        {/* World Futures Conversion Card */}
        <section id="coffee-world">
          <WorldCoffeeCard domesticAvgVndPerKg={vnAvg} initialSnapshot={worldCoffee} />
        </section>

        {/* Historical Chart */}
        <section id="coffee-chart">
          <CoffeePriceChart initialSymbol="COFFEE_VN_AVG" initialRange="30d" />
        </section>

        {/* Detailed Table */}
        <section id="coffee-table">
          <CoffeePriceTable prices={prices} onOpenAlert={handleOpenAlert} />
        </section>

        {/* Coffee News Hub */}
        <section id="coffee-news">
          <NewsHub
            initialNews={initialNews}
            category="COFFEE"
            title={t.coffee.newsTitle}
            subtitle={t.coffee.newsSubtitle}
          />
        </section>
      </main>

      {authModalOpen && (
        <AuthModal
          isOpen={authModalOpen}
          initialMode="login"
          onClose={() => setAuthModalOpen(false)}
          onSuccess={(newUser) => setUser(newUser)}
        />
      )}

      {alertModalOpen && (
        <PriceAlertModal
          isOpen={alertModalOpen}
          onClose={() => setAlertModalOpen(false)}
          user={user}
          onRequestLogin={() => setAuthModalOpen(true)}
          latestPrices={goldPrices}
          latestCoffeePrices={prices}
          defaultSymbol={selectedAlertSymbol}
        />
      )}
    </div>
  );
}
