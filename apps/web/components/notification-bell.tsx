'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { InAppNotificationItem, UserSession } from '@goldpulse/types';
import { BellRing, BellOff, CheckCheck, Clock, ExternalLink } from 'lucide-react';
import { usePreferences } from './preferences-provider';
import { formatDateLocalized } from '@/lib/formatters';
import {
  BrowserNotificationPermission,
  getBrowserNotificationPermission,
  getSeenBrowserNotificationIds,
  isBrowserPushEnabled,
  markBrowserNotificationIdsSeen,
  requestBrowserNotificationPermission,
  setBrowserPushEnabled,
  showBrowserNotification,
} from '@/lib/browser-notifications';

interface NotificationBellProps {
  user: UserSession | null;
  refreshSignal?: string;
}

export function NotificationBell({ user, refreshSignal }: NotificationBellProps) {
  const { t, locale } = usePreferences();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<InAppNotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [pushPermission, setPushPermission] = useState<BrowserNotificationPermission>('default');
  const [pushActive, setPushActive] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const initializedRef = useRef(false);

  useEffect(() => {
    setPushPermission(getBrowserNotificationPermission());
    setPushActive(isBrowserPushEnabled());
  }, []);

  const loadNotifications = useCallback(async () => {
    if (!user) {
      setItems([]);
      setUnreadCount(0);
      initializedRef.current = false;
      return;
    }
    try {
      const res = await fetch('/api/notifications', { cache: 'no-store' });
      if (!res.ok) return;
      const json = await res.json();
      if (json.success) {
        const nextItems: InAppNotificationItem[] = json.data || [];
        setItems(nextItems);
        setUnreadCount(json.unreadCount || 0);

        const seenIds = getSeenBrowserNotificationIds();
        if (!initializedRef.current) {
          // Lần tải đầu: ghi nhận danh sách sẵn có để chỉ đẩy thông báo trình duyệt cho cảnh báo MỚI phát sinh
          markBrowserNotificationIdsSeen(nextItems.map((n) => n.id));
          initializedRef.current = true;
        } else if (isBrowserPushEnabled()) {
          const newlyTriggered = nextItems.filter((n) => !n.isRead && !seenIds.has(n.id));
          if (newlyTriggered.length > 0) {
            markBrowserNotificationIdsSeen(newlyTriggered.map((n) => n.id));
            const latest = newlyTriggered[0];
            showBrowserNotification({
              title: latest.title,
              body: latest.message,
              tag: latest.id,
              url: '/alerts',
            });
          }
        }
      }
    } catch {
      // Bỏ qua lỗi mạng tạm thời
    }
  }, [user]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications, refreshSignal]);

  // Kiểm tra định kỳ mỗi 60s khi đang đăng nhập để đẩy thông báo trình duyệt tức thời
  useEffect(() => {
    if (!user) return;
    const interval = window.setInterval(() => {
      void loadNotifications();
    }, 60_000);
    return () => window.clearInterval(interval);
  }, [user, loadNotifications]);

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

  const handleToggleBrowserPush = async () => {
    if (pushPermission === 'unsupported') return;

    if (pushActive) {
      setBrowserPushEnabled(false);
      setPushActive(false);
      return;
    }

    if (pushPermission === 'granted') {
      setBrowserPushEnabled(true);
      setPushActive(true);
      showBrowserNotification({
        title: t.notifications.browserPushTestTitle,
        body: t.notifications.browserPushTestBody,
        tag: 'goldpulse-push-ready',
      });
      return;
    }

    const perm = await requestBrowserNotificationPermission();
    setPushPermission(perm);
    const enabled = perm === 'granted';
    setPushActive(enabled);
    if (enabled) {
      showBrowserNotification({
        title: t.notifications.browserPushTestTitle,
        body: t.notifications.browserPushTestBody,
        tag: 'goldpulse-push-ready',
      });
    }
  };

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

          {/* Thanh bật/tắt thông báo trình duyệt (Browser Notification) */}
          <div className="px-4 py-2 bg-slate-50 dark:bg-slate-950/70 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-[11px]">
            {pushPermission === 'unsupported' ? (
              <span className="text-slate-400">{t.notifications.browserPushUnsupported}</span>
            ) : pushPermission === 'denied' ? (
              <span className="text-rose-500 dark:text-rose-400 flex items-center gap-1">
                <BellOff className="w-3.5 h-3.5 shrink-0" />
                <span>{t.notifications.browserPushDenied}</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => void handleToggleBrowserPush()}
                className={`w-full inline-flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg font-semibold transition-colors ${
                  pushActive
                    ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-amber-400'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <BellRing className="w-3.5 h-3.5" />
                  <span>
                    {pushActive
                      ? t.notifications.browserPushEnabled
                      : t.notifications.browserPushEnable}
                  </span>
                </span>
                <span
                  className={`w-2 h-2 rounded-full ${
                    pushActive ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'
                  }`}
                />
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
