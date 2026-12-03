import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@goldpulse/database';
import {
  classifyVietnameseCoffeeRegion,
  normalizeCoffeeVndPerKg,
  normalizeWorldCoffeePrice,
  ICoffeePriceAdapter,
  ScrapedCoffeePrice,
} from '../src/adapters/coffee-base';
import { GiacapheAdapter } from '../src/adapters/giacaphe.adapter';
import { TinTayNguyenCoffeeAdapter } from '../src/adapters/tintaynguyen-coffee.adapter';
import { WorldCoffeeAdapter } from '../src/adapters/world-coffee.adapter';
import { CoffeeCrawlerService } from '../src/coffee-crawler.service';

describe('Coffee Crawler Engine & Adapters Tests', () => {
  const TEST_SYMBOLS = ['TEST_CF_DAKLAK', 'TEST_CF_LAMDONG', 'TEST_CF_ROBUSTA'];
  const TEST_SOURCES = ['MOCK_CF_PRIMARY', 'MOCK_CF_BACKUP', 'MOCK_CF_FAIL'];

  beforeAll(async () => {
    await prisma.coffeePrice.deleteMany({ where: { symbol: { in: TEST_SYMBOLS } } });
    await prisma.crawlLog.deleteMany({ where: { source: { in: TEST_SOURCES } } });
  });

  afterAll(async () => {
    await prisma.coffeePrice.deleteMany({ where: { symbol: { in: TEST_SYMBOLS } } });
    await prisma.crawlLog.deleteMany({ where: { source: { in: TEST_SOURCES } } });
  });

  describe('1. Chuẩn hóa giá & phân loại vùng cà phê', () => {
    it('nên chuẩn hóa đúng các định dạng VNĐ/kg và loại bỏ số ngoài biên', () => {
      expect(normalizeCoffeeVndPerKg('124,500')).toBe(124500);
      expect(normalizeCoffeeVndPerKg('124.500 đ/kg')).toBe(124500);
      expect(normalizeCoffeeVndPerKg('123.8')).toBe(123800);
      expect(normalizeCoffeeVndPerKg(125000)).toBe(125000);
      expect(normalizeCoffeeVndPerKg('1200')).toBe(0);
      expect(normalizeCoffeeVndPerKg('9999999')).toBe(0);
      expect(normalizeCoffeeVndPerKg('abc')).toBe(0);
    });

    it('nên chuẩn hóa đúng giá sàn quốc tế USD/tấn và USc/lb', () => {
      expect(normalizeWorldCoffeePrice('4,850.5', 'USD_PER_TON')).toBe(4850.5);
      expect(normalizeWorldCoffeePrice(4920, 'USD_PER_TON')).toBe(4920);
      expect(normalizeWorldCoffeePrice(100, 'USD_PER_TON')).toBe(0);
      expect(normalizeWorldCoffeePrice('295.45', 'USC_PER_LB')).toBe(295.45);
      expect(normalizeWorldCoffeePrice(1500, 'USC_PER_LB')).toBe(0);
    });

    it('nên phân loại chính xác các tỉnh Tây Nguyên không phân biệt dấu', () => {
      expect(classifyVietnameseCoffeeRegion('Đắk Lắk')?.symbol).toBe('COFFEE_DAK_LAK');
      expect(classifyVietnameseCoffeeRegion('Lâm Đồng (Di Linh)')?.symbol).toBe('COFFEE_LAM_DONG');
      expect(classifyVietnameseCoffeeRegion('Gia Lai - Pleiku')?.symbol).toBe('COFFEE_GIA_LAI');
      expect(classifyVietnameseCoffeeRegion('Đắk Nông')?.symbol).toBe('COFFEE_DAK_NONG');
      expect(classifyVietnameseCoffeeRegion('Trung bình Tây Nguyên')?.symbol).toBe('COFFEE_VN_AVG');
    });
  });

  describe('2. Giacaphe & TinTayNguyen HTML Parsers', () => {
    it('nên bóc tách bảng giá Tây Nguyên và tự tính trung bình COFFEE_VN_AVG', () => {
      const adapter = new GiacapheAdapter();
      const html = `
        <table>
          <tr><th>Khu vực</th><th>Giá thu mua (VNĐ/kg)</th><th>Thay đổi</th></tr>
          <tr><td>Đắk Lắk</td><td>124,500</td><td>+500</td></tr>
          <tr><td>Lâm Đồng</td><td>123,500</td><td>+400</td></tr>
          <tr><td>Gia Lai</td><td>124,200</td><td>+500</td></tr>
          <tr><td>Đắk Nông</td><td>124,600</td><td>+600</td></tr>
        </table>
      `;

      const parsed = adapter.parseHtml(html);
      expect(parsed.length).toBe(5);
      expect(parsed.some((p) => p.symbol === 'COFFEE_VN_AVG')).toBe(true);
      expect(parsed.find((p) => p.symbol === 'COFFEE_DAK_LAK')?.price).toBe(124500);
      expect(parsed.find((p) => p.symbol === 'COFFEE_LAM_DONG')?.price).toBe(123500);
    });

    it('nên bóc tách dữ liệu từ nguồn dự phòng TinTayNguyen', () => {
      const adapter = new TinTayNguyenCoffeeAdapter();
      const html = `
        <table>
          <tr><td>Đắk Lắk</td><td>125.000</td></tr>
          <tr><td>Gia Lai</td><td>124.800</td></tr>
        </table>
      `;
      const parsed = adapter.parseHtml(html);
      expect(parsed.find((p) => p.symbol === 'COFFEE_DAK_LAK')?.price).toBe(125000);
      expect(parsed.find((p) => p.symbol === 'COFFEE_VN_AVG')?.price).toBe(124900);
    });
  });

  describe('3. WorldCoffeeAdapter (Yahoo Finance Chart API)', () => {
    it('nên trích xuất thành công Robusta London (USD/tấn) và Arabica NY (USc/lb)', async () => {
      const mockFetcher = async (url: string) => {
        if (url.includes('RM%3DF')) {
          return {
            chart: { result: [{ meta: { regularMarketPrice: 4865.5 } }] },
          };
        }
        if (url.includes('KC%3DF')) {
          return {
            chart: { result: [{ meta: { regularMarketPrice: 298.4 } }] },
          };
        }
        throw new Error('Not found');
      };

      const adapter = new WorldCoffeeAdapter({ fetcher: mockFetcher });
      const results = await adapter.fetchPrices();
      expect(results).toHaveLength(2);
      expect(results.find((r) => r.symbol === 'COFFEE_ROBUSTA_LONDON')?.price).toBe(4865.5);
      expect(results.find((r) => r.symbol === 'COFFEE_ARABICA_NY')?.price).toBe(298.4);
    });
  });

  describe('4. CoffeeCrawlerService Fault Tolerance & Deduplication', () => {
    it('nên chống trùng symbol giữa nguồn chính/dự phòng và vẫn lưu khi 1 adapter lỗi', async () => {
      const primaryAdapter: ICoffeePriceAdapter = {
        source: 'MOCK_CF_PRIMARY',
        fetchPrices: async (): Promise<ScrapedCoffeePrice[]> => [
          {
            symbol: 'TEST_CF_DAKLAK',
            name: 'Cà phê Đắk Lắk Test',
            region: 'Đắk Lắk',
            coffeeType: 'ROBUSTA',
            price: 124800,
            unit: 'VND_PER_KG',
            currency: 'VND',
            source: 'MOCK_CF_PRIMARY',
          },
        ],
      };

      const backupAdapter: ICoffeePriceAdapter = {
        source: 'MOCK_CF_BACKUP',
        fetchPrices: async (): Promise<ScrapedCoffeePrice[]> => [
          {
            symbol: 'TEST_CF_DAKLAK', // trùng với primary -> phải bỏ qua
            name: 'Cà phê Đắk Lắk Backup',
            region: 'Đắk Lắk',
            coffeeType: 'ROBUSTA',
            price: 124000,
            unit: 'VND_PER_KG',
            currency: 'VND',
            source: 'MOCK_CF_BACKUP',
          },
          {
            symbol: 'TEST_CF_LAMDONG',
            name: 'Cà phê Lâm Đồng Test',
            region: 'Lâm Đồng',
            coffeeType: 'ROBUSTA',
            price: 123600,
            unit: 'VND_PER_KG',
            currency: 'VND',
            source: 'MOCK_CF_BACKUP',
          },
        ],
      };

      const failingAdapter: ICoffeePriceAdapter = {
        source: 'MOCK_CF_FAIL',
        fetchPrices: async () => {
          throw new Error('Simulated timeout');
        },
      };

      const service = new CoffeeCrawlerService([primaryAdapter, backupAdapter, failingAdapter]);
      const result = await service.crawlAll();

      expect(result.success).toBe(true);
      expect(result.totalSaved).toBe(2);
      expect(result.logs).toHaveLength(3);
      expect(result.logs.find((l) => l.source === 'MOCK_CF_PRIMARY')?.itemsCount).toBe(1);
      expect(result.logs.find((l) => l.source === 'MOCK_CF_BACKUP')?.itemsCount).toBe(1);
      expect(result.logs.find((l) => l.source === 'MOCK_CF_FAIL')?.status).toBe('FAILED');
    });
  });
});
