import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  checkRateLimit,
  checkRateLimitAsync,
  clearRateLimitStore,
  getClientIp,
  buildRateLimitHeaders,
} from '../lib/rate-limit';
import { POST as loginPost } from '../app/api/auth/login/route';

describe('Rate Limiting & Auth Brute-Force Protection Tests', () => {
  beforeEach(() => {
    clearRateLimitStore();
  });

  it('1. Cho phép request trong ngưỡng và chặn khi vượt quá giới hạn', () => {
    const t0 = 1_700_000_000_000;
    const cfg = { limit: 3, windowMs: 60_000 };

    const r1 = checkRateLimit('test-key', cfg, t0);
    expect(r1.allowed).toBe(true);
    expect(r1.remaining).toBe(2);

    const r2 = checkRateLimit('test-key', cfg, t0 + 1000);
    expect(r2.allowed).toBe(true);
    expect(r2.remaining).toBe(1);

    const r3 = checkRateLimit('test-key', cfg, t0 + 2000);
    expect(r3.allowed).toBe(true);
    expect(r3.remaining).toBe(0);

    const r4 = checkRateLimit('test-key', cfg, t0 + 3000);
    expect(r4.allowed).toBe(false);
    expect(r4.remaining).toBe(0);
    expect(r4.retryAfterSeconds).toBeGreaterThanOrEqual(56);

    const headers = buildRateLimitHeaders(r4);
    expect(headers['Retry-After']).toBeDefined();
    expect(headers['X-RateLimit-Remaining']).toBe('0');
  });

  it('2. Tự động reset bộ đếm sau khi hết cửa sổ thời gian', () => {
    const t0 = 1_700_000_000_000;
    const cfg = { limit: 1, windowMs: 10_000 };

    expect(checkRateLimit('window-key', cfg, t0).allowed).toBe(true);
    expect(checkRateLimit('window-key', cfg, t0 + 5000).allowed).toBe(false);
    expect(checkRateLimit('window-key', cfg, t0 + 10_001).allowed).toBe(true);
  });

  it('3. Trích xuất IP chuẩn xác từ x-forwarded-for và x-real-ip', () => {
    const req1 = new Request('http://localhost:3000/api/auth/login', {
      headers: { 'x-forwarded-for': '203.0.113.10, 10.0.0.1' },
    });
    expect(getClientIp(req1)).toBe('203.0.113.10');

    const req2 = new Request('http://localhost:3000/api/auth/login', {
      headers: { 'x-real-ip': '198.51.100.7' },
    });
    expect(getClientIp(req2)).toBe('198.51.100.7');
  });

  it('4. POST /api/auth/login trả về 429 Too Many Requests khi vượt quá 10 lần từ cùng IP', async () => {
    const ip = '192.0.2.99';
    for (let i = 0; i < 10; i++) {
      const res = await loginPost(
        new Request('http://localhost:3000/api/auth/login', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-forwarded-for': ip,
          },
          body: JSON.stringify({ email: 'nonexistent@goldpulse.vn', password: 'wrong' }),
        })
      );
      expect(res.status).toBe(401);
    }

    const blockedRes = await loginPost(
      new Request('http://localhost:3000/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-forwarded-for': ip,
        },
        body: JSON.stringify({ email: 'nonexistent@goldpulse.vn', password: 'wrong' }),
      })
    );
    expect(blockedRes.status).toBe(429);
    expect(blockedRes.headers.get('Retry-After')).toBeDefined();
  });

  it('5. checkRateLimitAsync hỗ trợ Upstash Redis REST phân tán và fallback an toàn khi Redis lỗi', async () => {
    const calls: string[] = [];
    const mockRedisFetcher = vi.fn(async (url: string) => {
      calls.push(url);
      if (url.endsWith('/pipeline')) {
        return {
          ok: true,
          status: 200,
          json: async () => [{ result: 3 }, { result: 45_000 }],
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ result: 1 }),
      };
    });

    const redisRes = await checkRateLimitAsync(
      'dist-key',
      { limit: 2, windowMs: 60_000 },
      {
        redisConfig: { url: 'https://fake.upstash.io', token: 'secret' },
        redisFetcher: mockRedisFetcher,
      }
    );

    expect(calls[0]).toBe('https://fake.upstash.io/pipeline');
    expect(redisRes.allowed).toBe(false);
    expect(redisRes.remaining).toBe(0);
    expect(redisRes.retryAfterSeconds).toBe(45);

    // Khi Redis gặp sự cố mạng -> tự động fallback sang in-memory không throw
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const fallbackRes = await checkRateLimitAsync(
      'fallback-key',
      { limit: 2, windowMs: 60_000 },
      {
        redisConfig: { url: 'https://fake.upstash.io', token: 'secret' },
        redisFetcher: async () => {
          throw new Error('Upstash timeout');
        },
      }
    );
    warnSpy.mockRestore();

    expect(fallbackRes.allowed).toBe(true);
    expect(fallbackRes.remaining).toBe(1);
  });
});
