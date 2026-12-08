import * as cheerio from 'cheerio';
import { IGoldPriceAdapter, ScrapedGoldPrice, normalizePrice } from './base';
import { fetchWithRetry, FetchRetryOptions } from '../utils/http';

const DEFAULT_PNJ_URLS = [
  'https://edge-api.pnj.io/ecom-frontend/v1/get-gold-price?zone=00',
  'https://giavang.pnj.com.vn',
];

export class PnjAdapter implements IGoldPriceAdapter {
  readonly source = 'PNJ';
  private urls: string[];
  private retryOptions?: FetchRetryOptions;

  constructor(urlOrUrls?: string | string[], retryOptions?: FetchRetryOptions) {
    if (Array.isArray(urlOrUrls) && urlOrUrls.length > 0) {
      this.urls = urlOrUrls;
    } else if (typeof urlOrUrls === 'string' && urlOrUrls.trim()) {
      this.urls = [urlOrUrls.trim()];
    } else {
      this.urls = [...DEFAULT_PNJ_URLS];
    }
    this.retryOptions = retryOptions;
  }

  /**
   * Bóc tách JSON từ API chính thức của PNJ (`edge-api.pnj.io/ecom-frontend/v1/get-gold-price`)
   */
  public parseJson(payload: unknown): ScrapedGoldPrice[] {
    const results: ScrapedGoldPrice[] = [];
    const list =
      payload && typeof payload === 'object' && Array.isArray((payload as { data?: unknown }).data)
        ? (payload as { data: Array<Record<string, unknown>> }).data
        : Array.isArray(payload)
        ? (payload as Array<Record<string, unknown>>)
        : [];

    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      const code = String(item.masp ?? '').toUpperCase().trim();
      const nameRaw = String(item.tensp ?? item.name ?? '').trim();
      const lower = nameRaw.toLowerCase();

      let symbol: string | null = null;
      let name: string | null = null;

      if (code === 'N24K' || lower.includes('nhẫn trơn pnj')) {
        symbol = 'PNJ_24K';
        name = 'Vàng PNJ 24K';
      } else if (code === '24K' || lower.includes('nữ trang 999.9') || lower.includes('trang sức')) {
        symbol = 'PNJ_TRANGSUC';
        name = 'Vàng nữ trang 999.9 PNJ';
      }

      if (!symbol || !name) continue;

      const buyPrice = normalizePrice((item.giamua ?? item.buy ?? '') as string | number);
      const sellPrice = normalizePrice((item.giaban ?? item.sell ?? '') as string | number);

      if (buyPrice >= 50 && sellPrice >= 50 && !results.some((r) => r.symbol === symbol)) {
        results.push({
          symbol,
          name,
          buyPrice,
          sellPrice,
          source: this.source,
        });
      }
    }

    return results;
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

  private parsePayload(data: unknown): ScrapedGoldPrice[] {
    if (typeof data !== 'string') {
      return this.parseJson(data);
    }
    const trimmed = data.trim();
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        return this.parseJson(JSON.parse(trimmed));
      } catch {
        // Fallback sang HTML
      }
    }
    return this.parseHtml(trimmed);
  }

  async fetchPrices(): Promise<ScrapedGoldPrice[]> {
    const errors: string[] = [];

    for (const targetUrl of this.urls) {
      try {
        const raw = await fetchWithRetry<unknown>(targetUrl, this.retryOptions);
        const parsed = this.parsePayload(raw);
        if (parsed.length > 0) {
          return parsed;
        }
        errors.push(`Không bóc tách được dữ liệu giá hợp lệ từ ${targetUrl}`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        errors.push(`${targetUrl}: ${msg}`);
      }
    }

    throw new Error(`[${this.source}] ${errors.join(' | ')}`);
  }
}
