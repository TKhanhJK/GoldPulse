import { WorldGoldConversion } from '@goldpulse/types';
import {
  DEFAULT_REFERENCE_USD_VND,
  DEFAULT_REFERENCE_XAU_USD,
} from './market-constants';
import {
  executeRedisCommand,
  getRedisRestConfig,
  RedisRestConfig,
  RedisRestFetcher,
} from './redis-rest';

// 1 lượng vàng Việt Nam = 37.5 gram; 1 troy ounce = 31.1034768 gram
export const TROY_OZ_PER_TAEL = 37.5 / 31.1034768;

const CACHE_TTL_MS = 5 * 60 * 1000; // Cache 5 phút
const MIN_FRESH_COOLDOWN_MS = 30 * 1000; // Giới hạn làm mới thủ công tối thiểu 30 giây/lần
const REDIS_WORLD_GOLD_KEY = 'goldpulse:world_gold_quote';

interface CachedMarketQuote {
  xauUsdPrice: number;
  usdVndRate: number;
  isLive: boolean;
  source: string;
  fetchedAt: number;
}

let cachedQuote: CachedMarketQuote | null = null;

export type JsonFetcher = (url: string, timeoutMs: number) => Promise<Record<string, unknown>>;

/**
 * Quy đổi giá vàng thế giới (XAU/USD) sang triệu VNĐ/lượng và tính chênh lệch với SJC trong nước
 */
export function calculateWorldGoldConversion(
  xauUsdPrice: number,
  usdVndRate: number,
  sjcSellPrice: number
): Pick<WorldGoldConversion, 'convertedVndPerTael' | 'premiumVnd' | 'premiumPercent'> {
  const safeXau = Number.isFinite(xauUsdPrice) && xauUsdPrice > 0 ? xauUsdPrice : 0;
  const safeRate = Number.isFinite(usdVndRate) && usdVndRate > 0 ? usdVndRate : 0;
  const safeSjc = Number.isFinite(sjcSellPrice) && sjcSellPrice > 0 ? sjcSellPrice : 0;

  const convertedVndPerTael =
    Math.round(((safeXau * TROY_OZ_PER_TAEL * safeRate) / 1_000_000) * 100) / 100;
  const premiumVnd = Math.round((safeSjc - convertedVndPerTael) * 100) / 100;
  const premiumPercent =
    convertedVndPerTael > 0
      ? Math.round(((safeSjc - convertedVndPerTael) / convertedVndPerTael) * 10000) / 100
      : 0;

  return {
    convertedVndPerTael,
    premiumVnd,
    premiumPercent,
  };
}

async function defaultJsonFetcher(url: string, timeoutMs: number): Promise<Record<string, unknown>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} từ ${url}`);
    }
    return (await res.json()) as Record<string, unknown>;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Lấy tỷ giá XAU/USD và USD/VND trực tuyến (có cache 5 phút).
 * Nếu mạng ngoại tuyến/bị chặn, trả về tham chiếu minh bạch với isLive = false.
 */
export async function fetchWorldGoldSnapshot(
  sjcSellPrice: number,
  options?: {
    fetcher?: JsonFetcher;
    bypassCache?: boolean;
    preferFresh?: boolean;
    now?: number;
    redisConfig?: Partial<RedisRestConfig>;
    redisFetcher?: RedisRestFetcher;
  }
): Promise<WorldGoldConversion> {
  const now = options?.now ?? Date.now();
  const fetcher = options?.fetcher ?? defaultJsonFetcher;
  const effectiveTtlMs = options?.preferFresh ? MIN_FRESH_COOLDOWN_MS : CACHE_TTL_MS;
  const redisCfg = getRedisRestConfig(options?.redisConfig);

  if (!options?.bypassCache && cachedQuote && now - cachedQuote.fetchedAt < effectiveTtlMs) {
    const calc = calculateWorldGoldConversion(cachedQuote.xauUsdPrice, cachedQuote.usdVndRate, sjcSellPrice);
    return {
      xauUsdPrice: cachedQuote.xauUsdPrice,
      usdVndRate: cachedQuote.usdVndRate,
      sjcSellPrice,
      ...calc,
      isLive: cachedQuote.isLive,
      source: cachedQuote.source,
      updatedAt: new Date(cachedQuote.fetchedAt).toISOString(),
    };
  }

  // Nếu chạy đa instance có Redis REST -> thử đọc cache dùng chung trước khi gọi API ngoài
  if (!options?.bypassCache && redisCfg) {
    try {
      const raw = await executeRedisCommand<string | null>(['GET', REDIS_WORLD_GOLD_KEY], {
        config: redisCfg,
        fetcher: options?.redisFetcher,
      });
      if (raw && typeof raw === 'string') {
        const parsed = JSON.parse(raw) as CachedMarketQuote;
        if (
          parsed &&
          typeof parsed.xauUsdPrice === 'number' &&
          typeof parsed.usdVndRate === 'number' &&
          typeof parsed.fetchedAt === 'number' &&
          now - parsed.fetchedAt < effectiveTtlMs
        ) {
          cachedQuote = parsed;
          const calc = calculateWorldGoldConversion(parsed.xauUsdPrice, parsed.usdVndRate, sjcSellPrice);
          return {
            xauUsdPrice: parsed.xauUsdPrice,
            usdVndRate: parsed.usdVndRate,
            sjcSellPrice,
            ...calc,
            isLive: parsed.isLive,
            source: parsed.source,
            updatedAt: new Date(parsed.fetchedAt).toISOString(),
          };
        }
      }
    } catch {
      // Redis tạm gián đoạn -> tiếp tục gọi nguồn trực tuyến
    }
  }

  let xauUsdPrice = DEFAULT_REFERENCE_XAU_USD;
  let usdVndRate = DEFAULT_REFERENCE_USD_VND;
  let isLive = false;
  let source = 'Tham chiếu mặc định (ngoại tuyến)';

  try {
    const [xauData, fxData] = await Promise.all([
      fetcher('https://api.gold-api.com/price/XAU', 4000),
      fetcher('https://open.er-api.com/v6/latest/USD', 4000),
    ]);

    const parsedXau = typeof xauData.price === 'number' ? xauData.price : Number(xauData.price);
    const rates = fxData.rates as Record<string, unknown> | undefined;
    const parsedVnd = rates && typeof rates.VND === 'number' ? rates.VND : Number(rates?.VND);

    if (Number.isFinite(parsedXau) && parsedXau > 500 && Number.isFinite(parsedVnd) && parsedVnd > 10000) {
      xauUsdPrice = Math.round(parsedXau * 100) / 100;
      usdVndRate = Math.round(parsedVnd);
      isLive = true;
      source = 'Gold-API (XAU/USD) & Open ER-API (USD/VND)';
    }
  } catch {
    // Giữ trạng thái isLive = false minh bạch để người dùng biết đang dùng mốc tham chiếu
  }

  cachedQuote = {
    xauUsdPrice,
    usdVndRate,
    isLive,
    source,
    fetchedAt: now,
  };

  if (redisCfg && isLive) {
    try {
      await executeRedisCommand(
        ['SET', REDIS_WORLD_GOLD_KEY, JSON.stringify(cachedQuote), 'PX', CACHE_TTL_MS],
        { config: redisCfg, fetcher: options?.redisFetcher }
      );
    } catch {
      // Không để lỗi Redis làm gián đoạn phản hồi
    }
  }

  const calc = calculateWorldGoldConversion(xauUsdPrice, usdVndRate, sjcSellPrice);
  return {
    xauUsdPrice,
    usdVndRate,
    sjcSellPrice,
    ...calc,
    isLive,
    source,
    updatedAt: new Date(now).toISOString(),
  };
}

/**
 * Lấy tỷ giá USD/VND dùng chung cho các phân hệ quy đổi quốc tế (tái sử dụng cache từ WorldGold nếu còn hạn)
 */
export async function fetchUsdVndRate(options?: {
  fetcher?: JsonFetcher;
  now?: number;
}): Promise<{ rate: number; isLive: boolean }> {
  const now = options?.now ?? Date.now();
  if (cachedQuote && now - cachedQuote.fetchedAt < CACHE_TTL_MS && cachedQuote.usdVndRate > 10000) {
    return { rate: cachedQuote.usdVndRate, isLive: cachedQuote.isLive };
  }

  const fetcher = options?.fetcher ?? defaultJsonFetcher;
  try {
    const fxData = await fetcher('https://open.er-api.com/v6/latest/USD', 4000);
    const rates = fxData.rates as Record<string, unknown> | undefined;
    const parsedVnd = rates && typeof rates.VND === 'number' ? rates.VND : Number(rates?.VND);
    if (Number.isFinite(parsedVnd) && parsedVnd > 10000) {
      return { rate: Math.round(parsedVnd), isLive: true };
    }
  } catch {
    // Fallback an toàn về tỷ giá tham chiếu
  }

  return { rate: DEFAULT_REFERENCE_USD_VND, isLive: false };
}

/**
 * Xóa cache tỷ giá quốc tế (phục vụ kiểm thử tự động)
 */
export function clearWorldGoldCache(): void {
  cachedQuote = null;
}
