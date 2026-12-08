import { CrawlerService } from '@goldpulse/crawler';
import type { CrawlResult } from '@goldpulse/types';

export const DEFAULT_AUTO_REFRESH_INTERVAL_MS = 15 * 60 * 1000; // 15 phút
const FAILURE_COOLDOWN_MS = 5 * 60 * 1000; // 5 phút nếu crawl thất bại

interface AutoRefreshState {
  activePromise: Promise<CrawlResult | null> | null;
  lastAttemptAt: number;
  lastSuccessAt: number;
}

const state: AutoRefreshState = {
  activePromise: null,
  lastAttemptAt: 0,
  lastSuccessAt: 0,
};

export interface AutoRefreshDependencies {
  crawl?: () => Promise<CrawlResult>;
  onSaved?: () => Promise<void>;
  now?: () => number;
  intervalMs?: number;
  failureCooldownMs?: number;
  forceEnable?: boolean;
}

export interface AutoRefreshTriggerResult {
  triggered: boolean;
  reason: 'triggered' | 'disabled_in_test' | 'fresh' | 'in_flight' | 'cooldown';
  promise?: Promise<CrawlResult | null>;
}

export function resolveAutoRefreshIntervalMs(): number {
  const raw = process.env.AUTO_REFRESH_PRICES_INTERVAL_MS;
  if (!raw) return DEFAULT_AUTO_REFRESH_INTERVAL_MS;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) return DEFAULT_AUTO_REFRESH_INTERVAL_MS;
  return parsed;
}

export function getAutoRefreshPricesStatus() {
  return {
    inFlight: state.activePromise !== null,
    lastAttemptAt: state.lastAttemptAt,
    lastSuccessAt: state.lastSuccessAt,
    intervalMs: resolveAutoRefreshIntervalMs(),
  };
}

export function resetAutoRefreshPricesState(): void {
  state.activePromise = null;
  state.lastAttemptAt = 0;
  state.lastSuccessAt = 0;
}

async function runDefaultPostCrawlHooks(): Promise<void> {
  try {
    const { clearChatContextCache } = await import('./chat-context');
    clearChatContextCache();
  } catch (err) {
    console.warn('[AUTO-REFRESH] Không thể xóa cache ngữ cảnh chat:', err);
  }

  try {
    const { checkAndTriggerPriceAlerts } = await import('./alert-engine');
    await checkAndTriggerPriceAlerts(undefined, { assetType: 'GOLD' });
  } catch (alertErr) {
    console.warn('[AUTO-REFRESH] Lỗi kiểm tra cảnh báo giá sau crawl ngầm:', alertErr);
  }

  try {
    const { notifyMarketPricesUpdated } = await import('./realtime-service');
    await notifyMarketPricesUpdated();
  } catch (realtimeErr) {
    console.warn('[AUTO-REFRESH] Lỗi đẩy sự kiện SSE sau crawl ngầm:', realtimeErr);
  }
}

/**
 * Cơ chế Stale-While-Revalidate cho giá vàng nội địa:
 * - Không bao giờ chặn response trả về cho người dùng (fire-and-forget)
 * - Khóa Single-Flight chống chạy trùng khi nhiều người mở trang cùng lúc
 * - Tự động cào lại SJC/DOJI/PNJ/BTMC khi dữ liệu cũ >= 15 phút, sau đó đẩy SSE + xóa cache Chatbox
 * - Tự tắt trong môi trường NODE_ENV=test để bộ test chạy offline ổn định
 */
export function maybeTriggerBackgroundGoldRefresh(
  latestUpdatedAt: Date,
  deps?: AutoRefreshDependencies
): AutoRefreshTriggerResult {
  const isTestEnv = process.env.NODE_ENV === 'test';
  if (isTestEnv && !deps?.forceEnable) {
    return { triggered: false, reason: 'disabled_in_test' };
  }

  const intervalMs = deps?.intervalMs ?? resolveAutoRefreshIntervalMs();
  if (intervalMs <= 0) {
    return { triggered: false, reason: 'disabled_in_test' };
  }

  const now = deps?.now ? deps.now() : Date.now();
  const dataAgeMs = now - latestUpdatedAt.getTime();
  if (dataAgeMs < intervalMs) {
    return { triggered: false, reason: 'fresh' };
  }

  if (state.activePromise) {
    return { triggered: false, reason: 'in_flight', promise: state.activePromise };
  }

  const failureCooldownMs = deps?.failureCooldownMs ?? FAILURE_COOLDOWN_MS;
  const minWaitMs = state.lastSuccessAt >= state.lastAttemptAt ? intervalMs : failureCooldownMs;
  if (state.lastAttemptAt > 0 && now - state.lastAttemptAt < minWaitMs) {
    return { triggered: false, reason: 'cooldown' };
  }

  state.lastAttemptAt = now;

  const crawlFn =
    deps?.crawl ??
    (async () => {
      const crawler = new CrawlerService();
      return crawler.crawlAll();
    });
  const onSavedFn = deps?.onSaved ?? runDefaultPostCrawlHooks;

  const task = (async (): Promise<CrawlResult | null> => {
    try {
      const result = await crawlFn();
      if (result.totalSaved > 0) {
        state.lastSuccessAt = deps?.now ? deps.now() : Date.now();
        await onSavedFn();
      }
      return result;
    } catch (err) {
      console.warn('[AUTO-REFRESH] Lỗi cào giá vàng ngầm:', err);
      return null;
    } finally {
      state.activePromise = null;
    }
  })();

  state.activePromise = task;
  return { triggered: true, reason: 'triggered', promise: task };
}
