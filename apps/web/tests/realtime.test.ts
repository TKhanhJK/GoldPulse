import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { GoldPriceItem, IGoldPriceAdapter, RealtimeMarketSnapshot, WorldGoldConversion } from '@goldpulse/types';
import { CrawlerService } from '@goldpulse/crawler';
import { prisma } from '@goldpulse/database';
import { detectPriceChanges } from '../lib/realtime-utils';
import {
  computeSnapshotVersion,
  createMarketSseStream,
  formatSseComment,
  formatSseEvent,
  getActiveSubscriberCount,
  getRealtimeMarketSnapshot,
  publishMarketUpdate,
  subscribeMarketUpdates,
} from '../lib/realtime-service';
import { executeCrawlerCron, getCronSecret } from '../lib/api-services';
import { clearWorldGoldCache } from '../lib/world-gold-service';
import { GET as streamGetHandler } from '../app/api/prices/stream/route';

function makePrice(overrides: Partial<GoldPriceItem> = {}): GoldPriceItem {
  return {
    id: 'p1',
    symbol: 'SJC_1L',
    name: 'Vàng miếng SJC 1L - 10L',
    source: 'SJC',
    buyPrice: 88.0,
    sellPrice: 90.0,
    deltaBuy: 0.2,
    deltaSell: 0.3,
    spread: 2.0,
    updatedAt: '2026-12-01T04:00:00.000Z',
    ...overrides,
  };
}

function makeWorldGold(overrides: Partial<WorldGoldConversion> = {}): WorldGoldConversion {
  return {
    xauUsdPrice: 2750.5,
    usdVndRate: 25450,
    convertedVndPerTael: 84.4,
    sjcSellPrice: 90.0,
    premiumVnd: 5.6,
    premiumPercent: 6.64,
    isLive: true,
    source: 'Mock World API',
    updatedAt: '2026-12-01T04:00:00.000Z',
    ...overrides,
  };
}

function makeSnapshot(overrides: Partial<RealtimeMarketSnapshot> = {}): RealtimeMarketSnapshot {
  const prices = overrides.prices ?? [makePrice()];
  const worldGold = overrides.worldGold !== undefined ? overrides.worldGold : makeWorldGold();
  const version = overrides.version ?? computeSnapshotVersion(prices, worldGold);
  return {
    prices,
    worldGold,
    updatedAt: '2026-12-01T04:00:00.000Z',
    serverTime: '2026-12-01T04:00:05.000Z',
    version,
    ...overrides,
  };
}

describe('Realtime Market Streaming (SSE, Event Bus & Diffing) Tests', () => {
  const createdPriceIds: string[] = [];
  const testCrawlSource = 'TEST_REALTIME_CRAWL';

  beforeAll(async () => {
    const created = await prisma.goldPrice.create({
      data: {
        symbol: 'SJC_1L',
        name: 'Vàng miếng SJC 1L - 10L',
        source: 'SJC',
        buyPrice: 88.5,
        sellPrice: 90.5,
      },
    });
    createdPriceIds.push(created.id);
  });

  beforeEach(() => {
    clearWorldGoldCache();
  });

  afterAll(async () => {
    if (createdPriceIds.length > 0) {
      await prisma.goldPrice.deleteMany({ where: { id: { in: createdPriceIds } } });
    }
    await prisma.goldPrice.deleteMany({ where: { source: testCrawlSource } });
    await prisma.crawlLog.deleteMany({ where: { source: testCrawlSource } });
  });

  describe('1. detectPriceChanges', () => {
    it('phát hiện đúng chiều tăng, giảm và cập nhật timestamp giữa 2 phiên giá', () => {
      const prev = [
        makePrice({ symbol: 'SJC_1L', buyPrice: 88.0, sellPrice: 90.0 }),
        makePrice({ symbol: 'DOJI_HN', buyPrice: 87.8, sellPrice: 89.8 }),
        makePrice({ symbol: 'PNJ_24K', buyPrice: 86.0, sellPrice: 87.5 }),
        makePrice({ symbol: 'SJC_NHAN', buyPrice: 86.5, sellPrice: 88.0 }),
      ];

      const next = [
        makePrice({ symbol: 'SJC_1L', buyPrice: 88.2, sellPrice: 90.4 }), // tăng giá bán -> up
        makePrice({ symbol: 'DOJI_HN', buyPrice: 87.5, sellPrice: 89.5 }), // giảm giá bán -> down
        makePrice({ symbol: 'PNJ_24K', buyPrice: 86.0, sellPrice: 87.5 }), // giữ nguyên -> không xuất hiện
        makePrice({
          symbol: 'SJC_NHAN',
          buyPrice: 86.5,
          sellPrice: 88.0,
          updatedAt: '2026-12-01T05:00:00.000Z',
        }), // chỉ đổi timestamp -> changed
      ];

      const changes = detectPriceChanges(prev, next);
      expect(changes).toEqual({
        SJC_1L: 'up',
        DOJI_HN: 'down',
        SJC_NHAN: 'changed',
      });
    });
  });

  describe('2. computeSnapshotVersion & SSE wire format', () => {
    it('tạo version ổn định khi dữ liệu không đổi và đổi ngay khi giá biến động', () => {
      const prices = [makePrice()];
      const world = makeWorldGold();

      const v1 = computeSnapshotVersion(prices, world);
      const v2 = computeSnapshotVersion([makePrice()], makeWorldGold());
      const v3 = computeSnapshotVersion([makePrice({ sellPrice: 90.8 })], world);
      const v4 = computeSnapshotVersion(prices, makeWorldGold({ xauUsdPrice: 2765.0 }));

      expect(v1).toBe(v2);
      expect(v1).not.toBe(v3);
      expect(v1).not.toBe(v4);
    });

    it('đóng gói đúng định dạng sự kiện và comment chuẩn SSE', () => {
      const eventChunk = formatSseEvent('snapshot', { ok: true }, 'abc123');
      expect(eventChunk).toBe('id: abc123\nevent: snapshot\ndata: {"ok":true}\n\n');
      expect(formatSseComment('ping 123')).toBe(': ping 123\n\n');
    });
  });

  describe('3. In-process Realtime Event Bus', () => {
    it('phát tán snapshot tới tất cả subscriber và dọn sạch khi hủy đăng ký', () => {
      const received: string[] = [];
      const baseCount = getActiveSubscriberCount();

      const unsub1 = subscribeMarketUpdates((snap) => received.push(`sub1:${snap.version}`));
      const unsub2 = subscribeMarketUpdates(() => {
        throw new Error('broken listener');
      });
      const unsub3 = subscribeMarketUpdates((snap) => received.push(`sub3:${snap.version}`));

      expect(getActiveSubscriberCount()).toBe(baseCount + 3);

      const snapshot = makeSnapshot({ version: 'v-bus-1' });
      const notified = publishMarketUpdate(snapshot);

      expect(notified).toBe(2);
      expect(received).toEqual(['sub1:v-bus-1', 'sub3:v-bus-1']);

      unsub1();
      unsub2();
      unsub3();
      expect(getActiveSubscriberCount()).toBe(baseCount);
    });
  });

  describe('4. getRealtimeMarketSnapshot integration', () => {
    it('tổng hợp giá vàng trong nước từ Prisma cùng giá vàng thế giới', async () => {
      const mockWorldFetcher = async (url: string) => {
        if (url.includes('gold-api.com')) {
          return { price: 2810.25 };
        }
        return { rates: { VND: 25480 } };
      };

      const snapshot = await getRealtimeMarketSnapshot({
        bypassWorldCache: true,
        worldFetcher: mockWorldFetcher,
      });

      expect(snapshot.prices.length).toBeGreaterThan(0);
      expect(snapshot.worldGold).not.toBeNull();
      expect(snapshot.worldGold?.isLive).toBe(true);
      expect(snapshot.worldGold?.xauUsdPrice).toBe(2810.25);
      expect(snapshot.version).toHaveLength(16);
      expect(snapshot.serverTime).toBeDefined();
    });
  });

  describe('5. SSE Stream Lifecycle (createMarketSseStream & GET /api/prices/stream)', () => {
    it('gửi retry + snapshot ban đầu, đẩy tức thời khi publishMarketUpdate và dọn sạch khi abort', async () => {
      const controller = new AbortController();
      const baseCount = getActiveSubscriberCount();
      const initialSnap = makeSnapshot({ version: 'v-init' });

      const stream = createMarketSseStream(controller.signal, {
        pollIntervalMs: 60_000,
        heartbeatIntervalMs: 60_000,
        maxLifetimeMs: 60_000,
        retryMs: 2_500,
        getSnapshot: async () => initialSnap,
      });

      const reader = stream.getReader();
      const decoder = new TextDecoder();

      // Đọc retry + snapshot ban đầu
      let collected = '';
      while (!collected.includes('event: snapshot')) {
        const { value, done } = await reader.read();
        if (done) break;
        collected += decoder.decode(value, { stream: true });
      }

      expect(collected).toContain('retry: 2500');
      expect(collected).toContain('id: v-init');
      expect(collected).toContain('event: snapshot');
      expect(getActiveSubscriberCount()).toBe(baseCount + 1);

      // Phát tán cùng version -> không gửi trùng; phát tán version mới -> đẩy ngay lập tức
      publishMarketUpdate(initialSnap);
      const updatedSnap = makeSnapshot({
        prices: [makePrice({ sellPrice: 91.2 })],
        version: 'v-live-2',
      });
      publishMarketUpdate(updatedSnap);

      const { value: pushChunk } = await reader.read();
      const pushedText = decoder.decode(pushChunk);
      expect(pushedText).toContain('id: v-live-2');
      expect(pushedText).toContain('"sellPrice":91.2');

      // Hủy kết nối -> stream đóng gọn và gỡ listener
      controller.abort();
      const finalRead = await reader.read();
      expect(finalRead.done).toBe(true);
      expect(getActiveSubscriberCount()).toBe(baseCount);
    });

    it('endpoint GET /api/prices/stream trả về đúng header text/event-stream', async () => {
      const abortController = new AbortController();
      const req = new NextRequest('http://localhost:3000/api/prices/stream', {
        signal: abortController.signal,
      });

      const response = await streamGetHandler(req);
      expect(response.status).toBe(200);
      expect(response.headers.get('Content-Type')).toContain('text/event-stream');
      expect(response.headers.get('Cache-Control')).toContain('no-cache');

      // Hủy ngay để đóng stream gọn
      abortController.abort();
      await response.body?.cancel();
    });
  });

  describe('6. Crawler Cron đẩy sự kiện thời gian thực ngay sau khi lưu DB', () => {
    it('executeCrawlerCron tự động gọi Event Bus thông báo tới subscriber SSE khi có dữ liệu mới', async () => {
      const receivedSnapshots: RealtimeMarketSnapshot[] = [];
      const unsubscribe = subscribeMarketUpdates((snap) => {
        receivedSnapshots.push(snap);
      });

      try {
        const mockAdapter: IGoldPriceAdapter = {
          source: testCrawlSource,
          fetchPrices: async () => [
            {
              symbol: 'TEST_RT_SJC',
              name: 'Test Realtime Gold',
              buyPrice: 89.1,
              sellPrice: 91.1,
              source: testCrawlSource,
            },
          ],
        };

        const crawler = new CrawlerService([mockAdapter]);
        const secret = getCronSecret();
        const result = await executeCrawlerCron(`Bearer ${secret}`, crawler);

        expect(result.success).toBe(true);
        expect(result.totalSaved).toBe(1);
        expect(receivedSnapshots.length).toBeGreaterThanOrEqual(1);
        expect(
          receivedSnapshots[0].prices.some((p) => p.symbol === 'TEST_RT_SJC')
        ).toBe(true);
      } finally {
        unsubscribe();
      }
    });
  });
});
