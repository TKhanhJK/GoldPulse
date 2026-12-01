'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { GoldPriceItem, NewsPaginationResponse, RealtimeConnectionMode, UserSession } from '@goldpulse/types';
import { MarketTicker } from './market-ticker';
import { StatCards } from './stat-cards';
import { WorldGoldCard } from './world-gold-card';
import { PriceTable } from './price-table';
import { NewsHub } from './news-hub';
import { NotificationBell } from './notification-bell';
import { formatDateVN } from '@/lib/formatters';
import { DEFAULT_FALLBACK_SJC_SELL } from '@/lib/market-constants';
import { useRealtimeMarket } from '@/lib/use-realtime-market';
import { Sparkles, RefreshCw, Bell, User as UserIcon, LogOut, LogIn, Shield, Pause, Play, Radio } from 'lucide-react';

const PriceChart = dynamic(
  () => import('./price-chart').then((mod) => mod.PriceChart),
  {
    ssr: false,
    loading: () => (
      <div className="bg-white border border-slate-200/90 rounded-2xl p-6 shadow-xs mb-8 animate-pulse">
        <div className="h-6 w-56 rounded bg-slate-200 mb-2" />
        <div className="h-3 w-72 rounded bg-slate-100 mb-6" />
        <div className="h-80 w-full rounded-xl bg-slate-100/80" />
      </div>
    ),
  }
);

const AiForecastPanel = dynamic(
  () => import('./ai-forecast-panel').then((mod) => mod.AiForecastPanel),
  {
    ssr: false,
    loading: () => (
      <div className="bg-white border border-slate-200/90 rounded-2xl p-6 shadow-xs mb-8 animate-pulse">
        <div className="h-6 w-64 rounded bg-slate-200 mb-4" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          <div className="h-28 rounded-xl bg-slate-100" />
          <div className="h-28 rounded-xl bg-slate-100" />
          <div className="h-28 rounded-xl bg-slate-100" />
        </div>
        <div className="h-80 w-full rounded-xl bg-slate-100/80" />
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

const AiChatbox = dynamic(
  () => import('./ai-chatbox').then((mod) => mod.AiChatbox),
  { ssr: false }
);

const AccountSettingsModal = dynamic(
  () => import('./account-settings-modal').then((mod) => mod.AccountSettingsModal),
  { ssr: false }
);

interface DashboardShellProps {
  prices: GoldPriceItem[];
  initialNews: NewsPaginationResponse;
  updatedAt: string;
}

const CONNECTION_BADGE_MAP: Record<
  RealtimeConnectionMode,
  { label: string; dotClass: string; badgeClass: string }
> = {
  sse: {
    label: 'Trực tiếp (SSE)',
    dotClass: 'bg-emerald-500 animate-pulse',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  polling: {
    label: 'Tự động (Polling)',
    dotClass: 'bg-amber-500 animate-pulse',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  reconnecting: {
    label: 'Đang đồng bộ...',
    dotClass: 'bg-blue-500 animate-ping',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  paused: {
    label: 'Đã tạm dừng',
    dotClass: 'bg-slate-400',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
  },
};

export function DashboardShell({ prices, initialNews, updatedAt }: DashboardShellProps) {
  const [user, setUser] = useState<UserSession | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [alertModalOpen, setAlertModalOpen] = useState(false);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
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

  const connectionBadge = CONNECTION_BADGE_MAP[connectionMode];

  // Lấy thông tin user hiện tại nếu có cookie
  useEffect(() => {
    fetch('/api/auth/me')
      .then(res => res.json())
      .then(data => {
        if (data.success && data.user) {
          setUser(data.user);
        }
      })
      .catch(() => {
        // Guest mode
      });
  }, []);

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      setUser(null);
    } catch (err) {
      console.error('Lỗi khi đăng xuất:', err);
    }
  };

  const handleOpenAlertForSymbol = (symbol: string) => {
    setSelectedAlertSymbol(symbol);
    setAlertModalOpen(true);
  };

  return (
    <div className="flex flex-col min-h-screen bg-slate-50">
      {/* 1. Market Ticker Bar trên đỉnh */}
      <MarketTicker prices={livePrices} />

      {/* 2. Top Navigation Bar (Duy nhất trên toàn trang chủ) */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 shrink-0">
            <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-amber-500 text-slate-950 font-black text-lg shadow-sm">
              GP
            </div>
            <div>
              <span className="font-extrabold text-slate-900 text-lg tracking-tight">
                Gold<span className="text-amber-600">Pulse</span>
              </span>
              <span className="hidden xl:inline-block ml-2 text-[10px] font-semibold tracking-wider uppercase px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                Fintech Intelligence
              </span>
            </div>
          </div>

          {/* Section & Multi-Page Navigation Links */}
          <nav className="hidden lg:flex items-center space-x-4 text-xs font-semibold text-slate-600">
            <a href="#stats" className="hover:text-amber-600 transition-colors">Tổng Quan</a>
            <Link href="/analytics" className="hover:text-amber-600 transition-colors">Phân Tích Sâu</Link>
            <Link href="/prediction" className="hover:text-purple-600 text-purple-700 font-bold flex items-center transition-colors">
              <span className="w-1.5 h-1.5 rounded-full bg-purple-600 mr-1.5 animate-pulse"></span>
              Dự Báo AI
            </Link>
            <a href="#table" className="hover:text-amber-600 transition-colors">Bảng Giá</a>
            <Link href="/alerts" className="hover:text-amber-600 transition-colors">Quản Lý Cảnh Báo</Link>
            <a href="#news" className="hover:text-amber-600 transition-colors">Chính Sách</a>
          </nav>

          {/* Quick Actions & Auth */}
          <div className="flex items-center gap-3">
            {/* Nút Cảnh báo giá */}
            <button
              type="button"
              onClick={() => setAlertModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200/80 transition-all shadow-2xs"
            >
              <Bell className="w-3.5 h-3.5 text-amber-600 animate-bounce" />
              <span>Cảnh báo giá</span>
            </button>

            {/* Chuông thông báo In-App tự làm mới khi có biến động SSE */}
            <NotificationBell user={user} refreshSignal={liveUpdatedAt} />

            {/* Nút vào Trang Quản Trị (chỉ hiện khi là ADMIN) */}
            {user?.role === 'ADMIN' && (
              <Link
                href="/admin"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-amber-400 border border-slate-700 transition-all shadow-2xs"
              >
                <Shield className="w-3.5 h-3.5 text-amber-400" />
                <span>Trang Quản Trị</span>
              </Link>
            )}

            {/* Trạng thái tài khoản người dùng */}
            {user ? (
              <div className="flex items-center gap-2 pl-2 border-l border-slate-200">
                <button
                  type="button"
                  onClick={() => setAccountModalOpen(true)}
                  className="flex items-center gap-2 rounded-xl px-1.5 py-1 hover:bg-slate-100 transition-colors text-left"
                  title="Cài đặt hồ sơ & mật khẩu"
                >
                  <div className="hidden sm:flex flex-col text-right">
                    <span className="text-xs font-bold text-slate-800 leading-tight">
                      {user.name || user.email.split('@')[0]}
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">
                      {user.email}
                    </span>
                  </div>
                  <div className="w-8 h-8 rounded-full bg-slate-900 text-amber-400 flex items-center justify-center font-bold text-xs shadow-2xs">
                    {(user.name?.[0] || user.email[0]).toUpperCase()}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                  title="Đăng xuất"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 pl-2 border-l border-slate-200">
                <button
                  type="button"
                  onClick={() => { setAuthMode('login'); setAuthModalOpen(true); }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-700 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                >
                  <LogIn className="w-3.5 h-3.5 text-slate-500" />
                  <span>Đăng nhập</span>
                </button>
                <button
                  type="button"
                  onClick={() => { setAuthMode('register'); setAuthModalOpen(true); }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white transition-all shadow-2xs"
                >
                  <UserIcon className="w-3.5 h-3.5 text-amber-400" />
                  <span>Đăng ký</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Mobile Section Quick Navigation */}
        <nav
          aria-label="Điều hướng nhanh các khu vực trên di động"
          className="lg:hidden border-t border-slate-100 bg-slate-50/80 px-4 py-2 overflow-x-auto flex items-center gap-2 text-[11px] font-semibold text-slate-600 whitespace-nowrap"
        >
          <a href="#stats" className="px-2.5 py-1 rounded-full bg-white border border-slate-200 hover:border-amber-400">
            Tổng Quan
          </a>
          <Link href="/analytics" className="px-2.5 py-1 rounded-full bg-slate-900 text-amber-400 border border-slate-900">
            Phân Tích Sâu
          </Link>
          <Link href="/prediction" className="px-2.5 py-1 rounded-full bg-purple-50 text-purple-700 border border-purple-200">
            Dự Báo AI
          </Link>
          <Link href="/alerts" className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
            Cảnh Báo
          </Link>
          <a href="#table" className="px-2.5 py-1 rounded-full bg-white border border-slate-200 hover:border-amber-400">
            Bảng Giá
          </a>
          <a href="#news" className="px-2.5 py-1 rounded-full bg-white border border-slate-200 hover:border-amber-400">
            Tin Tức
          </a>
        </nav>
      </header>

      {/* Main Page Content */}
      <main id="main-content" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full flex-1">
        {/* Hero Section */}
        <section className="mb-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-200">
            <div>
              <div className="inline-flex items-center text-xs font-semibold px-3 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 mb-3 shadow-2xs">
                <Sparkles className="w-3.5 h-3.5 mr-1.5 text-amber-600" />
                Dữ liệu trực tiếp theo thời gian thực 24/7
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                Thị Trường Giá Vàng & Chính Sách Điều Hành
              </h1>
              <p className="text-sm text-slate-600 mt-1.5 max-w-2xl leading-relaxed">
                Hệ thống tự động tổng hợp giá vàng miếng SJC, DOJI, PNJ, tính toán mức chênh lệch Mua - Bán (Spread), dự báo xu hướng AI và cảnh báo giá qua Email tức thời.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto bg-white border border-slate-200 rounded-2xl px-4 py-3 text-xs shadow-xs">
              <div className="flex items-center gap-2.5 pr-3 border-r border-slate-200">
                <Radio className="w-4 h-4 text-amber-600 shrink-0" />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-slate-400 text-[11px] font-medium">Phiên cập nhật gần nhất</span>
                    <span
                      className={`inline-flex items-center gap-1.5 text-[10px] font-bold px-2 py-0.5 rounded-full border ${connectionBadge.badgeClass}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${connectionBadge.dotClass}`}></span>
                      {connectionBadge.label}
                    </span>
                  </div>
                  <span className="text-slate-900 font-mono font-bold block mt-0.5">
                    {formatDateVN(liveUpdatedAt)}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void refreshNow()}
                  disabled={isRefreshing}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200/80 transition-colors disabled:opacity-60"
                  title="Làm mới giá ngay lập tức"
                >
                  <RefreshCw className={`w-3.5 h-3.5 text-amber-600 ${isRefreshing ? 'animate-spin' : ''}`} />
                  <span>{isRefreshing ? 'Đang tải...' : 'Làm mới'}</span>
                </button>

                <button
                  type="button"
                  onClick={toggleAutoUpdate}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                  title={autoUpdateEnabled ? 'Tạm dừng tự động cập nhật' : 'Bật lại tự động cập nhật'}
                >
                  {autoUpdateEnabled ? (
                    <>
                      <Pause className="w-3 h-3" />
                      <span className="hidden sm:inline">Tạm dừng</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3 h-3 text-emerald-600" />
                      <span className="hidden sm:inline">Tiếp tục</span>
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
            sjcSellPrice={(livePrices.find((p) => p.symbol === 'SJC_1L') || livePrices[0])?.sellPrice ?? DEFAULT_FALLBACK_SJC_SELL}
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
          <NewsHub initialNews={initialNews} />
        </section>
      </main>

      {/* Modals (Chỉ tải & gắn vào DOM khi người dùng mở để giảm bundle khởi đầu) */}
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
          onRequestLogin={() => { setAuthMode('login'); setAuthModalOpen(true); }}
          latestPrices={livePrices}
          defaultSymbol={selectedAlertSymbol}
        />
      )}

      {accountModalOpen && user && (
        <AccountSettingsModal
          isOpen={accountModalOpen}
          onClose={() => setAccountModalOpen(false)}
          user={user}
          onUpdated={(updatedUser) => setUser(updatedUser)}
        />
      )}

      {/* Trợ lý AI Tài chính nổi (Lazy-loaded, lưu lịch sử tạm theo phiên trình duyệt) */}
      <AiChatbox
        defaultSymbol={selectedAlertSymbol}
        onOpenAlert={handleOpenAlertForSymbol}
      />
    </div>
  );
}

