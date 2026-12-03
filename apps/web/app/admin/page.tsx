'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  UserSession,
  AdminSystemStats,
  AdminUserItem,
  AdminAlertItem,
  AdminAlertLogItem,
  CrawlLogItem,
  PaginationMeta,
} from '@goldpulse/types';
import {
  ShieldAlert,
  Users,
  Bell,
  Activity,
  Mail,
  ArrowLeft,
  RefreshCw,
  Play,
  CheckCircle2,
  AlertCircle,
  Loader2,
  FileText,
  TrendingUp,
  Coffee,
  LogIn,
  LogOut,
  Search,
  ChevronLeft,
  ChevronRight,
  Trash2,
  Eye,
  X,
} from 'lucide-react';
import { AuthModal } from '@/components/auth-modal';
import { BrandLogo } from '@/components/brand-logo';
import { AppearanceControls } from '@/components/appearance-controls';
import { resolveGoogleOAuthErrorMessage } from '@/components/google-icon';
import { usePreferences } from '@/components/preferences-provider';
import { formatDateLocalized, formatDateOnlyLocalized } from '@/lib/formatters';

type AdminTab = 'crawls' | 'alerts' | 'alertLogs' | 'users';

const DEFAULT_PAGINATION: PaginationMeta = {
  page: 1,
  limit: 15,
  totalItems: 0,
  totalPages: 1,
};

export default function AdminDashboardPage() {
  const { t, locale } = usePreferences();
  const [user, setUser] = useState<UserSession | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authErrorCode, setAuthErrorCode] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    const authErrorParam = url.searchParams.get('authError');
    if (authErrorParam) {
      url.searchParams.delete('authError');
      url.searchParams.delete('authMode');
      url.searchParams.delete('authSuccess');
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
      setAuthErrorCode(authErrorParam);
      setIsAuthModalOpen(true);
    }
  }, []);

  const [stats, setStats] = useState<AdminSystemStats | null>(null);
  const [crawls, setCrawls] = useState<CrawlLogItem[]>([]);
  const [crawlsMeta, setCrawlsMeta] = useState<PaginationMeta>(DEFAULT_PAGINATION);
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [usersMeta, setUsersMeta] = useState<PaginationMeta>(DEFAULT_PAGINATION);
  const [alerts, setAlerts] = useState<AdminAlertItem[]>([]);
  const [alertsMeta, setAlertsMeta] = useState<PaginationMeta>(DEFAULT_PAGINATION);
  const [alertLogs, setAlertLogs] = useState<AdminAlertLogItem[]>([]);
  const [alertLogsMeta, setAlertLogsMeta] = useState<PaginationMeta>(DEFAULT_PAGINATION);

  const [activeTab, setActiveTab] = useState<AdminTab>('crawls');
  const [searchTerm, setSearchTerm] = useState('');
  const [crawlsPage, setCrawlsPage] = useState(1);
  const [alertsPage, setAlertsPage] = useState(1);
  const [alertLogsPage, setAlertLogsPage] = useState(1);
  const [usersPage, setUsersPage] = useState(1);
  const [errorDetailModal, setErrorDetailModal] = useState<{
    source: string;
    message: string;
  } | null>(null);

  const [crawlerRunning, setCrawlerRunning] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const checkAuth = async () => {
    try {
      const res = await fetch('/api/auth/me');
      const data = await res.json();
      if (res.ok && data.success && data.user) {
        setUser(data.user);
        return data.user as UserSession;
      }
      setUser(null);
      return null;
    } catch {
      setUser(null);
      return null;
    } finally {
      setAuthLoading(false);
    }
  };

  const loadAdminData = useCallback(async () => {
    setRefreshing(true);
    try {
      const qParam = searchTerm.trim() ? `&q=${encodeURIComponent(searchTerm.trim())}` : '';
      const [statsRes, crawlsRes, usersRes, alertsRes, alertLogsRes] = await Promise.all([
        fetch('/api/admin/stats'),
        fetch(`/api/admin/crawls?page=${crawlsPage}&limit=15${qParam}`),
        fetch(`/api/admin/users?page=${usersPage}&limit=15${qParam}`),
        fetch(`/api/admin/alerts?page=${alertsPage}&limit=15${qParam}`),
        fetch(`/api/admin/alert-logs?page=${alertLogsPage}&limit=15`),
      ]);

      if (statsRes.ok) {
        const statsData = await statsRes.json();
        if (statsData.success) setStats(statsData.stats);
      }
      if (crawlsRes.ok) {
        const crawlsData = await crawlsRes.json();
        if (crawlsData.success) {
          setCrawls(crawlsData.data);
          if (crawlsData.pagination) setCrawlsMeta(crawlsData.pagination);
        }
      }
      if (usersRes.ok) {
        const usersData = await usersRes.json();
        if (usersData.success) {
          setUsers(usersData.data);
          if (usersData.pagination) setUsersMeta(usersData.pagination);
        }
      }
      if (alertsRes.ok) {
        const alertsData = await alertsRes.json();
        if (alertsData.success) {
          setAlerts(alertsData.data);
          if (alertsData.pagination) setAlertsMeta(alertsData.pagination);
        }
      }
      if (alertLogsRes.ok) {
        const logsData = await alertLogsRes.json();
        if (logsData.success) {
          setAlertLogs(logsData.data);
          if (logsData.pagination) setAlertLogsMeta(logsData.pagination);
        }
      }
    } catch (err) {
      console.error('Lỗi khi tải dữ liệu admin:', err);
    } finally {
      setRefreshing(false);
    }
  }, [crawlsPage, usersPage, alertsPage, alertLogsPage, searchTerm]);

  useEffect(() => {
    checkAuth();
  }, []);

  useEffect(() => {
    if (user?.role === 'ADMIN') {
      void loadAdminData();
    }
  }, [user, loadAdminData]);

  const handleTriggerCrawl = async (type: 'prices' | 'coffee' | 'news') => {
    setCrawlerRunning(type);
    setActionMessage(null);
    try {
      const res = await fetch(`/api/admin/crawls/trigger?type=${type}`, { method: 'POST' });
      const data = await res.json();
      if (res.ok && data.success) {
        const count = data.result?.totalSaved ?? 0;
        const targetUnit =
          type === 'prices'
            ? t.admin.msgCrawlPricesUnit
            : type === 'coffee'
            ? t.admin.msgCrawlCoffeeUnit
            : t.admin.msgCrawlNewsUnit;
        setActionMessage({
          type: 'success',
          text: `${t.admin.msgCrawlSuccessPrefix} ${count} ${targetUnit}`,
        });
        void loadAdminData();
      } else {
        setActionMessage({
          type: 'error',
          text: data.error || t.admin.msgCrawlFailed,
        });
      }
    } catch {
      setActionMessage({
        type: 'error',
        text: t.admin.msgCrawlConnErr,
      });
    } finally {
      setCrawlerRunning(null);
    }
  };

  const handleTriggerAlertCheck = async () => {
    setCrawlerRunning('check_alerts');
    setActionMessage(null);
    try {
      const res = await fetch('/api/alerts/check', { method: 'POST' });
      const data = await res.json();
      if (res.ok && data.success) {
        const { totalChecked, totalTriggered, totalFailed = 0 } = data.result;
        const summaryText =
          locale === 'en'
            ? `Scanned ${totalChecked} alert rules. Triggered ${totalTriggered} email(s)${
                totalFailed > 0 ? ` (${totalFailed} failed)` : ''
              }!`
            : `Đã quét ${totalChecked} quy tắc cảnh báo. Kích hoạt gửi ${totalTriggered} email thành công${
                totalFailed > 0 ? ` (${totalFailed} email gửi thất bại)` : ''
              }!`;
        setActionMessage({
          type: totalFailed > 0 && totalTriggered === 0 ? 'error' : 'success',
          text: summaryText,
        });
        void loadAdminData();
      } else {
        setActionMessage({
          type: 'error',
          text: data.error || t.admin.msgAlertCheckFailed,
        });
      }
    } catch {
      setActionMessage({
        type: 'error',
        text: t.admin.msgAlertCheckConnErr,
      });
    } finally {
      setCrawlerRunning(null);
    }
  };

  const handleToggleUserRole = async (target: AdminUserItem) => {
    const nextRole = target.role === 'ADMIN' ? 'USER' : 'ADMIN';
    setActionMessage(null);
    try {
      const res = await fetch(`/api/admin/users/${target.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: nextRole }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setActionMessage({
          type: 'success',
          text: `${t.admin.msgRoleChangedPrefix} ${target.email} ${t.admin.msgRoleChangedTo} ${nextRole}.`,
        });
        void loadAdminData();
      } else {
        setActionMessage({
          type: 'error',
          text: data.error || t.admin.msgRoleFailed,
        });
      }
    } catch {
      setActionMessage({ type: 'error', text: t.admin.msgRoleConnErr });
    }
  };

  const handleToggleAdminAlert = async (item: AdminAlertItem) => {
    setActionMessage(null);
    try {
      const res = await fetch(`/api/admin/alerts/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !item.isActive }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setActionMessage({
          type: 'success',
          text: `${!item.isActive ? t.admin.msgAlertToggledOn : t.admin.msgAlertToggledOff} ${item.symbol} (${item.userEmail}).`,
        });
        void loadAdminData();
      } else {
        setActionMessage({ type: 'error', text: data.error || t.admin.msgAlertToggleFailed });
      }
    } catch {
      setActionMessage({ type: 'error', text: t.admin.msgAlertToggleConnErr });
    }
  };

  const handleDeleteAdminAlert = async (item: AdminAlertItem) => {
    setActionMessage(null);
    try {
      const res = await fetch(`/api/admin/alerts/${item.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (res.ok && data.success) {
        setActionMessage({
          type: 'success',
          text: `${t.admin.msgAlertDeleted} ${item.symbol} (${item.userEmail}).`,
        });
        void loadAdminData();
      } else {
        setActionMessage({ type: 'error', text: data.error || t.admin.msgAlertDeleteFailed });
      }
    } catch {
      setActionMessage({ type: 'error', text: t.admin.msgAlertDeleteConnErr });
    }
  };

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    setUser(null);
  };

  const renderPagination = (meta: PaginationMeta, onPageChange: (nextPage: number) => void) => {
    if (meta.totalPages <= 1) return null;
    return (
      <div className="flex items-center justify-between px-6 py-3 bg-slate-50/70 dark:bg-slate-950/60 border-t border-slate-100 dark:border-slate-800 text-xs">
        <span className="text-slate-500 dark:text-slate-400">
          {t.common.total}{' '}
          <strong className="font-mono text-slate-800 dark:text-slate-200">{meta.totalItems}</strong>{' '}
          {t.admin.totalRecords} · {t.common.page}{' '}
          <strong className="font-mono text-slate-800 dark:text-slate-200">{meta.page}</strong>/
          {meta.totalPages}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={meta.page <= 1 || refreshing}
            onClick={() => onPageChange(Math.max(1, meta.page - 1))}
            className="inline-flex items-center px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40"
          >
            <ChevronLeft className="w-3.5 h-3.5 mr-0.5" />
            {t.common.prev}
          </button>
          <button
            type="button"
            disabled={meta.page >= meta.totalPages || refreshing}
            onClick={() => onPageChange(Math.min(meta.totalPages, meta.page + 1))}
            className="inline-flex items-center px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40"
          >
            {t.common.next}
            <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
          </button>
        </div>
      </div>
    );
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4">
        <div className="flex items-center gap-3 text-slate-500 dark:text-slate-400 font-medium text-sm">
          <Loader2 className="w-5 h-5 animate-spin text-amber-500" />
          <span>{t.admin.verifying}</span>
        </div>
      </div>
    );
  }

  if (!user || user.role !== 'ADMIN') {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-4">
        <div className="mb-4">
          <AppearanceControls />
        </div>
        <div className="max-w-md w-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 shadow-sm text-center space-y-5">
          <div className="w-44 mx-auto">
            <BrandLogo variant="full" />
          </div>
          <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200/80 dark:border-amber-500/30 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <div>
            <h2 className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              {t.admin.gateTitle}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
              {t.admin.gateDesc}
            </p>
          </div>

          <div className="pt-2 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => setIsAuthModalOpen(true)}
              className="w-full py-2.5 px-4 bg-slate-900 dark:bg-amber-500 hover:bg-slate-800 dark:hover:bg-amber-400 text-white dark:text-slate-950 font-bold rounded-xl text-sm transition-all flex items-center justify-center gap-2 shadow-sm"
            >
              <LogIn className="w-4 h-4 text-amber-400 dark:text-slate-950" />
              <span>{t.admin.gateLoginBtn}</span>
            </button>
            <Link
              href="/"
              className="w-full py-2.5 px-4 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold rounded-xl text-sm transition-all flex items-center justify-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{t.admin.gateBackHome}</span>
            </Link>
          </div>
        </div>

        <AuthModal
          isOpen={isAuthModalOpen}
          initialMode="login"
          initialError={resolveGoogleOAuthErrorMessage(authErrorCode, t)}
          onClose={() => {
            setIsAuthModalOpen(false);
            setAuthErrorCode(null);
          }}
          onSuccess={(u) => {
            setUser(u);
            setAuthErrorCode(null);
          }}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col transition-colors">
      {/* Header Quản Trị */}
      <header className="sticky top-0 z-40 bg-slate-900 dark:bg-slate-950 text-white border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo variant="admin" />
            <p className="hidden lg:block text-[11px] text-slate-400 border-l border-slate-700 pl-3 truncate">
              {t.admin.subtitle}
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <AppearanceControls tone="dark-bar" />

            <Link
              href="/"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{t.admin.viewUserDashboard}</span>
            </Link>

            <button
              type="button"
              onClick={() => void loadAdminData()}
              disabled={refreshing}
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-colors"
              title={t.admin.refreshData}
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-amber-400' : ''}`} />
            </button>

            <div className="flex items-center gap-2 pl-2.5 border-l border-slate-800">
              <div className="hidden md:flex flex-col text-right">
                <span className="text-xs font-bold text-slate-200">{user.name || 'Admin'}</span>
                <span className="text-[10px] text-slate-400 font-mono">{user.email}</span>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                title={t.nav.logout}
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        id="main-content"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full flex-1 space-y-8"
      >
        {actionMessage && (
          <div
            className={`p-4 rounded-xl border flex items-center justify-between gap-3 text-sm transition-opacity duration-150 ${
              actionMessage.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-200'
                : 'bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-200'
            }`}
          >
            <div className="flex items-center gap-2.5">
              {actionMessage.type === 'success' ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              ) : (
                <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
              )}
              <span className="font-medium">{actionMessage.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setActionMessage(null)}
              className="text-xs font-bold px-2 py-1 rounded hover:bg-black/5 dark:hover:bg-white/10"
            >
              {t.common.close}
            </button>
          </div>
        )}

        {/* Section 1: KPI Stat Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-2xs">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider">
                {t.admin.kpiUsers}
              </span>
              <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400">
                <Users className="w-4 h-4" />
              </div>
            </div>
            <div className="font-mono text-2xl font-black text-slate-900 dark:text-white">
              {stats?.totalUsers ?? '...'}
            </div>
            <p className="text-xs text-slate-400 mt-1">{t.admin.kpiUsersSub}</p>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-2xs">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider">
                {t.admin.kpiAlerts}
              </span>
              <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400">
                <Bell className="w-4 h-4" />
              </div>
            </div>
            <div className="font-mono text-2xl font-black text-slate-900 dark:text-white">
              {stats?.activeAlerts ?? '...'}
              <span className="text-xs font-normal text-slate-400 font-sans ml-1.5">
                / {stats?.totalAlerts ?? '...'} {t.admin.kpiAlertsTotal}
              </span>
            </div>
            <p className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold mt-1">
              {t.admin.kpiAlertsSub}
            </p>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-2xs">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider">
                {t.admin.kpiCrawls}
              </span>
              <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                <Activity className="w-4 h-4" />
              </div>
            </div>
            <div className="font-mono text-2xl font-black text-slate-900 dark:text-white">
              {stats?.totalCrawls ?? '...'}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {t.admin.kpiCrawlsSuccess}{' '}
              <strong className="text-emerald-600 dark:text-emerald-400 font-mono">
                {stats?.successfulCrawls ?? 0}
              </strong>{' '}
              {t.admin.kpiCrawlsRuns}
            </p>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-2xs">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider">
                {t.admin.kpiEmails}
              </span>
              <div className="p-2 rounded-xl bg-purple-50 dark:bg-purple-500/15 text-purple-600 dark:text-purple-400">
                <Mail className="w-4 h-4" />
              </div>
            </div>
            <div className="font-mono text-2xl font-black text-slate-900 dark:text-white">
              {stats?.totalAlertLogs ?? '...'}
            </div>
            <p className="text-xs text-slate-400 mt-1">{t.admin.kpiEmailsSub}</p>
          </div>
        </section>

        {/* Section 2: Crawler Operations Center */}
        <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-2xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800 gap-3">
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white text-base flex items-center gap-2">
                <Play className="w-4 h-4 text-amber-500 fill-amber-500" />
                <span>{t.admin.crawlerCenterTitle}</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {t.admin.crawlerCenterSub}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 mt-5">
            <button
              type="button"
              onClick={() => handleTriggerCrawl('prices')}
              disabled={crawlerRunning !== null}
              className="p-4 rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/50 dark:bg-amber-500/10 hover:bg-amber-100/60 dark:hover:bg-amber-500/20 active:scale-[0.99] text-left transition-all group disabled:opacity-50"
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-amber-900 dark:text-amber-300 uppercase tracking-wide">
                  {t.admin.crawlPricesBadge}
                </span>
                {crawlerRunning === 'prices' ? (
                  <Loader2 className="w-4 h-4 animate-spin text-amber-600 dark:text-amber-400" />
                ) : (
                  <TrendingUp className="w-4 h-4 text-amber-600 dark:text-amber-400 group-hover:scale-110 transition-transform" />
                )}
              </div>
              <div className="font-bold text-slate-900 dark:text-white text-sm">
                {t.admin.crawlPricesTitle}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                {t.admin.crawlPricesDesc}
              </p>
            </button>

            <button
              type="button"
              onClick={() => handleTriggerCrawl('coffee')}
              disabled={crawlerRunning !== null}
              className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-500/10 hover:bg-emerald-100/60 dark:hover:bg-emerald-500/20 active:scale-[0.99] text-left transition-all group disabled:opacity-50"
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-emerald-900 dark:text-emerald-300 uppercase tracking-wide">
                  {t.admin.crawlCoffeeBadge}
                </span>
                {crawlerRunning === 'coffee' ? (
                  <Loader2 className="w-4 h-4 animate-spin text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Coffee className="w-4 h-4 text-emerald-600 dark:text-emerald-400 group-hover:scale-110 transition-transform" />
                )}
              </div>
              <div className="font-bold text-slate-900 dark:text-white text-sm">
                {t.admin.crawlCoffeeTitle}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                {t.admin.crawlCoffeeDesc}
              </p>
            </button>

            <button
              type="button"
              onClick={() => handleTriggerCrawl('news')}
              disabled={crawlerRunning !== null}
              className="p-4 rounded-xl border border-blue-200 dark:border-blue-500/30 bg-blue-50/50 dark:bg-blue-500/10 hover:bg-blue-100/60 dark:hover:bg-blue-500/20 active:scale-[0.99] text-left transition-all group disabled:opacity-50"
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-blue-900 dark:text-blue-300 uppercase tracking-wide">
                  {t.admin.crawlNewsBadge}
                </span>
                {crawlerRunning === 'news' ? (
                  <Loader2 className="w-4 h-4 animate-spin text-blue-600 dark:text-blue-400" />
                ) : (
                  <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400 group-hover:scale-110 transition-transform" />
                )}
              </div>
              <div className="font-bold text-slate-900 dark:text-white text-sm">
                {t.admin.crawlNewsTitle}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                {t.admin.crawlNewsDesc}
              </p>
            </button>

            <button
              type="button"
              onClick={handleTriggerAlertCheck}
              disabled={crawlerRunning !== null}
              className="p-4 rounded-xl border border-purple-200 dark:border-purple-500/30 bg-purple-50/50 dark:bg-purple-500/10 hover:bg-purple-100/60 dark:hover:bg-purple-500/20 active:scale-[0.99] text-left transition-all group disabled:opacity-50"
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-purple-900 dark:text-purple-300 uppercase tracking-wide">
                  {t.admin.checkAlertsBadge}
                </span>
                {crawlerRunning === 'check_alerts' ? (
                  <Loader2 className="w-4 h-4 animate-spin text-purple-600 dark:text-purple-400" />
                ) : (
                  <Bell className="w-4 h-4 text-purple-600 dark:text-purple-400 group-hover:scale-110 transition-transform" />
                )}
              </div>
              <div className="font-bold text-slate-900 dark:text-white text-sm">
                {t.admin.checkAlertsTitle}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                {t.admin.checkAlertsDesc}
              </p>
            </button>
          </div>
        </section>

        {/* Section 3: Data Explorer Tabs */}
        <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xs">
          <div className="flex flex-col md:flex-row md:items-center justify-between border-b border-slate-200 dark:border-slate-800 px-6 pt-3 pb-2 md:pb-0 bg-slate-50/50 dark:bg-slate-950/50 gap-3">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('crawls')}
                className={`pb-3 px-3 text-xs font-bold border-b-2 transition-all flex items-center gap-1.5 ${
                  activeTab === 'crawls'
                    ? 'border-amber-500 text-slate-900 dark:text-amber-400'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
              >
                <Activity className="w-3.5 h-3.5" />
                <span>
                  {t.admin.tabCrawls} ({crawlsMeta.totalItems})
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('alerts')}
                className={`pb-3 px-3 text-xs font-bold border-b-2 transition-all flex items-center gap-1.5 ${
                  activeTab === 'alerts'
                    ? 'border-amber-500 text-slate-900 dark:text-amber-400'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
              >
                <Bell className="w-3.5 h-3.5" />
                <span>
                  {t.admin.tabAlerts} ({alertsMeta.totalItems})
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('alertLogs')}
                className={`pb-3 px-3 text-xs font-bold border-b-2 transition-all flex items-center gap-1.5 ${
                  activeTab === 'alertLogs'
                    ? 'border-amber-500 text-slate-900 dark:text-amber-400'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
              >
                <Mail className="w-3.5 h-3.5" />
                <span>
                  {t.admin.tabAlertLogs} ({alertLogsMeta.totalItems})
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('users')}
                className={`pb-3 px-3 text-xs font-bold border-b-2 transition-all flex items-center gap-1.5 ${
                  activeTab === 'users'
                    ? 'border-amber-500 text-slate-900 dark:text-amber-400'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>
                  {t.admin.tabUsers} ({usersMeta.totalItems})
                </span>
              </button>
            </div>

            {activeTab !== 'alertLogs' && (
              <div className="relative mb-2">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setCrawlsPage(1);
                    setAlertsPage(1);
                    setUsersPage(1);
                  }}
                  placeholder={t.admin.searchPlaceholder}
                  className="pl-8 pr-3 py-1.5 w-full md:w-56 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-amber-500"
                />
              </div>
            )}
          </div>

          {/* Tab 1: Crawl Logs */}
          {activeTab === 'crawls' && (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs whitespace-nowrap">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 uppercase tracking-wider font-semibold">
                      <th className="py-3 px-6">{t.admin.crawlsHeaders.status}</th>
                      <th className="py-3 px-4">{t.admin.crawlsHeaders.source}</th>
                      <th className="py-3 px-4 text-right">{t.admin.crawlsHeaders.items}</th>
                      <th className="py-3 px-4">{t.admin.crawlsHeaders.errorDetail}</th>
                      <th className="py-3 px-6 text-right">{t.admin.crawlsHeaders.time}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                    {crawls.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-400 font-sans">
                          {t.admin.emptyCrawls}
                        </td>
                      </tr>
                    ) : (
                      crawls.map((log) => {
                        const isSuccess = log.status === 'SUCCESS';
                        const isPartial = log.status === 'PARTIAL';
                        return (
                          <tr
                            key={log.id}
                            className="hover:bg-slate-50/60 dark:hover:bg-slate-800/50 transition-colors"
                          >
                            <td className="py-3 px-6 font-sans">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold ${
                                  isSuccess
                                    ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30'
                                    : isPartial
                                    ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30'
                                    : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30'
                                }`}
                              >
                                {log.status}
                              </span>
                            </td>
                            <td className="py-3 px-4 font-bold text-slate-800 dark:text-slate-200">
                              {log.source}
                            </td>
                            <td className="py-3 px-4 text-right font-bold text-slate-900 dark:text-white">
                              {log.itemsCount} {t.admin.itemsUnit}
                            </td>
                            <td className="py-3 px-4 font-sans text-slate-500 dark:text-slate-400 max-w-xs">
                              {log.error ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setErrorDetailModal({
                                      source: log.source,
                                      message: log.error || '',
                                    })
                                  }
                                  className="inline-flex items-center gap-1.5 text-rose-600 dark:text-rose-400 hover:underline max-w-full"
                                  title={t.admin.viewErrorTitle}
                                >
                                  <span className="truncate max-w-[220px]">{log.error}</span>
                                  <Eye className="w-3.5 h-3.5 shrink-0" />
                                </button>
                              ) : (
                                '—'
                              )}
                            </td>
                            <td className="py-3 px-6 text-right font-sans text-slate-500 dark:text-slate-400 text-[11px]">
                              {formatDateLocalized(log.createdAt || '', locale)}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
              {renderPagination(crawlsMeta, setCrawlsPage)}
            </>
          )}

          {/* Tab 2: Alerts Table */}
          {activeTab === 'alerts' && (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs whitespace-nowrap">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 uppercase tracking-wider font-semibold">
                      <th className="py-3 px-6">{t.admin.alertsHeaders.user}</th>
                      <th className="py-3 px-4">{t.admin.alertsHeaders.product}</th>
                      <th className="py-3 px-4">{t.admin.alertsHeaders.condition}</th>
                      <th className="py-3 px-4 text-right">{t.admin.alertsHeaders.threshold}</th>
                      <th className="py-3 px-4">{t.admin.alertsHeaders.status}</th>
                      <th className="py-3 px-4 text-right">{t.admin.alertsHeaders.lastSent}</th>
                      <th className="py-3 px-6 text-right">{t.admin.alertsHeaders.actions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                    {alerts.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-400 font-sans">
                          {t.admin.emptyAlerts}
                        </td>
                      </tr>
                    ) : (
                      alerts.map((item) => (
                        <tr
                          key={item.id}
                          className="hover:bg-slate-50/60 dark:hover:bg-slate-800/50 transition-colors"
                        >
                          <td className="py-3 px-6 font-sans">
                            <div className="font-semibold text-slate-800 dark:text-slate-200">
                              {item.userEmail}
                            </div>
                            {item.userName && (
                              <div className="text-[11px] text-slate-400">{item.userName}</div>
                            )}
                          </td>
                          <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                            {item.symbol}
                          </td>
                          <td className="py-3 px-4 font-sans">
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                                item.condition === 'ABOVE'
                                  ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300'
                              }`}
                            >
                              {item.condition === 'ABOVE' ? t.admin.aboveShort : t.admin.belowShort}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right font-bold text-slate-900 dark:text-white">
                            {item.targetPrice.toFixed(2)} {t.common.millionShort}
                          </td>
                          <td className="py-3 px-4 font-sans">
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                                item.isActive
                                  ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300'
                                  : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {item.isActive ? t.admin.active : t.admin.paused}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right font-sans text-slate-500 dark:text-slate-400 text-[11px]">
                            {item.lastTriggeredAt
                              ? formatDateLocalized(item.lastTriggeredAt, locale)
                              : t.admin.notTriggered}
                          </td>
                          <td className="py-3 px-6 text-right font-sans">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => void handleToggleAdminAlert(item)}
                                className="px-2 py-1 rounded-md text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors"
                              >
                                {item.isActive ? t.admin.turnOff : t.admin.turnOn}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteAdminAlert(item)}
                                className="p-1 rounded-md text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors"
                                title={t.admin.deleteAlertTitle}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              {renderPagination(alertsMeta, setAlertsPage)}
            </>
          )}

          {/* Tab 3: Alert Email Logs */}
          {activeTab === 'alertLogs' && (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs whitespace-nowrap">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 uppercase tracking-wider font-semibold">
                      <th className="py-3 px-6">{t.admin.alertLogsHeaders.status}</th>
                      <th className="py-3 px-4">{t.admin.alertLogsHeaders.recipient}</th>
                      <th className="py-3 px-4">{t.admin.alertLogsHeaders.product}</th>
                      <th className="py-3 px-4 text-right">{t.admin.alertLogsHeaders.triggerPrice}</th>
                      <th className="py-3 px-4">{t.admin.alertLogsHeaders.note}</th>
                      <th className="py-3 px-6 text-right">{t.admin.alertLogsHeaders.time}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                    {alertLogs.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-slate-400 font-sans">
                          {t.admin.emptyAlertLogs}
                        </td>
                      </tr>
                    ) : (
                      alertLogs.map((log) => (
                        <tr
                          key={log.id}
                          className="hover:bg-slate-50/60 dark:hover:bg-slate-800/50 transition-colors"
                        >
                          <td className="py-3 px-6 font-sans">
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                                log.status === 'SUCCESS'
                                  ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30'
                                  : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30'
                              }`}
                            >
                              {log.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                            {log.sentToEmail}
                          </td>
                          <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                            {log.symbol} ({log.condition === 'ABOVE' ? '≥' : '≤'} {log.targetPrice})
                          </td>
                          <td className="py-3 px-4 text-right font-bold text-slate-900 dark:text-white">
                            {log.sentPrice.toFixed(2)} {t.common.millionShort}
                          </td>
                          <td className="py-3 px-4 font-sans text-slate-500 dark:text-slate-400 max-w-xs truncate">
                            {log.message || '—'}
                          </td>
                          <td className="py-3 px-6 text-right font-sans text-slate-500 dark:text-slate-400 text-[11px]">
                            {formatDateLocalized(log.createdAt, locale)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              {renderPagination(alertLogsMeta, setAlertLogsPage)}
            </>
          )}

          {/* Tab 4: Users Table */}
          {activeTab === 'users' && (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs whitespace-nowrap">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 uppercase tracking-wider font-semibold">
                      <th className="py-3 px-6">{t.admin.usersHeaders.name}</th>
                      <th className="py-3 px-4">{t.admin.usersHeaders.email}</th>
                      <th className="py-3 px-4">{t.admin.usersHeaders.role}</th>
                      <th className="py-3 px-4 text-right">{t.admin.usersHeaders.alertsCount}</th>
                      <th className="py-3 px-4 text-right">{t.admin.usersHeaders.joined}</th>
                      <th className="py-3 px-6 text-right">{t.admin.usersHeaders.permission}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                    {users.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-slate-400 font-sans">
                          {t.admin.emptyUsers}
                        </td>
                      </tr>
                    ) : (
                      users.map((u) => {
                        const isSelf = u.id === user.id;
                        return (
                          <tr
                            key={u.id}
                            className="hover:bg-slate-50/60 dark:hover:bg-slate-800/50 transition-colors"
                          >
                            <td className="py-3 px-6 font-sans font-semibold text-slate-900 dark:text-white">
                              {u.name || '—'}
                            </td>
                            <td className="py-3 px-4 text-slate-700 dark:text-slate-300">{u.email}</td>
                            <td className="py-3 px-4 font-sans">
                              <span
                                className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                                  u.role === 'ADMIN'
                                    ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-500/30'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                {u.role}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right font-bold text-slate-900 dark:text-white">
                              {u.alertsCount}
                            </td>
                            <td className="py-3 px-4 text-right font-sans text-slate-500 dark:text-slate-400 text-[11px]">
                              {formatDateOnlyLocalized(u.createdAt, locale)}
                            </td>
                            <td className="py-3 px-6 text-right font-sans">
                              <button
                                type="button"
                                disabled={isSelf}
                                onClick={() => void handleToggleUserRole(u)}
                                className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-amber-100 dark:hover:bg-amber-500/20 text-slate-700 dark:text-slate-200 hover:text-amber-900 dark:hover:text-amber-300 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                                title={
                                  isSelf ? t.admin.cannotDemoteSelf : t.admin.switchRoleTitle
                                }
                              >
                                {u.role === 'ADMIN' ? t.admin.demoteUser : t.admin.promoteAdmin}
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
              {renderPagination(usersMeta, setUsersPage)}
            </>
          )}
        </section>
      </main>

      {/* Modal xem chi tiết lỗi CrawlLog */}
      {errorDetailModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm"
          onClick={() => setErrorDetailModal(null)}
        >
          <div
            className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                {t.admin.errorModalPrefix} {errorDetailModal.source}
              </h4>
              <button
                type="button"
                onClick={() => setErrorDetailModal(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5">
              <pre className="text-xs font-mono text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 rounded-xl p-3.5 whitespace-pre-wrap break-words max-h-72 overflow-y-auto">
                {errorDetailModal.message}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
