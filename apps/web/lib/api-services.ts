import crypto from 'crypto';
import { prisma } from '@goldpulse/database';
import { GoldPriceItem, LatestPricesResponse, PriceHistoryPoint, PriceHistoryResponse, HistoryRange, NewsPaginationResponse, CrawlResult, NewsCrawlResult, NewsSentiment } from '@goldpulse/types';
import { CrawlerService, NewsCrawlerService } from '@goldpulse/crawler';
import { buildContainsFilter, groupTopTwoBySymbol, normalizeSqlDate, toFiniteNumber } from './db-helpers';
import { computeMarketSentimentSummary, resolveNewsAiFields } from './news-intelligence';

const DEV_FALLBACK_CRON_SECRET = 'goldpulse_dev_only_cron_secret_not_for_production';

/**
 * Lấy CRON_SECRET từ biến môi trường.
 * Trong môi trường production bắt buộc phải cấu hình CRON_SECRET.
 */
export function getCronSecret(): string {
  const secret = process.env.CRON_SECRET?.trim();
  if (secret) {
    return secret;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('CRITICAL SECURITY ERROR: Thiếu biến môi trường CRON_SECRET trong môi trường production');
  }
  return DEV_FALLBACK_CRON_SECRET;
}

/**
 * So sánh token bằng thuật toán thời gian hằng (chống timing attack)
 */
function safeCompareSecrets(provided: string, expected: string): boolean {
  const providedBuf = Buffer.from(provided, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (providedBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

/**
 * Kiểm tra Authorization header có chứa CRON_SECRET hợp lệ không (không throw lỗi)
 */
export function isValidCronAuthHeader(authHeader?: string | null): boolean {
  if (!authHeader) return false;
  try {
    const expectedSecret = getCronSecret();
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!token) return false;
    return safeCompareSecrets(token, expectedSecret);
  } catch {
    return false;
  }
}

/**
 * Xác thực CRON_SECRET cho các endpoint Cron, throw lỗi UNAUTHORIZED nếu không hợp lệ
 */
export function verifyCronAuthHeader(authHeader?: string | null): void {
  const expectedSecret = getCronSecret();

  if (!authHeader) {
    throw new Error('UNAUTHORIZED: Thiếu header xác thực Authorization');
  }

  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token || !safeCompareSecrets(token, expectedSecret)) {
    throw new Error('UNAUTHORIZED: Token CRON_SECRET không hợp lệ');
  }
}

/**
 * Lấy danh sách giá vàng mới nhất, tự động tính toán biến động deltaBuy, deltaSell và spread
 */
interface RawGoldPriceRow {
  id: string;
  symbol: string;
  name: string;
  buyPrice: number | string | bigint;
  sellPrice: number | string | bigint;
  source: string;
  createdAt: unknown;
}

export async function getLatestPricesData(): Promise<LatestPricesResponse> {
  // Một truy vấn Window Function (ROW_NUMBER) lấy tối đa 2 bản ghi mới nhất mỗi symbol,
  // loại bỏ hoàn toàn mô hình 1 + N truy vấn và hoạt động đồng nhất trên SQLite & PostgreSQL.
  const rankedRows = await prisma.$queryRaw<RawGoldPriceRow[]>`
    SELECT "id", "symbol", "name", "buyPrice", "sellPrice", "source", "createdAt"
    FROM (
      SELECT
        "id",
        "symbol",
        "name",
        "buyPrice",
        "sellPrice",
        "source",
        "createdAt",
        ROW_NUMBER() OVER (PARTITION BY "symbol" ORDER BY "createdAt" DESC, "id" DESC) AS "rn"
      FROM "GoldPrice"
    ) AS "ranked"
    WHERE "rn" <= 2
    ORDER BY "symbol" ASC, "rn" ASC
  `;

  const items: GoldPriceItem[] = [];
  let latestUpdate = new Date(0);

  for (const [current, previous] of groupTopTwoBySymbol(rankedRows)) {
    const currentBuy = toFiniteNumber(current.buyPrice);
    const currentSell = toFiniteNumber(current.sellPrice);
    const previousBuy = previous ? toFiniteNumber(previous.buyPrice) : 0;
    const previousSell = previous ? toFiniteNumber(previous.sellPrice) : 0;

    const deltaBuy = previous
      ? Math.round((currentBuy - previousBuy) * 100) / 100
      : 0;
    const deltaSell = previous
      ? Math.round((currentSell - previousSell) * 100) / 100
      : 0;
    const spread = Math.round((currentSell - currentBuy) * 100) / 100;
    const createdAt = normalizeSqlDate(current.createdAt);

    if (createdAt > latestUpdate) {
      latestUpdate = createdAt;
    }

    items.push({
      id: current.id,
      symbol: current.symbol,
      name: current.name,
      source: current.source,
      buyPrice: currentBuy,
      sellPrice: currentSell,
      deltaBuy,
      deltaSell,
      spread,
      updatedAt: createdAt.toISOString(),
    });
  }

  // Sắp xếp ưu tiên: SJC trước, sau đó đến DOJI, PNJ, BTMC
  const priorityMap: Record<string, number> = {
    'SJC_1L': 1,
    'SJC_NHAN': 2,
    'DOJI_HN': 3,
    'DOJI_HCM': 4,
    'DOJI_NHAN': 5,
    'PNJ_24K': 6,
    'PNJ_TRANGSUC': 7,
    'BTMC_SJC': 8,
    'BTMC_NHAN': 9,
  };

  items.sort((a, b) => (priorityMap[a.symbol] || 99) - (priorityMap[b.symbol] || 99));

  // Kích hoạt cào giá vàng ngầm (Stale-While-Revalidate mỗi 15 phút) mà không chặn response hiện tại
  if (items.length > 0 && latestUpdate.getTime() > 0) {
    import('./auto-refresh-prices')
      .then(({ maybeTriggerBackgroundGoldRefresh }) => {
        maybeTriggerBackgroundGoldRefresh(latestUpdate);
      })
      .catch(() => {
        // Không làm ảnh hưởng tới response chính
      });
  }

  return {
    success: true,
    updatedAt: latestUpdate.getTime() > 0 ? latestUpdate.toISOString() : new Date().toISOString(),
    data: items,
  };
}

export const HISTORY_RANGE_DAYS: Record<HistoryRange, number> = {
  '7d': 7,
  '30d': 30,
  '90d': 90,
  '6m': 180,
  '1y': 365,
};

export function parseHistoryRange(raw: string | null | undefined, fallback: HistoryRange = '7d'): HistoryRange {
  if (!raw) return fallback;
  const normalized = raw.trim().toLowerCase() as HistoryRange;
  return normalized in HISTORY_RANGE_DAYS ? normalized : fallback;
}

export type HistoryRangeParamResult =
  | { ok: true; value: HistoryRange }
  | { ok: false; error: string };

/**
 * Phân tích tham số ?range= có kiểm tra lỗi nghiêm ngặt (trả ok=false khi giá trị không hợp lệ).
 */
export function parseHistoryRangeParam(
  raw: string | null | undefined,
  defaultRange: HistoryRange = '30d'
): HistoryRangeParamResult {
  if (raw === null || raw === undefined || raw.trim() === '') {
    return { ok: true, value: defaultRange };
  }
  const normalized = raw.trim().toLowerCase() as HistoryRange;
  if (!(normalized in HISTORY_RANGE_DAYS)) {
    return {
      ok: false,
      error: 'Tham số "range" không hợp lệ (chỉ hỗ trợ 7d, 30d, 90d, 6m, 1y)',
    };
  }
  return { ok: true, value: normalized };
}

/**
 * Lấy lịch sử biến động giá theo symbol và khoảng thời gian (7d | 30d | 90d | 6m | 1y)
 */
export async function getPriceHistoryData(
  symbol: string,
  range: HistoryRange = '7d'
): Promise<PriceHistoryResponse> {
  const days = HISTORY_RANGE_DAYS[range] ?? 7;
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);

  const records = await prisma.goldPrice.findMany({
    where: {
      symbol,
      createdAt: {
        gte: startDate,
      },
    },
    orderBy: {
      createdAt: 'asc',
    },
  });

  // Gom nhóm dữ liệu theo ngày để biểu đồ mượt mà không bị trùng điểm cùng ngày
  const pointsByDate = new Map<string, { timestamp: string; buyPrice: number; sellPrice: number }>();

  for (const r of records) {
    const dateKey = r.createdAt.toISOString().slice(0, 10);
    // Lưu điểm cuối cùng trong ngày
    pointsByDate.set(dateKey, {
      timestamp: r.createdAt.toISOString(),
      buyPrice: r.buyPrice,
      sellPrice: r.sellPrice,
    });
  }

  const data: PriceHistoryPoint[] = Array.from(pointsByDate.values());

  return {
    success: true,
    symbol,
    range,
    data,
  };
}

export interface NewsFilterOptions {
  source?: string;
  query?: string;
  category?: 'GOLD' | 'COFFEE' | 'ALL';
  sentiment?: NewsSentiment | 'ALL';
}

/**
 * Lấy danh sách tin tức chính sách có phân trang, lọc theo nguồn, tâm lý AI và tìm kiếm từ khóa
 */
export async function getNewsData(
  page = 1,
  limit = 6,
  filters?: NewsFilterOptions
): Promise<NewsPaginationResponse> {
  const safePage = Number.isFinite(page) ? Math.max(1, Math.floor(page)) : 1;
  const safeLimit = Number.isFinite(limit) ? Math.max(1, Math.min(50, Math.floor(limit))) : 6;
  const skip = (safePage - 1) * safeLimit;

  const sourceFilter = filters?.source?.trim();
  const queryFilter = filters?.query?.trim();
  const categoryFilter = filters?.category?.trim().toUpperCase();
  const sentimentFilter = filters?.sentiment?.trim().toUpperCase();

  const where: Record<string, unknown> = {};
  if (categoryFilter === 'GOLD' || categoryFilter === 'COFFEE') {
    where.category = categoryFilter;
  }
  if (
    sentimentFilter === 'BULLISH' ||
    sentimentFilter === 'BEARISH' ||
    sentimentFilter === 'NEUTRAL'
  ) {
    where.sentiment = sentimentFilter;
  }
  if (sourceFilter && sourceFilter.toUpperCase() !== 'ALL') {
    where.source = sourceFilter;
  }
  if (queryFilter) {
    const filter = buildContainsFilter(queryFilter);
    where.OR = [
      { title: filter },
      { summary: filter },
      { source: filter },
    ];
  }

  const distinctSourcesWhere: Record<string, unknown> = {};
  if (categoryFilter === 'GOLD' || categoryFilter === 'COFFEE') {
    distinctSourcesWhere.category = categoryFilter;
  }
  const summaryCategory =
    categoryFilter === 'GOLD' || categoryFilter === 'COFFEE' ? categoryFilter : 'ALL';

  const [totalItems, items, distinctSources, sentimentSummary] = await Promise.all([
    prisma.news.count({ where }),
    prisma.news.findMany({
      where,
      skip,
      take: safeLimit,
      orderBy: {
        publishedAt: 'desc',
      },
    }),
    prisma.news.findMany({
      where: distinctSourcesWhere,
      select: { source: true },
      distinct: ['source'],
      orderBy: { source: 'asc' },
    }),
    computeMarketSentimentSummary(summaryCategory),
  ]);

  return {
    success: true,
    pagination: {
      page: safePage,
      limit: safeLimit,
      totalItems,
      totalPages: Math.ceil(totalItems / safeLimit) || 1,
    },
    sources: distinctSources.map((s) => s.source),
    sentimentSummary,
    data: items.map((n) => {
      const ai = resolveNewsAiFields(n);
      return {
        id: n.id,
        title: n.title,
        summary: n.summary,
        source: n.source,
        url: n.url,
        category: (n.category === 'COFFEE' ? 'COFFEE' : 'GOLD') as 'GOLD' | 'COFFEE',
        sentiment: ai.sentiment,
        impactScore: ai.impactScore,
        aiSummary: ai.aiSummary,
        tags: ai.tags,
        analyzedAt: ai.analyzedAt,
        publishedAt: n.publishedAt.toISOString(),
        createdAt: n.createdAt.toISOString(),
      };
    }),
  };
}

/**
 * Thực thi crawler định kỳ bảo mật bằng CRON_SECRET
 */
export async function executeCrawlerCron(
  authHeader?: string | null,
  crawlerInstance?: CrawlerService
): Promise<CrawlResult> {
  verifyCronAuthHeader(authHeader);

  const crawler = crawlerInstance || new CrawlerService();
  const crawlResult = await crawler.crawlAll();

  // Tự động kiểm tra cảnh báo giá, xóa cache ngữ cảnh chat và phát tán cập nhật thời gian thực tới client SSE
  if (crawlResult.totalSaved > 0) {
    try {
      const { clearChatContextCache } = await import('./chat-context');
      clearChatContextCache();
    } catch {
      // Bỏ qua nếu module chat chưa khởi tạo
    }

    try {
      const { checkAndTriggerPriceAlerts } = await import('./alert-engine');
      await checkAndTriggerPriceAlerts(undefined, { assetType: 'GOLD' });
    } catch (alertErr) {
      console.error('[CRON ALERT TRIGGER ERROR] Không thể kiểm tra cảnh báo giá sau crawl:', alertErr);
    }

    try {
      const { notifyMarketPricesUpdated } = await import('./realtime-service');
      await notifyMarketPricesUpdated();
    } catch (realtimeErr) {
      console.error('[CRON REALTIME NOTIFY ERROR] Không thể phát tán dữ liệu SSE sau crawl:', realtimeErr);
    }
  }

  try {
    const { evaluateCrawlerHealthAndAlert } = await import('./crawler-health-alert');
    await evaluateCrawlerHealthAndAlert();
  } catch (healthErr) {
    console.error('[CRON CRAWLER HEALTH ALERT ERROR]', healthErr);
  }

  return crawlResult;
}

/**
 * Thực thi crawler tin tức chính sách định kỳ bảo mật bằng CRON_SECRET
 */
export async function executeNewsCrawlerCron(
  authHeader?: string | null,
  newsCrawlerInstance?: NewsCrawlerService
): Promise<NewsCrawlResult> {
  verifyCronAuthHeader(authHeader);

  const newsCrawler = newsCrawlerInstance || new NewsCrawlerService();
  const result = await newsCrawler.crawlAllNews();

  try {
    const { evaluateCrawlerHealthAndAlert } = await import('./crawler-health-alert');
    await evaluateCrawlerHealthAndAlert({ sources: ['NEWS'] });
  } catch (healthErr) {
    console.error('[CRON NEWS HEALTH ALERT ERROR]', healthErr);
  }

  return result;
}

