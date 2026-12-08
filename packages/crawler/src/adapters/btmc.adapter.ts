import * as cheerio from 'cheerio';
import { IGoldPriceAdapter, ScrapedGoldPrice, normalizePrice } from './base';
import { fetchWithRetry, FetchRetryOptions } from '../utils/http';

const DEFAULT_BTMC_URLS = [
  'https://giavang.org/trong-nuoc/bao-tin-minh-chau/',
  'http://api.btmc.vn/api/BTMCAPI/getpricebtmc?key=3kd8ub1llcg9t45hnoh8hmn7t5kc2v',
];

/**
 * Adapter thu thập giá vàng từ Bảo Tín Minh Châu (BTMC) qua nguồn công khai HTML/JSON.
 * Tự động bóc tách Vàng miếng SJC tại BTMC (BTMC_SJC) và Nhẫn tròn trơn Vàng Rồng Thăng Long (BTMC_NHAN).
 */
export class BtmcAdapter implements IGoldPriceAdapter {
  readonly source = 'BTMC';
  private urls: string[];
  private retryOptions?: FetchRetryOptions;

  constructor(urlOrUrls?: string | string[], retryOptions?: FetchRetryOptions) {
    if (Array.isArray(urlOrUrls) && urlOrUrls.length > 0) {
      this.urls = urlOrUrls;
    } else if (typeof urlOrUrls === 'string' && urlOrUrls.trim()) {
      this.urls = [urlOrUrls.trim()];
    } else {
      this.urls = [...DEFAULT_BTMC_URLS];
    }
    this.retryOptions = retryOptions;
  }

  public parseJson(payload: unknown): ScrapedGoldPrice[] {
    const results: ScrapedGoldPrice[] = [];
    if (!payload || typeof payload !== 'object') return results;

    const root = payload as {
      DataList?: { Data?: Array<Record<string, unknown>> };
      data?: Array<Record<string, unknown>>;
    };

    const items = Array.isArray(root.DataList?.Data)
      ? root.DataList!.Data!
      : Array.isArray(root.data)
      ? root.data!
      : Array.isArray(payload)
      ? (payload as Array<Record<string, unknown>>)
      : [];

    for (const rawItem of items) {
      if (!rawItem || typeof rawItem !== 'object') continue;
      const rowNum = String(rawItem['@row'] ?? '');
      const nameRaw = String(
        rawItem[`@n_${rowNum}`] ?? rawItem.name ?? rawItem.Name ?? ''
      ).trim();
      const buyRaw = (rawItem[`@pb_${rowNum}`] ?? rawItem.buy ?? rawItem.Buy ?? '') as
        | string
        | number;
      const sellRaw = (rawItem[`@ps_${rowNum}`] ?? rawItem.sell ?? rawItem.Sell ?? '') as
        | string
        | number;

      if (!nameRaw) continue;
      const lower = nameRaw.toLowerCase();

      let symbol: string | null = null;
      let displayName: string | null = null;

      if (lower.includes('rồng thăng long') || lower.includes('nhẫn tròn trơn') || lower.includes('vrth')) {
        symbol = 'BTMC_NHAN';
        displayName = 'Nhẫn tròn trơn Vàng Rồng Thăng Long (BTMC)';
      } else if (lower.includes('sjc') && (lower.includes('miếng') || lower.includes('vàng'))) {
        symbol = 'BTMC_SJC';
        displayName = 'Vàng miếng SJC tại BTMC';
      }

      if (!symbol || !displayName) continue;

      const buyPrice = normalizePrice(buyRaw);
      const sellPrice = normalizePrice(sellRaw);

      if (buyPrice > 0 && sellPrice > 0 && !results.some((r) => r.symbol === symbol)) {
        results.push({
          symbol,
          name: displayName,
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
    let currentGroup = '';

    $('table tr').each((_, row) => {
      const cells = $(row).find('th, td');
      if (cells.length < 3) return;

      let typeText = '';
      let buyText = '';
      let sellText = '';

      if (cells.length >= 4) {
        currentGroup = $(cells[0]).text().trim().toLowerCase();
        typeText = $(cells[1]).text().trim();
        buyText = $(cells[2]).text().trim();
        sellText = $(cells[3]).text().trim();
      } else {
        typeText = $(cells[0]).text().trim();
        buyText = $(cells[1]).text().trim();
        sellText = $(cells[2]).text().trim();
      }

      const lower = typeText.toLowerCase();
      if (lower.includes('0.1') || lower.includes('đồng xu')) return;

      let symbol: string | null = null;
      let displayName: string | null = null;

      if (lower.includes('nhẫn tròn trơn') || lower.includes('rồng thăng long')) {
        symbol = 'BTMC_NHAN';
        displayName = 'Nhẫn tròn trơn Vàng Rồng Thăng Long (BTMC)';
      } else if (
        (currentGroup.includes('sjc') || lower.includes('sjc')) &&
        (lower.includes('miếng') || lower.includes('vàng'))
      ) {
        symbol = 'BTMC_SJC';
        displayName = 'Vàng miếng SJC tại BTMC';
      }

      if (!symbol || !displayName) return;

      const buyPrice = normalizePrice(buyText);
      const sellPrice = normalizePrice(sellText);

      if (buyPrice >= 50 && sellPrice >= 50 && !results.some((r) => r.symbol === symbol)) {
        results.push({
          symbol,
          name: displayName,
          buyPrice,
          sellPrice,
          source: this.source,
        });
      }
    });

    return results;
  }

  private parsePayload(raw: unknown): ScrapedGoldPrice[] {
    if (typeof raw !== 'string') {
      return this.parseJson(raw);
    }
    const trimmed = raw.trim();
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
