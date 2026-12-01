import axios from 'axios';
import * as cheerio from 'cheerio';
import type { INewsAdapter, ScrapedNewsItem } from './news-base';

export class SbvNewsAdapter implements INewsAdapter {
  readonly source = 'Ngân hàng Nhà nước';
  private url: string;

  constructor(url = 'https://sbv.gov.vn/webcenter/portal/vi/menu/trangchu/ttsk/hdca') {
    this.url = url;
  }

  /**
   * Tách biệt logic parse HTML để phục vụ kiểm thử Unit Test độc lập
   */
  public parseHtml(html: string): ScrapedNewsItem[] {
    const $ = cheerio.load(html);
    const results: ScrapedNewsItem[] = [];

    // Tìm các thẻ tin tức trong trang SBV
    $('.news-item, .item-news, article, tr, li').each((_, el) => {
      const titleLink = $(el).find('a').first();
      const title = titleLink.text().trim() || $(el).find('h3, h4, .title').text().trim();
      const href = titleLink.attr('href') || '';
      const summary = $(el).find('p, .summary, .desc').text().trim();

      if (title && (title.toLowerCase().includes('vàng') || title.toLowerCase().includes('tiền tệ') || title.toLowerCase().includes('ngoại hối') || title.toLowerCase().includes('nghị định'))) {
        let fullUrl = href;
        if (href && !href.startsWith('http')) {
          fullUrl = `https://sbv.gov.vn${href.startsWith('/') ? '' : '/'}${href}`;
        }

        if (title.length > 15 && fullUrl) {
          if (!results.some(r => r.url === fullUrl || r.title === title)) {
            results.push({
              title,
              summary: summary || 'Thông báo chính thức từ Ngân hàng Nhà nước Việt Nam về điều hành thị trường.',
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

