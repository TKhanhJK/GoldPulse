import crypto from 'crypto';
import {
  GoldPriceItem,
  RealtimeMarketSnapshot,
  WorldGoldConversion,
} from '@goldpulse/types';
import { getLatestPricesData } from './api-services';
import { fetchWorldGoldSnapshot, JsonFetcher } from './world-gold-service';
import { DEFAULT_FALLBACK_SJC_SELL } from './market-constants';

type MarketUpdateListener = (snapshot: RealtimeMarketSnapshot) => void;

const globalForRealtime = globalThis as unknown as {
  __goldpulseMarketListeners?: Set<MarketUpdateListener>;
};

function getListenerSet(): Set<MarketUpdateListener> {
  if (!globalForRealtime.__goldpulseMarketListeners) {
    globalForRealtime.__goldpulseMarketListeners = new Set<MarketUpdateListener>();
  }
  return globalForRealtime.__goldpulseMarketListeners;
}

/**
 * Tạo dấu vân tay (fingerprint) ổn định cho snapshot thị trường
 * giúp SSE chỉ đẩy dữ liệu xuống client khi giá trong nước hoặc thế giới thực sự thay đổi
 */
export function computeSnapshotVersion(
  prices: GoldPriceItem[],
  worldGold: WorldGoldConversion | null
): string {
  const canonicalPrices = prices
    .map(
      (p) =>
        `${p.symbol}:${p.buyPrice}:${p.sellPrice}:${p.deltaBuy}:${p.deltaSell}:${String(p.updatedAt)}`
    )
    .join('|');

  const canonicalWorld = worldGold
    ? `${worldGold.xauUsdPrice}:${worldGold.usdVndRate}:${worldGold.sjcSellPrice}:${worldGold.isLive}`
    : 'none';

  return crypto
    .createHash('sha1')
    .update(`${canonicalPrices}##${canonicalWorld}`)
    .digest('hex')
    .slice(0, 16);
}

/**
 * Đóng gói sự kiện chuẩn Server-Sent Events (SSE)
 */
export function formatSseEvent(event: string, data: unknown, id?: string): string {
  const lines: string[] = [];
  if (id) {
    lines.push(`id: ${id}`);
  }
  lines.push(`event: ${event}`);
  const payload = typeof data === 'string' ? data : JSON.stringify(data);
  for (const line of payload.split('\n')) {
    lines.push(`data: ${line}`);
  }
  return `${lines.join('\n')}\n\n`;
}

/**
 * Đóng gói comment heartbeat giữ kết nối SSE sống qua proxy/CDN
 */
export function formatSseComment(comment: string): string {
  return `: ${comment}\n\n`;
}

/**
 * Tổng hợp snapshot thị trường hợp nhất gồm giá vàng trong nước + vàng thế giới quy đổi
 */
export async function getRealtimeMarketSnapshot(options?: {
  bypassWorldCache?: boolean;
  worldFetcher?: JsonFetcher;
  now?: number;
}): Promise<RealtimeMarketSnapshot> {
  const latest = await getLatestPricesData();
  const sjc = latest.data.find((item) => item.symbol === 'SJC_1L') || latest.data[0];
  const sjcSellPrice = sjc?.sellPrice ?? DEFAULT_FALLBACK_SJC_SELL;

  let worldGold: WorldGoldConversion | null = null;
  try {
    worldGold = await fetchWorldGoldSnapshot(sjcSellPrice, {
      bypassCache: options?.bypassWorldCache,
      fetcher: options?.worldFetcher,
      now: options?.now,
    });
  } catch {
    worldGold = null;
  }

  const version = computeSnapshotVersion(latest.data, worldGold);

  return {
    prices: latest.data,
    worldGold,
    updatedAt: latest.updatedAt,
    serverTime: new Date(options?.now ?? Date.now()).toISOString(),
    version,
  };
}

/**
 * Đăng ký nhận thông báo đẩy tức thời khi có phiên crawl mới
 */
export function subscribeMarketUpdates(listener: MarketUpdateListener): () => void {
  const listeners = getListenerSet();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Số lượng client SSE đang lắng nghe trên tiến trình hiện tại
 */
export function getActiveSubscriberCount(): number {
  return getListenerSet().size;
}

/**
 * Phát tán snapshot mới ngay lập tức tới tất cả client đang kết nối SSE
 */
export function publishMarketUpdate(snapshot: RealtimeMarketSnapshot): number {
  const listeners = getListenerSet();
  let notified = 0;
  for (const listener of listeners) {
    try {
      listener(snapshot);
      notified++;
    } catch {
      // Bỏ qua listener lỗi để không ảnh hưởng các kết nối SSE khác
    }
  }
  return notified;
}

/**
 * Được gọi ngay sau khi crawler lưu bản ghi mới vào DB để đẩy dữ liệu tức thời
 */
export async function notifyMarketPricesUpdated(): Promise<number> {
  if (getListenerSet().size === 0) {
    return 0;
  }
  try {
    const snapshot = await getRealtimeMarketSnapshot();
    return publishMarketUpdate(snapshot);
  } catch (err) {
    console.error('[REALTIME BUS ERROR] Không thể phát tán snapshot sau khi crawl:', err);
    return 0;
  }
}

export interface MarketSseStreamOptions {
  pollIntervalMs?: number;
  heartbeatIntervalMs?: number;
  maxLifetimeMs?: number;
  retryMs?: number;
  getSnapshot?: () => Promise<RealtimeMarketSnapshot>;
}

const DEFAULT_POLL_INTERVAL_MS = 15_000;
const DEFAULT_HEARTBEAT_INTERVAL_MS = 20_000;
const DEFAULT_MAX_LIFETIME_MS = 55_000;
const DEFAULT_RETRY_MS = 3_000;

export function resolveDefaultSseMaxLifetimeMs(): number {
  const raw = process.env.SSE_MAX_LIFETIME_MS?.trim();
  if (!raw) return DEFAULT_MAX_LIFETIME_MS;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return DEFAULT_MAX_LIFETIME_MS;
  return Math.max(5_000, Math.min(300_000, parsed));
}

/**
 * Khởi tạo ReadableStream chuẩn SSE phát tán biến động thị trường thời gian thực:
 * - Gửi ngay snapshot ban đầu khi kết nối
 * - Nhận push tức thời từ Event Bus khi crawler chạy xong
 * - Kiểm tra chênh lệch định kỳ (chỉ gửi khi version thay đổi) + heartbeat giữ kết nối
 * - Tự đóng gọn trước giới hạn serverless để EventSource tự nối lại liền mạch
 */
export function createMarketSseStream(
  signal: AbortSignal,
  options?: MarketSseStreamOptions
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const pollIntervalMs = options?.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;
  const heartbeatIntervalMs = options?.heartbeatIntervalMs ?? DEFAULT_HEARTBEAT_INTERVAL_MS;
  const maxLifetimeMs = options?.maxLifetimeMs ?? resolveDefaultSseMaxLifetimeMs();
  const retryMs = options?.retryMs ?? DEFAULT_RETRY_MS;
  const getSnapshot = options?.getSnapshot ?? (() => getRealtimeMarketSnapshot());

  let closed = false;
  let lastVersion: string | null = null;
  let pollTimer: ReturnType<typeof setInterval> | null = null;
  let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  let lifetimeTimer: ReturnType<typeof setTimeout> | null = null;
  let unsubscribe: (() => void) | null = null;
  let onAbort: (() => void) | null = null;

  const cleanup = (controller?: ReadableStreamDefaultController<Uint8Array>) => {
    if (closed) return;
    closed = true;
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
    if (lifetimeTimer) {
      clearTimeout(lifetimeTimer);
      lifetimeTimer = null;
    }
    if (unsubscribe) {
      unsubscribe();
      unsubscribe = null;
    }
    if (onAbort) {
      signal.removeEventListener('abort', onAbort);
      onAbort = null;
    }
    if (controller) {
      try {
        controller.close();
      } catch {
        // Stream đã đóng trước đó
      }
    }
  };

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const enqueueText = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          cleanup();
        }
      };

      const pushIfChanged = (snapshot: RealtimeMarketSnapshot, force = false) => {
        if (closed) return;
        if (!force && lastVersion === snapshot.version) {
          return;
        }
        lastVersion = snapshot.version;
        enqueueText(formatSseEvent('snapshot', snapshot, snapshot.version));
      };

      onAbort = () => cleanup(controller);
      if (signal.aborted) {
        cleanup(controller);
        return;
      }
      signal.addEventListener('abort', onAbort, { once: true });

      // Hướng dẫn trình duyệt tự động nối lại sau retryMs nếu kết nối đóng
      enqueueText(`retry: ${retryMs}\n\n`);

      // Đăng ký lắng nghe sự kiện đẩy tức thời từ crawler
      unsubscribe = subscribeMarketUpdates((snapshot) => {
        pushIfChanged(snapshot);
      });

      // Gửi ngay snapshot ban đầu
      try {
        const initialSnapshot = await getSnapshot();
        pushIfChanged(initialSnapshot, true);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Lỗi đọc dữ liệu thị trường';
        enqueueText(formatSseEvent('error', { message }));
      }

      if (closed) return;

      // Kiểm tra đồng bộ định kỳ cho các cập nhật ngoài tiến trình (VD: cron worker khác instance)
      pollTimer = setInterval(async () => {
        if (closed) return;
        try {
          const snapshot = await getSnapshot();
          pushIfChanged(snapshot);
        } catch {
          // Giữ kết nối sống để thử lại ở chu kỳ sau
        }
      }, pollIntervalMs);

      // Gửi heartbeat comment tránh timeout proxy/load balancer
      heartbeatTimer = setInterval(() => {
        if (closed) return;
        enqueueText(formatSseComment(`ping ${Date.now()}`));
      }, heartbeatIntervalMs);

      // Đóng stream có kiểm soát trước giới hạn serverless để client nối lại mượt mà
      if (maxLifetimeMs > 0) {
        lifetimeTimer = setTimeout(() => {
          enqueueText(formatSseComment('reconnect'));
          cleanup(controller);
        }, maxLifetimeMs);
      }
    },
    cancel() {
      cleanup();
    },
  });
}
