/**
 * Bộ nhớ đệm phía Client theo chiến lược Stale-While-Revalidate (SWR) + Request Deduplication
 * + Background Prewarming giúp mọi thao tác bấm nút chuyển tab, đổi mã tài sản, đổi khung thời gian
 * phản hồi tức thì (0ms khi có cache) và tránh gọi trùng lặp API.
 */

export interface CacheEntry<T = unknown> {
  data: T;
  fetchedAt: number;
  expiresAt: number;
}

export interface CacheLookupResult<T> {
  data: T;
  isFresh: boolean;
  fetchedAt: number;
}

export interface FetchWithCacheOptions {
  /** Thời gian dữ liệu được coi là "tươi" (ms). Mặc định 60 giây */
  ttlMs?: number;
  /** Bỏ qua cache hiện tại và gọi mạng mới (ví dụ khi người dùng bấm Thử lại) */
  forceRefresh?: boolean;
  /** Cho phép hủy chờ phía component mà không làm hỏng request chia sẻ */
  signal?: AbortSignal;
}

export const DEFAULT_CACHE_TTL_MS = 60_000;
export const MAX_CACHE_ENTRIES = 120;

/** Các route chính được Next.js prefetch ngay khi khởi động phiên */
export const CORE_APP_ROUTES = [
  '/',
  '/coffee',
  '/analytics',
  '/prediction',
  '/portfolio',
  '/alerts',
] as const;

/** Các API cốt lõi được nạp song song ngay trong màn hình khởi động (Boot Splash) */
export const CORE_BOOT_PREWARM_URLS: Array<{ url: string; ttlMs: number }> = [
  { url: '/api/auth/me', ttlMs: 30_000 },
  { url: '/api/auth/providers', ttlMs: 120_000 },
  { url: '/api/prices/history?symbol=SJC_1L&range=7d', ttlMs: 60_000 },
  { url: '/api/forecast?symbol=SJC_1L&days=5', ttlMs: 60_000 },
];

/** Các API phụ được chạy nền ở thời điểm trình duyệt rảnh (requestIdleCallback) sau khi vào Dashboard */
export const IDLE_BACKGROUND_PREWARM_URLS: Array<{ url: string; ttlMs: number }> = [
  { url: '/api/prices/history?symbol=SJC_1L&range=30d', ttlMs: 60_000 },
  { url: '/api/coffee/history?symbol=COFFEE_VN_AVG&range=30d', ttlMs: 60_000 },
  { url: '/api/prediction?symbol=SJC_1L&days=14', ttlMs: 60_000 },
  { url: '/api/analytics/history?symbol=SJC_1L&range=30d', ttlMs: 60_000 },
  { url: '/api/analytics/insights?symbol=SJC_1L', ttlMs: 60_000 },
];

/** Bản đồ prewarm API theo từng route khi người dùng rê chuột / focus vào nút điều hướng */
export const ROUTE_PREWARM_MAP: Record<string, Array<{ url: string; ttlMs: number }>> = {
  '/': [
    { url: '/api/prices/history?symbol=SJC_1L&range=7d', ttlMs: 60_000 },
    { url: '/api/forecast?symbol=SJC_1L&days=5', ttlMs: 60_000 },
  ],
  '/coffee': [{ url: '/api/coffee/history?symbol=COFFEE_VN_AVG&range=30d', ttlMs: 60_000 }],
  '/analytics': [
    { url: '/api/analytics/history?symbol=SJC_1L&range=30d', ttlMs: 60_000 },
    { url: '/api/analytics/insights?symbol=SJC_1L', ttlMs: 60_000 },
  ],
  '/prediction': [{ url: '/api/prediction?symbol=SJC_1L&days=14', ttlMs: 60_000 }],
  '/portfolio': [{ url: '/api/auth/me', ttlMs: 30_000 }],
  '/alerts': [{ url: '/api/auth/me', ttlMs: 30_000 }],
};

const cacheStore = new Map<string, CacheEntry>();
const inFlightRequests = new Map<string, Promise<unknown>>();

function evictOverflowIfNeeded(): void {
  while (cacheStore.size > MAX_CACHE_ENTRIES) {
    const oldestKey = cacheStore.keys().next().value;
    if (oldestKey === undefined) break;
    cacheStore.delete(oldestKey);
  }
}

/**
 * Đọc dữ liệu từ cache bộ nhớ (trả về ngay trong 0ms kể cả khi đã stale để hỗ trợ SWR)
 */
export function getCachedData<T>(key: string): CacheLookupResult<T> | null {
  const entry = cacheStore.get(key);
  if (!entry) return null;

  // Đẩy mục vừa dùng lên cuối Map (LRU đơn giản)
  cacheStore.delete(key);
  cacheStore.set(key, entry);

  return {
    data: entry.data as T,
    isFresh: Date.now() < entry.expiresAt,
    fetchedAt: entry.fetchedAt,
  };
}

/**
 * Ghi trước dữ liệu vào cache (dùng để seed từ SSR props hoặc kết quả API mới)
 */
export function setCachedData<T>(key: string, data: T, ttlMs = DEFAULT_CACHE_TTL_MS): void {
  const now = Date.now();
  cacheStore.delete(key);
  cacheStore.set(key, {
    data,
    fetchedAt: now,
    expiresAt: now + Math.max(0, ttlMs),
  });
  evictOverflowIfNeeded();
}

/**
 * Xóa các khóa cache khớp chính xác hoặc theo tiền tố (ví dụ sau khi đăng nhập / đăng xuất)
 */
export function invalidateCache(keyOrPrefix?: string): void {
  if (!keyOrPrefix) {
    cacheStore.clear();
    return;
  }

  for (const key of Array.from(cacheStore.keys())) {
    if (key === keyOrPrefix || key.startsWith(keyOrPrefix)) {
      cacheStore.delete(key);
    }
  }
}

/**
 * Xóa toàn bộ cache và hàng đợi in-flight (dùng trong test)
 */
export function clearClientCache(): void {
  cacheStore.clear();
  inFlightRequests.clear();
}

export function getCacheStats(): { size: number; inFlightCount: number } {
  return {
    size: cacheStore.size,
    inFlightCount: inFlightRequests.size,
  };
}

function withAbortSignal<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) {
    return Promise.reject(new DOMException('Aborted', 'AbortError'));
  }

  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      reject(new DOMException('Aborted', 'AbortError'));
    };

    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (err) => {
        signal.removeEventListener('abort', onAbort);
        reject(err);
      }
    );
  });
}

/**
 * Tải JSON qua mạng có hỗ trợ:
 * 1. Trả cache ngay lập tức nếu còn tươi (trừ khi forceRefresh = true)
 * 2. Gộp các request trùng URL đang chạy song song thành đúng 1 lần gọi fetch duy nhất
 * 3. Tự lưu kết quả JSON hợp lệ vào bộ nhớ đệm kèm TTL
 */
export async function fetchWithCache<T>(
  url: string,
  options: FetchWithCacheOptions = {}
): Promise<T> {
  const { ttlMs = DEFAULT_CACHE_TTL_MS, forceRefresh = false, signal } = options;

  if (!forceRefresh) {
    const cached = getCachedData<T>(url);
    if (cached && cached.isFresh) {
      return cached.data;
    }
  }

  let sharedPromise = inFlightRequests.get(url) as Promise<T> | undefined;

  if (!sharedPromise) {
    sharedPromise = (async () => {
      const res = await fetch(url, {
        headers: { Accept: 'application/json' },
      });

      const json = (await res.json().catch(() => null)) as T | null;

      // Lưu cache với phản hồi 200 OK hoặc payload auth có cấu trúc (ví dụ 401 chưa đăng nhập của /api/auth/me)
      if (res.ok && json !== null) {
        setCachedData(url, json, ttlMs);
        return json;
      }

      if (url === '/api/auth/me' && res.status === 401 && json !== null) {
        setCachedData(url, json, Math.min(ttlMs, 15_000));
        return json;
      }

      const errorMessage =
        json && typeof json === 'object' && 'error' in json && typeof (json as { error?: unknown }).error === 'string'
          ? (json as { error: string }).error
          : `HTTP ${res.status}`;

      throw new Error(errorMessage);
    })().finally(() => {
      inFlightRequests.delete(url);
    });

    inFlightRequests.set(url, sharedPromise);
  }

  return withAbortSignal(sharedPromise, signal);
}

/**
 * Tải ngầm dữ liệu vào cache (không throw lỗi ra ngoài nếu mạng chậm/đứt)
 */
export async function prefetchJson(url: string, ttlMs = DEFAULT_CACHE_TTL_MS): Promise<boolean> {
  const cached = getCachedData(url);
  if (cached && cached.isFresh) {
    return true;
  }

  try {
    await fetchWithCache(url, { ttlMs });
    return true;
  } catch {
    return false;
  }
}

/**
 * Prewarm dữ liệu nền cho một route cụ thể khi người dùng có ý định truy cập (hover / focus)
 */
export function prewarmRouteData(href: string): void {
  const entries = ROUTE_PREWARM_MAP[href];
  if (!entries || entries.length === 0) return;

  for (const item of entries) {
    void prefetchJson(item.url, item.ttlMs);
  }
}
