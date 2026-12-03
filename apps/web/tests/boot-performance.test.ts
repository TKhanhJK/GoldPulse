import fs from 'fs';
import path from 'path';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  CORE_APP_ROUTES,
  CORE_BOOT_PREWARM_URLS,
  IDLE_BACKGROUND_PREWARM_URLS,
  MAX_CACHE_ENTRIES,
  ROUTE_PREWARM_MAP,
  clearClientCache,
  fetchWithCache,
  getCacheStats,
  getCachedData,
  invalidateCache,
  prefetchJson,
  prewarmRouteData,
  setCachedData,
} from '../lib/client-cache';
import {
  BOOT_SESSION_STORAGE_KEY,
  getInitPreferencesScript,
} from '../lib/preferences';

describe('App Boot Preloader, Route Progress & Client SWR Cache Performance Tests', () => {
  beforeEach(() => {
    clearClientCache();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    clearClientCache();
  });

  describe('1. Client SWR Cache, TTL, LRU Eviction & Invalidation', () => {
    it('lưu và đọc dữ liệu cache tức thì kèm trạng thái fresh / stale', async () => {
      setCachedData('/api/test/fresh', { value: 100 }, 5_000);
      const hit = getCachedData<{ value: number }>('/api/test/fresh');
      expect(hit).not.toBeNull();
      expect(hit?.data).toEqual({ value: 100 });
      expect(hit?.isFresh).toBe(true);

      // TTL = 0 -> vẫn trả về dữ liệu stale để SWR hiển thị trước rồi mới revalidate
      setCachedData('/api/test/stale', { value: 200 }, 0);
      const staleHit = getCachedData<{ value: number }>('/api/test/stale');
      expect(staleHit).not.toBeNull();
      expect(staleHit?.data).toEqual({ value: 200 });
      expect(staleHit?.isFresh).toBe(false);
    });

    it('giới hạn bộ nhớ cache theo MAX_CACHE_ENTRIES (LRU eviction) và hỗ trợ invalidate theo tiền tố', () => {
      for (let i = 0; i < MAX_CACHE_ENTRIES + 15; i++) {
        setCachedData(`/api/item/${i}`, { i }, 60_000);
      }

      expect(getCacheStats().size).toBe(MAX_CACHE_ENTRIES);
      expect(getCachedData('/api/item/0')).toBeNull();
      expect(getCachedData(`/api/item/${MAX_CACHE_ENTRIES + 14}`)).not.toBeNull();

      setCachedData('/api/auth/me', { success: true }, 30_000);
      setCachedData('/api/auth/providers', { success: true }, 30_000);
      invalidateCache('/api/auth/');
      expect(getCachedData('/api/auth/me')).toBeNull();
      expect(getCachedData('/api/auth/providers')).toBeNull();
    });
  });

  describe('2. Request Deduplication, Abort Isolation & Background Prewarming', () => {
    it('gộp nhiều lời gọi fetchWithCache đồng thời cùng URL thành đúng 1 request mạng duy nhất', async () => {
      let fetchCalls = 0;
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => {
          fetchCalls += 1;
          await new Promise((r) => setTimeout(r, 25));
          return new Response(JSON.stringify({ success: true, items: [1, 2, 3] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        })
      );

      const results = await Promise.all([
        fetchWithCache('/api/prices/history?symbol=SJC_1L&range=7d'),
        fetchWithCache('/api/prices/history?symbol=SJC_1L&range=7d'),
        fetchWithCache('/api/prices/history?symbol=SJC_1L&range=7d'),
        fetchWithCache('/api/prices/history?symbol=SJC_1L&range=7d'),
      ]);

      expect(fetchCalls).toBe(1);
      expect(results).toHaveLength(4);
      expect(results[0]).toEqual({ success: true, items: [1, 2, 3] });

      // Lần gọi kế tiếp lấy từ cache -> vẫn chỉ có 1 fetch
      const cachedNext = await fetchWithCache('/api/prices/history?symbol=SJC_1L&range=7d');
      expect(cachedNext).toEqual({ success: true, items: [1, 2, 3] });
      expect(fetchCalls).toBe(1);

      // forceRefresh = true buộc gọi mạng mới
      await fetchWithCache('/api/prices/history?symbol=SJC_1L&range=7d', { forceRefresh: true });
      expect(fetchCalls).toBe(2);
    });

    it('hủy AbortSignal của 1 component không làm lỗi các component khác đang chờ chung request', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => {
          await new Promise((r) => setTimeout(r, 30));
          return new Response(JSON.stringify({ success: true, ok: true }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        })
      );

      const controller = new AbortController();
      const abortedPromise = fetchWithCache('/api/forecast?symbol=SJC_1L&days=5', {
        signal: controller.signal,
      });
      const survivingPromise = fetchWithCache('/api/forecast?symbol=SJC_1L&days=5');

      controller.abort();

      await expect(abortedPromise).rejects.toMatchObject({ name: 'AbortError' });
      await expect(survivingPromise).resolves.toEqual({ success: true, ok: true });
    });

    it('cache ngắn phản hồi 401 hợp lệ của /api/auth/me để tránh spam khi khách chuyển tab', async () => {
      let authCalls = 0;
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => {
          authCalls += 1;
          return new Response(JSON.stringify({ success: false, error: 'Chưa đăng nhập' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
          });
        })
      );

      const first = await fetchWithCache<{ success: boolean }>('/api/auth/me', { ttlMs: 30_000 });
      const second = await fetchWithCache<{ success: boolean }>('/api/auth/me', { ttlMs: 30_000 });

      expect(first.success).toBe(false);
      expect(second.success).toBe(false);
      expect(authCalls).toBe(1);
    });

    it('prefetchJson và prewarmRouteData tải ngầm an toàn không throw lỗi khi mất mạng', async () => {
      const requested: string[] = [];
      vi.stubGlobal(
        'fetch',
        vi.fn(async (input: string | URL) => {
          const url = String(input);
          requested.push(url);
          if (url.includes('fail')) {
            throw new Error('Network down');
          }
          return new Response(JSON.stringify({ success: true }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        })
      );

      expect(await prefetchJson('/api/test/fail')).toBe(false);
      expect(await prefetchJson('/api/test/ok')).toBe(true);

      prewarmRouteData('/analytics');
      await new Promise((r) => setTimeout(r, 20));
      expect(requested).toContain('/api/analytics/history?symbol=SJC_1L&range=30d');
      expect(requested).toContain('/api/analytics/insights?symbol=SJC_1L');
    });

    it('danh sách route và API prewarm cốt lõi bao phủ đầy đủ các phân hệ chính', () => {
      expect(CORE_APP_ROUTES).toContain('/');
      expect(CORE_APP_ROUTES).toContain('/coffee');
      expect(CORE_APP_ROUTES).toContain('/analytics');
      expect(CORE_APP_ROUTES).toContain('/prediction');
      expect(CORE_APP_ROUTES).toContain('/portfolio');
      expect(CORE_APP_ROUTES).toContain('/alerts');
      expect(CORE_BOOT_PREWARM_URLS.length).toBeGreaterThanOrEqual(4);
      expect(IDLE_BACKGROUND_PREWARM_URLS.length).toBeGreaterThanOrEqual(4);
      expect(Object.keys(ROUTE_PREWARM_MAP)).toEqual(expect.arrayContaining([...CORE_APP_ROUTES]));
    });
  });

  describe('3. Branded Boot Splash, Anti-FOUC, SEO Safety & Navbar Prefetch Regression', () => {
    const webRoot = path.resolve(__dirname, '..');

    it('getInitPreferencesScript đồng bộ cờ data-gp-booted từ sessionStorage trước khi paint', () => {
      const script = getInitPreferencesScript();
      expect(script).toContain(BOOT_SESSION_STORAGE_KEY);
      expect(script).toContain('data-gp-booted');
    });

    it('layout.tsx và globals.css gắn AppBootPreloader, RouteProgressBar, anti-FOUC và noscript fallback', () => {
      const layout = fs.readFileSync(path.join(webRoot, 'app', 'layout.tsx'), 'utf8');
      const css = fs.readFileSync(path.join(webRoot, 'app', 'globals.css'), 'utf8');
      const splash = fs.readFileSync(
        path.join(webRoot, 'components', 'app-boot-preloader.tsx'),
        'utf8'
      );
      const navbar = fs.readFileSync(
        path.join(webRoot, 'components', 'site-navbar.tsx'),
        'utf8'
      );

      expect(layout).toContain('<AppBootPreloader />');
      expect(layout).toContain('<RouteProgressBar />');
      expect(layout).toContain('<noscript>');
      expect(layout).toContain('#gp-boot-splash{display:none!important}');

      expect(css).toContain('html[data-gp-booted="1"] #gp-boot-splash');

      expect(splash).toContain('id="gp-boot-splash"');
      expect(splash).toContain('/images/goldpulse-mark.png');
      expect(splash).toContain('router.prefetch');
      expect(splash).toContain('MAX_BOOT_WAIT_MS');
      expect(splash).toContain('requestIdleCallback');

      expect(navbar).toContain('handleNavIntent');
      expect(navbar).toContain('prewarmRouteData');
      expect(navbar).toContain('pendingHref');
      expect(navbar).toContain('fetchWithCache');
    });
  });
});
