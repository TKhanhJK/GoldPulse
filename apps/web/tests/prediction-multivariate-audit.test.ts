import { afterEach, describe, expect, it } from 'vitest';
import { prisma } from '@goldpulse/database';
import {
  applyMultivariateFactors,
  autoTuneDampedHoltParams,
  evaluateMaturePredictionLogs,
  getAiPredictionData,
  recordAndSummarizePredictionAudit,
} from '../lib/prediction';

describe('Multivariate AI Prediction — Auto-Tuning, Feature Importance & Audit Log', () => {
  const testSymbols: string[] = [];

  afterEach(async () => {
    if (testSymbols.length > 0) {
      const syms = testSymbols.splice(0);
      await prisma.predictionLog.deleteMany({ where: { symbol: { in: syms } } });
      await prisma.goldPrice.deleteMany({ where: { symbol: { in: syms } } });
    }
  });

  it('1. autoTuneDampedHoltParams dò lưới tối ưu (alpha, beta, phi) và fallback khi chuỗi ngắn', () => {
    const shortParams = autoTuneDampedHoltParams([88, 88.5, 89]);
    expect(shortParams).toEqual({ alpha: 0.55, beta: 0.25, phi: 0.88 });

    const series = [85.0, 85.4, 85.9, 86.2, 86.8, 87.1, 87.7, 88.0, 88.4, 88.9, 89.2, 89.7, 90.0];
    const tuned = autoTuneDampedHoltParams(series);
    expect([0.35, 0.55, 0.75]).toContain(tuned.alpha);
    expect([0.15, 0.25, 0.4]).toContain(tuned.beta);
    expect([0.8, 0.88, 0.94]).toContain(tuned.phi);
  });

  it('2. applyMultivariateFactors điều chỉnh có kiểm soát và chuẩn hóa Feature Importance tổng đúng 100%', () => {
    const out = applyMultivariateFactors({
      assetType: 'GOLD',
      symbol: 'SJC_1L',
      currentPrice: 89.5,
      baseForecast: [89.8, 90.1, 90.4, 90.7, 91.0, 91.2, 91.5],
      baseLowerBounds: [89.0, 89.1, 89.2, 89.3, 89.4, 89.4, 89.5],
      baseUpperBounds: [90.6, 91.1, 91.6, 92.1, 92.6, 93.0, 93.5],
      indicators: {
        rsi: 56,
        sma7: 89.1,
        sma20: 88.2,
        trendSignal: 'NEUTRAL',
        signalReason: 'Ổn định',
        volatility: 1.02,
      },
      worldGold: {
        xauUsdPrice: 2700,
        usdVndRate: 25400,
        convertedVndPerTael: 82.68,
        sjcSellPrice: 89.5,
        premiumVnd: 6.82,
        premiumPercent: 8.25,
        isLive: true,
        source: 'Test',
        updatedAt: new Date().toISOString(),
      },
      sentiment: {
        category: 'GOLD',
        score: 74,
        label: 'BULLISH',
        totalAnalyzed: 10,
        bullishCount: 7,
        bearishCount: 1,
        neutralCount: 2,
        topTags: ['NHNN', 'Fed'],
        headlineInsight: 'Tâm lý tích cực',
      },
    });

    expect(out.forecast).toHaveLength(7);
    expect(out.featureImportance).toHaveLength(4);
    const totalWeight = out.featureImportance.reduce((s, item) => s + item.weightPercent, 0);
    expect(totalWeight).toBe(100);
    expect(out.featureImportance[0].weightPercent).toBeGreaterThanOrEqual(
      out.featureImportance[out.featureImportance.length - 1].weightPercent
    );
  });

  it('3. PredictionLog lưu snapshot idempotent theo ngày & tự chấm điểm khi đến hạn (actualPrice, APE, directionCorrect)', async () => {
    const sym = `TEST_AUD_${Date.now().toString().slice(-6)}`;
    testSymbols.push(sym);

    const now = Date.now();
    const targetDt = new Date(now - 2 * 60 * 60 * 1000); // Đã đến hạn 2 giờ trước

    // Tạo giá thực tế tại thời điểm targetDate
    await prisma.goldPrice.create({
      data: {
        symbol: sym,
        name: 'Vàng Audit Test',
        buyPrice: 89.0,
        sellPrice: 91.0,
        source: 'SJC',
        createdAt: targetDt,
      },
    });

    // Tạo bản ghi dự báo cũ đã đến hạn (base 88 -> dự báo 90.5, thực tế 91.0 => đúng hướng tăng!)
    await prisma.predictionLog.create({
      data: {
        symbol: sym,
        assetType: 'GOLD',
        horizonDays: 7,
        modelName: 'Test Model',
        basePrice: 88.0,
        predictedPrice: 90.5,
        expectedChangePercent: 2.84,
        lowerBound: 89.0,
        upperBound: 92.0,
        snapshotDate: '2026-12-01',
        targetDate: targetDt,
      },
    });

    const scoredCount = await evaluateMaturePredictionLogs(sym);
    expect(scoredCount).toBe(1);

    const summary = await recordAndSummarizePredictionAudit({
      symbol: sym,
      assetType: 'GOLD',
      horizonDays: 7,
      modelName: 'Multivariate Test',
      basePrice: 91.0,
      predictedPrice: 92.2,
      expectedChangePercent: 1.32,
      lowerBound: 90.8,
      upperBound: 93.6,
      targetDate: new Date(now + 7 * 24 * 60 * 60 * 1000),
      isDemoData: false,
    });

    expect(summary.totalLogged).toBe(2);
    expect(summary.evaluatedCount).toBe(1);
    expect(summary.directionalAccuracy).toBe(100);
    expect(summary.avgApe).toBeCloseTo(0.55, 1);

    // Gọi lại lần 2 cùng ngày -> upsert không tạo trùng
    const summarySecond = await recordAndSummarizePredictionAudit({
      symbol: sym,
      assetType: 'GOLD',
      horizonDays: 7,
      modelName: 'Multivariate Test',
      basePrice: 91.0,
      predictedPrice: 92.4,
      expectedChangePercent: 1.54,
      lowerBound: 90.9,
      upperBound: 93.9,
      targetDate: new Date(now + 7 * 24 * 60 * 60 * 1000),
      isDemoData: false,
    });
    expect(summarySecond.totalLogged).toBe(2);
  });

  it('4. getAiPredictionData trả về đầy đủ tunedParams, featureImportance và auditSummary', async () => {
    const sym = `TEST_PRED_${Date.now().toString().slice(-6)}`;
    testSymbols.push(sym);

    const now = Date.now();
    await prisma.goldPrice.createMany({
      data: Array.from({ length: 14 }, (_, i) => ({
        symbol: sym,
        name: 'Vàng Full Pred Test',
        buyPrice: 86 + i * 0.2,
        sellPrice: 88 + i * 0.2,
        source: 'SJC',
        createdAt: new Date(now - (13 - i) * 24 * 60 * 60 * 1000),
      })),
    });

    const pred = await getAiPredictionData(sym, 7);
    expect(pred.success).toBe(true);
    expect(pred.tunedParams).toBeDefined();
    expect(pred.featureImportance).toHaveLength(4);
    expect(pred.featureImportance!.reduce((s, f) => s + f.weightPercent, 0)).toBe(100);
    expect(pred.auditSummary?.totalLogged).toBeGreaterThanOrEqual(1);
    expect(pred.modelName).toContain('Multivariate Damped Holt');
  });
});
