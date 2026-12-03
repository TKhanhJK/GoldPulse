import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { prisma } from '@goldpulse/database';
import { CoffeeCrawlerService, ICoffeePriceAdapter } from '@goldpulse/crawler';
import {
  executeCoffeeCrawlerCron,
  getCoffeePriceHistoryData,
  getLatestCoffeePricesData,
} from '../lib/coffee-service';
import {
  calculateWorldCoffeeConversion,
  clearWorldCoffeeCache,
  fetchWorldCoffeeSnapshot,
} from '../lib/world-coffee-service';
import { formatCoffeeDelta, formatCoffeePrice, formatPriceByUnit } from '../lib/formatters';
import { getCronSecret } from '../lib/api-services';
import { GET as getCoffeeLatestRoute } from '../app/api/coffee/latest/route';
import { GET as getCoffeeHistoryRoute } from '../app/api/coffee/history/route';
import { GET as getCoffeeWorldRoute } from '../app/api/coffee/world/route';

describe('Phase 1 Coffee API, World Conversion & Formatters Tests', () => {
  const TEST_SYMBOLS = ['COFFEE_TEST_VN', 'COFFEE_TEST_LDN'];
  const TEST_SOURCE = 'TEST_COFFEE_API';

  beforeAll(async () => {
    await prisma.coffeePrice.deleteMany({ where: { symbol: { in: TEST_SYMBOLS } } });
    await prisma.crawlLog.deleteMany({ where: { source: TEST_SOURCE } });

    const now = Date.now();
    await prisma.coffeePrice.createMany({
      data: [
        {
          symbol: 'COFFEE_TEST_VN',
          name: 'Cà phê Test Tây Nguyên',
          region: 'Đắk Lắk',
          coffeeType: 'ROBUSTA',
          price: 123000,
          unit: 'VND_PER_KG',
          currency: 'VND',
          source: TEST_SOURCE,
          createdAt: new Date(now - 2 * 24 * 60 * 60 * 1000),
        },
        {
          symbol: 'COFFEE_TEST_VN',
          name: 'Cà phê Test Tây Nguyên',
          region: 'Đắk Lắk',
          coffeeType: 'ROBUSTA',
          price: 124500,
          unit: 'VND_PER_KG',
          currency: 'VND',
          source: TEST_SOURCE,
          createdAt: new Date(now - 60 * 60 * 1000),
        },
        {
          symbol: 'COFFEE_TEST_LDN',
          name: 'Robusta London Test',
          region: 'London ICE',
          coffeeType: 'ROBUSTA',
          price: 4850,
          unit: 'USD_PER_TON',
          currency: 'USD',
          source: TEST_SOURCE,
          createdAt: new Date(now - 60 * 60 * 1000),
        },
      ],
    });
  });

  afterAll(async () => {
    await prisma.coffeePrice.deleteMany({ where: { symbol: { in: TEST_SYMBOLS } } });
    await prisma.crawlLog.deleteMany({ where: { source: TEST_SOURCE } });
  });

  beforeEach(() => {
    clearWorldCoffeeCache();
  });

  it('1. getLatestCoffeePricesData tính đúng delta và deltaPercent cho giá cà phê', async () => {
    const res = await getLatestCoffeePricesData();
    expect(res.success).toBe(true);
    const vn = res.data.find((p) => p.symbol === 'COFFEE_TEST_VN');
    expect(vn).toBeDefined();
    expect(vn?.price).toBe(124500);
    expect(vn?.delta).toBe(1500);
    expect(vn?.deltaPercent).toBeCloseTo(1.22, 1);
  });

  it('2. getCoffeePriceHistoryData trả về chuỗi lịch sử tăng dần theo ngày và đúng unit', async () => {
    const hist = await getCoffeePriceHistoryData('COFFEE_TEST_VN', '7d');
    expect(hist.success).toBe(true);
    expect(hist.unit).toBe('VND_PER_KG');
    expect(hist.data.length).toBeGreaterThanOrEqual(2);
    expect(hist.data[hist.data.length - 1].price).toBe(124500);
  });

  it('3. calculateWorldCoffeeConversion quy đổi đúng Robusta USD/tấn & Arabica USc/lb sang VNĐ/kg', () => {
    const calc = calculateWorldCoffeeConversion(4800, 300, 25000, 124000);
    expect(calc.robustaVndPerKg).toBe(120000);
    // 300 cent/lb = 3 USD/lb * 2.20462262 lb/kg * 25000 = ~165347 VND/kg
    expect(calc.arabicaVndPerKg).toBeGreaterThan(165000);
    expect(calc.arabicaVndPerKg).toBeLessThan(166000);
    expect(calc.premiumVnd).toBe(4000);
    expect(calc.premiumPercent).toBeCloseTo(3.33, 1);
  });

  it('4. fetchWorldCoffeeSnapshot hỗ trợ live fetcher và fallback ngoại tuyến minh bạch', async () => {
    const liveSnap = await fetchWorldCoffeeSnapshot(124500, {
      bypassCache: true,
      fetcher: async (url: string) => {
        if (url.includes('RM%3DF')) {
          return { chart: { result: [{ meta: { regularMarketPrice: 4900 } }] } };
        }
        if (url.includes('KC%3DF')) {
          return { chart: { result: [{ meta: { regularMarketPrice: 302.5 } }] } };
        }
        return { rates: { VND: 25400 } };
      },
    });
    expect(liveSnap.isLive).toBe(true);
    expect(liveSnap.robustaUsdPerTon).toBe(4900);
    expect(liveSnap.arabicaUscPerLb).toBe(302.5);

    const offlineSnap = await fetchWorldCoffeeSnapshot(124500, {
      bypassCache: true,
      fetcher: async () => {
        throw new Error('Network blocked');
      },
    });
    expect(offlineSnap.isLive).toBe(false);
    expect(offlineSnap.robustaVndPerKg).toBeGreaterThan(0);
  });

  it('5. API routes /api/coffee/latest, /history và /world phản hồi 200 và kiểm tra đầu vào', async () => {
    const latestRes = await getCoffeeLatestRoute();
    expect(latestRes.status).toBe(200);
    const latestJson = await latestRes.json();
    expect(latestJson.success).toBe(true);

    const histRes = await getCoffeeHistoryRoute(
      new NextRequest('http://localhost:3000/api/coffee/history?symbol=COFFEE_TEST_VN&range=7d')
    );
    expect(histRes.status).toBe(200);
    const histJson = await histRes.json();
    expect(histJson.success).toBe(true);

    const badHistRes = await getCoffeeHistoryRoute(
      new NextRequest('http://localhost:3000/api/coffee/history?symbol=bad!sym')
    );
    expect(badHistRes.status).toBe(400);

    const worldRes = await getCoffeeWorldRoute(
      new NextRequest('http://localhost:3000/api/coffee/world')
    );
    expect(worldRes.status).toBe(200);
  });

  it('6. executeCoffeeCrawlerCron xác thực CRON_SECRET và lưu bản ghi qua mock adapter', async () => {
    await expect(executeCoffeeCrawlerCron('Bearer wrong-token')).rejects.toThrow('UNAUTHORIZED');

    const mockAdapter: ICoffeePriceAdapter = {
      source: TEST_SOURCE,
      fetchPrices: async () => [
        {
          symbol: 'COFFEE_TEST_VN',
          name: 'Cà phê Test Tây Nguyên',
          region: 'Đắk Lắk',
          coffeeType: 'ROBUSTA',
          price: 125200,
          unit: 'VND_PER_KG',
          currency: 'VND',
          source: TEST_SOURCE,
        },
      ],
    };

    const result = await executeCoffeeCrawlerCron(
      `Bearer ${getCronSecret()}`,
      new CoffeeCrawlerService([mockAdapter])
    );
    expect(result.success).toBe(true);
    expect(result.totalSaved).toBe(1);
  });

  it('7. Formatters định dạng chuẩn cho VNĐ/kg, USD/tấn, USc/lb và đa tài sản', () => {
    expect(formatCoffeePrice(124500, 'VND_PER_KG', 'vi')).toContain('124.500');
    expect(formatCoffeePrice(4850, 'USD_PER_TON', 'vi')).toBe('$4,850/tấn');
    expect(formatCoffeePrice(4850, 'USD_PER_TON', 'en')).toBe('$4,850/MT');
    expect(formatCoffeePrice(295.4, 'USC_PER_LB', 'vi')).toBe('295.40 ¢/lb');
    expect(formatCoffeeDelta(800, 'VND_PER_KG')).toBe('+800');
    expect(formatPriceByUnit(89.5, 'MILLION_VND_PER_TAEL', 'vi')).toBe('89.50 tr/lượng');
    expect(formatPriceByUnit(124500, 'VND_PER_KG', 'vi')).toContain('124.500');
  });
});
