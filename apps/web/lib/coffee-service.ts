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

/**
 * Lấy danh sách giá cà phê mới nhất (nội địa Tây Nguyên & sàn quốc tế), tự động tính delta và % biến động
 */
export async function getLatestCoffeePricesData(): Promise<LatestCoffeePricesResponse> {
  const distinctSymbols = await prisma.coffeePrice.findMany({
    select: { symbol: true },
    distinct: ['symbol'],
  });

  const symbolRecordGroups = await Promise.all(
    distinctSymbols.map(({ symbol }) =>
      prisma.coffeePrice.findMany({
        where: { symbol },
        orderBy: { createdAt: 'desc' },
        take: 2,
      })
    )
  );

  const items: CoffeePriceItem[] = [];
  let latestUpdate = new Date(0);

  for (const records of symbolRecordGroups) {
    if (records.length === 0) continue;
    const current = records[0];
    const previous = records.length > 1 ? records[1] : null;

    const rawDelta = previous ? current.price - previous.price : 0;
    const delta =
      current.unit === 'VND_PER_KG'
        ? Math.round(rawDelta)
        : Math.round(rawDelta * 100) / 100;
    const deltaPercent =
      previous && previous.price > 0
        ? Math.round((rawDelta / previous.price) * 10000) / 100
        : 0;

    if (current.createdAt > latestUpdate) {
      latestUpdate = current.createdAt;
    }

    items.push({
      id: current.id,
      symbol: current.symbol,
      name: current.name,
      region: current.region,
      coffeeType: current.coffeeType as CoffeeType,
      price: current.price,
      delta,
      deltaPercent,
      unit: current.unit as CoffeePriceItem['unit'],
      currency: current.currency as CoffeePriceItem['currency'],
      source: current.source,
      updatedAt: current.createdAt.toISOString(),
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

  return crawlResult;
}
