import axios from 'axios';
import * as cheerio from 'cheerio';
import type { INewsAdapter, ScrapedNewsItem } from './news-base';

export class CafefNewsAdapter implements INewsAdapter {
  readonly source = 'Báo Đầu Tư / CafeF';
  private url: string;

  constructor(url = 'https://cafef.vn/tai-chinh-quoc-te/thi-truong-vang.chn') {
    this.url = url;
  }

  public parseHtml(html: string): ScrapedNewsItem[] {
    const $ = cheerio.load(html);
    const results: ScrapedNewsItem[] = [];

    $('.item-news, .tlitem, article, li').each((_, el) => {
      const titleLink = $(el).find('a').first();
      const title = titleLink.text().trim() || $(el).find('h3').text().trim();
      const href = titleLink.attr('href') || '';
      const summary = $(el).find('p, .sapo').text().trim();

      if (title && (title.toLowerCase().includes('vàng') || title.toLowerCase().includes('sjc') || title.toLowerCase().includes('doji') || title.toLowerCase().includes('nghị định 24'))) {
        let fullUrl = href;
        if (href && !href.startsWith('http')) {
          fullUrl = `https://cafef.vn${href.startsWith('/') ? '' : '/'}${href}`;
        }

        if (title.length > 20 && fullUrl) {
          if (!results.some(r => r.url === fullUrl || r.title === title)) {
            results.push({
              title,
              summary: summary || 'Diễn biến giao dịch giá vàng miếng, vàng nhẫn và các nhận định phân tích từ chuyên gia thị trường.',
              source: this.source,
              url: fullUrl,
              publishedAt: new Date(),
            });
          }
        }
      }
    });

    return results;
  }

  async fetchNews(): Promise<ScrapedNewsItem[]> {
    const response = await axios.get(this.url, {
      timeout: 5000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko)',
      },
    });

    const parsed = this.parseHtml(response.data);
    if (parsed.length === 0) {
      throw new Error(`[${this.source}] Không bóc tách được tin tức hợp lệ từ ${this.url} (cấu trúc HTML có thể đã thay đổi hoặc bị chặn)`);
    }

    return parsed;
  }
}

