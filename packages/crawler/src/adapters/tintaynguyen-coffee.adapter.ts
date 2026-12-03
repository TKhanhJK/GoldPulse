import * as cheerio from 'cheerio';
import {
  ICoffeePriceAdapter,
  ScrapedCoffeePrice,
  classifyVietnameseCoffeeRegion,
  ensureDomesticAverageItem,
  normalizeCoffeeVndPerKg,
} from './coffee-base';
import { fetchWithRetry, FetchRetryOptions } from '../utils/http';

const DEFAULT_TINTAYNGUYEN_URLS = [
  'https://tintaynguyen.com/gia-ca-phe/',
  'https://nongnghiep.vn/gia-ca-phe-hom-nay/',
];

export class TinTayNguyenCoffeeAdapter implements ICoffeePriceAdapter {
  readonly source = 'COFFEE_TINTAYNGUYEN';
  private urls: string[];
  private retryOptions?: FetchRetryOptions;

  constructor(urlOrUrls?: string | string[], retryOptions?: FetchRetryOptions) {
    if (Array.isArray(urlOrUrls) && urlOrUrls.length > 0) {
      this.urls = urlOrUrls;
    } else if (typeof urlOrUrls === 'string' && urlOrUrls.trim()) {
      this.urls = [urlOrUrls.trim()];
    } else {
      this.urls = [...DEFAULT_TINTAYNGUYEN_URLS];
    }
    this.retryOptions = retryOptions;
  }

  /**
   * Bóc tách bảng giá cà phê Tây Nguyên từ nguồn dự phòng TinTayNguyen / Nông Nghiệp
   */
  public parseHtml(html: string): ScrapedCoffeePrice[] {
    const $ = cheerio.load(html);
    const bySymbol = new Map<string, ScrapedCoffeePrice>();

    $('table tr, .price-row, .coffee-row').each((_, row) => {
      const cells = $(row).find('td, th, span, div');
      if (cells.length < 2) return;

      const labelText = $(cells[0]).text().trim();
      const classified = classifyVietnameseCoffeeRegion(labelText);
      if (!classified) return;

      let price = 0;
      for (let idx = 1; idx < cells.length; idx++) {
        const candidate = normalizeCoffeeVndPerKg($(cells[idx]).text().trim());
        if (candidate > 0) {
          price = candidate;
          break;
        }
      }

      if (price > 0 && !bySymbol.has(classified.symbol)) {
        bySymbol.set(classified.symbol, {
          symbol: classified.symbol,
          name: classified.name,
          region: classified.region,
          coffeeType: classified.coffeeType,
          price,
          unit: 'VND_PER_KG',
          currency: 'VND',
          source: this.source,
        });
      }
    });

    return ensureDomesticAverageItem(Array.from(bySymbol.values()), this.source);
  }

  async fetchPrices(): Promise<ScrapedCoffeePrice[]> {
    const errors: string[] = [];

    for (const targetUrl of this.urls) {
      try {
        const html = await fetchWithRetry<string>(targetUrl, this.retryOptions);
        const parsed = this.parseHtml(typeof html === 'string' ? html : '');
        if (parsed.length > 0) {
          return parsed;
        }
        errors.push(`Không bóc tách được giá cà phê từ ${targetUrl}`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        errors.push(`${targetUrl}: ${msg}`);
      }
    }

    throw new Error(`[${this.source}] ${errors.join(' | ')}`);
  }
}
