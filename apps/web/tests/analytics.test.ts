import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { NextRequest } from 'next/server';
import { prisma } from '@goldpulse/database';
import {
  computeHistorySummary,
  detectPriceAnomalies,
  getAnalyticsHistory,
  getBrandComparisonData,
  getMarketInsights,
} from '../lib/analytics-service';
import { GET as getHistoryApi } from '../app/api/analytics/history/route';
import { GET as getCompareApi } from '../app/api/analytics/compare/route';
import { GET as getInsightsApi } from '../app/api/analytics/insights/route';

describe('Phase 1 — Advanced Gold Market Analytics Tests', () => {
  const createdIds: string[] = [];

  beforeAll(async () => {
    const now = Date.now();
    // Tạo 12 ngày dữ liệu thực cho SJC_1L và DOJI_HN, trong đó có 1 phiên tăng đột biến để test Z-score
    for (let daysAgo = 11; daysAgo >= 0; daysAgo--) {
      const createdAt = new Date(now - daysAgo * 24 * 60 * 60 * 1000);
      const spike = daysAgo === 2 ? 3.5 : 0;
      const baseSell = 88.0 + (11 - daysAgo) * 0.1 + spike;
      const baseBuy = baseSell - 2.0;

      const sjc = await prisma.goldPrice.create({
        data: {
          symbol: 'SJC_1L',
          name: 'Vàng miếng SJC 1L - 10L',
          source: 'SJC',
          buyPrice: Math.round(baseBuy * 100) / 100,
          sellPrice: Math.round(baseSell * 100) / 100,
          createdAt,
        },
      });
      createdIds.push(sjc.id);

      const doji = await prisma.goldPrice.create({
        data: {
          symbol: 'DOJI_HN',
          name: 'DOJI Hà Nội (Vàng miếng)',
          source: 'DOJI',
          buyPrice: Math.round((baseBuy - 0.1) * 100) / 100,
          sellPrice: Math.round((baseSell - 0.1) * 100) / 100,
          createdAt,
        },
      });
      createdIds.push(doji.id);
    }
  });

  afterAll(async () => {
    if (createdIds.length > 0) {
      await prisma.goldPrice.deleteMany({ where: { id: { in: createdIds } } });
    }
  });

  it('1. computeHistorySummary tính chính xác High/Low/Avg/% và đánh dấu isPartialData minh bạch', () => {
    const points = [
      { timestamp: '2026-11-01T00:00:00Z', buyPrice: 86, sellPrice: 88 },
      { timestamp: '2026-11-02T00:00:00Z', buyPrice: 88, sellPrice: 90 },
      { timestamp: '2026-11-03T00:00:00Z', buyPrice: 87, sellPrice: 89 },
    ];

    const summary = computeHistorySummary(points, '1y');
    expect(summary.highestSell).toBe(90);
    expect(summary.lowestSell).toBe(88);
    expect(summary.averageSell).toBe(89);
    expect(summary.changeVnd).toBe(1);
    expect(summary.requestedDays).toBe(365);
    expect(summary.actualDaysAvailable).toBe(3);
    expect(summary.isPartialData).toBe(true);
  });

  it('2. detectPriceAnomalies phát hiện đúng phiên biến động đột biến theo Z-score', () => {
    const points = [
      { timestamp: '2026-11-01T00:00:00Z', buyPrice: 86, sellPrice: 88.0 },
      { timestamp: '2026-11-02T00:00:00Z', buyPrice: 86.1, sellPrice: 88.1 },
      { timestamp: '2026-11-03T00:00:00Z', buyPrice: 86.2, sellPrice: 88.2 },
      { timestamp: '2026-11-04T00:00:00Z', buyPrice: 86.1, sellPrice: 88.1 },
      { timestamp: '2026-11-05T00:00:00Z', buyPrice: 86.2, sellPrice: 88.2 },
      { timestamp: '2026-11-06T00:00:00Z', buyPrice: 90.0, sellPrice: 92.0 }, // Tăng vọt +3.8 tr
      { timestamp: '2026-11-07T00:00:00Z', buyPrice: 90.1, sellPrice: 92.1 },
      { timestamp: '2026-11-08T00:00:00Z', buyPrice: 90.2, sellPrice: 92.2 },
    ];

    const anomalies = detectPriceAnomalies('SJC_1L', points);
    expect(anomalies.length).toBeGreaterThanOrEqual(1);
    expect(anomalies[0].date).toBe('2026-11-06');
    expect(anomalies[0].direction).toBe('SPIKE_UP');
    expect(anomalies[0].zScore).toBeGreaterThanOrEqual(1.8);
  });

  it('3. getAnalyticsHistory & GET /api/analytics/history hỗ trợ khung 90d/6m/1y và từ chối symbol sai', async () => {
    const direct = await getAnalyticsHistory('SJC_1L', '90d');
    expect(direct.success).toBe(true);
    expect(direct.range).toBe('90d');
    expect(direct.summary.requestedDays).toBe(90);
    expect(direct.data.length).toBeGreaterThanOrEqual(10);

    const apiRes = await getHistoryApi(
      new NextRequest('http://localhost:3000/api/analytics/history?symbol=SJC_1L&range=1y')
    );
    expect(apiRes.status).toBe(200);
    const json = await apiRes.json();
    expect(json.summary.requestedDays).toBe(365);

    const badRes = await getHistoryApi(
      new NextRequest('http://localhost:3000/api/analytics/history?symbol=bad!!&range=30d')
    );
    expect(badRes.status).toBe(400);
  });

  it('4. getBrandComparisonData & GET /api/analytics/compare gộp chuỗi đa thương hiệu và báo missingSymbols minh bạch', async () => {
    const result = await getBrandComparisonData(['SJC_1L', 'DOJI_HN', 'NON_EXISTENT_BRAND'], '30d');
    expect(result.success).toBe(true);
    expect(result.brands.some((b) => b.symbol === 'SJC_1L')).toBe(true);
    expect(result.brands.some((b) => b.symbol === 'DOJI_HN')).toBe(true);
    expect(result.missingSymbols).toContain('NON_EXISTENT_BRAND');
    expect(result.series.length).toBeGreaterThanOrEqual(10);

    const apiRes = await getCompareApi(
      new NextRequest('http://localhost:3000/api/analytics/compare?symbols=SJC_1L,DOJI_HN&range=7d')
    );
    expect(apiRes.status).toBe(200);
  });

  it('5. getMarketInsights & GET /api/analytics/insights trả về biến động ngày/tuần/tháng, spread và anomalies', async () => {
    const insights = await getMarketInsights('SJC_1L');
    expect(insights.success).toBe(true);
    expect(['UP', 'DOWN', 'SIDEWAYS']).toContain(insights.trendDirection);
    expect(insights.performance.daily.changeVnd).not.toBeNull();
    expect(insights.performance.weekly.changeVnd).not.toBeNull();
    expect(insights.spreadStats.currentSpread).toBeGreaterThanOrEqual(0);
    expect(insights.summaryText.length).toBeGreaterThan(20);

    const apiRes = await getInsightsApi(
      new NextRequest('http://localhost:3000/api/analytics/insights?symbol=SJC_1L')
    );
    expect(apiRes.status).toBe(200);
  });
});
