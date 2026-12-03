import * as cheerio from 'cheerio';
import type { INewsAdapter, ScrapedNewsItem } from './news-base';
import { fetchWithRetry, FetchRetryOptions } from '../utils/http';
import { parseVietnameseDate } from '../utils/date-parser';

const DEFAULT_COFFEE_NEWS_URLS = [
  'https://giacaphe.com/tin-tuc/',
  'https://cafef.vn/thi-truong/nong-san.chn',
];

const COFFEE_KEYWORDS = [
  'cà phê',
  'ca phe',
  'robusta',
  'arabica',
  'tây nguyên',
  'tay nguyen',
  'đắk lắk',
  'dak lak',
  'vicofa',
  'sàn london',
  'sàn new york',
];

export class CoffeeNewsAdapter implements INewsAdapter {
  readonly source = 'Tin thị trường Cà phê';
  private urls: string[];
  private retryOptions?: FetchRetryOptions;

  constructor(urlOrUrls?: string | string[], retryOptions?: FetchRetryOptions) {
    if (Array.isArray(urlOrUrls) && urlOrUrls.length > 0) {
      this.urls = urlOrUrls;
    } else if (typeof urlOrUrls === 'string' && urlOrUrls.trim()) {
      this.urls = [urlOrUrls.trim()];
    } else {
      this.urls = [...DEFAULT_COFFEE_NEWS_URLS];
    }
    this.retryOptions = retryOptions;
  }

  public parseHtml(html: string, baseOrigin = 'https://giacaphe.com'): ScrapedNewsItem[] {
    const $ = cheerio.load(html);
    const results: ScrapedNewsItem[] = [];

    $('article, .item-news, .post, .tlitem, .news-item, li').each((_, el) => {
      const container = $(el);
      const titleLink = container.find('h2 a, h3 a, a').first();
      const title = (titleLink.text().trim() || container.find('h2, h3').first().text().trim()).replace(
        /\s+/g,
        ' '
      );
      const href = titleLink.attr('href') || '';
      const summary = container.find('p, .sapo, .excerpt, .desc').first().text().trim();

      const timeEl = container.find('time, .time, .date, .publish-date').first();
      const rawDate = timeEl.attr('datetime') || timeEl.attr('title') || timeEl.text().trim();
      const parsedDate = parseVietnameseDate(rawDate) || new Date();

      const lower = `${title} ${summary}`.toLowerCase();
      const isCoffeeArticle = COFFEE_KEYWORDS.some((kw) => lower.includes(kw));

      if (isCoffeeArticle && title.length > 18 && href) {
        let fullUrl = href.trim();
        if (!fullUrl.startsWith('http')) {
          fullUrl = `${baseOrigin.replace(/\/$/, '')}${fullUrl.startsWith('/') ? '' : '/'}${fullUrl}`;
        }

        if (!results.some((r) => r.url === fullUrl || r.title === title)) {
          results.push({
            title,
            summary:
              summary ||
              'Diễn biến giá cà phê nhân xô Tây Nguyên, sàn Robusta London, Arabica New York và tình hình xuất khẩu nông sản.',
            source: this.source,
            url: fullUrl,
            category: 'COFFEE',
            publishedAt: parsedDate,
          });
        }
      }
    });

    return results;
  }

  async fetchNews(): Promise<ScrapedNewsItem[]> {
    const errors: string[] = [];

    for (const targetUrl of this.urls) {
      try {
        const html = await fetchWithRetry<string>(targetUrl, this.retryOptions);
        const origin = new URL(targetUrl).origin;
        const parsed = this.parseHtml(typeof html === 'string' ? html : '', origin);
        if (parsed.length > 0) {
          return parsed;
        }
        errors.push(`Không bóc tách được tin cà phê từ ${targetUrl}`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        errors.push(`${targetUrl}: ${msg}`);
      }
    }

    throw new Error(`[${this.source}] ${errors.join(' | ')}`);
  }
}
