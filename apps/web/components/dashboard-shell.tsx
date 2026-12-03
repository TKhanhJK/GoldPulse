'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { GoldPriceItem, NewsPaginationResponse, RealtimeConnectionMode, UserSession } from '@goldpulse/types';
import { MarketTicker } from './market-ticker';
import { SiteNavbar } from './site-navbar';
import { StatCards } from './stat-cards';
import { WorldGoldCard } from './world-gold-card';
import { PriceTable } from './price-table';
import { NewsHub } from './news-hub';
import { usePreferences } from './preferences-provider';
import { formatDateLocalized } from '@/lib/formatters';
import { DEFAULT_FALLBACK_SJC_SELL } from '@/lib/market-constants';
import { useRealtimeMarket } from '@/lib/use-realtime-market';
import { Sparkles, RefreshCw, Bell, Pause, Play, Radio, Calculator } from 'lucide-react';

const PriceChart = dynamic(
  () => import('./price-chart').then((mod) => mod.PriceChart),
  {
    ssr: false,
    loading: () => (
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-6 shadow-xs mb-8 animate-pulse">
        <div className="h-6 w-56 rounded bg-slate-200 dark:bg-slate-800 mb-2" />
        <div className="h-3 w-72 rounded bg-slate-100 dark:bg-slate-800/60 mb-6" />
        <div className="h-80 w-full rounded-xl bg-slate-100/80 dark:bg-slate-800/40" />
      </div>
    ),
  }
);

const AiForecastPanel = dynamic(
  () => import('./ai-forecast-panel').then((mod) => mod.AiForecastPanel),
  {
    ssr: false,
    loading: () => (
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-6 shadow-xs mb-8 animate-pulse">
        <div className="h-6 w-64 rounded bg-slate-200 dark:bg-slate-800 mb-4" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          <div className="h-28 rounded-xl bg-slate-100 dark:bg-slate-800/60" />
          <div className="h-28 rounded-xl bg-slate-100 dark:bg-slate-800/60" />
          <div className="h-28 rounded-xl bg-slate-100 dark:bg-slate-800/60" />
        </div>
        <div className="h-80 w-full rounded-xl bg-slate-100/80 dark:bg-slate-800/40" />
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

interface DashboardShellProps {
  prices: GoldPriceItem[];
  initialNews: NewsPaginationResponse;
  updatedAt: string;
}

export function DashboardShell({ prices, initialNews, updatedAt }: DashboardShellProps) {
  const { t, locale } = usePreferences();
  const [user, setUser] = useState<UserSession | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [alertModalOpen, setAlertModalOpen] = useState(false);
  const [selectedAlertSymbol, setSelectedAlertSymbol] = useState<string>('SJC_1L');

  const {
    prices: livePrices,
    worldGold,
    updatedAt: liveUpdatedAt,
    connectionMode,
    autoUpdateEnabled,
    isRefreshing,
    changedSymbols,
    refreshNow,
    toggleAutoUpdate,
  } = useRealtimeMarket({
    initialPrices: prices,
    initialUpdatedAt: updatedAt,
  });

  const connectionBadgeMap: Record<
    RealtimeConnectionMode,
    { label: string; dotClass: string; badgeClass: string }
  > = {
    sse: {
      label: t.hero.connectionSse,
      dotClass: 'bg-emerald-500 animate-pulse',
      badgeClass:
        'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30',
    },
    polling: {
      label: t.hero.connectionPolling,
      dotClass: 'bg-amber-500 animate-pulse',
      badgeClass:
        'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-500/30',
    },
    reconnecting: {
      label: t.hero.connectionReconnecting,
      dotClass: 'bg-blue-500 animate-ping',
      badgeClass:
        'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-500/30',
    },
    paused: {
      label: t.hero.connectionPaused,
      dotClass: 'bg-slate-400',
      badgeClass:
        'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700',
    },
  };

  const connectionBadge = connectionBadgeMap[connectionMode];

  const handleOpenAlertForSymbol = (symbol: string) => {
    setSelectedAlertSymbol(symbol);
    setAlertModalOpen(true);
  };

  return (
    <div className="flex flex-col min-h-screen bg-slate-50 dark:bg-slate-950 transition-colors">
      {/* 1. Market Ticker Bar trên đỉnh */}
      <MarketTicker prices={livePrices} />

      {/* 2. Top Navigation Bar thống nhất toàn nền tảng */}
      <SiteNavbar
        externalUser={user}
        onUserChange={setUser}
        refreshSignal={liveUpdatedAt}
        rightSlot={
          <button
            type="button"
            onClick={() => setAlertModalOpen(true)}
            title={t.nav.priceAlertBtn}
            className="inline-flex items-center justify-center gap-1.5 h-9 px-2.5 xl:px-3.5 rounded-xl text-[13px] xl:text-sm font-semibold leading-none whitespace-nowrap shrink-0 bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-100 dark:hover:bg-amber-500/25 text-amber-900 dark:text-amber-300 border border-amber-200/80 dark:border-amber-500/30 transition-all shadow-2xs"
          >
            <Bell className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span className="hidden 2xl:inline">{t.nav.priceAlertBtn}</span>
          </button>
        }
      />

      {/* Main Page Content */}
      <main id="main-content" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full flex-1">
        {/* Hero Section */}
        <section className="mb-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
            <div>
              <div className="inline-flex items-center text-xs font-semibold px-3 py-1 rounded-full bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30 mb-3 shadow-2xs">
                <Sparkles className="w-3.5 h-3.5 mr-1.5 text-amber-600 dark:text-amber-400" />
                {t.hero.liveBadge}
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                {t.hero.title}
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 max-w-2xl leading-relaxed">
                {t.hero.subtitle}
              </p>
              <div className="flex flex-wrap items-center gap-2 mt-3.5">
                <Link
                  href="/portfolio?tab=converter"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-amber-400 transition-colors shadow-2xs"
                >
                  <Calculator className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>{t.portfolio.quickConverterBtn}</span>
                </Link>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-3 text-xs shadow-xs">
              <div className="flex items-center gap-2.5 pr-3 border-r border-slate-200 dark:border-slate-800">
                <Radio className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-slate-400 dark:text-slate-400 text-[11px] font-medium">
                      {t.hero.latestSession}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 text-[10px] font-bold px-2 py-0.5 rounded-full border ${connectionBadge.badgeClass}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${connectionBadge.dotClass}`}></span>
                      {connectionBadge.label}
                    </span>
                  </div>
                  <span className="text-slate-900 dark:text-slate-100 font-mono font-bold block mt-0.5">
                    {formatDateLocalized(liveUpdatedAt, locale)}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void refreshNow()}
                  disabled={isRefreshing}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-100 dark:hover:bg-amber-500/25 text-amber-900 dark:text-amber-300 border border-amber-200/80 dark:border-amber-500/30 transition-colors disabled:opacity-60"
                  title={t.hero.refreshTooltip}
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 text-amber-600 dark:text-amber-400 ${
                      isRefreshing ? 'animate-spin' : ''
                    }`}
                  />
                  <span>{isRefreshing ? t.hero.refreshing : t.hero.refresh}</span>
                </button>

                <button
                  type="button"
                  onClick={toggleAutoUpdate}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors"
                  title={autoUpdateEnabled ? t.hero.pauseTooltip : t.hero.resumeTooltip}
                >
                  {autoUpdateEnabled ? (
                    <>
                      <Pause className="w-3 h-3" />
                      <span className="hidden sm:inline">{t.hero.pause}</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                      <span className="hidden sm:inline">{t.hero.resume}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Thẻ Thống Kê Tổng Quan (Stat Cards) */}
        <section id="stats">
          <StatCards prices={livePrices} />
        </section>

        {/* 3.5. So sánh Vàng Thế giới (XAU/USD) vs SJC trong nước */}
        <section id="world-gold">
          <WorldGoldCard
            sjcSellPrice={
              (livePrices.find((p) => p.symbol === 'SJC_1L') || livePrices[0])?.sellPrice ??
              DEFAULT_FALLBACK_SJC_SELL
            }
            liveSnapshot={worldGold}
          />
        </section>

        {/* 4. Biểu Đồ Tương Tác Chuỗi Thời Gian (Price Chart) */}
        <section id="chart">
          <PriceChart initialSymbol="SJC_1L" initialRange="7d" />
        </section>

        {/* 5. Mô Hình Dự Báo AI & Chỉ Báo Kỹ Thuật (Machine Learning Forecast) */}
        <section id="forecast">
          <AiForecastPanel />
        </section>

        {/* 6. Bảng Giá Thị Trường Chi Tiết (Price Table) */}
        <section id="table">
          <PriceTable
            prices={livePrices}
            changedSymbols={changedSymbols}
            onOpenAlert={handleOpenAlertForSymbol}
          />
        </section>

        {/* 7. Trung Tâm Tin Tức & Chính Sách Vàng (News Hub) */}
        <section id="news">
          <NewsHub initialNews={initialNews} category="GOLD" />
        </section>
      </main>

      {/* Modals */}
      {authModalOpen && (
        <AuthModal
          isOpen={authModalOpen}
          initialMode={authMode}
          onClose={() => setAuthModalOpen(false)}
          onSuccess={(newUser) => setUser(newUser)}
        />
      )}

      {alertModalOpen && (
        <PriceAlertModal
          isOpen={alertModalOpen}
          onClose={() => setAlertModalOpen(false)}
          user={user}
          onRequestLogin={() => {
            setAuthMode('login');
            setAuthModalOpen(true);
          }}
          latestPrices={livePrices}
          defaultSymbol={selectedAlertSymbol}
        />
      )}
    </div>
  );
}
