'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { InAppNotificationItem, UserSession } from '@goldpulse/types';
import { BellRing, CheckCheck, Clock, ExternalLink } from 'lucide-react';
import { usePreferences } from './preferences-provider';
import { formatDateLocalized } from '@/lib/formatters';

interface NotificationBellProps {
  user: UserSession | null;
  refreshSignal?: string;
}

export function NotificationBell({ user, refreshSignal }: NotificationBellProps) {
  const { t, locale } = usePreferences();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<InAppNotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const loadNotifications = useCallback(async () => {
    if (!user) {
      setItems([]);
      setUnreadCount(0);
      return;
    }
    try {
      const res = await fetch('/api/notifications', { cache: 'no-store' });
      if (!res.ok) return;
      const json = await res.json();
      if (json.success) {
        setItems(json.data || []);
        setUnreadCount(json.unreadCount || 0);
      }
    } catch {
      // Bỏ qua lỗi mạng tạm thời
    }
  }, [user]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications, refreshSignal]);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', handleClickOutside);
    return () => window.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  if (!user) return null;

  const handleMarkRead = async (id: string) => {
    try {
      const res = await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      if (res.ok) {
        const json = await res.json();
        setItems((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
        if (typeof json.unreadCount === 'number') setUnreadCount(json.unreadCount);
      }
    } catch {
      // Ignore
    }
  };

  const handleMarkAllRead = async () => {
    try {
      const res = await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ markAll: true }),
      });
      if (res.ok) {
        setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
        setUnreadCount(0);
      }
    } catch {
      // Ignore
    }
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) void loadNotifications();
        }}
        className="relative inline-flex items-center justify-center w-9 h-9 rounded-xl text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
        aria-label={t.notifications.ariaLabel}
        title={t.notifications.title}
      >
        <BellRing className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden z-50">
          <div className="px-4 py-3 bg-slate-900 dark:bg-slate-950 text-white flex items-center justify-between border-b border-slate-800">
            <div>
              <span className="text-xs font-bold">{t.notifications.headerTitle}</span>
              <span className="ml-2 text-[10px] font-mono text-amber-400">
                {unreadCount} {t.notifications.unreadSuffix}
              </span>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void handleMarkAllRead()}
                className="inline-flex items-center gap-1 text-[11px] text-amber-300 hover:text-amber-200 font-semibold"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>{t.notifications.markAllRead}</span>
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {items.length === 0 ? (
              <div className="py-8 px-4 text-center text-xs text-slate-400">
                {t.notifications.empty}
              </div>
            ) : (
              items.map((item) => (
                <div
                  key={item.id}
                  onClick={() => {
                    if (!item.isRead) void handleMarkRead(item.id);
                  }}
                  className={`p-3.5 text-xs cursor-pointer transition-colors ${
                    item.isRead
                      ? 'bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                      : 'bg-amber-50/70 dark:bg-amber-500/10 hover:bg-amber-50 dark:hover:bg-amber-500/15'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-bold text-slate-900 dark:text-slate-100">{item.title}</span>
                    {!item.isRead && (
                      <span className="w-2 h-2 rounded-full bg-amber-500 mt-1 shrink-0" />
                    )}
                  </div>
                  <p className="text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                    {item.message}
                  </p>
                  <div className="flex items-center gap-1 text-[10px] text-slate-400 mt-1.5 font-mono">
                    <Clock className="w-3 h-3" />
                    <span>{formatDateLocalized(item.createdAt, locale)}</span>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-100 dark:border-slate-800 text-center">
            <Link
              href="/alerts"
              onClick={() => setOpen(false)}
              className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 dark:text-amber-400 hover:text-amber-800 dark:hover:text-amber-300"
            >
              <span>{t.notifications.openCenter}</span>
              <ExternalLink className="w-3 h-3" />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
