'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import dynamic from 'next/dynamic';
import { UserSession } from '@goldpulse/types';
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
} from 'lucide-react';
import { NotificationBell } from './notification-bell';
import { BrandLogo } from './brand-logo';
import { AppearanceControls } from './appearance-controls';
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
  onUserChange?: (user: UserSession | null) => void;
}

export function SiteNavbar({ rightSlot, onUserChange }: SiteNavbarProps) {
  const pathname = usePathname();
  const { t } = usePreferences();
  const [user, setUser] = useState<UserSession | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [accountModalOpen, setAccountModalOpen] = useState(false);

  const navItems = [
    { href: '/', label: t.nav.overview, icon: LayoutDashboard },
    { href: '/coffee', label: t.nav.coffee, icon: Coffee },
    { href: '/analytics', label: t.nav.analytics, icon: BarChart3 },
    { href: '/prediction', label: t.nav.aiPrediction, icon: Brain },
    { href: '/alerts', label: t.nav.alerts, icon: Bell },
  ];

  useEffect(() => {
    fetch('/api/auth/me')
      .then((res) => res.json())
      .then((data) => {
        if (data.success && data.user) {
          setUser(data.user);
          onUserChange?.(data.user);
        } else {
          onUserChange?.(null);
        }
      })
      .catch(() => {
        onUserChange?.(null);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      setUser(null);
      onUserChange?.(null);
    } catch (err) {
      console.error('Lỗi khi đăng xuất:', err);
    }
  };

  return (
    <>
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 shadow-sm transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          {/* Logo */}
          <Link href="/" className="shrink-0">
            <BrandLogo variant="navbar" />
          </Link>

          {/* Desktop Multi-Page Navigation */}
          <nav className="hidden md:flex items-center gap-1.5 text-xs font-semibold">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.href === '/' ? pathname === '/' : pathname?.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl transition-all ${
                    isActive
                      ? 'bg-slate-900 dark:bg-amber-500 text-amber-400 dark:text-slate-950 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Right Actions, Theme/Lang & Auth */}
          <div className="flex items-center gap-2">
            {rightSlot}
            <AppearanceControls />
            <NotificationBell user={user} />

            {user?.role === 'ADMIN' && (
              <Link
                href="/admin"
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-amber-400 border border-slate-700 transition-all"
              >
                <Shield className="w-3.5 h-3.5 text-amber-400" />
                <span>{t.nav.admin}</span>
              </Link>
            )}

            {user ? (
              <div className="flex items-center gap-1.5 pl-2 border-l border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setAccountModalOpen(true)}
                  className="flex items-center gap-2 rounded-xl px-1.5 py-1 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  title={t.nav.accountSettings}
                >
                  <div className="hidden lg:flex flex-col text-right">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-100 leading-tight">
                      {user.name || user.email.split('@')[0]}
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">{user.email}</span>
                  </div>
                  <div className="w-8 h-8 rounded-full bg-slate-900 dark:bg-amber-500 text-amber-400 dark:text-slate-950 flex items-center justify-center font-bold text-xs">
                    {(user.name?.[0] || user.email[0]).toUpperCase()}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-rose-400 hover:bg-red-50 dark:hover:bg-rose-500/10 transition-colors"
                  title={t.nav.logout}
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 pl-2 border-l border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setAuthModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <LogIn className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                  <span className="hidden sm:inline">{t.nav.login}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('register');
                    setAuthModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold bg-slate-900 dark:bg-amber-500 hover:bg-slate-800 dark:hover:bg-amber-400 text-white dark:text-slate-950 transition-all"
                >
                  <UserIcon className="w-3.5 h-3.5 text-amber-400 dark:text-slate-950" />
                  <span className="hidden sm:inline">{t.nav.register}</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Mobile Multi-Page Navigation */}
        <nav
          aria-label={t.nav.mobileNavAria}
          className="md:hidden border-t border-slate-100 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/90 px-4 py-2 overflow-x-auto flex items-center gap-2 text-[11px] font-semibold whitespace-nowrap"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.href === '/' ? pathname === '/' : pathname?.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex items-center gap-1 px-3 py-1 rounded-full border transition-all ${
                  isActive
                    ? 'bg-slate-900 dark:bg-amber-500 text-amber-400 dark:text-slate-950 border-slate-900 dark:border-amber-500'
                    : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-amber-400'
                }`}
              >
                <Icon className="w-3 h-3" />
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
          onClose={() => setAuthModalOpen(false)}
          onSuccess={(newUser) => {
            setUser(newUser);
            onUserChange?.(newUser);
          }}
        />
      )}

      {accountModalOpen && user && (
        <AccountSettingsModal
          isOpen={accountModalOpen}
          onClose={() => setAccountModalOpen(false)}
          user={user}
          onUpdated={(updated) => {
            setUser(updated);
            onUserChange?.(updated);
          }}
        />
      )}
    </>
  );
}
