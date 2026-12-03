/**
 * Tiện ích quản lý Thông báo trình duyệt / Desktop (Web Notifications API)
 * cho phép đẩy cảnh báo giá trực tiếp ra màn hình hệ điều hành ngay khi có thông báo mới.
 */

export const BROWSER_PUSH_STORAGE_KEY = 'goldpulse_browser_push_enabled';
export const BROWSER_PUSH_SEEN_KEY = 'goldpulse_browser_push_seen_ids';

export type BrowserNotificationPermission = 'granted' | 'denied' | 'default' | 'unsupported';

export function isBrowserNotificationSupported(): boolean {
  return typeof window !== 'undefined' && typeof window.Notification !== 'undefined';
}

export function getBrowserNotificationPermission(): BrowserNotificationPermission {
  if (!isBrowserNotificationSupported()) return 'unsupported';
  return window.Notification.permission;
}

export function isBrowserPushEnabled(): boolean {
  if (!isBrowserNotificationSupported()) return false;
  if (window.Notification.permission !== 'granted') return false;
  try {
    return localStorage.getItem(BROWSER_PUSH_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setBrowserPushEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(BROWSER_PUSH_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // Bỏ qua khi storage bị chặn
  }
}

export async function requestBrowserNotificationPermission(): Promise<BrowserNotificationPermission> {
  if (!isBrowserNotificationSupported()) return 'unsupported';
  try {
    const result = await window.Notification.requestPermission();
    if (result === 'granted') {
      setBrowserPushEnabled(true);
    } else {
      setBrowserPushEnabled(false);
    }
    return result;
  } catch {
    return 'denied';
  }
}

export function getSeenBrowserNotificationIds(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = localStorage.getItem(BROWSER_PUSH_SEEN_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((v): v is string => typeof v === 'string'));
    }
  } catch {
    // ignore
  }
  return new Set();
}

export function markBrowserNotificationIdsSeen(ids: string[]): void {
  if (typeof window === 'undefined' || ids.length === 0) return;
  try {
    const merged = Array.from(new Set([...getSeenBrowserNotificationIds(), ...ids])).slice(-100);
    localStorage.setItem(BROWSER_PUSH_SEEN_KEY, JSON.stringify(merged));
  } catch {
    // ignore
  }
}

export function showBrowserNotification(params: {
  title: string;
  body: string;
  tag?: string;
  url?: string;
}): boolean {
  if (!isBrowserNotificationSupported()) return false;
  if (window.Notification.permission !== 'granted') return false;

  try {
    const notif = new window.Notification(params.title, {
      body: params.body,
      icon: '/images/goldpulse-mark.png',
      badge: '/images/goldpulse-mark.png',
      tag: params.tag,
    });

    notif.onclick = () => {
      window.focus();
      if (params.url) {
        window.location.assign(params.url);
      }
      notif.close();
    };
    return true;
  } catch {
    return false;
  }
}
