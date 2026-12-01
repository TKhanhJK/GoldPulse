import * as cheerio from 'cheerio';
import type { INewsAdapter, ScrapedNewsItem } from './news-base';
import { fetchWithRetry, FetchRetryOptions } from '../utils/http';
import { parseVietnameseDate } from '../utils/date-parser';

export class CafefNewsAdapter implements INewsAdapter {
  readonly source = 'Báo Đầu Tư / CafeF';
  private url: string;
  private retryOptions?: FetchRetryOptions;

  constructor(
    url = 'https://cafef.vn/tai-chinh-quoc-te/thi-truong-vang.chn',
    retryOptions?: FetchRetryOptions
  ) {
    this.url = url;
    this.retryOptions = retryOptions;
  }

  public parseHtml(html: string): ScrapedNewsItem[] {
    const $ = cheerio.load(html);
    const results: ScrapedNewsItem[] = [];

    $('.item-news, .tlitem, article, li').each((_, el) => {
      const container = $(el);
      const titleLink = container.find('a').first();
      const title = titleLink.text().trim() || container.find('h3').text().trim();
      const href = titleLink.attr('href') || '';
      const summary = container.find('p, .sapo').text().trim();

      const timeEl = container
        .find('time, .time, .time-ago, .date, .publish-date, span[data-role="publishdate"]')
        .first();
      const rawDate = timeEl.attr('datetime') || timeEl.attr('title') || timeEl.text().trim();
      const parsedDate = parseVietnameseDate(rawDate) || new Date();

      const lowerTitle = title.toLowerCase();
      if (
        title &&
        (lowerTitle.includes('vàng') ||
          lowerTitle.includes('sjc') ||
          lowerTitle.includes('doji') ||
          lowerTitle.includes('nghị định 24'))
      ) {
        let fullUrl = href;
        if (href && !href.startsWith('http')) {
          fullUrl = `https://cafef.vn${href.startsWith('/') ? '' : '/'}${href}`;
        }

        if (title.length > 20 && fullUrl) {
          if (!results.some((r) => r.url === fullUrl || r.title === title)) {
            results.push({
              title,
              summary:
                summary ||
                'Diễn biến giao dịch giá vàng miếng, vàng nhẫn và các nhận định phân tích từ chuyên gia thị trường.',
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
