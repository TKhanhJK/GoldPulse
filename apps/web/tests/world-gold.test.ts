import { describe, it, expect, beforeEach } from 'vitest';
import {
  calculateWorldGoldConversion,
  fetchWorldGoldSnapshot,
  clearWorldGoldCache,
  TROY_OZ_PER_TAEL,
} from '../lib/world-gold-service';

describe('World Gold (XAU/USD) Conversion & Domestic Premium Tests', () => {
  beforeEach(() => {
    clearWorldGoldCache();
  });

  it('1. Quy đổi chính xác giá XAU/USD sang triệu VNĐ/lượng và tính chênh lệch SJC', () => {
    // 2700 USD/oz * 1.205653027 * 25400 / 1_000_000 = 82.68368... -> 82.68 triệu/lượng
    const expectedConverted = Math.round(((2700 * TROY_OZ_PER_TAEL * 25400) / 1_000_000) * 100) / 100;
    const res = calculateWorldGoldConversion(2700, 25400, 89.5);

    expect(res.convertedVndPerTael).toBe(expectedConverted);
    expect(res.premiumVnd).toBe(Math.round((89.5 - expectedConverted) * 100) / 100);
    expect(res.premiumPercent).toBeGreaterThan(0);
  });

  it('2. Lấy dữ liệu trực tuyến từ fetcher hợp lệ và cache trong 5 phút', async () => {
    let fetchCount = 0;
    const mockFetcher = async (url: string) => {
      fetchCount += 1;
      if (url.includes('gold-api.com')) {
        return { price: 2800.5 };
      }
      return { rates: { VND: 25500 } };
    };

    const t0 = 1_750_000_000_000;
    const first = await fetchWorldGoldSnapshot(91.0, { fetcher: mockFetcher, now: t0 });
    expect(first.isLive).toBe(true);
    expect(first.xauUsdPrice).toBe(2800.5);
    expect(first.usdVndRate).toBe(25500);
    expect(fetchCount).toBe(2);

    // Gọi lại trong vòng 5 phút -> dùng cache, không gọi mạng thêm
    const second = await fetchWorldGoldSnapshot(92.0, { fetcher: mockFetcher, now: t0 + 60_000 });
    expect(second.isLive).toBe(true);
    expect(second.sjcSellPrice).toBe(92.0);
    expect(fetchCount).toBe(2);
  });

  it('3. Minh bạch trả về isLive = false khi nguồn quốc tế ngoại tuyến hoặc timeout', async () => {
    const failingFetcher = async () => {
      throw new Error('Network offline');
    };

    const res = await fetchWorldGoldSnapshot(89.5, { fetcher: failingFetcher, bypassCache: true });
    expect(res.isLive).toBe(false);
    expect(res.source).toContain('ngoại tuyến');
    expect(res.convertedVndPerTael).toBeGreaterThan(0);
  });
});
