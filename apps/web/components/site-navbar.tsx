'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { AuthResponse, UserSession } from '@goldpulse/types';
import {
  fetchWithCache,
  getCachedData,
  invalidateCache,
  prewarmRouteData,
  setCachedData,
} from '@/lib/client-cache';
import {
  BarChart3,
  Brain,
  Bell,
  Coffee,
  LayoutDashboard,
  Shield,
  LogIn,
  LogOut,
  User as UserIcon,
  Wallet,
} from 'lucide-react';
import { NotificationBell } from './notification-bell';
import { BrandLogo } from './brand-logo';
import { AppearanceControls } from './appearance-controls';
import { resolveGoogleOAuthErrorMessage } from './google-icon';
import { usePreferences } from './preferences-provider';

const AuthModal = dynamic(
  () => import('./auth-modal').then((mod) => mod.AuthModal),
  { ssr: false }
);

const AccountSettingsModal = dynamic(
  () => import('./account-settings-modal').then((mod) => mod.AccountSettingsModal),
  { ssr: false }
);

interface SiteNavbarProps {
  rightSlot?: React.ReactNode;
  refreshSignal?: string;
  externalUser?: UserSession | null;
  onUserChange?: (user: UserSession | null) => void;
}

export function SiteNavbar({
  rightSlot,
  refreshSignal,
  externalUser,
  onUserChange,
}: SiteNavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { t } = usePreferences();
  const [user, setUser] = useState<UserSession | null>(() => {
    if (externalUser !== undefined) return externalUser;
    const cachedAuth = getCachedData<AuthResponse>('/api/auth/me');
    return cachedAuth?.data?.success && cachedAuth.data.user ? cachedAuth.data.user : null;
  });
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [authInitialErrorCode, setAuthInitialErrorCode] = useState<string | null>(null);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [accountInitialErrorCode, setAccountInitialErrorCode] = useState<string | null>(null);
  const [accountInitialSuccess, setAccountInitialSuccess] = useState<boolean>(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const navItems = [
    { href: '/', label: t.nav.overview, icon: LayoutDashboard, accent: 'default' as const },
    { href: '/coffee', label: t.nav.coffee, icon: Coffee, accent: 'coffee' as const },
    { href: '/analytics', label: t.nav.analytics, icon: BarChart3, accent: 'default' as const },
    { href: '/prediction', label: t.nav.aiPrediction, icon: Brain, accent: 'ai' as const },
    { href: '/portfolio', label: t.nav.portfolio, icon: Wallet, accent: 'default' as const },
    { href: '/alerts', label: t.nav.alerts, icon: Bell, accent: 'default' as const },
  ];

  useEffect(() => {
    if (externalUser !== undefined) {
      setUser(externalUser);
    }
  }, [externalUser]);

  useEffect(() => {
    setAvatarFailed(false);
  }, [user?.avatarUrl]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    const authErrorParam = url.searchParams.get('authError');
    const authSuccessParam = url.searchParams.get('authSuccess');
    const authModeParam = url.searchParams.get('authMode');
    const authIntentParam = url.searchParams.get('authIntent');

    if (!authErrorParam && !authSuccessParam) return;

    url.searchParams.delete('authError');
    url.searchParams.delete('authSuccess');
    url.searchParams.delete('authMode');
    url.searchParams.delete('authIntent');
    window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);

    if (authSuccessParam === 'google_linked') {
      setAccountInitialErrorCode(null);
      setAccountInitialSuccess(true);
      setAccountModalOpen(true);
      return;
    }

    if (authErrorParam) {
      if (authIntentParam === 'link' || authErrorParam === 'google_already_linked') {
        setAccountInitialSuccess(false);
        setAccountInitialErrorCode(authErrorParam);
        setAccountModalOpen(true);
      } else {
        setAuthMode(authModeParam === 'register' ? 'register' : 'login');
        setAuthInitialErrorCode(authErrorParam);
        setAuthModalOpen(true);
      }
    }
  }, []);

  useEffect(() => {
    setPendingHref(null);
  }, [pathname]);

  const handleNavIntent = useCallback(
    (href: string) => {
      try {
        router.prefetch(href);
      } catch {
        // Bỏ qua nếu router chưa sẵn sàng
      }
      prewarmRouteData(href);
    },
    [router]
  );

  useEffect(() => {
    let active = true;
    const cachedAuth = getCachedData<AuthResponse>('/api/auth/me');
    if (cachedAuth?.data?.success && cachedAuth.data.user) {
      setUser(cachedAuth.data.user);
      onUserChange?.(cachedAuth.data.user);
      if (cachedAuth.isFresh) return;
    }

    fetchWithCache<AuthResponse>('/api/auth/me', { ttlMs: 30_000 })
      .then((data) => {
        if (!active) return;
        if (data.success && data.user) {
          setUser(data.user);
          onUserChange?.(data.user);
        } else {
          setUser(null);
          onUserChange?.(null);
        }
      })
      .catch(() => {
        if (!active) return;
        onUserChange?.(null);
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      invalidateCache('/api/auth/me');
      setUser(null);
      onUserChange?.(null);
    } catch (err) {
      console.error('Lỗi khi đăng xuất:', err);
    }
  };

  const getDesktopLinkClass = (isActive: boolean, accent: 'default' | 'coffee' | 'ai') => {
    if (isActive) {
      if (accent === 'coffee') {
        return 'bg-emerald-600 dark:bg-emerald-500 text-white dark:text-slate-950 shadow-xs';
      }
      if (accent === 'ai') {
        return 'bg-purple-600 dark:bg-purple-500 text-white shadow-xs';
      }
      return 'bg-slate-900 dark:bg-amber-500 text-amber-400 dark:text-slate-950 shadow-xs';
    }
    if (accent === 'coffee') {
      return 'text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/15';
    }
    if (accent === 'ai') {
      return 'text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-500/15';
    }
    return 'text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white hover:bg-white dark:hover:bg-slate-700/80';
  };

  return (
    <>
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200/90 dark:border-slate-800 shadow-xs transition-colors">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-6 xl:px-8 h-[72px] flex items-center justify-between gap-2.5">
          {/* Logo */}
          <Link href="/" className="shrink-0">
            <BrandLogo variant="navbar" />
          </Link>

          {/* Desktop Multi-Page Navigation (Single straight horizontal line, never wraps) */}
          <nav
            aria-label="Main Navigation"
            className="hidden lg:flex items-center gap-0.5 xl:gap-1 p-1 rounded-2xl bg-slate-100/85 dark:bg-slate-800/75 border border-slate-200/80 dark:border-slate-700/70 shrink-0"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const effectivePath = pendingHref || pathname || '/';
              const isActive =
                item.href === '/' ? effectivePath === '/' : effectivePath.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={true}
                  onMouseEnter={() => handleNavIntent(item.href)}
                  onFocus={() => handleNavIntent(item.href)}
                  onClick={() => {
                    if (item.href !== pathname) {
                      setPendingHref(item.href);
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 h-9 px-2.5 xl:px-3 rounded-xl text-[13px] xl:text-sm font-semibold leading-none whitespace-nowrap shrink-0 transition-all ${getDesktopLinkClass(
                    Boolean(isActive),
                    item.accent
                  )}`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Right Actions, Theme/Lang & Auth (Uniform h-9 alignment, never wraps) */}
          <div className="flex items-center gap-2 shrink-0">
            {rightSlot}
            <AppearanceControls />
            <NotificationBell user={user} refreshSignal={refreshSignal} />

            {user?.role === 'ADMIN' && (
              <Link
                href="/admin"
                className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-[13px] xl:text-sm font-bold leading-none whitespace-nowrap shrink-0 bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-amber-400 border border-slate-700 transition-all"
              >
                <Shield className="w-4 h-4 text-amber-400 shrink-0" />
                <span>{t.nav.admin}</span>
              </Link>
            )}

            {user ? (
              <div className="flex items-center gap-1.5 pl-2 border-l border-slate-200 dark:border-slate-800 shrink-0">
                <button
                  type="button"
                  onClick={() => setAccountModalOpen(true)}
                  className="inline-flex items-center gap-2 h-9 rounded-xl px-2 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                  title={t.nav.accountSettings}
                >
                  <div className="hidden 2xl:flex flex-col text-right leading-tight">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                      {user.name || user.email.split('@')[0]}
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">{user.email}</span>
                  </div>
                  {user.avatarUrl && !avatarFailed ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={user.avatarUrl}
                      alt={user.name || user.email}
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarFailed(true)}
                      className="w-8 h-8 rounded-full object-cover ring-2 ring-amber-400/50 shrink-0"
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-slate-900 dark:bg-amber-500 text-amber-400 dark:text-slate-950 flex items-center justify-center font-bold text-xs shrink-0">
                      {(user.name?.[0] || user.email[0]).toUpperCase()}
                    </div>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center justify-center w-9 h-9 rounded-xl text-slate-400 hover:text-red-600 dark:hover:text-rose-400 hover:bg-red-50 dark:hover:bg-rose-500/10 transition-colors shrink-0"
                  title={t.nav.logout}
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 pl-2 border-l border-slate-200 dark:border-slate-800 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setAuthInitialErrorCode(null);
                    setAuthMode('login');
                    setAuthModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-[13px] xl:text-sm font-semibold leading-none whitespace-nowrap shrink-0 text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <LogIn className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                  <span className="hidden sm:inline">{t.nav.login}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthInitialErrorCode(null);
                    setAuthMode('register');
                    setAuthModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl text-[13px] xl:text-sm font-bold leading-none whitespace-nowrap shrink-0 bg-slate-900 dark:bg-amber-500 hover:bg-slate-800 dark:hover:bg-amber-400 text-white dark:text-slate-950 transition-all shadow-2xs"
                >
                  <UserIcon className="w-4 h-4 text-amber-400 dark:text-slate-950 shrink-0" />
                  <span className="hidden sm:inline">{t.nav.register}</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Mobile / Tablet Multi-Page Navigation */}
        <nav
          aria-label={t.nav.mobileNavAria}
          className="lg:hidden border-t border-slate-100 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/90 px-4 py-2 overflow-x-auto flex items-center gap-2 text-[13px] font-semibold whitespace-nowrap"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const effectivePath = pendingHref || pathname || '/';
            const isActive =
              item.href === '/' ? effectivePath === '/' : effectivePath.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={true}
                onTouchStart={() => handleNavIntent(item.href)}
                onClick={() => {
                  if (item.href !== pathname) {
                    setPendingHref(item.href);
                  }
                }}
                className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-full border leading-none whitespace-nowrap shrink-0 transition-all ${
                  isActive
                    ? item.accent === 'coffee'
                      ? 'bg-emerald-600 dark:bg-emerald-500 text-white dark:text-slate-950 border-emerald-600 dark:border-emerald-500'
                      : 'bg-slate-900 dark:bg-amber-500 text-amber-400 dark:text-slate-950 border-slate-900 dark:border-amber-500'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-amber-400'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </header>

      {authModalOpen && (
        <AuthModal
          isOpen={authModalOpen}
          initialMode={authMode}
          initialError={resolveGoogleOAuthErrorMessage(authInitialErrorCode, t)}
          onClose={() => {
            setAuthModalOpen(false);
            setAuthInitialErrorCode(null);
          }}
          onSuccess={(newUser) => {
            setCachedData<AuthResponse>('/api/auth/me', { success: true, user: newUser }, 30_000);
            setUser(newUser);
            onUserChange?.(newUser);
            setAuthInitialErrorCode(null);
          }}
        />
      )}

      {accountModalOpen && user && (
        <AccountSettingsModal
          isOpen={accountModalOpen}
          onClose={() => {
            setAccountModalOpen(false);
            setAccountInitialErrorCode(null);
            setAccountInitialSuccess(false);
          }}
          user={user}
          initialError={resolveGoogleOAuthErrorMessage(accountInitialErrorCode, t)}
          initialSuccess={accountInitialSuccess ? t.accountModal.googleLinkedSuccess : null}
          onUpdated={(updated) => {
            setCachedData<AuthResponse>('/api/auth/me', { success: true, user: updated }, 30_000);
            setUser(updated);
            onUserChange?.(updated);
          }}
        />
      )}
    </>
  );
}
