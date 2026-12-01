import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { NextRequest } from 'next/server';
import { prisma } from '@goldpulse/database';
import {
  calculateDampedHoltForecast,
  evaluateWalkForwardMetrics,
  getAiPredictionData,
  normalizePredictionHorizon,
} from '../lib/prediction';
import { GET as getPredictionApi } from '../app/api/prediction/route';

describe('Phase 2 — AI Gold Price Prediction Module Tests', () => {
  const createdIds: string[] = [];

  beforeAll(async () => {
    const now = Date.now();
    for (let daysAgo = 19; daysAgo >= 0; daysAgo--) {
      const rec = await prisma.goldPrice.create({
        data: {
          symbol: 'SJC_1L',
          name: 'Vàng miếng SJC 1L - 10L',
          source: 'SJC',
          buyPrice: Math.round((86.5 + (19 - daysAgo) * 0.15) * 100) / 100,
          sellPrice: Math.round((88.5 + (19 - daysAgo) * 0.15) * 100) / 100,
          createdAt: new Date(now - daysAgo * 24 * 60 * 60 * 1000),
        },
      });
      createdIds.push(rec.id);
    }
  });

  afterAll(async () => {
    if (createdIds.length > 0) {
      await prisma.goldPrice.deleteMany({ where: { id: { in: createdIds } } });
    }
  });

  it('1. calculateDampedHoltForecast hỗ trợ 7 / 14 / 30 ngày với khoảng tin cậy mở rộng hợp lý', () => {
    const series = Array.from({ length: 20 }, (_, i) => 87 + i * 0.2);

    for (const horizon of [7, 14, 30] as const) {
      const res = calculateDampedHoltForecast(series, horizon);
      expect(res.forecast).toHaveLength(horizon);
      expect(res.lowerBounds).toHaveLength(horizon);
      expect(res.upperBounds).toHaveLength(horizon);

      // Biên độ ngày cuối phải rộng hơn ngày đầu do độ bất định tăng dần
      const firstWidth = res.upperBounds[0] - res.lowerBounds[0];
      const lastWidth = res.upperBounds[horizon - 1] - res.lowerBounds[horizon - 1];
      expect(lastWidth).toBeGreaterThan(firstWidth);
    }
  });

  it('2. evaluateWalkForwardMetrics tính MAE, RMSE, MAPE khi đủ mẫu và báo chưa kiểm định khi thiếu mẫu', () => {
    const shortSeries = [88, 88.5, 89, 89.2];
    const shortMetrics = evaluateWalkForwardMetrics(shortSeries);
    expect(shortMetrics.verified).toBe(false);
    expect(shortMetrics.mae).toBeNull();
    expect(shortMetrics.mape).toBeNull();

    const longSeries = [87, 87.3, 87.1, 87.6, 88.0, 88.2, 88.1, 88.5, 88.9, 89.0, 89.3, 89.1, 89.6, 90.0, 90.2];
    const metrics = evaluateWalkForwardMetrics(longSeries);
    expect(metrics.verified).toBe(true);
    expect(metrics.sampleSize).toBeGreaterThanOrEqual(7);
    expect(metrics.mae).not.toBeNull();
    expect(metrics.rmse).not.toBeNull();
    expect(metrics.mape).not.toBeNull();
    expect(metrics.rmse!).toBeGreaterThanOrEqual(metrics.mae!);
  });

  it('3. getAiPredictionData trả về đầy đủ dự báo 14 ngày, kiểm định sai số và lời giải thích AI cho SJC_1L', async () => {
    const result = await getAiPredictionData('SJC_1L', 14);
    expect(result.success).toBe(true);
    expect(result.horizonDays).toBe(14);
    expect(result.isDemoData).toBe(false);
    expect(result.forecastPoints).toHaveLength(14);
    expect(['UP', 'DOWN', 'SIDEWAYS']).toContain(result.trend);
    expect(result.validation.mae).not.toBeNull();
    expect(result.explanation.whySummary.length).toBeGreaterThan(20);
    expect(result.explanation.drivers.length).toBeGreaterThanOrEqual(2);
    expect(result.explanation.risks.length).toBeGreaterThanOrEqual(2);
  });

  it('4. Dự báo XAU_USD khi DB chưa có lịch sử phải bật minh bạch isDemoData = true và không báo sai số giả', async () => {
    const result = await getAiPredictionData('XAU_USD', 30);
    expect(result.success).toBe(true);
    expect(result.unit).toBe('USD/oz');
    expect(result.horizonDays).toBe(30);
    expect(result.forecastPoints).toHaveLength(30);
    expect(result.isDemoData).toBe(true);
    expect(result.dataNotice).toContain('DEMO');
    expect(result.validation.verified).toBe(false);
    expect(result.validation.mae).toBeNull();
  });

  it('5. GET /api/prediction xác thực tham số days (7|14|30) và symbol', async () => {
    expect(normalizePredictionHorizon(14)).toBe(14);
    expect(normalizePredictionHorizon(30)).toBe(30);
    expect(normalizePredictionHorizon(99)).toBe(7);

    const badDaysRes = await getPredictionApi(
      new NextRequest('http://localhost:3000/api/prediction?symbol=SJC_1L&days=10')
    );
    expect(badDaysRes.status).toBe(400);

    const okRes = await getPredictionApi(
      new NextRequest('http://localhost:3000/api/prediction?symbol=SJC_1L&days=7')
    );
    expect(okRes.status).toBe(200);
    const json = await okRes.json();
    expect(json.success).toBe(true);
    expect(json.forecastPoints).toHaveLength(7);
  });
});
