import axios from 'axios';
import * as cheerio from 'cheerio';
import { IGoldPriceAdapter, ScrapedGoldPrice, normalizePrice } from './base';

export class DojiAdapter implements IGoldPriceAdapter {
  readonly source = 'DOJI';
  private url: string;

  constructor(url = 'https://giavang.doji.vn') {
    this.url = url;
  }

  public parseHtml(html: string): ScrapedGoldPrice[] {
    const $ = cheerio.load(html);
    const results: ScrapedGoldPrice[] = [];

    $('tr').each((_, row) => {
      const cols = $(row).find('td');
      if (cols.length >= 3) {
        const nameText = $(cols[0]).text().trim();
        const buyText = $(cols[1]).text().trim();
        const sellText = $(cols[2]).text().trim();
        const lowerName = nameText.toLowerCase();

        let symbol: string | null = null;
        let name: string | null = null;

        if (lowerName.includes('hà nội') || (lowerName.includes('doji') && lowerName.includes('hn'))) {
          symbol = 'DOJI_HN';
          name = 'DOJI Hà Nội (Vàng miếng)';
        } else if (lowerName.includes('hồ chí minh') || lowerName.includes('hcm')) {
          symbol = 'DOJI_HCM';
          name = 'DOJI TP.HCM (Vàng miếng)';
        } else if (lowerName.includes('hưng thịnh vượng') || lowerName.includes('nhẫn tròn 9999')) {
          symbol = 'DOJI_NHAN';
          name = 'Nhẫn Tròn 9999 Hưng Thịnh Vượng';
        }

        if (symbol && name) {
          const buyPrice = normalizePrice(buyText);
          const sellPrice = normalizePrice(sellText);

          if (buyPrice > 0 && sellPrice > 0 && !results.some(r => r.symbol === symbol)) {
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
    const response = await axios.get(this.url, {
      timeout: 5000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko)',
      },
    });

    const parsed = this.parseHtml(response.data);
    if (parsed.length === 0) {
      throw new Error(`[${this.source}] Không bóc tách được dữ liệu giá hợp lệ từ ${this.url} (cấu trúc HTML có thể đã thay đổi)`);
    }

    return parsed;
  }
}
