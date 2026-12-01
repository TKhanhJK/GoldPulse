import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import {
  getLatestPricesData,
  getPriceHistoryData,
  getNewsData,
  executeCrawlerCron,
  executeNewsCrawlerCron,
  getCronSecret,
} from '../lib/api-services';
import { CrawlerService, NewsCrawlerService } from '@goldpulse/crawler';
import { IGoldPriceAdapter, INewsAdapter } from '@goldpulse/types';
import { prisma } from '@goldpulse/database';

describe('RESTful API Services & Logic Integration Tests', () => {
  const createdPriceIds: string[] = [];
  const createdNewsIds: string[] = [];
  const createdCrawlLogSources = ['TEST_CRON_GOLD', 'TEST_CRON_NEWS'];
  const testNewsUrl = `https://test-cron-api.example.com/news-${Date.now()}`;

  beforeAll(async () => {
    const now = Date.now();
    // Seed dữ liệu lịch sử độc lập trong 10 ngày gần nhất để test không phụ thuộc thời điểm chạy db:seed
    for (let daysAgo = 9; daysAgo >= 0; daysAgo--) {
      const createdAt = new Date(now - daysAgo * 24 * 60 * 60 * 1000);
      const sjc = await prisma.goldPrice.create({
        data: {
          symbol: 'SJC_1L',
          name: 'Vàng miếng SJC 1L - 10L',
          source: 'SJC',
          buyPrice: 87.5 + (9 - daysAgo) * 0.1,
          sellPrice: 89.5 + (9 - daysAgo) * 0.1,
          createdAt,
        },
      });
      createdPriceIds.push(sjc.id);

      const doji = await prisma.goldPrice.create({
        data: {
          symbol: 'DOJI_HN',
          name: 'DOJI Hà Nội (Vàng miếng)',
          source: 'DOJI',
          buyPrice: 87.4 + (9 - daysAgo) * 0.1,
          sellPrice: 89.4 + (9 - daysAgo) * 0.1,
          createdAt,
        },
      });
      createdPriceIds.push(doji.id);
    }

    // Đảm bảo luôn có ít nhất 6 tin tức để kiểm thử phân trang
    for (let i = 0; i < 6; i++) {
      const news = await prisma.news.create({
        data: {
          title: `Tin tức kiểm thử phân trang #${i + 1}`,
          summary: 'Nội dung tóm tắt tin tức chính sách thử nghiệm.',
          source: 'TEST_SOURCE',
          url: `https://test-pagination.example.com/article-${Date.now()}-${i}`,
          publishedAt: new Date(now - i * 3600 * 1000),
        },
      });
      createdNewsIds.push(news.id);
    }
  });

  afterAll(async () => {
    if (createdPriceIds.length > 0) {
      await prisma.goldPrice.deleteMany({ where: { id: { in: createdPriceIds } } });
    }
    if (createdNewsIds.length > 0) {
      await prisma.news.deleteMany({ where: { id: { in: createdNewsIds } } });
    }
    await prisma.goldPrice.deleteMany({ where: { source: 'TEST_CRON_GOLD' } });
    await prisma.news.deleteMany({ where: { url: testNewsUrl } });
    await prisma.crawlLog.deleteMany({ where: { source: { in: createdCrawlLogSources } } });
  });

  describe('1. GET /api/prices/latest logic', () => {
    it('nên trả về đầy đủ danh sách giá vàng mới nhất kèm delta và spread chính xác', async () => {
      const response = await getLatestPricesData();

      expect(response.success).toBe(true);
      expect(response.data.length).toBeGreaterThan(0);
      expect(response.updatedAt).toBeDefined();

      const sjc = response.data.find(p => p.symbol === 'SJC_1L');
      expect(sjc).toBeDefined();
      if (sjc) {
        expect(sjc.name).toContain('SJC');
        expect(sjc.buyPrice).toBeGreaterThan(0);
        expect(sjc.sellPrice).toBeGreaterThan(sjc.buyPrice);
        expect(sjc.spread).toBe(Math.round((sjc.sellPrice - sjc.buyPrice) * 100) / 100);
        expect(typeof sjc.deltaBuy).toBe('number');
        expect(typeof sjc.deltaSell).toBe('number');
      }
    });
  });

  describe('2. GET /api/prices/history logic', () => {
    it('nên trả về chuỗi thời gian cho 7 ngày của mã SJC_1L', async () => {
      const response = await getPriceHistoryData('SJC_1L', '7d');

      expect(response.success).toBe(true);
      expect(response.symbol).toBe('SJC_1L');
      expect(response.range).toBe('7d');
      expect(response.data.length).toBeGreaterThanOrEqual(1);

      const firstPoint = response.data[0];
      expect(firstPoint.timestamp).toBeDefined();
      expect(firstPoint.buyPrice).toBeGreaterThan(0);
      expect(firstPoint.sellPrice).toBeGreaterThan(0);
    });

    it('nên hỗ trợ range 30 ngày cho mã DOJI_HN', async () => {
      const response = await getPriceHistoryData('DOJI_HN', '30d');

      expect(response.success).toBe(true);
      expect(response.symbol).toBe('DOJI_HN');
      expect(response.range).toBe('30d');
      expect(response.data.length).toBeGreaterThanOrEqual(7);
    });
  });

  describe('3. GET /api/news logic & pagination', () => {
    it('nên trả về dữ liệu tin tức kèm metadata phân trang', async () => {
      const page1 = await getNewsData(1, 3);

      expect(page1.success).toBe(true);
      expect(page1.pagination.page).toBe(1);
      expect(page1.pagination.limit).toBe(3);
      expect(page1.pagination.totalItems).toBeGreaterThanOrEqual(6);
      expect(page1.pagination.totalPages).toBeGreaterThanOrEqual(2);
      expect(page1.data.length).toBeLessThanOrEqual(3);

      // Kiểm tra sắp xếp theo thời gian công bố giảm dần
      if (page1.data.length > 1) {
        const time0 = new Date(page1.data[0].publishedAt).getTime();
        const time1 = new Date(page1.data[1].publishedAt).getTime();
        expect(time0).toBeGreaterThanOrEqual(time1);
      }

      // Kiểm tra danh sách nguồn và bộ lọc theo nguồn + từ khóa tìm kiếm
      expect(Array.isArray(page1.sources)).toBe(true);
      expect(page1.sources).toContain('TEST_SOURCE');

      const filteredBySource = await getNewsData(1, 10, { source: 'TEST_SOURCE', query: 'phân trang #1' });
      expect(filteredBySource.success).toBe(true);
      expect(filteredBySource.data.length).toBeGreaterThanOrEqual(1);
      expect(filteredBySource.data.every((item) => item.source === 'TEST_SOURCE')).toBe(true);
    });
  });

  describe('4. GET /api/cron/crawl security and execution', () => {
    const originalEnv = { ...process.env };

    afterEach(() => {
      process.env = { ...originalEnv };
    });

    it('nên từ chối khi không có token Authorization hoặc token sai', async () => {
      await expect(executeCrawlerCron(null)).rejects.toThrow('UNAUTHORIZED');
      await expect(executeCrawlerCron('Bearer sai_mat_ma_123')).rejects.toThrow('UNAUTHORIZED');
    });

    it('phải throw lỗi CRITICAL SECURITY ERROR nếu thiếu CRON_SECRET ở production', () => {
      (process.env as Record<string, string | undefined>).NODE_ENV = 'production';
      delete process.env.CRON_SECRET;
      expect(() => getCronSecret()).toThrow('CRITICAL SECURITY ERROR');
    });

    it('nên thực thi thành công khi có đúng CRON_SECRET với mock adapter', async () => {
      const mockAdapter: IGoldPriceAdapter = {
        source: 'TEST_CRON_GOLD',
        fetchPrices: async () => [
          {
            symbol: 'TEST_CRON_SJC',
            name: 'Mock Gold Cron',
            buyPrice: 88.0,
            sellPrice: 90.0,
            source: 'TEST_CRON_GOLD',
          },
        ],
      };
      const crawler = new CrawlerService([mockAdapter]);
      const validSecret = getCronSecret();
      const result = await executeCrawlerCron(`Bearer ${validSecret}`, crawler);

      expect(result.success).toBe(true);
      expect(result.totalSaved).toBe(1);
      expect(result.logs).toHaveLength(1);
      expect(result.logs[0].status).toBe('SUCCESS');
    });
  });

  describe('5. GET /api/cron/crawl-news security and execution', () => {
    it('nên từ chối khi không có token Authorization hoặc token sai', async () => {
      await expect(executeNewsCrawlerCron(null)).rejects.toThrow('UNAUTHORIZED');
      await expect(executeNewsCrawlerCron('Bearer sai_token_tin_tuc')).rejects.toThrow('UNAUTHORIZED');
    });

    it('nên thực thi crawl tin tức thành công khi có đúng CRON_SECRET với mock adapter', async () => {
      const mockNewsAdapter: INewsAdapter = {
        source: 'TEST_CRON_NEWS',
        fetchNews: async () => [
          {
            title: 'Bản tin chính sách thử nghiệm cron news',
            summary: 'Tóm tắt bản tin thử nghiệm.',
            source: 'TEST_CRON_NEWS',
            url: testNewsUrl,
            publishedAt: new Date(),
          },
        ],
      };
      const newsCrawler = new NewsCrawlerService([mockNewsAdapter]);
      const validSecret = getCronSecret();
      const result = await executeNewsCrawlerCron(`Bearer ${validSecret}`, newsCrawler);

      expect(result.success).toBe(true);
      expect(result.totalSaved).toBe(1);
      expect(result.totalSkipped).toBe(0);
      expect(result.logs).toHaveLength(1);
    });
  });
});
