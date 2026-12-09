'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { BellRing, CheckCircle2, Loader2, Send, Smartphone, XCircle } from 'lucide-react';
import { usePreferences } from './preferences-provider';

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

interface PwaPushManagerProps {
  authenticated: boolean;
}

export function PwaPushManager({ authenticated }: PwaPushManagerProps) {
  const { locale } = usePreferences();
  const [supported, setSupported] = useState(false);
  const [configured, setConfigured] = useState(false);
  const [vapidPublicKey, setVapidPublicKey] = useState<string | null>(null);
  const [subscriptionCount, setSubscriptionCount] = useState(0);
  const [isSubscribedHere, setIsSubscribedHere] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const syncStatus = useCallback(async () => {
    const canPush =
      typeof window !== 'undefined' &&
      'serviceWorker' in navigator &&
      'PushManager' in window &&
      'Notification' in window;
    setSupported(canPush);

    try {
      const res = await fetch('/api/notifications/push', { cache: 'no-store' });
      const data = await res.json();
      if (data.success) {
        setConfigured(Boolean(data.configured));
        setVapidPublicKey(data.vapidPublicKey ?? null);
        setSubscriptionCount(Number(data.subscriptionCount ?? 0));
      }
    } catch {
      // Ignore fetch error
    }

    if (canPush) {
      try {
        const reg = await navigator.serviceWorker.register('/sw.js');
        const existing = await reg.pushManager.getSubscription();
        setIsSubscribedHere(Boolean(existing));
      } catch {
        setIsSubscribedHere(false);
      }
    }
  }, []);

  useEffect(() => {
    if (authenticated) {
      void syncStatus();
    }
  }, [authenticated, syncStatus]);

  const handleSubscribe = async () => {
    if (!supported) return;
    setBusy(true);
    setFeedback(null);

    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        setFeedback({
          type: 'err',
          text:
            locale === 'en'
              ? 'Notification permission was denied in your browser settings.'
              : 'Bạn đã từ chối quyền thông báo trên trình duyệt.',
        });
        return;
      }

      const reg = await navigator.serviceWorker.ready;
      if (!vapidPublicKey) {
        setFeedback({
          type: 'err',
          text:
            locale === 'en'
              ? 'Server VAPID keys are not configured yet (running in Simulator mode).'
              : 'Server chưa cấu hình VAPID keys (đang ở chế độ Simulator).',
        });
        return;
      }

      const appServerKey = urlBase64ToUint8Array(vapidPublicKey);
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: appServerKey.buffer as ArrayBuffer,
      });

      const subJson = sub.toJSON();
      const res = await fetch('/api/notifications/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          endpoint: subJson.endpoint,
          keys: subJson.keys,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to save subscription');
      }

      setIsSubscribedHere(true);
      setSubscriptionCount(Number(data.subscriptionCount ?? 1));
      setFeedback({
        type: 'ok',
        text:
          locale === 'en'
            ? 'PWA Push Notifications enabled on this device.'
            : 'Đã bật thông báo đẩy PWA thành công trên thiết bị này.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không thể bật thông báo đẩy',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleUnsubscribe = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      let endpoint: string | undefined;
      if (supported) {
        const reg = await navigator.serviceWorker.ready;
        const existing = await reg.pushManager.getSubscription();
        if (existing) {
          endpoint = existing.endpoint;
          await existing.unsubscribe();
        }
      }

      const res = await fetch('/api/notifications/push', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(endpoint ? { endpoint } : {}),
      });
      const data = await res.json();
      setIsSubscribedHere(false);
      setSubscriptionCount(Number(data.subscriptionCount ?? 0));
      setFeedback({
        type: 'ok',
        text:
          locale === 'en'
            ? 'Push Notifications disabled on this device.'
            : 'Đã hủy nhận thông báo đẩy trên thiết bị này.',
      });
    } catch {
      setFeedback({
        type: 'err',
        text: locale === 'en' ? 'Failed to unsubscribe.' : 'Không thể hủy đăng ký thông báo đẩy.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSendTest = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/notifications/push/test', { method: 'POST' });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Không thể gửi thử thông báo đẩy');
      }
      setFeedback({
        type: 'ok',
        text: data.message,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Lỗi gửi thử thông báo đẩy',
      });
    } finally {
      setBusy(false);
    }
  };

  if (!authenticated) return null;

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs mb-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200/80 dark:border-amber-500/30 flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5 text-amber-600 dark:text-amber-400" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {locale === 'en'
                  ? 'PWA Web Push Notifications'
                  : 'Thông báo Đẩy Trình duyệt (PWA Web Push)'}
              </h3>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                  subscriptionCount > 0
                    ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                {subscriptionCount}{' '}
                {locale === 'en' ? 'device(s) active' : 'thiết bị đang bật'}
              </span>
              {!configured && (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30">
                  Simulator
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {locale === 'en'
                ? 'Receive instant OS-level push alerts on desktop & mobile even when the GoldPulse tab is closed.'
                : 'Nhận cảnh báo giá Vàng & Cà phê trực tiếp trên điện thoại/máy tính ngay cả khi đã đóng tab GoldPulse.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {supported && !isSubscribedHere && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSubscribe()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-white transition-colors disabled:opacity-60"
            >
              {busy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <BellRing className="w-3.5 h-3.5" />
              )}
              <span>{locale === 'en' ? 'Enable Push' : 'Bật Web Push'}</span>
            </button>
          )}

          {isSubscribedHere && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleUnsubscribe()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors disabled:opacity-60"
            >
              <XCircle className="w-3.5 h-3.5" />
              <span>{locale === 'en' ? 'Disable' : 'Tắt trên thiết bị này'}</span>
            </button>
          )}

          {subscriptionCount > 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSendTest()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 transition-colors disabled:opacity-60"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{locale === 'en' ? 'Send Test' : 'Gửi thử'}</span>
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`mt-3 text-xs flex items-center gap-1.5 px-3 py-2 rounded-xl border ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
              : 'bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <XCircle className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}
    </div>
  );
}
