import { describe, it, expect, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { prisma } from '@goldpulse/database';
import {
  aggregateScorecardRows,
  computeTrustGrade,
  getPredictionScorecard,
  isPriceWithinConfidenceBand,
} from '../lib/prediction/scorecard';
import { GET as getScorecardApi } from '../app/api/prediction/scorecard/route';

describe('AI Prediction Accuracy Scorecard & Leaderboard Tests', () => {
  const goldSym = `TEST_SC_GOLD_${Date.now()}`;
  const coffeeSym = `TEST_SC_COFFEE_${Date.now()}`;

  afterEach(async () => {
    await prisma.predictionLog.deleteMany({
      where: { symbol: { in: [goldSym, coffeeSym] } },
    });
  });

  it('computeTrustGrade và isPriceWithinConfidenceBand phân loại chính xác các hạng A / B / C / PENDING', () => {
    expect(
      computeTrustGrade({ evaluatedCount: 2, directionalAccuracy: 100, avgApe: 0.5 })
    ).toBe('PENDING');
    expect(
      computeTrustGrade({ evaluatedCount: 5, directionalAccuracy: 80, avgApe: 1.8 })
    ).toBe('A');
    expect(
      computeTrustGrade({ evaluatedCount: 4, directionalAccuracy: 60, avgApe: 3.9 })
    ).toBe('B');
    expect(
      computeTrustGrade({ evaluatedCount: 6, directionalAccuracy: 45, avgApe: 6.2 })
    ).toBe('C');

    expect(isPriceWithinConfidenceBand(90.5, 89.0, 92.0)).toBe(true);
    expect(isPriceWithinConfidenceBand(93.1, 89.0, 92.0)).toBe(false);
    expect(isPriceWithinConfidenceBand(90.0, 92.0, 88.0)).toBe(true);
  });

  it('getPredictionScorecard tổng hợp đúng KPI, phân rã 7D/14D/30D, xếp hạng Leaderboard và chuỗi timeline', async () => {
    const evaluatedAt = new Date('2026-12-08T10:00:00Z');

    // 3 mẫu đã chấm cho Gold (độ chính xác cao -> Hạng A: 100% hướng, avgApe = 1.0%, 100% lọt dải 95%)
    await prisma.predictionLog.createMany({
      data: [
        {
          symbol: goldSym,
          assetType: 'GOLD',
          horizonDays: 7,
          modelName: 'Damped Holt',
          basePrice: 88.0,
          predictedPrice: 90.0,
          expectedChangePercent: 2.27,
          lowerBound: 88.5,
          upperBound: 91.5,
          snapshotDate: '2026-11-20',
          targetDate: new Date('2026-11-27T00:00:00Z'),
          actualPrice: 90.9,
          absError: 0.9,
          ape: 0.99,
          directionCorrect: true,
          evaluatedAt,
        },
        {
          symbol: goldSym,
          assetType: 'GOLD',
          horizonDays: 7,
          modelName: 'Damped Holt',
          basePrice: 89.0,
          predictedPrice: 91.0,
          expectedChangePercent: 2.25,
          lowerBound: 89.5,
          upperBound: 92.5,
          snapshotDate: '2026-11-21',
          targetDate: new Date('2026-11-28T00:00:00Z'),
          actualPrice: 91.9,
          absError: 0.9,
          ape: 0.98,
          directionCorrect: true,
          evaluatedAt,
        },
        {
          symbol: goldSym,
          assetType: 'GOLD',
          horizonDays: 14,
          modelName: 'Damped Holt',
          basePrice: 90.0,
          predictedPrice: 92.0,
          expectedChangePercent: 2.22,
          lowerBound: 90.0,
          upperBound: 94.0,
          snapshotDate: '2026-11-22',
          targetDate: new Date('2026-12-06T00:00:00Z'),
          actualPrice: 91.05,
          absError: 0.95,
          ape: 1.04,
          directionCorrect: true,
          evaluatedAt,
        },
        // 1 mẫu đang chờ (pending) cho Gold
        {
          symbol: goldSym,
          assetType: 'GOLD',
          horizonDays: 30,
          modelName: 'Damped Holt',
          basePrice: 91.0,
          predictedPrice: 94.0,
          expectedChangePercent: 3.3,
          lowerBound: 90.0,
          upperBound: 98.0,
          snapshotDate: '2026-12-08',
          targetDate: new Date('2027-01-07T00:00:00Z'),
        },
        // 3 mẫu đã chấm cho Coffee (độ chính xác thấp hơn -> Hạng C: 33.33% hướng, 1/3 lọt dải)
        {
          symbol: coffeeSym,
          assetType: 'COFFEE',
          horizonDays: 7,
          modelName: 'Damped Holt',
          basePrice: 120000,
          predictedPrice: 124000,
          expectedChangePercent: 3.33,
          lowerBound: 121000,
          upperBound: 127000,
          snapshotDate: '2026-11-20',
          targetDate: new Date('2026-11-27T00:00:00Z'),
          actualPrice: 115000,
          absError: 9000,
          ape: 7.83,
          directionCorrect: false,
          evaluatedAt,
        },
        {
          symbol: coffeeSym,
          assetType: 'COFFEE',
          horizonDays: 7,
          modelName: 'Damped Holt',
          basePrice: 120000,
          predictedPrice: 123000,
          expectedChangePercent: 2.5,
          lowerBound: 120500,
          upperBound: 125500,
          snapshotDate: '2026-11-21',
          targetDate: new Date('2026-11-28T00:00:00Z'),
          actualPrice: 122500,
          absError: 500,
          ape: 0.41,
          directionCorrect: true,
          evaluatedAt,
        },
        {
          symbol: coffeeSym,
          assetType: 'COFFEE',
          horizonDays: 7,
          modelName: 'Damped Holt',
          basePrice: 121000,
          predictedPrice: 125000,
          expectedChangePercent: 3.31,
          lowerBound: 122000,
          upperBound: 128000,
          snapshotDate: '2026-11-22',
          targetDate: new Date('2026-11-29T00:00:00Z'),
          actualPrice: 116000,
          absError: 9000,
          ape: 7.76,
          directionCorrect: false,
          evaluatedAt,
        },
      ],
    });

    const goldScorecard = await getPredictionScorecard({
      assetType: 'GOLD',
      symbol: goldSym,
      skipEvaluate: true,
    });
    const goldRow = goldScorecard.leaderboard.find((r) => r.symbol === goldSym);
    expect(goldRow).toBeDefined();
    expect(goldRow?.trustGrade).toBe('A');
    expect(goldRow?.directionalAccuracy).toBe(100);
    expect(goldRow?.bandHitRate).toBe(100);
    expect(goldRow?.evaluatedCount).toBe(3);
    expect(goldRow?.totalLogged).toBe(4);
    expect(goldScorecard.timelineSymbol).toBe(goldSym);
    expect(goldScorecard.timeline).toHaveLength(3);
    expect(goldScorecard.timeline.every((p) => p.withinBand)).toBe(true);

    const coffeeScorecard = await getPredictionScorecard({
      assetType: 'COFFEE',
      symbol: coffeeSym,
      skipEvaluate: true,
    });
    const coffeeRow = coffeeScorecard.leaderboard.find((r) => r.symbol === coffeeSym);
    expect(coffeeRow).toBeDefined();
    expect(coffeeRow?.trustGrade).toBe('C');
    expect(coffeeRow?.directionalAccuracy).toBe(33.33);
    expect(coffeeRow?.bandHitRate).toBe(33.33);

    // Kiểm tra horizon breakdown có đủ 3 khung 7, 14, 30
    expect(goldScorecard.byHorizon.map((h) => h.horizonDays)).toEqual([7, 14, 30]);
    expect(aggregateScorecardRows([]).trustGrade).toBe('PENDING');
  });

  it('endpoint GET /api/prediction/scorecard hỗ trợ lọc assetType, horizon và symbol trả về 200', async () => {
    const req = new NextRequest(
      `http://localhost:3000/api/prediction/scorecard?assetType=GOLD&horizon=7&symbol=${goldSym}`
    );
    const res = await getScorecardApi(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.filters).toEqual({
      assetType: 'GOLD',
      horizonDays: 7,
      symbol: goldSym,
    });
    expect(Array.isArray(json.byHorizon)).toBe(true);
    expect(Array.isArray(json.leaderboard)).toBe(true);
    expect(Array.isArray(json.timeline)).toBe(true);
  });
});
