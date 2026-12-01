export interface RedisRestConfig {
  url: string;
  token: string;
}

export type RedisRestFetcher = (
  url: string,
  init: RequestInit
) => Promise<{
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
}>;

const REDIS_TIMEOUT_MS = 2_000;

export function getRedisRestConfig(
  override?: Partial<RedisRestConfig>
): RedisRestConfig | null {
  const url = (override?.url ?? process.env.UPSTASH_REDIS_REST_URL)?.trim().replace(/\/+$/, '');
  const token = (override?.token ?? process.env.UPSTASH_REDIS_REST_TOKEN)?.trim();
  if (!url || !token) return null;
  return { url, token };
}

export function isRedisRestConfigured(): boolean {
  return getRedisRestConfig() !== null;
}

/**
 * Thực thi 1 lệnh Redis đơn lẻ qua Upstash REST API (không cần dependency ngoài).
 */
export async function executeRedisCommand<T = unknown>(
  command: Array<string | number>,
  options?: { config?: Partial<RedisRestConfig>; fetcher?: RedisRestFetcher }
): Promise<T> {
  const cfg = getRedisRestConfig(options?.config);
  if (!cfg) {
    throw new Error('Redis REST chưa được cấu hình');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REDIS_TIMEOUT_MS);

  try {
    const fetchFn: RedisRestFetcher =
      options?.fetcher ??
      (async (url, init) => {
        const res = await fetch(url, init);
        return {
          ok: res.ok,
          status: res.status,
          json: () => res.json(),
        };
      });

    const response = await fetchFn(cfg.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(command),
      signal: controller.signal,
    });

    const data = (await response.json()) as { result?: T; error?: string };
    if (!response.ok || data.error) {
      throw new Error(data.error || `Redis REST HTTP ${response.status}`);
    }
    return data.result as T;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Thực thi chuỗi lệnh pipeline qua Upstash REST API (/pipeline) để giảm round-trip.
 */
export async function executeRedisPipeline(
  commands: Array<Array<string | number>>,
  options?: { config?: Partial<RedisRestConfig>; fetcher?: RedisRestFetcher }
): Promise<Array<{ result?: unknown; error?: string }>> {
  const cfg = getRedisRestConfig(options?.config);
  if (!cfg) {
    throw new Error('Redis REST chưa được cấu hình');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REDIS_TIMEOUT_MS);

  try {
    const fetchFn: RedisRestFetcher =
      options?.fetcher ??
      (async (url, init) => {
        const res = await fetch(url, init);
        return {
          ok: res.ok,
          status: res.status,
          json: () => res.json(),
        };
      });

    const response = await fetchFn(`${cfg.url}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(commands),
      signal: controller.signal,
    });

    const data = (await response.json()) as Array<{ result?: unknown; error?: string }>;
    if (!response.ok || !Array.isArray(data)) {
      throw new Error(`Redis REST pipeline HTTP ${response.status}`);
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}
