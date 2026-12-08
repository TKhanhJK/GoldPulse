import * as cheerio from 'cheerio';
import { IGoldPriceAdapter, ScrapedGoldPrice, normalizePrice } from './base';
import { fetchWithRetry, FetchRetryOptions } from '../utils/http';

const DEFAULT_SJC_URLS = [
  'https://giavang.org/trong-nuoc/sjc/',
  'https://sjc.com.vn/xml/tygiavang.xml',
  'https://sjc.com.vn/giavang/nhan',
];

function classifySjcItem(typeText: string): { symbol: string; name: string } | null {
  const lower = typeText.toLowerCase();
  if (!lower.includes('sjc') && !lower.includes('vàng') && !lower.includes('miếng') && !lower.includes('nhẫn')) {
    return null;
  }

  if (lower.includes('nhẫn') || lower.includes('99,99') || lower.includes('9999')) {
    return {
      symbol: 'SJC_NHAN',
      name: 'Vàng nhẫn SJC 99,99%',
    };
  }

  return {
    symbol: 'SJC_1L',
    name: 'Vàng miếng SJC 1L - 10L',
  };
}

export class SjcAdapter implements IGoldPriceAdapter {
  readonly source = 'SJC';
  private urls: string[];
  private retryOptions?: FetchRetryOptions;

  constructor(urlOrUrls?: string | string[], retryOptions?: FetchRetryOptions) {
    if (Array.isArray(urlOrUrls) && urlOrUrls.length > 0) {
      this.urls = urlOrUrls;
    } else if (typeof urlOrUrls === 'string' && urlOrUrls.trim()) {
      this.urls = [urlOrUrls.trim()];
    } else {
      this.urls = [...DEFAULT_SJC_URLS];
    }
    this.retryOptions = retryOptions;
  }

  /**
   * Bóc tách định dạng XML chính thức từ SJC (<item buy="..." sell="..." type="..."/>)
   */
  public parseXml(xml: string): ScrapedGoldPrice[] {
    const $ = cheerio.load(xml, { xmlMode: true });
    const results: ScrapedGoldPrice[] = [];

    $('item').each((_, el) => {
      const typeText = ($(el).attr('type') || $(el).attr('name') || '').trim();
      const buyText = ($(el).attr('buy') || '').trim();
      const sellText = ($(el).attr('sell') || '').trim();
      const classified = classifySjcItem(typeText);

      if (!classified) return;

      const buyPrice = normalizePrice(buyText);
      const sellPrice = normalizePrice(sellText);

      if (buyPrice > 0 && sellPrice > 0 && !results.some((r) => r.symbol === classified.symbol)) {
        results.push({
          symbol: classified.symbol,
          name: classified.name,
          buyPrice,
          sellPrice,
          source: this.source,
        });
      }
    });

    return results;
  }

  /**
   * Bóc tách định dạng JSON API (nếu endpoint SJC trả về mảng/đối tượng JSON)
   */
  public parseJson(payload: unknown): ScrapedGoldPrice[] {
    const results: ScrapedGoldPrice[] = [];
    const list = Array.isArray(payload)
      ? payload
      : payload && typeof payload === 'object' && Array.isArray((payload as { data?: unknown }).data)
      ? (payload as { data: unknown[] }).data
      : [];

    for (const entry of list) {
      if (!entry || typeof entry !== 'object') continue;
      const item = entry as Record<string, unknown>;
      const typeText = String(item.TypeName ?? item.type ?? item.name ?? '').trim();
      const classified = classifySjcItem(typeText);
      if (!classified) continue;

      const buyPrice = normalizePrice(
        (item.BuyValue ?? item.Buy ?? item.buy ?? '') as string | number
      );
      const sellPrice = normalizePrice(
        (item.SellValue ?? item.Sell ?? item.sell ?? '') as string | number
      );

      if (buyPrice > 0 && sellPrice > 0 && !results.some((r) => r.symbol === classified.symbol)) {
        results.push({
          symbol: classified.symbol,
          name: classified.name,
          buyPrice,
          sellPrice,
          source: this.source,
        });
      }
    }

    return results;
  }

  /**
   * Phương thức tách biệt parse HTML thuần túy để tiện kiểm thử Unit Test độc lập
   */
  public parseHtml(html: string): ScrapedGoldPrice[] {
    const $ = cheerio.load(html);
    const results: ScrapedGoldPrice[] = [];

    $('table tr').each((_, row) => {
      const cols = $(row).find('td');
      if (cols.length >= 3) {
        // Hỗ trợ cả bảng 3 cột [Loại, Mua, Bán] lẫn bảng 4 cột [Khu vực, Loại, Mua, Bán] (giavang.org)
        const offset = cols.length >= 4 ? 1 : 0;
        const typeText = $(cols[offset]).text().trim();
        const buyText = $(cols[offset + 1]).text().trim();
        const sellText = $(cols[offset + 2]).text().trim();

        const classified = classifySjcItem(typeText);
        if (classified) {
          const buyPrice = normalizePrice(buyText);
          const sellPrice = normalizePrice(sellText);

          if (buyPrice >= 50 && sellPrice >= 50 && !results.some((r) => r.symbol === classified.symbol)) {
            results.push({
              symbol: classified.symbol,
              name: classified.name,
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
        // Fallback sang XML/HTML nếu không phải JSON hợp lệ
      }
    }

    if (trimmed.startsWith('<?xml') || trimmed.includes('<ratelist') || trimmed.includes('<item ')) {
      const xmlParsed = this.parseXml(trimmed);
      if (xmlParsed.length > 0) {
        return xmlParsed;
      }
    }

    return this.parseHtml(trimmed);
  }

  async fetchPrices(): Promise<ScrapedGoldPrice[]> {
    const errors: string[] = [];

    for (const targetUrl of this.urls) {
      try {
        const rawData = await fetchWithRetry<unknown>(targetUrl, this.retryOptions);
        const parsed = this.parsePayload(rawData);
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
