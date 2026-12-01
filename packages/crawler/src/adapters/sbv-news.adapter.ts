import * as cheerio from 'cheerio';
import type { INewsAdapter, ScrapedNewsItem } from './news-base';
import { fetchWithRetry, FetchRetryOptions } from '../utils/http';
import { parseVietnameseDate } from '../utils/date-parser';

export class SbvNewsAdapter implements INewsAdapter {
  readonly source = 'Ngân hàng Nhà nước';
  private url: string;
  private retryOptions?: FetchRetryOptions;

  constructor(
    url = 'https://sbv.gov.vn/webcenter/portal/vi/menu/trangchu/ttsk/hdca',
    retryOptions?: FetchRetryOptions
  ) {
    this.url = url;
    this.retryOptions = retryOptions;
  }

  /**
   * Tách biệt logic parse HTML để phục vụ kiểm thử Unit Test độc lập
   */
  public parseHtml(html: string): ScrapedNewsItem[] {
    const $ = cheerio.load(html);
    const results: ScrapedNewsItem[] = [];

    $('.news-item, .item-news, article, tr, li').each((_, el) => {
      const container = $(el);
      const titleLink = container.find('a').first();
      const title = titleLink.text().trim() || container.find('h3, h4, .title').text().trim();
      const href = titleLink.attr('href') || '';
      const summary = container.find('p, .summary, .desc').text().trim();

      const timeEl = container.find('time, .date, .time, .publish-date, .created-date, .news-date').first();
      const rawDate = timeEl.attr('datetime') || timeEl.text().trim();
      const parsedDate = parseVietnameseDate(rawDate) || new Date();

      const lowerTitle = title.toLowerCase();
      if (
        title &&
        (lowerTitle.includes('vàng') ||
          lowerTitle.includes('tiền tệ') ||
          lowerTitle.includes('ngoại hối') ||
          lowerTitle.includes('nghị định'))
      ) {
        let fullUrl = href;
        if (href && !href.startsWith('http')) {
          fullUrl = `https://sbv.gov.vn${href.startsWith('/') ? '' : '/'}${href}`;
        }

        if (title.length > 15 && fullUrl) {
          if (!results.some((r) => r.url === fullUrl || r.title === title)) {
            results.push({
              title,
              summary: summary || 'Thông báo chính thức từ Ngân hàng Nhà nước Việt Nam về điều hành thị trường.',
              source: this.source,
              url: fullUrl,
              publishedAt: parsedDate,
            });
          }
        }
      }
    });

    return results;
  }

  async fetchNews(): Promise<ScrapedNewsItem[]> {
    const html = await fetchWithRetry<string>(this.url, this.retryOptions);

    const parsed = this.parseHtml(typeof html === 'string' ? html : '');
    if (parsed.length === 0) {
      throw new Error(
        `[${this.source}] Không bóc tách được tin tức hợp lệ từ ${this.url} (cấu trúc HTML có thể đã thay đổi hoặc bị chặn)`
      );
    }

    return parsed;
  }
}
