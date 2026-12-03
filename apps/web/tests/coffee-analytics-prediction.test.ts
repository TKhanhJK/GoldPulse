import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { NextRequest } from 'next/server';
import { prisma } from '@goldpulse/database';
import {
  detectPriceAnomalies,
  getAnalyticsHistory,
  getBrandComparisonData,
  getMarketInsights,
} from '../lib/analytics-service';
import { getAiPredictionData } from '../lib/prediction';
import { GET as getAnalyticsHistoryRoute } from '../app/api/analytics/history/route';
import { GET as getAnalyticsCompareRoute } from '../app/api/analytics/compare/route';
import { GET as getAnalyticsInsightsRoute } from '../app/api/analytics/insights/route';
import { GET as getPredictionRoute } from '../app/api/prediction/route';

describe('Phase 2 Coffee Analytics & AI Prediction Tests', () => {
  const TEST_SYMBOLS = ['COFFEE_P2_DL', 'COFFEE_P2_LD', 'COFFEE_P2_LDN'];
  const TEST_SOURCE = 'TEST_COFFEE_P2';

  beforeAll(async () => {
    await prisma.coffeePrice.deleteMany({ where: { symbol: { in: TEST_SYMBOLS } } });

    const now = Date.now();
    const rows = [];
    for (let i = 20; i >= 0; i--) {
      const dt = new Date(now - i * 24 * 60 * 60 * 1000);
      const spike = i === 3 ? 6500 : 0; // Tạo 1 phiên biến động đột biến để test Z-score
      rows.push(
        {
          symbol: 'COFFEE_P2_DL',
          name: 'Cà phê Đắk Lắk Test P2',
          region: 'Đắk Lắk',
          coffeeType: 'ROBUSTA',
          price: 120000 + (20 - i) * 200 + spike,
          unit: 'VND_PER_KG',
          currency: 'VND',
          source: TEST_SOURCE,
          createdAt: dt,
        },
        {
          symbol: 'COFFEE_P2_LD',
          name: 'Cà phê Lâm Đồng Test P2',
          region: 'Lâm Đồng',
          coffeeType: 'ROBUSTA',
          price: 119000 + (20 - i) * 180,
          unit: 'VND_PER_KG',
          currency: 'VND',
          source: TEST_SOURCE,
          createdAt: dt,
        },
        {
          symbol: 'COFFEE_P2_LDN',
          name: 'Robusta London Test P2',
          region: 'London ICE',
          coffeeType: 'ROBUSTA',
          price: 4700 + (20 - i) * 12,
          unit: 'USD_PER_TON',
          currency: 'USD',
          source: TEST_SOURCE,
          createdAt: dt,
        }
      );
    }
    await prisma.coffeePrice.createMany({ data: rows });
  });

  afterAll(async () => {
    await prisma.coffeePrice.deleteMany({ where: { symbol: { in: TEST_SYMBOLS } } });
  });

  it('1. getAnalyticsHistory trả về dữ liệu lịch sử & thống kê đúng cho mã cà phê', async () => {
    const res = await getAnalyticsHistory('COFFEE_P2_DL', '30d');
    expect(res.success).toBe(true);
    expect(res.assetType).toBe('COFFEE');
    expect(res.unit).toBe('VND_PER_KG');
    expect(res.data.length).toBeGreaterThanOrEqual(20);
    expect(res.summary.highestSell).toBeGreaterThan(128000);
  });

  it('2. getBrandComparisonData so sánh nhiều vùng cà phê trên cùng chuỗi ngày', async () => {
    const res = await getBrandComparisonData(['COFFEE_P2_DL', 'COFFEE_P2_LD'], '30d');
    expect(res.success).toBe(true);
    expect(res.assetType).toBe('COFFEE');
    expect(res.brands).toHaveLength(2);
    expect(res.series.length).toBeGreaterThanOrEqual(20);
    expect(res.series[0]['COFFEE_P2_DL']).toBeTypeOf('number');
  });

  it('3. detectPriceAnomalies phát hiện đúng phiên đột biến cho giá cà phê và ghi chú đ/kg', async () => {
    const hist = await getAnalyticsHistory('COFFEE_P2_DL', '30d');
    const anomalies = detectPriceAnomalies('COFFEE_P2_DL', hist.data);
    expect(anomalies.length).toBeGreaterThanOrEqual(1);
    expect(anomalies[0].note).toContain('đ/kg');
  });

  it('4. getMarketInsights tổng hợp phân tích xu hướng cà phê không lẫn đơn vị vàng', async () => {
    const insights = await getMarketInsights('COFFEE_P2_DL');
    expect(insights.success).toBe(true);
    expect(insights.assetType).toBe('COFFEE');
    expect(insights.unit).toBe('VND_PER_KG');
    expect(insights.summaryText).not.toContain('triệu VNĐ/lượng');
    expect(insights.summaryText).toContain('COFFEE_P2_DL');
  });

  it('5. getAiPredictionData dự báo Damped Holt + Walk-Forward + Coffee Explainer cho cà phê', async () => {
    const pred = await getAiPredictionData('COFFEE_P2_DL', 14);
    expect(pred.success).toBe(true);
    expect(pred.assetType).toBe('COFFEE');
    expect(pred.unit).toBe('VNĐ/kg');
    expect(pred.horizonDays).toBe(14);
    expect(pred.forecastPoints).toHaveLength(14);
    expect(pred.validation.sampleSize).toBeGreaterThan(0);
    expect(pred.validation.mape).not.toBeNull();
    expect(pred.explanation.risks.join(' ')).toContain('Brazil');
  });

  it('6. API routes /api/analytics/* và /api/prediction phục vụ mã cà phê với HTTP 200', async () => {
    const histRes = await getAnalyticsHistoryRoute(
      new NextRequest('http://localhost:3000/api/analytics/history?symbol=COFFEE_P2_DL&range=30d')
    );
    expect(histRes.status).toBe(200);

    const cmpRes = await getAnalyticsCompareRoute(
      new NextRequest('http://localhost:3000/api/analytics/compare?symbols=COFFEE_P2_DL,COFFEE_P2_LD&range=30d')
    );
    expect(cmpRes.status).toBe(200);

    const insRes = await getAnalyticsInsightsRoute(
      new NextRequest('http://localhost:3000/api/analytics/insights?symbol=COFFEE_P2_DL')
    );
    expect(insRes.status).toBe(200);

    const predRes = await getPredictionRoute(
      new NextRequest('http://localhost:3000/api/prediction?symbol=COFFEE_P2_DL&days=7')
    );
    expect(predRes.status).toBe(200);
    const predJson = await predRes.json();
    expect(predJson.assetType).toBe('COFFEE');
    expect(predJson.unit).toBe('VNĐ/kg');
  });
});
