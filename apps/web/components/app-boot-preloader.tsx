'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  CORE_APP_ROUTES,
  CORE_BOOT_PREWARM_URLS,
  IDLE_BACKGROUND_PREWARM_URLS,
  prefetchJson,
} from '@/lib/client-cache';
import { BOOT_SESSION_STORAGE_KEY } from '@/lib/preferences';
import { usePreferences } from './preferences-provider';

const MIN_BOOT_DISPLAY_MS = 520;
const MAX_BOOT_WAIT_MS = 1200;

type BootStage = 'init' | 'data' | 'routes' | 'ready';

function scheduleIdlePrewarm(): void {
  if (typeof window === 'undefined') return;

  const run = () => {
    for (const item of IDLE_BACKGROUND_PREWARM_URLS) {
      void prefetchJson(item.url, item.ttlMs);
    }
  };

  const win = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
  };

  if (typeof win.requestIdleCallback === 'function') {
    win.requestIdleCallback(run, { timeout: 1500 });
  } else {
    window.setTimeout(run, 350);
  }
}

/**
 * Branded Boot Splash Screen & Background App Preloader:
 * - Lần đầu mở phiên truy cập: hiển thị logo GoldPulse + thanh tiến độ nạp song song
 *   dữ liệu cốt lõi vào SWR cache và prefetch toàn bộ 6 route chính, sau đó chuyển mượt vào Dashboard.
 * - Các lần tải lại/chuyển trang trong cùng phiên: ẩn ngay tại 0ms nhờ script head + data-gp-booted="1",
 *   nhưng vẫn âm thầm làm nóng cache ở thời điểm trình duyệt rảnh (requestIdleCallback).
 */
export function AppBootPreloader() {
  const router = useRouter();
  const { t } = usePreferences();
  const [stage, setStage] = useState<BootStage>('init');
  const [progress, setProgress] = useState(18);
  const [fading, setFading] = useState(false);
  const [mounted, setMounted] = useState(true);

  useEffect(() => {
    let cancelled = false;
    let fadeTimer: number | undefined;
    let unmountTimer: number | undefined;

    const alreadyBooted = (() => {
      try {
        return sessionStorage.getItem(BOOT_SESSION_STORAGE_KEY) === '1';
      } catch {
        return false;
      }
    })();

    // Prefetch tất cả các route chính của Next.js App Router ngay lập tức
    const prefetchCoreRoutes = () => {
      for (const route of CORE_APP_ROUTES) {
        try {
          router.prefetch(route);
        } catch {
          // Bỏ qua nếu môi trường test hoặc router chưa sẵn sàng
        }
      }
    };

    if (alreadyBooted) {
      document.documentElement.setAttribute('data-gp-booted', '1');
      setMounted(false);
      prefetchCoreRoutes();
      scheduleIdlePrewarm();
      return;
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const minWait = prefersReducedMotion ? 0 : MIN_BOOT_DISPLAY_MS;
    const startedAt = Date.now();

    setStage('data');
    setProgress(34);

    let completedCount = 0;
    const totalTasks = CORE_BOOT_PREWARM_URLS.length;

    const prewarmPromises = CORE_BOOT_PREWARM_URLS.map((item) =>
      prefetchJson(item.url, item.ttlMs).finally(() => {
        completedCount += 1;
        if (!cancelled) {
          const pct = Math.min(84, 34 + Math.round((completedCount / totalTasks) * 50));
          setProgress(pct);
          if (completedCount >= Math.ceil(totalTasks / 2)) {
            setStage('routes');
          }
        }
      })
    );

    prefetchCoreRoutes();

    const maxTimeoutPromise = new Promise<void>((resolve) => {
      window.setTimeout(resolve, MAX_BOOT_WAIT_MS);
    });

    const minDisplayPromise = new Promise<void>((resolve) => {
      const elapsed = Date.now() - startedAt;
      const remaining = Math.max(0, minWait - elapsed);
      window.setTimeout(resolve, remaining);
    });

    Promise.all([
      Promise.race([Promise.allSettled(prewarmPromises), maxTimeoutPromise]),
      minDisplayPromise,
    ]).then(() => {
      if (cancelled) return;

      setStage('ready');
      setProgress(100);

      fadeTimer = window.setTimeout(() => {
        if (cancelled) return;
        setFading(true);
        try {
          sessionStorage.setItem(BOOT_SESSION_STORAGE_KEY, '1');
        } catch {
          // Bỏ qua khi trình duyệt chặn sessionStorage
        }

        unmountTimer = window.setTimeout(() => {
          if (cancelled) return;
          document.documentElement.setAttribute('data-gp-booted', '1');
          setMounted(false);
          scheduleIdlePrewarm();
        }, prefersReducedMotion ? 0 : 280);
      }, prefersReducedMotion ? 0 : 140);
    });

    return () => {
      cancelled = true;
      if (fadeTimer) window.clearTimeout(fadeTimer);
      if (unmountTimer) window.clearTimeout(unmountTimer);
    };
  }, [router]);

  if (!mounted) return null;

  const stageLabel =
    stage === 'ready'
      ? t.common.bootStageReady
      : stage === 'routes'
      ? t.common.bootStageRoutes
      : stage === 'data'
      ? t.common.bootStageData
      : t.common.bootStageInit;

  return (
    <div
      id="gp-boot-splash"
      role="status"
      aria-live="polite"
      aria-label={t.common.bootAriaLabel}
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-slate-50 dark:bg-[#0B1120] px-6 transition-all duration-300 ease-out ${
        fading ? 'opacity-0 scale-[1.015] pointer-events-none' : 'opacity-100 scale-100'
      }`}
    >
      {/* Subtle radial glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute w-72 h-72 rounded-full bg-amber-400/15 dark:bg-amber-500/15 blur-3xl gp-splash-halo"
      />

      <div className="relative flex flex-col items-center max-w-xs w-full text-center">
        {/* Brand Emblem */}
        <div className="relative mb-5">
          <div className="w-20 h-20 rounded-2xl bg-slate-900 dark:bg-slate-900 border border-amber-400/40 shadow-xl shadow-amber-500/15 flex items-center justify-center p-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/goldpulse-mark.png"
              alt="GoldPulse"
              width={64}
              height={64}
              className="w-full h-full object-contain"
            />
          </div>
        </div>

        {/* Brand Wordmark */}
        <div className="flex items-baseline gap-0.5 text-2xl font-extrabold tracking-tight">
          <span className="text-slate-900 dark:text-white">Gold</span>
          <span className="text-amber-500">Pulse</span>
        </div>
        <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-slate-500 dark:text-slate-400 mt-1">
          Fintech Intelligence
        </p>

        {/* Progress Bar */}
        <div className="w-full mt-7">
          <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-500 via-yellow-400 to-emerald-500 transition-all duration-200 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="mt-2.5 flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="truncate">{stageLabel}</span>
            <span className="font-mono font-semibold text-amber-600 dark:text-amber-400 shrink-0">
              {progress}%
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
