import { describe, it, expect, vi, beforeAll, afterAll, afterEach } from 'vitest';
import axios from 'axios';
import { normalizePrice, IGoldPriceAdapter, ScrapedGoldPrice } from '../src/adapters/base';
import { SjcAdapter } from '../src/adapters/sjc.adapter';
import { DojiAdapter } from '../src/adapters/doji.adapter';
import { PnjAdapter } from '../src/adapters/pnj.adapter';
import { BtmcAdapter } from '../src/adapters/btmc.adapter';
import { CrawlerService } from '../src/crawler.service';
import { prisma } from '@goldpulse/database';

describe('Crawler Engine & Adapter Pattern Tests', () => {
  describe('1. Price Normalization', () => {
    it('nên chuẩn hóa các định dạng chuỗi giá tiền tệ Việt Nam chính xác về triệu VNĐ/lượng', () => {
      expect(normalizePrice('88,500,000')).toBe(88.5);
      expect(normalizePrice('88.500.000')).toBe(88.5);
      expect(normalizePrice('88.5')).toBe(88.5);
      expect(normalizePrice(88.5)).toBe(88.5);
      expect(normalizePrice(88500000)).toBe(88.5);
      expect(normalizePrice('8,850')).toBe(88.5); // 8850 nghìn/chỉ = 88.5 triệu/lượng
      expect(normalizePrice('87.500')).toBe(87.5); // 87500 nghìn/lượng (SJC XML) = 87.5 triệu/lượng
      expect(normalizePrice('')).toBe(0);
      expect(normalizePrice('invalid')).toBe(0);
    });
  });

  describe('2. SJC Adapter HTML Parser', () => {
    it('nên bóc tách bảng HTML SJC chính xác', () => {
      const adapter = new SjcAdapter();
      const mockHtml = `
        <table>
          <tr>
            <td>Vàng SJC 1L - 10L</td>
            <td>87.500.000</td>
            <td>89.500.000</td>
          </tr>
          <tr>
            <td>Vàng nhẫn SJC 99,99% 1 chỉ, 2 chỉ</td>
            <td>86.800.000</td>
            <td>88.200.000</td>
          </tr>
        </table>
      `;

      const results = adapter.parseHtml(mockHtml);
      expect(results).toHaveLength(2);
      expect(results[0].symbol).toBe('SJC_1L');
      expect(results[0].buyPrice).toBe(87.5);
      expect(results[0].sellPrice).toBe(89.5);
      expect(results[0].source).toBe('SJC');

      expect(results[1].symbol).toBe('SJC_NHAN');
      expect(results[1].buyPrice).toBe(86.8);
      expect(results[1].sellPrice).toBe(88.2);
    });
  });

  describe('3. DOJI Adapter HTML Parser', () => {
    it('nên bóc tách bảng HTML DOJI chính xác', () => {
      const adapter = new DojiAdapter();
      const mockHtml = `
        <table>
          <tr>
            <td>DOJI Hà Nội (Vàng miếng)</td>
            <td>87.800.000</td>
            <td>89.800.000</td>
          </tr>
          <tr>
            <td>DOJI TP.Hồ Chí Minh</td>
            <td>87.800.000</td>
            <td>89.800.000</td>
          </tr>
          <tr>
            <td>Nhẫn Tròn 9999 Hưng Thịnh Vượng</td>
            <td>87.200.000</td>
            <td>88.600.000</td>
          </tr>
        </table>
      `;

      const results = adapter.parseHtml(mockHtml);
      expect(results).toHaveLength(3);
      expect(results[0].symbol).toBe('DOJI_HN');
      expect(results[1].symbol).toBe('DOJI_HCM');
      expect(results[2].symbol).toBe('DOJI_NHAN');
    });
  });

  describe('4. PNJ Adapter HTML Parser', () => {
    it('nên bóc tách bảng HTML PNJ chính xác', () => {
      const adapter = new PnjAdapter();
      const mockHtml = `
        <table>
          <tr>
            <td>Vàng PNJ 24K</td>
            <td>87.000.000</td>
            <td>88.400.000</td>
          </tr>
          <tr>
            <td>Vàng nữ trang 999.9 PNJ</td>
            <td>86.700.000</td>
            <td>88.100.000</td>
          </tr>
        </table>
      `;

      const results = adapter.parseHtml(mockHtml);
      expect(results).toHaveLength(2);
      expect(results[0].symbol).toBe('PNJ_24K');
      expect(results[1].symbol).toBe('PNJ_TRANGSUC');
    });
  });

  describe('5. CrawlerService & Fault Tolerance (Khả năng chịu lỗi)', () => {
    beforeAll(async () => {
      await prisma.crawlLog.deleteMany({ where: { source: { in: ['MOCK_SJC', 'MOCK_FAILING'] } } });
      await prisma.goldPrice.deleteMany({ where: { source: 'MOCK_SJC' } });
    });

    afterAll(async () => {
      await prisma.crawlLog.deleteMany({ where: { source: { in: ['MOCK_SJC', 'MOCK_FAILING'] } } });
      await prisma.goldPrice.deleteMany({ where: { source: 'MOCK_SJC' } });
    });

    it('không bị sập tiến trình khi một adapter gặp lỗi mạng hoặc DOM, vẫn lưu trữ các nguồn thành công', async () => {
      // Mock 1 adapter thành công
      const mockSuccessfulAdapter: IGoldPriceAdapter = {
        source: 'MOCK_SJC',
        fetchPrices: async (): Promise<ScrapedGoldPrice[]> => [
          {
            symbol: 'MOCK_SJC_1L',
            name: 'Mock SJC',
            buyPrice: 88.0,
            sellPrice: 90.0,
            source: 'MOCK_SJC',
          },
        ],
      };

      // Mock 1 adapter bị lỗi sập mạng
      const mockFailingAdapter: IGoldPriceAdapter = {
        source: 'MOCK_FAILING',
        fetchPrices: async (): Promise<ScrapedGoldPrice[]> => {
          throw new Error('ETIMEDOUT: Connection failed to remote gold exchange server');
        },
      };

      const service = new CrawlerService([mockSuccessfulAdapter, mockFailingAdapter]);
      const result = await service.crawlAll();

      // Kiểm tra kết quả tổng thể
      expect(result.success).toBe(true);
      expect(result.totalSaved).toBe(1);
      expect(result.logs).toHaveLength(2);

      // Log của adapter thành công
      const successLog = result.logs.find(l => l.source === 'MOCK_SJC');
      expect(successLog?.status).toBe('SUCCESS');
      expect(successLog?.itemsCount).toBe(1);

      // Log của adapter bị lỗi: bắt trọn vẹn lỗi mà không làm throw ra ngoài
      const failingLog = result.logs.find(l => l.source === 'MOCK_FAILING');
      expect(failingLog?.status).toBe('FAILED');
      expect(failingLog?.itemsCount).toBe(0);
      expect(failingLog?.error).toContain('ETIMEDOUT');

      // Xác minh DB thực tế đã ghi nhận
      const savedPrice = await prisma.goldPrice.findFirst({ where: { symbol: 'MOCK_SJC_1L' } });
      expect(savedPrice).not.toBeNull();
      expect(savedPrice?.buyPrice).toBe(88.0);
    });
  });

  describe('6. P0 Data Integrity: Không trả dữ liệu giả khi lỗi mạng/DOM & khử trùng lặp symbol', () => {
    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('DOJI và PNJ parser phải khử trùng lặp symbol trong cùng một bảng HTML', () => {
      const doji = new DojiAdapter();
      const dupDojiHtml = `
        <table>
          <tr><td>DOJI Hà Nội</td><td>88.000.000</td><td>90.000.000</td></tr>
          <tr><td>DOJI Hà Nội (lặp lại)</td><td>88.500.000</td><td>90.500.000</td></tr>
        </table>
      `;
      const dojiRes = doji.parseHtml(dupDojiHtml);
      expect(dojiRes).toHaveLength(1);
      expect(dojiRes[0].buyPrice).toBe(88.0);

      const pnj = new PnjAdapter();
      const dupPnjHtml = `
        <table>
          <tr><td>Vàng PNJ 24K</td><td>87.000.000</td><td>88.400.000</td></tr>
          <tr><td>Vàng PNJ 24K (lặp lại)</td><td>87.200.000</td><td>88.600.000</td></tr>
        </table>
      `;
      const pnjRes = pnj.parseHtml(dupPnjHtml);
      expect(pnjRes).toHaveLength(1);
      expect(pnjRes[0].buyPrice).toBe(87.0);
    });

    it('các adapter giá vàng phải throw lỗi khi mạng lỗi hoặc HTML rỗng thay vì trả giá giả cứng', async () => {
      vi.spyOn(axios, 'get').mockRejectedValue(new Error('Network ECONNREFUSED'));
      await expect(
        new SjcAdapter('https://sjc.com.vn/giavang/nhan', { maxRetries: 0 }).fetchPrices()
      ).rejects.toThrow('Network ECONNREFUSED');

      vi.spyOn(axios, 'get').mockResolvedValue({ data: '<html><body>No table</body></html>' });
      await expect(new DojiAdapter('https://giavang.doji.vn', { maxRetries: 0 }).fetchPrices()).rejects.toThrow('[DOJI]');

      vi.spyOn(axios, 'get').mockResolvedValue({ data: '<html><body>Empty</body></html>' });
      await expect(new PnjAdapter('https://giavang.pnj.com.vn', { maxRetries: 0 }).fetchPrices()).rejects.toThrow('[PNJ]');
    });

    it('SjcAdapter hỗ trợ bóc tách XML/JSON chính thức và tự fallback sang nguồn dự phòng kèm retry', async () => {
      const adapter = new SjcAdapter(
        ['https://sjc.com.vn/xml/tygiavang.xml', 'https://sjc.com.vn/giavang/nhan'],
        { maxRetries: 1, retryDelayMs: 0 }
      );

      // 1. Kiểm thử parseXml
      const sampleXml = `<?xml version="1.0" encoding="utf-8"?>
        <root>
          <ratelist>
            <city name="Hồ Chí Minh">
              <item buy="87.500" sell="89.500" type="Vàng SJC 1L, 10L, 1KG" />
              <item buy="86.800" sell="88.200" type="Vàng nhẫn SJC 99,99% 1 chỉ, 2 chỉ, 5 chỉ" />
            </city>
          </ratelist>
        </root>`;
      const xmlItems = adapter.parseXml(sampleXml);
      expect(xmlItems).toHaveLength(2);
      expect(xmlItems[0]).toMatchObject({ symbol: 'SJC_1L', buyPrice: 87.5, sellPrice: 89.5 });
      expect(xmlItems[1]).toMatchObject({ symbol: 'SJC_NHAN', buyPrice: 86.8, sellPrice: 88.2 });

      // 2. Kiểm thử parseJson
      const jsonItems = adapter.parseJson({
        data: [
          { TypeName: 'Vàng SJC 1L - 10L', BuyValue: 88000000, SellValue: 90000000 },
        ],
      });
      expect(jsonItems).toHaveLength(1);
      expect(jsonItems[0]).toMatchObject({ symbol: 'SJC_1L', buyPrice: 88, sellPrice: 90 });

      // 3. Kiểm thử retry thành công ở lần thử thứ 2 của URL đầu tiên
      const getSpy = vi
        .spyOn(axios, 'get')
        .mockRejectedValueOnce(new Error('ETIMEDOUT transient'))
        .mockResolvedValueOnce({ data: sampleXml });

      const fetched = await adapter.fetchPrices();
      expect(getSpy).toHaveBeenCalledTimes(2);
      expect(fetched).toHaveLength(2);
      expect(fetched[0].symbol).toBe('SJC_1L');
    });

    it('BtmcAdapter bóc tách đúng JSON Bảo Tín Minh Châu và throw khi payload rỗng', async () => {
      const btmc = new BtmcAdapter('http://api.btmc.vn/mock', { maxRetries: 0 });
      const sampleJson = {
        DataList: {
          Data: [
            {
              '@row': '1',
              '@n_1': 'VÀNG MIẾNG SJC (Vàng SJC)',
              '@pb_1': '8750000',
              '@ps_1': '8950000',
            },
            {
              '@row': '2',
              '@n_2': 'VÀNG MIẾNG VRTL (Vàng Rồng Thăng Long)',
              '@pb_2': '8680000',
              '@ps_2': '8830000',
            },
          ],
        },
      };

      const parsed = btmc.parseJson(sampleJson);
      expect(parsed).toHaveLength(2);
      expect(parsed[0]).toMatchObject({ symbol: 'BTMC_SJC', source: 'BTMC' });
      expect(parsed[1]).toMatchObject({ symbol: 'BTMC_NHAN', source: 'BTMC' });

      vi.spyOn(axios, 'get').mockResolvedValueOnce({ data: { DataList: { Data: [] } } });
      await expect(btmc.fetchPrices()).rejects.toThrow('[BTMC]');
    });
  });
});
