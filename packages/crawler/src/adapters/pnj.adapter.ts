import * as cheerio from 'cheerio';
import { IGoldPriceAdapter, ScrapedGoldPrice, normalizePrice } from './base';
import { fetchWithRetry, FetchRetryOptions } from '../utils/http';

export class PnjAdapter implements IGoldPriceAdapter {
  readonly source = 'PNJ';
  private url: string;
  private retryOptions?: FetchRetryOptions;

  constructor(url = 'https://giavang.pnj.com.vn', retryOptions?: FetchRetryOptions) {
    this.url = url;
    this.retryOptions = retryOptions;
  }

  public parseHtml(html: string): ScrapedGoldPrice[] {
    const $ = cheerio.load(html);
    const results: ScrapedGoldPrice[] = [];

    $('tr').each((_, row) => {
      const cols = $(row).find('td');
      if (cols.length >= 3) {
        const typeText = $(cols[0]).text().trim();
        const buyText = $(cols[1]).text().trim();
        const sellText = $(cols[2]).text().trim();
        const lowerType = typeText.toLowerCase();

        let symbol: string | null = null;
        let name: string | null = null;

        if (lowerType.includes('nữ trang') || lowerType.includes('trang sức')) {
          symbol = 'PNJ_TRANGSUC';
          name = 'Vàng nữ trang 999.9 PNJ';
        } else if (lowerType.includes('pnj') || typeText.includes('24K') || typeText.includes('999.9')) {
          symbol = 'PNJ_24K';
          name = 'Vàng PNJ 24K';
        }

        if (symbol && name) {
          const buyPrice = normalizePrice(buyText);
          const sellPrice = normalizePrice(sellText);

          if (buyPrice > 0 && sellPrice > 0 && !results.some((r) => r.symbol === symbol)) {
            results.push({
              symbol,
              name,
              buyPrice,
              sellPrice,
              source: this.source,
            });
          }
        }
      }
    });

    return results;
  }

  async fetchPrices(): Promise<ScrapedGoldPrice[]> {
    const html = await fetchWithRetry<string>(this.url, this.retryOptions);

    const parsed = this.parseHtml(typeof html === 'string' ? html : '');
    if (parsed.length === 0) {
      throw new Error(
        `[${this.source}] Không bóc tách được dữ liệu giá hợp lệ từ ${this.url} (cấu trúc HTML có thể đã thay đổi)`
      );
    }

    return parsed;
  }
}
