import { IGoldPriceAdapter, ScrapedGoldPrice, normalizePrice } from './base';
import { fetchWithRetry, FetchRetryOptions } from '../utils/http';

const DEFAULT_BTMC_URL =
  'http://api.btmc.vn/api/BTMCAPI/getpricebtmc?key=3kd8ub1llcg9t45hnoh8hmn7t5kc2v';

/**
 * Adapter thu thập giá vàng từ Bảo Tín Minh Châu (BTMC) qua endpoint JSON công khai.
 * Tự động bóc tách Vàng miếng SJC tại BTMC (BTMC_SJC) và Nhẫn tròn trơn Vàng Rồng Thăng Long (BTMC_NHAN).
 */
export class BtmcAdapter implements IGoldPriceAdapter {
  readonly source = 'BTMC';
  private url: string;
  private retryOptions?: FetchRetryOptions;

  constructor(url = DEFAULT_BTMC_URL, retryOptions?: FetchRetryOptions) {
    this.url = url;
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

  async fetchPrices(): Promise<ScrapedGoldPrice[]> {
    const raw = await fetchWithRetry<unknown>(this.url, this.retryOptions);
    const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
    const parsed = this.parseJson(data);

    if (parsed.length === 0) {
      throw new Error(
        `[${this.source}] Không bóc tách được dữ liệu giá hợp lệ từ ${this.url} (cấu trúc API có thể đã thay đổi)`
      );
    }

    return parsed;
  }
}
