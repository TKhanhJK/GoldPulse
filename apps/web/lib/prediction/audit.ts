import { prisma } from '@goldpulse/database';
import type {
  AssetType,
  PredictionAuditLogItem,
  PredictionAuditSummary,
  PredictionHorizonDays,
} from '@goldpulse/types';

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Tìm mức giá thực tế gần nhất quanh targetDate trong DB (ưu tiên phiên ngày >= targetDate, fallback về phiên gần nhất trước đó trong 48h)
 */
async function findActualPriceForTargetDate(
  symbol: string,
  assetType: AssetType,
  targetDate: Date
): Promise<number | null> {
  const windowStart = new Date(targetDate.getTime() - 24 * 60 * 60 * 1000);
  const windowEnd = new Date(targetDate.getTime() + 48 * 60 * 60 * 1000);

  if (assetType === 'COFFEE') {
    const afterRow = await prisma.coffeePrice.findFirst({
      where: {
        symbol,
        createdAt: { gte: targetDate, lte: windowEnd },
      },
      orderBy: { createdAt: 'asc' },
      select: { price: true },
    });
    if (afterRow) return afterRow.price;

    const nearRow = await prisma.coffeePrice.findFirst({
      where: {
        symbol,
        createdAt: { gte: windowStart, lte: targetDate },
      },
      orderBy: { createdAt: 'desc' },
      select: { price: true },
    });
    return nearRow ? nearRow.price : null;
  }

  const afterGold = await prisma.goldPrice.findFirst({
    where: {
      symbol,
      createdAt: { gte: targetDate, lte: windowEnd },
    },
    orderBy: { createdAt: 'asc' },
    select: { sellPrice: true },
  });
  if (afterGold) return afterGold.sellPrice;

  const nearGold = await prisma.goldPrice.findFirst({
    where: {
      symbol,
      createdAt: { gte: windowStart, lte: targetDate },
    },
    orderBy: { createdAt: 'desc' },
    select: { sellPrice: true },
  });
  return nearGold ? nearGold.sellPrice : null;
}

/**
 * Đối chiếu và chấm điểm các bản ghi PredictionLog đã đến hạn (targetDate <= now)
 */
export async function evaluateMaturePredictionLogs(symbol?: string): Promise<number> {
  const now = new Date();
  const pendingLogs = await prisma.predictionLog.findMany({
    where: {
      ...(symbol ? { symbol } : {}),
      evaluatedAt: null,
      targetDate: { lte: now },
    },
    orderBy: { targetDate: 'asc' },
    take: 25,
  });

  let updatedCount = 0;

  for (const log of pendingLogs) {
    const assetType: AssetType = log.assetType === 'COFFEE' ? 'COFFEE' : 'GOLD';
    const actualPrice = await findActualPriceForTargetDate(log.symbol, assetType, log.targetDate);
    if (actualPrice === null || !Number.isFinite(actualPrice) || actualPrice <= 0) {
      continue;
    }

    const absError = round2(Math.abs(actualPrice - log.predictedPrice));
    const ape = actualPrice > 0 ? round2((absError / actualPrice) * 100) : null;
    const predictedDelta = log.predictedPrice - log.basePrice;
    const actualDelta = actualPrice - log.basePrice;
    const directionCorrect =
      (predictedDelta >= 0 && actualDelta >= 0) || (predictedDelta < 0 && actualDelta < 0);

    await prisma.predictionLog.update({
      where: { id: log.id },
      data: {
        actualPrice: round2(actualPrice),
        absError,
        ape,
        directionCorrect,
        evaluatedAt: now,
      },
    });
    updatedCount += 1;
  }

  return updatedCount;
}

/**
 * Ghi nhận bản chụp dự báo hôm nay vào bảng PredictionLog (1 bản ghi/ngày/mã/chân trời)
 * và trả về thống kê Kiểm toán Dự báo Thực chiến.
 */
export async function recordAndSummarizePredictionAudit(params: {
  symbol: string;
  assetType: AssetType;
  horizonDays: PredictionHorizonDays;
  modelName: string;
  basePrice: number;
  predictedPrice: number;
  expectedChangePercent: number;
  lowerBound: number;
  upperBound: number;
  targetDate: Date;
  isDemoData: boolean;
}): Promise<PredictionAuditSummary> {
  if (!params.isDemoData && Number.isFinite(params.basePrice) && params.basePrice > 0) {
    const snapshotDate = new Date().toISOString().slice(0, 10);
    await prisma.predictionLog
      .upsert({
        where: {
          symbol_horizonDays_snapshotDate: {
            symbol: params.symbol,
            horizonDays: params.horizonDays,
            snapshotDate,
          },
        },
        update: {
          modelName: params.modelName,
          basePrice: round2(params.basePrice),
          predictedPrice: round2(params.predictedPrice),
          expectedChangePercent: round2(params.expectedChangePercent),
          lowerBound: round2(params.lowerBound),
          upperBound: round2(params.upperBound),
          targetDate: params.targetDate,
        },
        create: {
          symbol: params.symbol,
          assetType: params.assetType,
          horizonDays: params.horizonDays,
          modelName: params.modelName,
          basePrice: round2(params.basePrice),
          predictedPrice: round2(params.predictedPrice),
          expectedChangePercent: round2(params.expectedChangePercent),
          lowerBound: round2(params.lowerBound),
          upperBound: round2(params.upperBound),
          snapshotDate,
          targetDate: params.targetDate,
        },
      })
      .catch(() => {
        // Không làm gián đoạn API dự báo nếu ghi audit log lỗi tạm thời
      });
  }

  await evaluateMaturePredictionLogs(params.symbol).catch(() => 0);

  return getPredictionAuditSummary(params.symbol);
}

export async function getPredictionAuditSummary(symbol: string): Promise<PredictionAuditSummary> {
  const [totalLogged, evaluatedRows, recentRows] = await Promise.all([
    prisma.predictionLog.count({ where: { symbol } }),
    prisma.predictionLog.findMany({
      where: { symbol, evaluatedAt: { not: null } },
      select: { ape: true, directionCorrect: true },
      orderBy: { evaluatedAt: 'desc' },
      take: 60,
    }),
    prisma.predictionLog.findMany({
      where: { symbol },
      orderBy: [{ snapshotDate: 'desc' }, { horizonDays: 'asc' }],
      take: 8,
    }),
  ]);

  const evaluatedCount = evaluatedRows.length;
  const validApes = evaluatedRows
    .map((r) => r.ape)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  const avgApe =
    validApes.length > 0
      ? round2(validApes.reduce((sum, v) => sum + v, 0) / validApes.length)
      : null;

  const dirChecks = evaluatedRows.filter((r) => typeof r.directionCorrect === 'boolean');
  const dirHits = dirChecks.filter((r) => r.directionCorrect === true).length;
  const directionalAccuracy =
    dirChecks.length > 0 ? round2((dirHits / dirChecks.length) * 100) : null;

  const recentLogs: PredictionAuditLogItem[] = recentRows.map((row) => ({
    id: row.id,
    symbol: row.symbol,
    horizonDays: row.horizonDays,
    snapshotDate: row.snapshotDate,
    targetDate: row.targetDate.toISOString(),
    basePrice: row.basePrice,
    predictedPrice: row.predictedPrice,
    actualPrice: row.actualPrice,
    absError: row.absError,
    ape: row.ape,
    directionCorrect: row.directionCorrect,
    evaluatedAt: row.evaluatedAt ? row.evaluatedAt.toISOString() : null,
  }));

  return {
    totalLogged,
    evaluatedCount,
    avgApe,
    directionalAccuracy,
    recentLogs,
  };
}
