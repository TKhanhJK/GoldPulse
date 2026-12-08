import * as cheerio from 'cheerio';
import { IGoldPriceAdapter, ScrapedGoldPrice, normalizePrice } from './base';
import { fetchWithRetry, FetchRetryOptions } from '../utils/http';

const DEFAULT_DOJI_URLS = [
  'https://giavang.org/trong-nuoc/doji/',
  'https://giavang.doji.vn',
];

export class DojiAdapter implements IGoldPriceAdapter {
  readonly source = 'DOJI';
  private urls: string[];
  private retryOptions?: FetchRetryOptions;

  constructor(urlOrUrls?: string | string[], retryOptions?: FetchRetryOptions) {
    if (Array.isArray(urlOrUrls) && urlOrUrls.length > 0) {
      this.urls = urlOrUrls;
    } else if (typeof urlOrUrls === 'string' && urlOrUrls.trim()) {
      this.urls = [urlOrUrls.trim()];
    } else {
      this.urls = [...DEFAULT_DOJI_URLS];
    }
    this.retryOptions = retryOptions;
  }

  public parseHtml(html: string): ScrapedGoldPrice[] {
    const $ = cheerio.load(html);
    const results: ScrapedGoldPrice[] = [];
    let currentRegion = '';

    $('tr').each((_, row) => {
      const cells = $(row).find('th, td');
      const cols = $(row).find('td');
      if (cols.length < 3 && cells.length < 3) return;

      // Bảng giavang.org có cột Khu vực (th/td rowspan) đứng đầu ở dòng bắt đầu mỗi khu vực
      let nameText = '';
      let buyText = '';
      let sellText = '';

      if (cells.length >= 4) {
        currentRegion = $(cells[0]).text().trim().toLowerCase();
        nameText = $(cells[1]).text().trim();
        buyText = $(cells[2]).text().trim();
        sellText = $(cells[3]).text().trim();
      } else {
        const useCols = cols.length >= 3 ? cols : cells;
        nameText = $(useCols[0]).text().trim();
        buyText = $(useCols[1]).text().trim();
        sellText = $(useCols[2]).text().trim();
      }

      const lowerName = nameText.toLowerCase();
      // Bỏ qua các dòng bạc (Bạc DOJI)
      if (lowerName.includes('bạc') || lowerName.includes('silver')) return;

      let symbol: string | null = null;
      let name: string | null = null;

      if (lowerName.includes('hưng thịnh vượng') || lowerName.includes('nhẫn tròn 999')) {
        symbol = 'DOJI_NHAN';
        name = 'Nhẫn Tròn 9999 Hưng Thịnh Vượng';
      } else if (lowerName.includes('hà nội') || (lowerName.includes('doji') && lowerName.includes('hn'))) {
        symbol = 'DOJI_HN';
        name = 'DOJI Hà Nội (Vàng miếng)';
      } else if (lowerName.includes('hồ chí minh') || lowerName.includes('hcm')) {
        symbol = 'DOJI_HCM';
        name = 'DOJI TP.HCM (Vàng miếng)';
      } else if (lowerName.includes('sjc') || lowerName === 'avpl') {
        if (currentRegion.includes('hồ chí minh') || currentRegion.includes('hcm')) {
          symbol = 'DOJI_HCM';
          name = 'DOJI TP.HCM (Vàng miếng)';
        } else if (currentRegion.includes('hà nội') || !results.some((r) => r.symbol === 'DOJI_HN')) {
          symbol = 'DOJI_HN';
          name = 'DOJI Hà Nội (Vàng miếng)';
        }
      }

      if (symbol && name) {
        const buyPrice = normalizePrice(buyText);
        const sellPrice = normalizePrice(sellText);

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
    });

    return results;
  }

  async fetchPrices(): Promise<ScrapedGoldPrice[]> {
    const errors: string[] = [];

    for (const targetUrl of this.urls) {
      try {
        const html = await fetchWithRetry<string>(targetUrl, this.retryOptions);
        const parsed = this.parseHtml(typeof html === 'string' ? html : '');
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
