import { describe, it, expect } from 'vitest';
import { NextRequest } from 'next/server';
import { getSecurityHeaders } from '../lib/security-headers';
import { GET as healthGetHandler } from '../app/api/health/route';
import { GET as historyGetHandler } from '../app/api/prices/history/route';
import { GET as latestGetHandler } from '../app/api/prices/latest/route';
import { GET as newsGetHandler } from '../app/api/news/route';
import robots from '../app/robots';
import sitemap from '../app/sitemap';
import manifest from '../app/manifest';

describe('Website Optimizations (Security Headers, Health Check, Caching & SEO) Tests', () => {
  describe('1. HTTP Security Headers', () => {
    it('trả về đầy đủ header bảo mật cơ bản ở môi trường phát triển', () => {
      const headers = getSecurityHeaders(false);
      const map = new Map(headers.map((h) => [h.key, h.value]));

      expect(map.get('X-Content-Type-Options')).toBe('nosniff');
      expect(map.get('X-Frame-Options')).toBe('DENY');
      expect(map.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
      expect(map.get('Permissions-Policy')).toContain('camera=()');
      expect(map.get('Content-Security-Policy')).toContain("default-src 'self'");
      expect(map.get('Content-Security-Policy')).toContain("object-src 'none'");
      expect(map.get('Content-Security-Policy')).toContain("frame-ancestors 'none'");
      expect(map.has('Strict-Transport-Security')).toBe(false);
    });

    it('tự động bổ sung HSTS và upgrade-insecure-requests ở môi trường production', () => {
      const headers = getSecurityHeaders(true);
      const hsts = headers.find((h) => h.key === 'Strict-Transport-Security');
      const csp = headers.find((h) => h.key === 'Content-Security-Policy');
      expect(hsts).toBeDefined();
      expect(hsts?.value).toContain('max-age=31536000');
      expect(csp?.value).toContain('upgrade-insecure-requests');
      expect(csp?.value).not.toContain("'unsafe-eval'");
    });
  });

  describe('2. Health Check Endpoint (GET /api/health)', () => {
    it('trả về trạng thái ok, database up và Cache-Control no-store', async () => {
      const res = await healthGetHandler();
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(res.headers.get('Cache-Control')).toBe('no-store');
      expect(body.status).toBe('ok');
      expect(body.database).toBe('up');
      expect(typeof body.latencyMs).toBe('number');
      expect(typeof body.uptimeSeconds).toBe('number');
      expect(typeof body.activeSseSubscribers).toBe('number');
    });
  });

  describe('3. API Validation & Cache-Control Headers', () => {
    it('GET /api/prices/history từ chối symbol không hợp lệ với mã 400', async () => {
      const req = new NextRequest('http://localhost:3000/api/prices/history?symbol=BAD_SYM!!&range=7d');
      const res = await historyGetHandler(req);
      const body = await res.json();

      expect(res.status).toBe(400);
      expect(body.success).toBe(false);
      expect(body.error).toContain('symbol');
    });

    it('GET /api/prices/history gắn Cache-Control SWR cho dữ liệu hợp lệ', async () => {
      const req = new NextRequest('http://localhost:3000/api/prices/history?symbol=SJC_1L&range=7d');
      const res = await historyGetHandler(req);

      expect(res.status).toBe(200);
      expect(res.headers.get('Cache-Control')).toContain('s-maxage=60');
      expect(res.headers.get('Cache-Control')).toContain('stale-while-revalidate=300');
    });

    it('GET /api/prices/latest luôn trả về Cache-Control no-store', async () => {
      const res = await latestGetHandler();
      expect(res.status).toBe(200);
      expect(res.headers.get('Cache-Control')).toBe('no-store');
    });

    it('GET /api/news gắn Cache-Control SWR để giảm tải DB', async () => {
      const req = new NextRequest('http://localhost:3000/api/news?page=1&limit=6');
      const res = await newsGetHandler(req);

      expect(res.status).toBe(200);
      expect(res.headers.get('Cache-Control')).toContain('s-maxage=60');
    });
  });

  describe('4. SEO & PWA Routes (robots, sitemap, manifest)', () => {
    it('robots.ts chặn index /admin và /api/, đồng thời trỏ đúng sitemap.xml', () => {
      const config = robots();
      const rule = Array.isArray(config.rules) ? config.rules[0] : config.rules;

      expect(rule.allow).toBe('/');
      expect(rule.disallow).toEqual(['/admin', '/api/']);
      expect(config.sitemap).toMatch(/\/sitemap\.xml$/);
    });

    it('sitemap.ts và manifest.ts trả về cấu hình chuẩn', () => {
      const entries = sitemap();
      expect(entries.length).toBeGreaterThanOrEqual(1);
      expect(entries[0].priority).toBe(1);

      const pwa = manifest();
      expect(pwa.short_name).toBe('GoldPulse');
      expect(pwa.lang).toBe('vi');
      expect(pwa.display).toBe('standalone');
    });
  });
});
