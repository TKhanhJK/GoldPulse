import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@goldpulse/database';
import { createToken } from '../lib/auth';
import {
  applyImpurityDeduction,
  convertCoffeeWeight,
  convertGoldWeight,
  evaluatePortfolioHoldings,
} from '../lib/portfolio-math';
import {
  DELETE as deletePortfolioRoute,
  GET as getPortfolioRoute,
  PATCH as patchPortfolioRoute,
  POST as postPortfolioRoute,
} from '../app/api/portfolio/route';

describe('Wave 1 Portfolio Valuation Math, Unit Conversion & /api/portfolio Tests', () => {
  let userId = '';
  let userToken = '';
  let otherUserId = '';
  let otherUserToken = '';

  beforeAll(async () => {
    const u1 = await prisma.user.create({
      data: {
        email: `portfolio_u1_${Date.now()}@goldpulse.vn`,
        passwordHash: 'hash',
        name: 'Investor One',
      },
    });
    userId = u1.id;
    userToken = createToken({ id: u1.id, email: u1.email, name: u1.name, role: 'USER' });

    const u2 = await prisma.user.create({
      data: {
        email: `portfolio_u2_${Date.now()}@goldpulse.vn`,
        passwordHash: 'hash',
        name: 'Investor Two',
      },
    });
    otherUserId = u2.id;
    otherUserToken = createToken({ id: u2.id, email: u2.email, name: u2.name, role: 'USER' });
  });

  afterAll(async () => {
    if (userId) await prisma.user.delete({ where: { id: userId } });
    if (otherUserId) await prisma.user.delete({ where: { id: otherUserId } });
  });

  it('1. convertGoldWeight & convertCoffeeWeight quy đổi chuẩn xác các đơn vị', () => {
    expect(convertGoldWeight(1, 'TAEL', 'CHI')).toBeCloseTo(10, 4);
    expect(convertGoldWeight(1, 'TAEL', 'GRAM')).toBeCloseTo(37.5, 4);
    expect(convertGoldWeight(5, 'CHI', 'TAEL')).toBeCloseTo(0.5, 4);
    expect(convertGoldWeight(1, 'TAEL', 'OZ')).toBeCloseTo(1.20565, 4);

    expect(convertCoffeeWeight(1, 'TON', 'KG')).toBeCloseTo(1000, 4);
    expect(convertCoffeeWeight(5, 'QUINTAL', 'KG')).toBeCloseTo(500, 4);
    expect(convertCoffeeWeight(10, 'BAG_60KG', 'KG')).toBeCloseTo(600, 4);
    expect(convertCoffeeWeight(100, 'KG', 'LB')).toBeCloseTo(220.462, 2);

    expect(applyImpurityDeduction(1000, 2.5)).toBeCloseTo(975, 4);
  });

  it('2. evaluatePortfolioHoldings định giá Vàng theo buyPrice và quy đổi Cà phê nội địa/quốc tế sang VNĐ', () => {
    const summary = evaluatePortfolioHoldings(
      [
        {
          id: 'h1',
          symbol: 'SJC_1L',
          quantity: 2, // 2 lượng
          avgBuyPrice: 85.0, // 170 tr
          boughtAt: '2026-11-01T00:00:00.000Z',
        },
        {
          id: 'h2',
          symbol: 'COFFEE_DAK_LAK',
          quantity: 500, // 500 kg
          avgBuyPrice: 120000, // 60 tr
          boughtAt: '2026-11-10T00:00:00.000Z',
        },
        {
          id: 'h3',
          symbol: 'COFFEE_ROBUSTA_LONDON',
          quantity: 1, // 1 tấn
          avgBuyPrice: 4600, // 4600 * 25000 = 115 tr
          boughtAt: '2026-11-15T00:00:00.000Z',
        },
      ],
      {
        goldPrices: [
          {
            symbol: 'SJC_1L',
            name: 'Vàng miếng SJC 1L - 10L',
            source: 'SJC',
            buyPrice: 88.0, // định giá theo buyPrice -> 2 * 88 = 176 tr (lãi +6 tr)
            sellPrice: 90.0,
            deltaBuy: 0.5,
            deltaSell: 0.5,
            spread: 2.0,
            updatedAt: '2026-12-03T00:00:00.000Z',
          },
        ],
        coffeePrices: [
          {
            symbol: 'COFFEE_DAK_LAK',
            name: 'Cà phê Đắk Lắk',
            region: 'Đắk Lắk',
            coffeeType: 'ROBUSTA',
            price: 126000, // 500 * 126k = 63 tr (lãi +3 tr)
            delta: 500,
            deltaPercent: 0.4,
            unit: 'VND_PER_KG',
            currency: 'VND',
            source: 'COFFEE_GIACAPHE',
            updatedAt: '2026-12-03T00:00:00.000Z',
          },
          {
            symbol: 'COFFEE_ROBUSTA_LONDON',
            name: 'Robusta London',
            region: 'London ICE',
            coffeeType: 'ROBUSTA',
            price: 4800, // 4800 * 25000 = 120 tr (lãi +5 tr)
            delta: 40,
            deltaPercent: 0.84,
            unit: 'USD_PER_TON',
            currency: 'USD',
            source: 'COFFEE_WORLD',
            updatedAt: '2026-12-03T00:00:00.000Z',
          },
        ],
        usdVndRate: 25000,
      }
    );

    expect(summary.holdingsCount).toBe(3);
    expect(summary.goldCostVnd).toBe(170_000_000);
    expect(summary.goldValueVnd).toBe(176_000_000);
    expect(summary.goldPnlVnd).toBe(6_000_000);

    expect(summary.coffeeCostVnd).toBe(175_000_000);
    expect(summary.coffeeValueVnd).toBe(183_000_000);
    expect(summary.coffeePnlVnd).toBe(8_000_000);

    expect(summary.totalCostVnd).toBe(345_000_000);
    expect(summary.totalValueVnd).toBe(359_000_000);
    expect(summary.totalPnlVnd).toBe(14_000_000);
    expect(summary.holdings[0].valuationBasis).toBe('BUY_PRICE');
    expect(summary.goldAllocationPercent + summary.coffeeAllocationPercent).toBeCloseTo(100, 1);
  });

  it('3. API /api/portfolio bảo vệ 401, hỗ trợ CRUD & chống truy cập chéo giữa các user', async () => {
    const unauthRes = await getPortfolioRoute(new Request('http://localhost:3000/api/portfolio'));
    expect(unauthRes.status).toBe(401);

    // POST thêm 1 lô cà phê Đắk Lắk
    const createRes = await postPortfolioRoute(
      new Request('http://localhost:3000/api/portfolio', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userToken}`,
        },
        body: JSON.stringify({
          symbol: 'COFFEE_DAK_LAK',
          quantity: 400,
          avgBuyPrice: 121000,
          note: 'Lô kiểm thử API',
        }),
      })
    );
    expect(createRes.status).toBe(200);
    const createdJson = await createRes.json();
    expect(createdJson.success).toBe(true);
    expect(createdJson.createdId).toBeDefined();
    expect(createdJson.summary.holdingsCount).toBe(1);
    const holdingId = createdJson.createdId as string;

    // User khác cố sửa/xóa -> phải bị chặn 404
    const crossPatch = await patchPortfolioRoute(
      new Request(`http://localhost:3000/api/portfolio?id=${holdingId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${otherUserToken}`,
        },
        body: JSON.stringify({ quantity: 999 }),
      })
    );
    expect(crossPatch.status).toBe(404);

    // Chính chủ sửa số lượng & giá vốn
    const patchRes = await patchPortfolioRoute(
      new Request(`http://localhost:3000/api/portfolio?id=${holdingId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userToken}`,
        },
        body: JSON.stringify({ quantity: 550, avgBuyPrice: 119500 }),
      })
    );
    expect(patchRes.status).toBe(200);
    const patchJson = await patchRes.json();
    expect(patchJson.summary.holdings[0].quantity).toBe(550);
    expect(patchJson.summary.holdings[0].avgBuyPrice).toBe(119500);

    // Đồng bộ hàng loạt (batch import từ guest localStorage)
    const batchRes = await postPortfolioRoute(
      new Request('http://localhost:3000/api/portfolio', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userToken}`,
        },
        body: JSON.stringify({
          items: [
            { symbol: 'SJC_1L', quantity: 1.5, avgBuyPrice: 86.0 },
            { symbol: 'COFFEE_LAM_DONG', quantity: 200, avgBuyPrice: 120000 },
          ],
        }),
      })
    );
    expect(batchRes.status).toBe(200);
    const batchJson = await batchRes.json();
    expect(batchJson.importedCount).toBe(2);
    expect(batchJson.summary.holdingsCount).toBe(3);

    // Xóa lô đầu tiên
    const delRes = await deletePortfolioRoute(
      new Request(`http://localhost:3000/api/portfolio?id=${holdingId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${userToken}` },
      })
    );
    expect(delRes.status).toBe(200);
    const delJson = await delRes.json();
    expect(delJson.summary.holdingsCount).toBe(2);
  });
});
