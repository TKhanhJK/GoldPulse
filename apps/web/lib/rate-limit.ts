import { NextResponse } from 'next/server';
import {
  executeRedisCommand,
  executeRedisPipeline,
  getRedisRestConfig,
  RedisRestConfig,
  RedisRestFetcher,
} from './redis-rest';

export interface RateLimitConfig {
  limit: number;
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
}

interface BucketEntry {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, BucketEntry>();
const PRUNE_THRESHOLD = 1000;

/**
 * Dọn các bucket đã hết hạn để tránh rò rỉ bộ nhớ trên server chạy dài ngày
 */
function pruneExpiredBuckets(now: number): void {
  if (buckets.size < PRUNE_THRESHOLD) return;
  for (const [key, entry] of buckets.entries()) {
    if (entry.resetAt <= now) {
      buckets.delete(key);
    }
  }
}

/**
 * Trích xuất địa chỉ IP client từ header proxy (Vercel / Nginx / Cloudflare)
 */
export function getClientIp(request: Request): string {
  const forwardedFor = request.headers.get('x-forwarded-for');
  if (forwardedFor) {
    const firstIp = forwardedFor.split(',')[0]?.trim();
    if (firstIp) return firstIp;
  }

  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;

  return 'local';
}

/**
 * Kiểm tra và ghi nhận lượt gọi theo cửa sổ thời gian cố định (Fixed Window Rate Limiter)
 */
export function checkRateLimit(
  key: string,
  config: RateLimitConfig,
  now: number = Date.now()
): RateLimitResult {
  pruneExpiredBuckets(now);

  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    const resetAt = now + config.windowMs;
    buckets.set(key, { count: 1, resetAt });
    return {
      allowed: true,
      limit: config.limit,
      remaining: Math.max(0, config.limit - 1),
      resetAt,
      retryAfterSeconds: Math.ceil(config.windowMs / 1000),
    };
  }

  if (existing.count >= config.limit) {
    const retryAfterMs = Math.max(0, existing.resetAt - now);
    return {
      allowed: false,
      limit: config.limit,
      remaining: 0,
      resetAt: existing.resetAt,
      retryAfterSeconds: Math.max(1, Math.ceil(retryAfterMs / 1000)),
    };
  }

  existing.count += 1;
  return {
    allowed: true,
    limit: config.limit,
    remaining: Math.max(0, config.limit - existing.count),
    resetAt: existing.resetAt,
    retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
  };
}

/**
 * Tạo bộ HTTP headers chuẩn cho phản hồi rate limiting
 */
export function buildRateLimitHeaders(result: RateLimitResult): Record<string, string> {
  const headers: Record<string, string> = {
    'X-RateLimit-Limit': String(result.limit),
    'X-RateLimit-Remaining': String(result.remaining),
    'X-RateLimit-Reset': String(Math.ceil(result.resetAt / 1000)),
  };
  if (!result.allowed) {
    headers['Retry-After'] = String(result.retryAfterSeconds);
  }
  return headers;
}

/**
 * Kiểm tra rate limit phân tán qua Upstash Redis REST nếu được cấu hình,
 * tự động fallback sang bộ nhớ tiến trình (checkRateLimit) khi chạy local hoặc Redis gián đoạn.
 */
export async function checkRateLimitAsync(
  key: string,
  config: RateLimitConfig,
  options?: {
    now?: number;
    redisConfig?: Partial<RedisRestConfig>;
    redisFetcher?: RedisRestFetcher;
  }
): Promise<RateLimitResult> {
  const now = options?.now ?? Date.now();
  const redisCfg = getRedisRestConfig(options?.redisConfig);

  if (!redisCfg) {
    return checkRateLimit(key, config, now);
  }

  try {
    const redisKey = `goldpulse:rl:${key}`;
    const pipelineResults = await executeRedisPipeline(
      [
        ['INCR', redisKey],
        ['PTTL', redisKey],
      ],
      { config: redisCfg, fetcher: options?.redisFetcher }
    );

    const count = Number(pipelineResults[0]?.result ?? 0);
    let ttlMs = Number(pipelineResults[1]?.result ?? -1);

    if (!Number.isFinite(count) || count <= 0) {
      return checkRateLimit(key, config, now);
    }

    if (count === 1 || ttlMs <= 0) {
      await executeRedisCommand(['PEXPIRE', redisKey, config.windowMs], {
        config: redisCfg,
        fetcher: options?.redisFetcher,
      });
      ttlMs = config.windowMs;
    }

    const resetAt = now + Math.max(0, ttlMs);
    const allowed = count <= config.limit;
    return {
      allowed,
      limit: config.limit,
      remaining: Math.max(0, config.limit - count),
      resetAt,
      retryAfterSeconds: Math.max(1, Math.ceil(Math.max(0, ttlMs) / 1000)),
    };
  } catch (error) {
    console.warn('[RATE LIMIT REDIS FALLBACK] Chuyển sang bộ nhớ cục bộ:', error);
    return checkRateLimit(key, config, now);
  }
}

/**
 * Xóa toàn bộ trạng thái rate limit (chỉ dùng cho kiểm thử tự động)
 */
export function clearRateLimitStore(): void {
  buckets.clear();
}

export const DEFAULT_MUTATION_RATE_LIMIT: RateLimitConfig = {
  limit: 60,
  windowMs: 60 * 1000,
};

export interface RateLimitEnforcement {
  result: RateLimitResult;
  headers: Record<string, string>;
  errorResponse: NextResponse | null;
}

/**
 * Kiểm tra rate limit và dựng sẵn HTTP 429 response + headers chuẩn nếu vượt ngưỡng.
 */
export async function enforceRateLimit(
  key: string,
  config: RateLimitConfig,
  errorMessage: string = 'Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.'
): Promise<RateLimitEnforcement> {
  const result = await checkRateLimitAsync(key, config);
  const headers = buildRateLimitHeaders(result);

  if (!result.allowed) {
    return {
      result,
      headers,
      errorResponse: NextResponse.json(
        { success: false, error: errorMessage },
        { status: 429, headers }
      ),
    };
  }

  return {
    result,
    headers,
    errorResponse: null,
  };
}
