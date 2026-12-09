import { describe, it, expect, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { prisma } from '@goldpulse/database';
import {
  computeDailyOhlc,
  runDailyRollupAndRetention,
} from '../lib/retention-service';
import { POST as postRetentionCron } from '../app/api/cron/retention/route';

describe('Daily OHLC Rollup & Time-Series Retention Tests', () => {
  const testGoldSymbol = `TEST_RET_GOLD_${Date.now()}`;
  const testCoffeeSymbol = `TEST_RET_COFFEE_${Date.now()}`;

  afterEach(async () => {
    await prisma.goldPrice.deleteMany({ where: { symbol: testGoldSymbol } });
    await prisma.coffeePrice.deleteMany({ where: { symbol: testCoffeeSymbol } });
    await prisma.dailyPriceRollup.deleteMany({
      where: { symbol: { in: [testGoldSymbol, testCoffeeSymbol] } },
    });
  });

  it('computeDailyOhlc tính chính xác Open/High/Low/Close và giữ lại bản ghi cuối ngày', () => {
    const ohlc = computeDailyOhlc([
      { id: 'r2', buyPrice: 89.5, sellPrice: 91.5, createdAt: new Date('2026-01-10T09:00:00Z') },
      { id: 'r1', buyPrice: 88.0, sellPrice: 90.0, createdAt: new Date('2026-01-10T02:00:00Z') },
      { id: 'r3', buyPrice: 89.0, sellPrice: 91.0, createdAt: new Date('2026-01-10T15:00:00Z') },
    ]);

    expect(ohlc.openBuy).toBe(88.0);
    expect(ohlc.highBuy).toBe(89.5);
    expect(ohlc.lowBuy).toBe(88.0);
    expect(ohlc.closeBuy).toBe(89.0);
    expect(ohlc.openSell).toBe(90.0);
    expect(ohlc.highSell).toBe(91.5);
    expect(ohlc.lowSell).toBe(90.0);
    expect(ohlc.closeSell).toBe(91.0);
    expect(ohlc.sampleCount).toBe(3);
    expect(ohlc.keepRowId).toBe('r3');
    expect(ohlc.redundantRowIds).toEqual(['r1', 'r2']);
  });

  it('runDailyRollupAndRetention hỗ trợ dryRun, tổng hợp OHLC và nén bản ghi cũ > 90 ngày nhưng giữ nguyên dữ liệu mới', async () => {
    const now = new Date('2026-12-09T12:00:00Z');
    const oldDay = '2026-06-15';

    // 3 mẫu cũ (>90 ngày) trong cùng ngày cho Gold + 1 mẫu mới
    await prisma.goldPrice.createMany({
      data: [
        {
          symbol: testGoldSymbol,
          name: 'Test Gold',
          buyPrice: 84.0,
          sellPrice: 86.0,
          source: 'SJC',
          createdAt: new Date(`${oldDay}T02:00:00Z`),
        },
        {
          symbol: testGoldSymbol,
          name: 'Test Gold',
          buyPrice: 86.0,
          sellPrice: 88.5,
          source: 'SJC',
          createdAt: new Date(`${oldDay}T08:00:00Z`),
        },
        {
          symbol: testGoldSymbol,
          name: 'Test Gold',
          buyPrice: 85.2,
          sellPrice: 87.2,
          source: 'SJC',
          createdAt: new Date(`${oldDay}T14:00:00Z`),
        },
        {
          symbol: testGoldSymbol,
          name: 'Test Gold',
          buyPrice: 90.0,
          sellPrice: 92.0,
          source: 'SJC',
          createdAt: new Date('2026-12-08T10:00:00Z'),
        },
      ],
    });

    // 2 mẫu cũ (>90 ngày) cho Coffee
    await prisma.coffeePrice.createMany({
      data: [
        {
          symbol: testCoffeeSymbol,
          name: 'Test Coffee',
          region: 'Đắk Lắk',
          coffeeType: 'ROBUSTA',
          price: 118000,
          unit: 'VND_PER_KG',
          currency: 'VND',
          source: 'GIACAPHE',
          createdAt: new Date(`${oldDay}T03:00:00Z`),
        },
        {
          symbol: testCoffeeSymbol,
          name: 'Test Coffee',
          region: 'Đắk Lắk',
          coffeeType: 'ROBUSTA',
          price: 121500,
          unit: 'VND_PER_KG',
          currency: 'VND',
          source: 'GIACAPHE',
          createdAt: new Date(`${oldDay}T11:00:00Z`),
        },
      ],
    });

    // Dry-run không xóa dữ liệu thật
    const dryRes = await runDailyRollupAndRetention({
      retentionDays: 90,
      dryRun: true,
      now,
    });
    expect(dryRes.dryRun).toBe(true);
    expect(dryRes.gold.prunedRows).toBeGreaterThanOrEqual(2);
    expect(await prisma.goldPrice.count({ where: { symbol: testGoldSymbol } })).toBe(4);

    // Chạy thật -> upsert OHLC và nén còn 1 bản ghi cuối ngày + 1 bản ghi mới = 2 bản ghi Gold
    const realRes = await runDailyRollupAndRetention({
      retentionDays: 90,
      dryRun: false,
      now,
    });
    expect(realRes.dryRun).toBe(false);
    expect(await prisma.goldPrice.count({ where: { symbol: testGoldSymbol } })).toBe(2);
    expect(await prisma.coffeePrice.count({ where: { symbol: testCoffeeSymbol } })).toBe(1);

    const goldRollup = await prisma.dailyPriceRollup.findUnique({
      where: { symbol_dateKey: { symbol: testGoldSymbol, dateKey: oldDay } },
    });
    expect(goldRollup).not.toBeNull();
    expect(goldRollup?.openSell).toBe(86.0);
    expect(goldRollup?.highSell).toBe(88.5);
    expect(goldRollup?.lowSell).toBe(86.0);
    expect(goldRollup?.closeSell).toBe(87.2);
    expect(goldRollup?.sampleCount).toBe(3);

    const coffeeRollup = await prisma.dailyPriceRollup.findUnique({
      where: { symbol_dateKey: { symbol: testCoffeeSymbol, dateKey: oldDay } },
    });
    expect(coffeeRollup).not.toBeNull();
    expect(coffeeRollup?.assetType).toBe('COFFEE');
    expect(coffeeRollup?.openSell).toBe(118000);
    expect(coffeeRollup?.closeSell).toBe(121500);
    expect(coffeeRollup?.sampleCount).toBe(2);
  });

  it('endpoint /api/cron/retention bảo vệ 401 khi sai CRON_SECRET và trả 200 khi hợp lệ', async () => {
    const prevSecret = process.env.CRON_SECRET;
    process.env.CRON_SECRET = 'test-retention-secret';
    try {
      const unauthReq = new NextRequest('http://localhost:3000/api/cron/retention?dryRun=true', {
        method: 'POST',
      });
      const unauthRes = await postRetentionCron(unauthReq);
      expect(unauthRes.status).toBe(401);

      const authReq = new NextRequest(
        'http://localhost:3000/api/cron/retention?days=90&dryRun=true',
        {
          method: 'POST',
          headers: { Authorization: 'Bearer test-retention-secret' },
        }
      );
      const authRes = await postRetentionCron(authReq);
      expect(authRes.status).toBe(200);
      const json = await authRes.json();
      expect(json.success).toBe(true);
      expect(json.data.dryRun).toBe(true);
      expect(json.data.retentionDays).toBe(90);
    } finally {
      if (prevSecret === undefined) delete process.env.CRON_SECRET;
      else process.env.CRON_SECRET = prevSecret;
    }
  });
});
