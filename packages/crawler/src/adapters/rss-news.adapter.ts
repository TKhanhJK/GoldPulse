import * as cheerio from 'cheerio';
import type { NewsCategory } from '@goldpulse/types';
import type { INewsAdapter, ScrapedNewsItem } from './news-base';
import { fetchWithRetry, FetchRetryOptions } from '../utils/http';

export interface RssFeedSourceConfig {
  name: string;
  url: string;
}

export const DEFAULT_VIETNAM_RSS_FEEDS: RssFeedSourceConfig[] = [
  { name: 'VnExpress Kinh doanh', url: 'https://vnexpress.net/rss/kinh-doanh.rss' },
  { name: 'Tuổi Trẻ Kinh doanh', url: 'https://tuoitre.vn/rss/kinh-doanh.rss' },
  { name: 'CafeF Thị trường', url: 'https://cafef.vn/thi-truong.rss' },
];

const GOLD_KEYWORD_REGEX =
  /(giá vàng|vàng miếng|vàng nhẫn|\bsjc\b|\bdoji\b|\bpnj\b|\bbtmc\b|\bxau\b|nghị định 24|ngân hàng nhà nước|\bnhnn\b|lãi suất|tỷ giá|\bfed\b|kim loại quý)/i;

const COFFEE_KEYWORD_REGEX =
  /(cà phê|robusta|arabica|tây nguyên|đắk lắk|đắk nông|gia lai|lâm đồng|vicofa|sàn london|xuất khẩu cà phê)/i;

function stripHtmlTags(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Adapter RSS báo chí chính thống Việt Nam (VnExpress, Tuổi Trẻ, CafeF)
 * lấy tin mới nhất theo chuẩn XML RSS 2.0 cho cả Vàng & Cà phê.
 */
export class RssNewsAdapter implements INewsAdapter {
  readonly source = 'RSS Báo chí Chính thống';
  private feeds: RssFeedSourceConfig[];
  private retryOptions?: FetchRetryOptions;

  constructor(feeds?: RssFeedSourceConfig[], retryOptions?: FetchRetryOptions) {
    this.feeds = feeds && feeds.length > 0 ? feeds : DEFAULT_VIETNAM_RSS_FEEDS;
    this.retryOptions = retryOptions;
  }

  public parseRssXml(xml: string, feedName: string): ScrapedNewsItem[] {
    const $ = cheerio.load(xml, { xmlMode: true });
    const results: ScrapedNewsItem[] = [];
    const seenUrls = new Set<string>();

    $('item').each((_, el) => {
      const item = $(el);
      const title = stripHtmlTags(item.find('title').first().text());
      const link = stripHtmlTags(item.find('link').first().text());
      const rawDesc = item.find('description').first().text();
      const summary = stripHtmlTags(rawDesc);
      const rawPubDate = stripHtmlTags(item.find('pubDate').first().text());

      if (!title || !link || title.length < 15) return;
      if (!link.startsWith('http://') && !link.startsWith('https://')) return;
      if (seenUrls.has(link)) return;

      const combined = `${title} ${summary}`;
      const isCoffee = COFFEE_KEYWORD_REGEX.test(combined);
      const isGold = GOLD_KEYWORD_REGEX.test(combined);

      if (!isCoffee && !isGold) return;

      const category: NewsCategory = isCoffee && !isGold ? 'COFFEE' : 'GOLD';
      const parsedDate = rawPubDate ? new Date(rawPubDate) : new Date();
      const publishedAt = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;

      seenUrls.add(link);
      results.push({
        title,
        summary:
          summary.slice(0, 320) ||
          (category === 'COFFEE'
            ? 'Cập nhật diễn biến thị trường cà phê Tây Nguyên và xuất khẩu.'
            : 'Cập nhật diễn biến giá vàng, tỷ giá và chính sách điều hành thị trường.'),
        source: feedName,
        url: link,
        category,
        publishedAt,
      });
    });

    return results;
  }

  async fetchNews(): Promise<ScrapedNewsItem[]> {
    const settled = await Promise.allSettled(
      this.feeds.map(async (feed) => {
        const xml = await fetchWithRetry<string>(feed.url, this.retryOptions);
        return this.parseRssXml(typeof xml === 'string' ? xml : '', feed.name);
      })
    );

    const allItems: ScrapedNewsItem[] = [];
    const seen = new Set<string>();

    for (const res of settled) {
      if (res.status === 'fulfilled') {
        for (const item of res.value) {
          if (!seen.has(item.url)) {
            seen.add(item.url);
            allItems.push(item);
          }
        }
      }
    }

    if (allItems.length === 0) {
      throw new Error(
        `[${this.source}] Không lấy được tin tức Vàng/Cà phê hợp lệ từ các nguồn RSS`
      );
    }

    return allItems.sort(
      (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
    );
  }
}
