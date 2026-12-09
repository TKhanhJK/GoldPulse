import { prisma } from '@goldpulse/database';
import type {
  AssetType,
  HorizonAccuracyStat,
  PredictionHorizonDays,
  PredictionScorecardResponse,
  PredictionTrustGrade,
  ScorecardOverallStats,
  ScorecardTimelinePoint,
  SymbolScorecardRow,
} from '@goldpulse/types';
import { evaluateMaturePredictionLogs } from './audit';

const HORIZONS: PredictionHorizonDays[] = [7, 14, 30];
export const MIN_EVALUATED_FOR_GRADE = 3;

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export interface RawPredictionLogRecord {
  id: string;
  symbol: string;
  assetType: string;
  horizonDays: number;
  basePrice: number;
  predictedPrice: number;
  lowerBound: number;
  upperBound: number;
  snapshotDate: string;
  targetDate: Date;
  actualPrice: number | null;
  absError: number | null;
  ape: number | null;
  directionCorrect: boolean | null;
  evaluatedAt: Date | null;
}

/**
 * Kiểm tra xem giá thực tế có nằm trong dải vùng tin cậy 95% [lowerBound, upperBound] hay không.
 */
export function isPriceWithinConfidenceBand(
  actualPrice: number,
  lowerBound: number,
  upperBound: number
): boolean {
  const low = Math.min(lowerBound, upperBound);
  const high = Math.max(lowerBound, upperBound);
  return actualPrice >= low && actualPrice <= high;
}

/**
 * Xếp hạng độ tin cậy thực chiến (Trust Grade) của mô hình AI:
 * - A: >= 3 mẫu đối chiếu, đúng xu hướng >= 70% và MAPE <= 2.5%
 * - B: >= 3 mẫu đối chiếu, đúng xu hướng >= 55% và MAPE <= 5.0%
 * - C: >= 3 mẫu đối chiếu nhưng dưới ngưỡng trên
 * - PENDING: chưa đủ 3 mẫu đến hạn đối chiếu
 */
export function computeTrustGrade(params: {
  evaluatedCount: number;
  directionalAccuracy: number | null;
  avgApe: number | null;
}): PredictionTrustGrade {
  if (
    params.evaluatedCount < MIN_EVALUATED_FOR_GRADE ||
    params.directionalAccuracy === null ||
    params.avgApe === null
  ) {
    return 'PENDING';
  }
  if (params.directionalAccuracy >= 70 && params.avgApe <= 2.5) {
    return 'A';
  }
  if (params.directionalAccuracy >= 55 && params.avgApe <= 5.0) {
    return 'B';
  }
  return 'C';
}

/**
 * Tổng hợp bộ chỉ số độ chính xác từ danh sách bản ghi PredictionLog.
 */
export function aggregateScorecardRows(rows: RawPredictionLogRecord[]): ScorecardOverallStats {
  const totalLogged = rows.length;
  const evaluated = rows.filter(
    (r) =>
      r.evaluatedAt !== null &&
      typeof r.actualPrice === 'number' &&
      Number.isFinite(r.actualPrice)
  );
  const evaluatedCount = evaluated.length;
  const pendingCount = Math.max(0, totalLogged - evaluatedCount);

  if (evaluatedCount === 0) {
    return {
      totalLogged,
      evaluatedCount: 0,
      pendingCount,
      directionalAccuracy: null,
      avgApe: null,
      avgMae: null,
      bandHitRate: null,
      trustGrade: 'PENDING',
    };
  }

  const validApes = evaluated
    .map((r) => r.ape)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  const avgApe =
    validApes.length > 0
      ? round2(validApes.reduce((sum, v) => sum + v, 0) / validApes.length)
      : null;

  const validMaes = evaluated
    .map((r) =>
      typeof r.absError === 'number' && Number.isFinite(r.absError)
        ? r.absError
        : Math.abs((r.actualPrice ?? 0) - r.predictedPrice)
    )
    .filter((v) => Number.isFinite(v));
  const avgMae =
    validMaes.length > 0
      ? round2(validMaes.reduce((sum, v) => sum + v, 0) / validMaes.length)
      : null;

  const dirChecks = evaluated.filter((r) => typeof r.directionCorrect === 'boolean');
  const dirHits = dirChecks.filter((r) => r.directionCorrect === true).length;
  const directionalAccuracy =
    dirChecks.length > 0 ? round2((dirHits / dirChecks.length) * 100) : null;

  const bandHits = evaluated.filter((r) =>
    isPriceWithinConfidenceBand(r.actualPrice as number, r.lowerBound, r.upperBound)
  ).length;
  const bandHitRate = round2((bandHits / evaluatedCount) * 100);

  const trustGrade = computeTrustGrade({
    evaluatedCount,
    directionalAccuracy,
    avgApe,
  });

  return {
    totalLogged,
    evaluatedCount,
    pendingCount,
    directionalAccuracy,
    avgApe,
    avgMae,
    bandHitRate,
    trustGrade,
  };
}

export interface GetScorecardOptions {
  assetType?: 'ALL' | AssetType;
  horizonDays?: PredictionHorizonDays | null;
  symbol?: string | null;
  skipEvaluate?: boolean;
}

/**
 * Truy vấn và tổng hợp Bảng Minh bạch Hiệu suất Dự báo AI (AI Accuracy Scorecard & Leaderboard)
 * xuyên suốt tất cả các mã Vàng & Cà phê.
 */
export async function getPredictionScorecard(
  options?: GetScorecardOptions
): Promise<PredictionScorecardResponse> {
  const assetType: 'ALL' | AssetType =
    options?.assetType === 'GOLD' || options?.assetType === 'COFFEE'
      ? options.assetType
      : 'ALL';
  const horizonDays: PredictionHorizonDays | null =
    options?.horizonDays === 7 || options?.horizonDays === 14 || options?.horizonDays === 30
      ? options.horizonDays
      : null;
  const requestedSymbol = options?.symbol?.trim().toUpperCase() || null;

  if (!options?.skipEvaluate) {
    await evaluateMaturePredictionLogs().catch(() => 0);
  }

  const allRows = await prisma.predictionLog.findMany({
    where: {
      ...(assetType !== 'ALL' ? { assetType } : {}),
    },
    orderBy: [{ targetDate: 'asc' }, { snapshotDate: 'asc' }],
    take: 1000,
  });

  // Phân tích theo chân trời 7D / 14D / 30D (luôn dựa trên assetType filter để so sánh đầy đủ)
  const byHorizon: HorizonAccuracyStat[] = HORIZONS.map((h) => {
    const hRows = allRows.filter((r) => r.horizonDays === h);
    const stats = aggregateScorecardRows(hRows);
    return {
      horizonDays: h,
      totalLogged: stats.totalLogged,
      evaluatedCount: stats.evaluatedCount,
      directionalAccuracy: stats.directionalAccuracy,
      avgApe: stats.avgApe,
      bandHitRate: stats.bandHitRate,
    };
  });

  // Áp dụng filter horizonDays cho overall & leaderboard
  const scopedRows =
    horizonDays !== null ? allRows.filter((r) => r.horizonDays === horizonDays) : allRows;

  const overall = aggregateScorecardRows(scopedRows);

  // Gom nhóm theo từng mã tài sản để lập bảng xếp hạng (Leaderboard)
  const bySymbol = new Map<string, RawPredictionLogRecord[]>();
  for (const row of scopedRows) {
    const list = bySymbol.get(row.symbol) ?? [];
    list.push(row);
    bySymbol.set(row.symbol, list);
  }

  const leaderboard: SymbolScorecardRow[] = [];
  for (const [sym, symRows] of bySymbol.entries()) {
    const stats = aggregateScorecardRows(symRows);
    const evaluatedDates = symRows
      .map((r) => r.evaluatedAt)
      .filter((d): d is Date => d instanceof Date)
      .sort((a, b) => b.getTime() - a.getTime());

    const rowAssetType: AssetType = symRows[0]?.assetType === 'COFFEE' ? 'COFFEE' : 'GOLD';

    leaderboard.push({
      symbol: sym,
      assetType: rowAssetType,
      totalLogged: stats.totalLogged,
      evaluatedCount: stats.evaluatedCount,
      directionalAccuracy: stats.directionalAccuracy,
      avgApe: stats.avgApe,
      avgMae: stats.avgMae,
      bandHitRate: stats.bandHitRate,
      trustGrade: stats.trustGrade,
      lastEvaluatedAt: evaluatedDates[0] ? evaluatedDates[0].toISOString() : null,
    });
  }

  // Sắp xếp: ưu tiên mã đã kiểm toán -> directionalAccuracy cao -> avgApe thấp -> totalLogged cao
  leaderboard.sort((a, b) => {
    const aHasEval = a.evaluatedCount > 0 ? 1 : 0;
    const bHasEval = b.evaluatedCount > 0 ? 1 : 0;
    if (aHasEval !== bHasEval) return bHasEval - aHasEval;

    const aDir = a.directionalAccuracy ?? -1;
    const bDir = b.directionalAccuracy ?? -1;
    if (aDir !== bDir) return bDir - aDir;

    const aApe = a.avgApe ?? Number.POSITIVE_INFINITY;
    const bApe = b.avgApe ?? Number.POSITIVE_INFINITY;
    if (aApe !== bApe) return aApe - bApe;

    return b.totalLogged - a.totalLogged;
  });

  // Chọn mã hiển thị trên biểu đồ Predicted vs. Actual
  const timelineSymbol =
    requestedSymbol && bySymbol.has(requestedSymbol)
      ? requestedSymbol
      : requestedSymbol || leaderboard[0]?.symbol || null;

  const timelineSourceRows = timelineSymbol
    ? scopedRows.filter(
        (r) =>
          r.symbol === timelineSymbol &&
          r.evaluatedAt !== null &&
          typeof r.actualPrice === 'number' &&
          Number.isFinite(r.actualPrice)
      )
    : [];

  const timeline: ScorecardTimelinePoint[] = timelineSourceRows.slice(-30).map((r) => {
    const actualPrice = r.actualPrice as number;
    const absError =
      typeof r.absError === 'number' && Number.isFinite(r.absError)
        ? r.absError
        : round2(Math.abs(actualPrice - r.predictedPrice));
    const withinBand = isPriceWithinConfidenceBand(actualPrice, r.lowerBound, r.upperBound);
    return {
      id: r.id,
      symbol: r.symbol,
      assetType: r.assetType === 'COFFEE' ? 'COFFEE' : 'GOLD',
      horizonDays: r.horizonDays,
      snapshotDate: r.snapshotDate,
      targetDate: r.targetDate.toISOString(),
      basePrice: r.basePrice,
      predictedPrice: r.predictedPrice,
      actualPrice,
      lowerBound: r.lowerBound,
      upperBound: r.upperBound,
      absError,
      ape: r.ape,
      directionCorrect: Boolean(r.directionCorrect),
      withinBand,
    };
  });

  return {
    success: true,
    generatedAt: new Date().toISOString(),
    filters: {
      assetType,
      horizonDays,
      symbol: requestedSymbol,
    },
    overall,
    byHorizon,
    leaderboard,
    timelineSymbol,
    timeline,
  };
}
