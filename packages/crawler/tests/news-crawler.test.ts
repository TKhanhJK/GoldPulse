import { describe, it, expect, vi, beforeAll, afterAll, afterEach } from 'vitest';
import axios from 'axios';
import { SbvNewsAdapter } from '../src/adapters/sbv-news.adapter';
import { CafefNewsAdapter } from '../src/adapters/cafef-news.adapter';
import { NewsCrawlerService } from '../src/news-crawler.service';
import { INewsAdapter, ScrapedNewsItem } from '../src/adapters/news-base';
import { parseVietnameseDate } from '../src/utils/date-parser';
import { prisma } from '@goldpulse/database';

describe('News Crawler Engine & Deduplication Tests', () => {
  beforeAll(async () => {
    await prisma.news.deleteMany({
      where: { url: { contains: 'test-mock' } },
    });
    await prisma.crawlLog.deleteMany({
      where: { source: { in: ['MOCK_NEWS', 'MOCK_FAILING_NEWS'] } },
    });
  });

  afterAll(async () => {
    await prisma.news.deleteMany({
      where: { url: { contains: 'test-mock' } },
    });
    await prisma.crawlLog.deleteMany({
      where: { source: { in: ['MOCK_NEWS', 'MOCK_FAILING_NEWS'] } },
    });
  });

  describe('1. SBV News HTML Parser', () => {
    it('nên bóc tách thông báo văn bản từ SBV chính xác', () => {
      const adapter = new SbvNewsAdapter();
      const mockHtml = `
        <div class="news-item">
          <a href="/tin-tuc/thanh-tra-vang">Thanh tra hoạt động kinh doanh vàng miếng năm 2026</a>
          <p class="desc">NHNN tiếp tục tăng cường quản lý nhà nước về thị trường vàng.</p>
        </div>
      `;

      const results = adapter.parseHtml(mockHtml);
      expect(results.length).toBeGreaterThanOrEqual(1);
      expect(results[0].title).toContain('Thanh tra hoạt động');
      expect(results[0].url).toContain('https://sbv.gov.vn/tin-tuc/thanh-tra-vang');
    });
  });

  describe('2. CafeF News HTML Parser', () => {
    it('nên bóc tách tin tức thị trường vàng từ CafeF chính xác', () => {
      const adapter = new CafefNewsAdapter();
      const mockHtml = `
        <div class="item-news">
          <a href="/gia-vang-sjc-tang-manh.chn">Giá vàng miếng SJC tăng vọt trở lại đỉnh 90 triệu đồng</a>
          <p class="sapo">Nhu cầu mua vàng nhẫn và vàng miếng tăng đột biến trong phiên sáng nay.</p>
        </div>
      `;

      const results = adapter.parseHtml(mockHtml);
      expect(results.length).toBeGreaterThanOrEqual(1);
      expect(results[0].title).toContain('Giá vàng miếng SJC');
      expect(results[0].url).toContain('https://cafef.vn/gia-vang-sjc-tang-manh.chn');
    });
  });

  describe('3. NewsCrawlerService & Deduplication (Chống trùng lặp)', () => {
    it('nên chỉ lưu bài viết mới và bỏ qua (skip) bài viết đã tồn tại', async () => {
      const mockAdapter: INewsAdapter = {
        source: 'MOCK_NEWS',
        fetchNews: async (): Promise<ScrapedNewsItem[]> => [
          {
            title: 'Bài viết test kiểm tra chống trùng lặp dữ liệu',
            summary: 'Tóm tắt bài viết test',
            source: 'MOCK_NEWS',
            url: 'https://test-mock.example.com/bai-viet-1',
            publishedAt: new Date(),
          },
        ],
      };

      const service = new NewsCrawlerService([mockAdapter]);

      // Lần chạy 1: Bài viết mới hoàn toàn -> phải được lưu
      const run1 = await service.crawlAllNews();
      expect(run1.success).toBe(true);
      expect(run1.totalSaved).toBe(1);
      expect(run1.totalSkipped).toBe(0);

      // Lần chạy 2: Cùng URL -> phải bị bỏ qua (Deduplication)
      const run2 = await service.crawlAllNews();
      expect(run2.success).toBe(true);
      expect(run2.totalSaved).toBe(0);
      expect(run2.totalSkipped).toBe(1);
    });

    it('không bị sập khi một news adapter gặp sự cố mạng (Fault Tolerance)', async () => {
      const mockSuccessAdapter: INewsAdapter = {
        source: 'MOCK_NEWS',
        fetchNews: async (): Promise<ScrapedNewsItem[]> => [
          {
            title: 'Bài viết số 2 sau sự cố mạng',
            summary: 'Tóm tắt bài 2',
            source: 'MOCK_NEWS',
            url: 'https://test-mock.example.com/bai-viet-2',
            publishedAt: new Date(),
          },
        ],
      };

      const mockFailingAdapter: INewsAdapter = {
        source: 'MOCK_FAILING_NEWS',
        fetchNews: async (): Promise<ScrapedNewsItem[]> => {
          throw new Error('Connection refused: remote news server 503');
        },
      };

      const service = new NewsCrawlerService([mockSuccessAdapter, mockFailingAdapter]);
      const result = await service.crawlAllNews();

      expect(result.success).toBe(true);
      expect(result.totalSaved).toBe(1);
      expect(result.logs.some(l => l.source === 'MOCK_FAILING_NEWS' && l.status === 'FAILED')).toBe(true);
    });
  });

  describe('4. P0 Data Integrity: News adapters phải throw lỗi thay vì trả bài viết cứng', () => {
    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('SBV và CafeF adapter phải throw khi request lỗi hoặc không bóc tách được bài viết', async () => {
      vi.spyOn(axios, 'get').mockRejectedValue(new Error('ETIMEDOUT SBV'));
      await expect(
        new SbvNewsAdapter('https://sbv.gov.vn/test', { maxRetries: 0 }).fetchNews()
      ).rejects.toThrow('ETIMEDOUT SBV');

      vi.spyOn(axios, 'get').mockResolvedValue({ data: '<html><body>Captcha page</body></html>' });
      await expect(
        new CafefNewsAdapter('https://cafef.vn/test', { maxRetries: 0 }).fetchNews()
      ).rejects.toThrow('Báo Đầu Tư / CafeF');
    });

    it('Bóc tách chính xác ngày xuất bản tiếng Việt (publishedAt) từ bài báo SBV và CafeF', () => {
      expect(parseVietnameseDate('20/09/2026 08:30')?.toISOString()).toBe('2026-09-20T01:30:00.000Z');
      expect(parseVietnameseDate('14:45 18/09/2026')?.toISOString()).toBe('2026-09-18T07:45:00.000Z');
      expect(parseVietnameseDate('31/02/2026')).toBeNull();

      const sbvHtml = `
        <div class="news-item">
          <a href="/tin-tuc/nghi-dinh-vang">Ngân hàng Nhà nước ban hành hướng dẫn mới về thị trường vàng</a>
          <span class="date">20/09/2026 08:30</span>
          <p class="desc">Nội dung hướng dẫn chi tiết.</p>
        </div>
      `;
      const sbvItems = new SbvNewsAdapter().parseHtml(sbvHtml);
      expect(sbvItems).toHaveLength(1);
      expect(new Date(sbvItems[0].publishedAt).toISOString()).toBe('2026-09-20T01:30:00.000Z');

      const cafefHtml = `
        <article>
          <a href="/gia-vang-sjc-bien-dong.chn">Giá vàng miếng SJC biến động mạnh sau phiên đấu thầu mới</a>
          <time datetime="2026-09-19T09:15:00+07:00">19/09/2026</time>
          <p class="sapo">Diễn biến thị trường sáng nay.</p>
        </article>
      `;
      const cafefItems = new CafefNewsAdapter().parseHtml(cafefHtml);
      expect(cafefItems).toHaveLength(1);
      expect(new Date(cafefItems[0].publishedAt).toISOString()).toBe('2026-09-19T02:15:00.000Z');
    });

    it('P2 DB Unique Constraint: ngăn chặn bản ghi News trùng URL ở tầng cơ sở dữ liệu', async () => {
      const dupUrl = `https://test-mock.example.com/unique-constraint-${Date.now()}`;
      await prisma.news.create({
        data: {
          title: 'Tin kiểm thử unique URL #1',
          summary: 'Tóm tắt 1',
          source: 'MOCK_NEWS',
          url: dupUrl,
          publishedAt: new Date(),
        },
      });

      await expect(
        prisma.news.create({
          data: {
            title: 'Tin kiểm thử unique URL #2',
            summary: 'Tóm tắt 2',
            source: 'MOCK_NEWS',
            url: dupUrl,
            publishedAt: new Date(),
          },
        })
      ).rejects.toThrow();
    });
  });
});

