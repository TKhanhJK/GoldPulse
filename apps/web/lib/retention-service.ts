import { prisma } from '@goldpulse/database';
import { verifyCronAuthHeader } from './api-services';

export const DEFAULT_RETENTION_DAYS = 90;

export interface RawPriceSample {
  id: string;
  buyPrice: number;
  sellPrice: number;
  createdAt: Date;
}

export interface DailyOhlcSummary {
  openBuy: number;
  highBuy: number;
  lowBuy: number;
  closeBuy: number;
  openSell: number;
  highSell: number;
  lowSell: number;
  closeSell: number;
  sampleCount: number;
  keepRowId: string;
  redundantRowIds: string[];
}

export interface AssetRetentionStats {
  scannedRows: number;
  rollupsUpserted: number;
  prunedRows: number;
}

export interface RetentionRunResult {
  cutoffDate: string;
  retentionDays: number;
  dryRun: boolean;
  gold: AssetRetentionStats;
  coffee: AssetRetentionStats;
}

function toUtcDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Tính toán bộ chỉ số OHLC trong ngày từ danh sách mẫu đã sắp xếp tăng dần theo thời gian.
 * Giữ lại đúng 1 bản ghi cuối ngày (`keepRowId`) làm điểm neo tương thích ngược cho biểu đồ lịch sử.
 */
export function computeDailyOhlc(samples: RawPriceSample[]): DailyOhlcSummary {
  if (samples.length === 0) {
    throw new Error('Cannot compute daily OHLC from empty samples');
  }

  const ordered = [...samples].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const first = ordered[0];
  const last = ordered[ordered.length - 1];

  let highBuy = first.buyPrice;
  let lowBuy = first.buyPrice;
  let highSell = first.sellPrice;
  let lowSell = first.sellPrice;

  for (const row of ordered) {
    if (row.buyPrice > highBuy) highBuy = row.buyPrice;
    if (row.buyPrice < lowBuy) lowBuy = row.buyPrice;
    if (row.sellPrice > highSell) highSell = row.sellPrice;
    if (row.sellPrice < lowSell) lowSell = row.sellPrice;
  }

  return {
    openBuy: first.buyPrice,
    highBuy,
    lowBuy,
    closeBuy: last.buyPrice,
    openSell: first.sellPrice,
    highSell,
    lowSell,
    closeSell: last.sellPrice,
    sampleCount: ordered.length,
    keepRowId: last.id,
    redundantRowIds: ordered.slice(0, -1).map((r) => r.id),
  };
}

/**
 * Tổng hợp dữ liệu giá Vàng & Cà phê cũ hơn `retentionDays` ngày vào bảng `DailyPriceRollup`
 * và nén bớt các bản ghi intraday dư thừa (chỉ giữ lại 1 bản ghi đóng cửa mỗi ngày).
 */
export async function runDailyRollupAndRetention(options?: {
  retentionDays?: number;
  dryRun?: boolean;
  now?: Date;
}): Promise<RetentionRunResult> {
  const rawDays = options?.retentionDays ?? DEFAULT_RETENTION_DAYS;
  const retentionDays = Math.min(3650, Math.max(1, Math.floor(rawDays)));
  const dryRun = Boolean(options?.dryRun);
  const now = options?.now ?? new Date();
  const cutoffDate = new Date(now.getTime() - retentionDays * 24 * 60 * 60 * 1000);

  // 1. GoldPrice rollup & pruning
  const oldGoldRows = await prisma.goldPrice.findMany({
    where: { createdAt: { lt: cutoffDate } },
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      symbol: true,
      buyPrice: true,
      sellPrice: true,
      createdAt: true,
    },
  });

  const goldGroups = new Map<string, { symbol: string; dateKey: string; rows: RawPriceSample[] }>();
  for (const row of oldGoldRows) {
    const dateKey = toUtcDateKey(row.createdAt);
    const key = `${row.symbol}::${dateKey}`;
    const bucket = goldGroups.get(key) ?? { symbol: row.symbol, dateKey, rows: [] };
    bucket.rows.push(row);
    goldGroups.set(key, bucket);
  }

  let goldRollupsUpserted = 0;
  let goldPrunedRows = 0;

  for (const group of goldGroups.values()) {
    const ohlc = computeDailyOhlc(group.rows);
    goldRollupsUpserted += 1;
    goldPrunedRows += ohlc.redundantRowIds.length;

    if (!dryRun) {
      await prisma.dailyPriceRollup.upsert({
        where: {
          symbol_dateKey: {
            symbol: group.symbol,
            dateKey: group.dateKey,
          },
        },
        update: {
          openBuy: ohlc.openBuy,
          highBuy: ohlc.highBuy,
          lowBuy: ohlc.lowBuy,
          closeBuy: ohlc.closeBuy,
          openSell: ohlc.openSell,
          highSell: ohlc.highSell,
          lowSell: ohlc.lowSell,
          closeSell: ohlc.closeSell,
          sampleCount: ohlc.sampleCount,
        },
        create: {
          symbol: group.symbol,
          assetType: 'GOLD',
          dateKey: group.dateKey,
          openBuy: ohlc.openBuy,
          highBuy: ohlc.highBuy,
          lowBuy: ohlc.lowBuy,
          closeBuy: ohlc.closeBuy,
          openSell: ohlc.openSell,
          highSell: ohlc.highSell,
          lowSell: ohlc.lowSell,
          closeSell: ohlc.closeSell,
          sampleCount: ohlc.sampleCount,
          unit: 'MILLION_VND_PER_TAEL',
        },
      });

      if (ohlc.redundantRowIds.length > 0) {
        await prisma.goldPrice.deleteMany({
          where: { id: { in: ohlc.redundantRowIds } },
        });
      }
    }
  }

  // 2. CoffeePrice rollup & pruning
  const oldCoffeeRows = await prisma.coffeePrice.findMany({
    where: { createdAt: { lt: cutoffDate } },
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      symbol: true,
      price: true,
      unit: true,
      createdAt: true,
    },
  });

  const coffeeGroups = new Map<
    string,
    { symbol: string; dateKey: string; unit: string; rows: RawPriceSample[] }
  >();
  for (const row of oldCoffeeRows) {
    const dateKey = toUtcDateKey(row.createdAt);
    const key = `${row.symbol}::${dateKey}`;
    const bucket = coffeeGroups.get(key) ?? {
      symbol: row.symbol,
      dateKey,
      unit: row.unit,
      rows: [],
    };
    bucket.rows.push({
      id: row.id,
      buyPrice: row.price,
      sellPrice: row.price,
      createdAt: row.createdAt,
    });
    coffeeGroups.set(key, bucket);
  }

  let coffeeRollupsUpserted = 0;
  let coffeePrunedRows = 0;

  for (const group of coffeeGroups.values()) {
    const ohlc = computeDailyOhlc(group.rows);
    coffeeRollupsUpserted += 1;
    coffeePrunedRows += ohlc.redundantRowIds.length;

    if (!dryRun) {
      await prisma.dailyPriceRollup.upsert({
        where: {
          symbol_dateKey: {
            symbol: group.symbol,
            dateKey: group.dateKey,
          },
        },
        update: {
          openBuy: ohlc.openBuy,
          highBuy: ohlc.highBuy,
          lowBuy: ohlc.lowBuy,
          closeBuy: ohlc.closeBuy,
          openSell: ohlc.openSell,
          highSell: ohlc.highSell,
          lowSell: ohlc.lowSell,
          closeSell: ohlc.closeSell,
          sampleCount: ohlc.sampleCount,
          unit: group.unit,
        },
        create: {
          symbol: group.symbol,
          assetType: 'COFFEE',
          dateKey: group.dateKey,
          openBuy: ohlc.openBuy,
          highBuy: ohlc.highBuy,
          lowBuy: ohlc.lowBuy,
          closeBuy: ohlc.closeBuy,
          openSell: ohlc.openSell,
          highSell: ohlc.highSell,
          lowSell: ohlc.lowSell,
          closeSell: ohlc.closeSell,
          sampleCount: ohlc.sampleCount,
          unit: group.unit,
        },
      });

      if (ohlc.redundantRowIds.length > 0) {
        await prisma.coffeePrice.deleteMany({
          where: { id: { in: ohlc.redundantRowIds } },
        });
      }
    }
  }

  return {
    cutoffDate: cutoffDate.toISOString(),
    retentionDays,
    dryRun,
    gold: {
      scannedRows: oldGoldRows.length,
      rollupsUpserted: goldRollupsUpserted,
      prunedRows: goldPrunedRows,
    },
    coffee: {
      scannedRows: oldCoffeeRows.length,
      rollupsUpserted: coffeeRollupsUpserted,
      prunedRows: coffeePrunedRows,
    },
  };
}

/**
 * Thực thi tác vụ nén & tổng hợp OHLC theo ngày bảo mật bằng CRON_SECRET
 */
export async function executeRetentionCron(
  authHeader?: string | null,
  options?: { retentionDays?: number; dryRun?: boolean }
): Promise<RetentionRunResult> {
  verifyCronAuthHeader(authHeader);
  return runDailyRollupAndRetention(options);
}
