import { prisma } from '@goldpulse/database';
import {
  CoffeeHistoryPoint,
  CoffeeHistoryResponse,
  CoffeePriceItem,
  CoffeeType,
  CrawlResult,
  HistoryRange,
  LatestCoffeePricesResponse,
} from '@goldpulse/types';
import { CoffeeCrawlerService } from '@goldpulse/crawler';
import { HISTORY_RANGE_DAYS, verifyCronAuthHeader } from './api-services';
import { groupTopTwoBySymbol, normalizeSqlDate, toFiniteNumber } from './db-helpers';
import { getPriceUnitForSymbol } from './market-constants';

const COFFEE_PRIORITY_MAP: Record<string, number> = {
  COFFEE_VN_AVG: 1,
  COFFEE_DAK_LAK: 2,
  COFFEE_DAK_NONG: 3,
  COFFEE_GIA_LAI: 4,
  COFFEE_LAM_DONG: 5,
  COFFEE_ROBUSTA_LONDON: 6,
  COFFEE_ARABICA_NY: 7,
};

interface RawCoffeePriceRow {
  id: string;
  symbol: string;
  name: string;
  region: string;
  coffeeType: string;
  price: number | string | bigint;
  unit: string;
  currency: string;
  source: string;
  createdAt: unknown;
}

/**
 * Lấy danh sách giá cà phê mới nhất (nội địa Tây Nguyên & sàn quốc tế), tự động tính delta và % biến động
 */
export async function getLatestCoffeePricesData(): Promise<LatestCoffeePricesResponse> {
  const rankedRows = await prisma.$queryRaw<RawCoffeePriceRow[]>`
    SELECT "id", "symbol", "name", "region", "coffeeType", "price", "unit", "currency", "source", "createdAt"
    FROM (
      SELECT
        "id",
        "symbol",
        "name",
        "region",
        "coffeeType",
        "price",
        "unit",
        "currency",
        "source",
        "createdAt",
        ROW_NUMBER() OVER (PARTITION BY "symbol" ORDER BY "createdAt" DESC, "id" DESC) AS "rn"
      FROM "CoffeePrice"
    ) AS "ranked"
    WHERE "rn" <= 2
    ORDER BY "symbol" ASC, "rn" ASC
  `;

  const items: CoffeePriceItem[] = [];
  let latestUpdate = new Date(0);

  for (const [current, previous] of groupTopTwoBySymbol(rankedRows)) {
    const currentPrice = toFiniteNumber(current.price);
    const previousPrice = previous ? toFiniteNumber(previous.price) : 0;
    const rawDelta = previous ? currentPrice - previousPrice : 0;
    const delta =
      current.unit === 'VND_PER_KG'
        ? Math.round(rawDelta)
        : Math.round(rawDelta * 100) / 100;
    const deltaPercent =
      previous && previousPrice > 0
        ? Math.round((rawDelta / previousPrice) * 10000) / 100
        : 0;

    const createdAt = normalizeSqlDate(current.createdAt);
    if (createdAt > latestUpdate) {
      latestUpdate = createdAt;
    }

    items.push({
      id: current.id,
      symbol: current.symbol,
      name: current.name,
      region: current.region,
      coffeeType: current.coffeeType as CoffeeType,
      price: currentPrice,
      delta,
      deltaPercent,
      unit: current.unit as CoffeePriceItem['unit'],
      currency: current.currency as CoffeePriceItem['currency'],
      source: current.source,
      updatedAt: createdAt.toISOString(),
    });
  }

  items.sort(
    (a, b) => (COFFEE_PRIORITY_MAP[a.symbol] ?? 99) - (COFFEE_PRIORITY_MAP[b.symbol] ?? 99)
  );

  return {
    success: true,
    updatedAt: latestUpdate.getTime() > 0 ? latestUpdate.toISOString() : new Date().toISOString(),
    data: items,
  };
}

/**
 * Lấy chuỗi lịch sử giá cà phê theo symbol và khoảng thời gian (7d | 30d | 90d | 6m | 1y)
 */
export async function getCoffeePriceHistoryData(
  symbol: string,
  range: HistoryRange = '30d'
): Promise<CoffeeHistoryResponse> {
  const normalizedSymbol = symbol.trim().toUpperCase();
  const days = HISTORY_RANGE_DAYS[range] ?? 30;
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);

  const records = await prisma.coffeePrice.findMany({
    where: {
      symbol: normalizedSymbol,
      createdAt: { gte: startDate },
    },
    orderBy: { createdAt: 'asc' },
  });

  const pointsByDate = new Map<string, CoffeeHistoryPoint>();
  for (const r of records) {
    const dateKey = r.createdAt.toISOString().slice(0, 10);
    pointsByDate.set(dateKey, {
      timestamp: r.createdAt.toISOString(),
      price: r.price,
    });
  }

  const resolvedUnit = (records[0]?.unit ??
    getPriceUnitForSymbol(normalizedSymbol)) as CoffeeHistoryResponse['unit'];

  return {
    success: true,
    symbol: normalizedSymbol,
    unit: resolvedUnit,
    range,
    data: Array.from(pointsByDate.values()),
  };
}

/**
 * Thực thi crawler giá cà phê định kỳ bảo mật bằng CRON_SECRET
 */
export async function executeCoffeeCrawlerCron(
  authHeader?: string | null,
  crawlerInstance?: CoffeeCrawlerService
): Promise<CrawlResult> {
  verifyCronAuthHeader(authHeader);

  const crawler = crawlerInstance || new CoffeeCrawlerService();
  const crawlResult = await crawler.crawlAll();

  if (crawlResult.totalSaved > 0) {
    try {
      const { checkAndTriggerPriceAlerts } = await import('./alert-engine');
      await checkAndTriggerPriceAlerts([], { assetType: 'COFFEE' });
    } catch (alertErr) {
      console.error('[CRON COFFEE ALERT TRIGGER ERROR]', alertErr);
    }
  }

  try {
    const { evaluateCrawlerHealthAndAlert } = await import('./crawler-health-alert');
    await evaluateCrawlerHealthAndAlert();
  } catch (healthErr) {
    console.error('[CRON COFFEE HEALTH ALERT ERROR]', healthErr);
  }

  return crawlResult;
}
