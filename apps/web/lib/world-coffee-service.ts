import { WorldCoffeeConversion } from '@goldpulse/types';
import {
  DEFAULT_REFERENCE_ARABICA_USC_LB,
  DEFAULT_REFERENCE_ROBUSTA_USD_TON,
  DEFAULT_REFERENCE_USD_VND,
} from './market-constants';
import { fetchUsdVndRate, JsonFetcher } from './world-gold-service';
import {
  executeRedisCommand,
  getRedisRestConfig,
  RedisRestConfig,
  RedisRestFetcher,
} from './redis-rest';

// 1 kg = 2.20462262185 pound (lb); 100 US cent = 1 USD
export const LBS_PER_KG = 2.20462262185;

const CACHE_TTL_MS = 5 * 60 * 1000;
const MIN_FRESH_COOLDOWN_MS = 30 * 1000;
const REDIS_WORLD_COFFEE_KEY = 'goldpulse:world_coffee_quote';

interface CachedCoffeeQuote {
  robustaUsdPerTon: number;
  arabicaUscPerLb: number;
  usdVndRate: number;
  isLive: boolean;
  source: string;
  fetchedAt: number;
}

let cachedCoffeeQuote: CachedCoffeeQuote | null = null;

/**
 * Quy đổi giá cà phê thế giới (Robusta London USD/tấn & Arabica NY USc/lb) sang VNĐ/kg
 * và tính chênh lệch giữa giá trung bình Tây Nguyên với Robusta London quy đổi.
 */
export function calculateWorldCoffeeConversion(
  robustaUsdPerTon: number,
  arabicaUscPerLb: number,
  usdVndRate: number,
  domesticAvgVndPerKg: number
): Pick<
  WorldCoffeeConversion,
  'robustaVndPerKg' | 'arabicaVndPerKg' | 'premiumVnd' | 'premiumPercent'
> {
  const safeRobusta = Number.isFinite(robustaUsdPerTon) && robustaUsdPerTon > 0 ? robustaUsdPerTon : 0;
  const safeArabica = Number.isFinite(arabicaUscPerLb) && arabicaUscPerLb > 0 ? arabicaUscPerLb : 0;
  const safeRate = Number.isFinite(usdVndRate) && usdVndRate > 0 ? usdVndRate : 0;
  const safeDomestic = Number.isFinite(domesticAvgVndPerKg) && domesticAvgVndPerKg > 0 ? domesticAvgVndPerKg : 0;

  const robustaVndPerKg = Math.round((safeRobusta * safeRate) / 1000);
  const arabicaVndPerKg = Math.round(((safeArabica / 100) * LBS_PER_KG) * safeRate);
  const premiumVnd = Math.round(safeDomestic - robustaVndPerKg);
  const premiumPercent =
    robustaVndPerKg > 0
      ? Math.round(((safeDomestic - robustaVndPerKg) / robustaVndPerKg) * 10000) / 100
      : 0;

  return {
    robustaVndPerKg,
    arabicaVndPerKg,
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
      headers: {
        Accept: 'application/json',
        'User-Agent': 'Mozilla/5.0 GoldPulseBot/1.0',
      },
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

function extractYahooPrice(payload: Record<string, unknown>): number {
  const chart = payload.chart as
    | {
        result?: Array<{
          meta?: { regularMarketPrice?: unknown; chartPreviousClose?: unknown };
        }>;
      }
    | undefined;
  const meta = chart?.result?.[0]?.meta;
  const raw = meta?.regularMarketPrice ?? meta?.chartPreviousClose;
  const num = typeof raw === 'number' ? raw : Number(raw);
  return Number.isFinite(num) && num > 0 ? Math.round(num * 100) / 100 : 0;
}

/**
 * Lấy ảnh chụp giá sàn Robusta London, Arabica New York và tỷ giá USD/VND (có cache 5 phút).
 * Nếu ngoại tuyến hoặc nguồn chặn, trả về mốc tham chiếu minh bạch kèm isLive = false.
 */
export async function fetchWorldCoffeeSnapshot(
  domesticAvgVndPerKg: number,
  options?: {
    fetcher?: JsonFetcher;
    bypassCache?: boolean;
    preferFresh?: boolean;
    now?: number;
    fallbackRobusta?: number;
    fallbackArabica?: number;
    redisConfig?: Partial<RedisRestConfig>;
    redisFetcher?: RedisRestFetcher;
  }
): Promise<WorldCoffeeConversion> {
  const now = options?.now ?? Date.now();
  const fetcher = options?.fetcher ?? defaultJsonFetcher;
  const effectiveTtlMs = options?.preferFresh ? MIN_FRESH_COOLDOWN_MS : CACHE_TTL_MS;
  const redisCfg = getRedisRestConfig(options?.redisConfig);

  if (!options?.bypassCache && cachedCoffeeQuote && now - cachedCoffeeQuote.fetchedAt < effectiveTtlMs) {
    const calc = calculateWorldCoffeeConversion(
      cachedCoffeeQuote.robustaUsdPerTon,
      cachedCoffeeQuote.arabicaUscPerLb,
      cachedCoffeeQuote.usdVndRate,
      domesticAvgVndPerKg
    );
    return {
      robustaUsdPerTon: cachedCoffeeQuote.robustaUsdPerTon,
      arabicaUscPerLb: cachedCoffeeQuote.arabicaUscPerLb,
      usdVndRate: cachedCoffeeQuote.usdVndRate,
      domesticAvgVndPerKg,
      ...calc,
      isLive: cachedCoffeeQuote.isLive,
      source: cachedCoffeeQuote.source,
      updatedAt: new Date(cachedCoffeeQuote.fetchedAt).toISOString(),
    };
  }

  if (!options?.bypassCache && redisCfg) {
    try {
      const raw = await executeRedisCommand<string | null>(['GET', REDIS_WORLD_COFFEE_KEY], {
        config: redisCfg,
        fetcher: options?.redisFetcher,
      });
      if (raw && typeof raw === 'string') {
        const parsed = JSON.parse(raw) as CachedCoffeeQuote;
        if (
          parsed &&
          typeof parsed.robustaUsdPerTon === 'number' &&
          typeof parsed.arabicaUscPerLb === 'number' &&
          typeof parsed.usdVndRate === 'number' &&
          typeof parsed.fetchedAt === 'number' &&
          now - parsed.fetchedAt < effectiveTtlMs
        ) {
          cachedCoffeeQuote = parsed;
          const calc = calculateWorldCoffeeConversion(
            parsed.robustaUsdPerTon,
            parsed.arabicaUscPerLb,
            parsed.usdVndRate,
            domesticAvgVndPerKg
          );
          return {
            robustaUsdPerTon: parsed.robustaUsdPerTon,
            arabicaUscPerLb: parsed.arabicaUscPerLb,
            usdVndRate: parsed.usdVndRate,
            domesticAvgVndPerKg,
            ...calc,
            isLive: parsed.isLive,
            source: parsed.source,
            updatedAt: new Date(parsed.fetchedAt).toISOString(),
          };
        }
      }
    } catch {
      // Tiếp tục gọi nguồn trực tuyến khi Redis tạm gián đoạn
    }
  }

  let robustaUsdPerTon = options?.fallbackRobusta ?? DEFAULT_REFERENCE_ROBUSTA_USD_TON;
  let arabicaUscPerLb = options?.fallbackArabica ?? DEFAULT_REFERENCE_ARABICA_USC_LB;
  let usdVndRate = DEFAULT_REFERENCE_USD_VND;
  let isLive = false;
  let source = 'Tham chiếu gần nhất / DB (ngoại tuyến)';

  try {
    const [robustaRes, arabicaRes, fxRes] = await Promise.allSettled([
      fetcher('https://query1.finance.yahoo.com/v8/finance/chart/RM%3DF?interval=1d&range=5d', 4000),
      fetcher('https://query1.finance.yahoo.com/v8/finance/chart/KC%3DF?interval=1d&range=5d', 4000),
      fetchUsdVndRate({ fetcher, now }),
    ]);

    let liveParts = 0;
    if (robustaRes.status === 'fulfilled') {
      const rVal = extractYahooPrice(robustaRes.value);
      if (rVal >= 500 && rVal <= 20_000) {
        robustaUsdPerTon = rVal;
        liveParts++;
      }
    }
    if (arabicaRes.status === 'fulfilled') {
      const aVal = extractYahooPrice(arabicaRes.value);
      if (aVal >= 50 && aVal <= 1_000) {
        arabicaUscPerLb = aVal;
        liveParts++;
      }
    }
    if (fxRes.status === 'fulfilled' && fxRes.value.rate > 10_000) {
      usdVndRate = fxRes.value.rate;
    }

    if (liveParts > 0) {
      isLive = true;
      source = 'ICE Futures (Yahoo Finance) & Open ER-API (USD/VND)';
    }
  } catch {
    // Giữ trạng thái isLive = false minh bạch
  }

  cachedCoffeeQuote = {
    robustaUsdPerTon,
    arabicaUscPerLb,
    usdVndRate,
    isLive,
    source,
    fetchedAt: now,
  };

  if (redisCfg && isLive) {
    try {
      await executeRedisCommand(
        ['SET', REDIS_WORLD_COFFEE_KEY, JSON.stringify(cachedCoffeeQuote), 'PX', CACHE_TTL_MS],
        { config: redisCfg, fetcher: options?.redisFetcher }
      );
    } catch {
      // Bỏ qua lỗi Redis
    }
  }

  const calc = calculateWorldCoffeeConversion(
    robustaUsdPerTon,
    arabicaUscPerLb,
    usdVndRate,
    domesticAvgVndPerKg
  );

  return {
    robustaUsdPerTon,
    arabicaUscPerLb,
    usdVndRate,
    domesticAvgVndPerKg,
    ...calc,
    isLive,
    source,
    updatedAt: new Date(now).toISOString(),
  };
}

export function clearWorldCoffeeCache(): void {
  cachedCoffeeQuote = null;
}
