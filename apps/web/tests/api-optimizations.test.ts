import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { prisma } from '@goldpulse/database';
import { AUTH_COOKIE_NAME, createToken } from '../lib/auth';
import { clearRateLimitStore } from '../lib/rate-limit';
import { getLatestPricesData, parseHistoryRangeParam } from '../lib/api-services';
import { getLatestCoffeePricesData } from '../lib/coffee-service';
import { buildContainsFilter, isPostgresDatabaseUrl } from '../lib/db-helpers';

import { GET as getCoffeeHistory } from '../app/api/coffee/history/route';
import { GET as getAnalyticsHistory } from '../app/api/analytics/history/route';
import { GET as getAnalyticsCompare } from '../app/api/analytics/compare/route';
import { GET as getWorldGoldPrice } from '../app/api/prices/world/route';

import { GET as getAdminStats } from '../app/api/admin/stats/route';
import { GET as getAdminCrawls } from '../app/api/admin/crawls/route';
import { GET as getAdminAlerts } from '../app/api/admin/alerts/route';
import { GET as getAdminAlertLogs } from '../app/api/admin/alert-logs/route';
import { GET as getAdminUsers } from '../app/api/admin/users/route';

import { POST as postLogin } from '../app/api/auth/login/route';
import { POST as postRegister } from '../app/api/auth/register/route';

import {
  POST as postAlert,
  PATCH as patchAlert,
  DELETE as deleteAlert,
} from '../app/api/alerts/route';
import {
  POST as postPortfolio,
  PATCH as patchPortfolio,
  DELETE as deletePortfolio,
} from '../app/api/portfolio/route';

describe('API Consistency, Security & Performance Optimizations', () => {
  const uniqueSuffix = Date.now();
  const regularEmail = `api_opt_user_${uniqueSuffix}@goldpulse.vn`;
  const adminEmail = `api_opt_admin_${uniqueSuffix}@goldpulse.vn`;

  const goldSymMulti = `TEST_OPT_G_${uniqueSuffix}`;
  const goldSymSingle = `TEST_OPT_GS_${uniqueSuffix}`;
  const coffeeSymMulti = `TEST_OPT_C_${uniqueSuffix}`;
  const coffeeSymSingle = `TEST_OPT_CS_${uniqueSuffix}`;

  let regularUserId = '';
  let adminUserId = '';
  let regularToken = '';
  let adminToken = '';

  beforeAll(async () => {
    const [regularUser, adminUser] = await Promise.all([
      prisma.user.create({
        data: {
          email: regularEmail,
          name: `Api Opt User ${uniqueSuffix}`,
          role: 'USER',
          authProvider: 'LOCAL',
        },
      }),
      prisma.user.create({
        data: {
          email: adminEmail,
          name: `Api Opt Admin ${uniqueSuffix}`,
          role: 'ADMIN',
          authProvider: 'LOCAL',
        },
      }),
    ]);

    regularUserId = regularUser.id;
    adminUserId = adminUser.id;

    regularToken = createToken({
      id: regularUser.id,
      email: regularUser.email,
      name: regularUser.name,
      role: 'USER',
    });
    adminToken = createToken({
      id: adminUser.id,
      email: adminUser.email,
      name: adminUser.name,
      role: 'ADMIN',
    });

    const t1 = new Date(Date.now() - 3 * 60 * 60 * 1000);
    const t2 = new Date(Date.now() - 2 * 60 * 60 * 1000);
    const t3 = new Date(Date.now() - 1 * 60 * 60 * 1000);

    await prisma.goldPrice.createMany({
      data: [
        {
          symbol: goldSymMulti,
          name: 'Test Gold Oldest',
          buyPrice: 80.0,
          sellPrice: 82.0,
          source: 'SJC',
          createdAt: t1,
        },
        {
          symbol: goldSymMulti,
          name: 'Test Gold Previous',
          buyPrice: 81.25,
          sellPrice: 83.4,
          source: 'SJC',
          createdAt: t2,
        },
        {
          symbol: goldSymMulti,
          name: 'Test Gold Latest',
          buyPrice: 82.0,
          sellPrice: 84.5,
          source: 'SJC',
          createdAt: t3,
        },
        {
          symbol: goldSymSingle,
          name: 'Test Gold Single',
          buyPrice: 75.5,
          sellPrice: 77.0,
          source: 'PNJ',
          createdAt: t3,
        },
      ],
    });

    await prisma.coffeePrice.createMany({
      data: [
        {
          symbol: coffeeSymMulti,
          name: 'Test Coffee Oldest',
          region: 'Đắk Lắk',
          coffeeType: 'ROBUSTA',
          price: 120000,
          unit: 'VND_PER_KG',
          currency: 'VND',
          source: 'GIACAPHE',
          createdAt: t1,
        },
        {
          symbol: coffeeSymMulti,
          name: 'Test Coffee Previous',
          region: 'Đắk Lắk',
          coffeeType: 'ROBUSTA',
          price: 124500,
          unit: 'VND_PER_KG',
          currency: 'VND',
          source: 'GIACAPHE',
          createdAt: t2,
        },
        {
          symbol: coffeeSymMulti,
          name: 'Test Coffee Latest',
          region: 'Đắk Lắk',
          coffeeType: 'ROBUSTA',
          price: 126000,
          unit: 'VND_PER_KG',
          currency: 'VND',
          source: 'GIACAPHE',
          createdAt: t3,
        },
        {
          symbol: coffeeSymSingle,
          name: 'Test Coffee Single',
          region: 'London ICE',
          coffeeType: 'ROBUSTA',
          price: 5100.5,
          unit: 'USD_PER_TON',
          currency: 'USD',
          source: 'YAHOO_FINANCE',
          createdAt: t3,
        },
      ],
    });
  });

  afterEach(() => {
    clearRateLimitStore();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  afterAll(async () => {
    await prisma.goldPrice.deleteMany({
      where: { symbol: { in: [goldSymMulti, goldSymSingle] } },
    });
    await prisma.coffeePrice.deleteMany({
      where: { symbol: { in: [coffeeSymMulti, coffeeSymSingle] } },
    });
    await prisma.priceAlert.deleteMany({
      where: { userId: { in: [regularUserId, adminUserId] } },
    });
    await prisma.portfolioHolding.deleteMany({
      where: { userId: { in: [regularUserId, adminUserId] } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [regularUserId, adminUserId] } },
    });
  });

  it('1. parseHistoryRangeParam chuẩn hóa mặc định 30d và trả 400 nhất quán cho range không hợp lệ', async () => {
    expect(parseHistoryRangeParam(null, '30d')).toEqual({ ok: true, value: '30d' });
    expect(parseHistoryRangeParam('  ', '30d')).toEqual({ ok: true, value: '30d' });
    expect(parseHistoryRangeParam(' 90D ', '30d')).toEqual({ ok: true, value: '90d' });

    const bad = parseHistoryRangeParam('invalid_range', '30d');
    expect(bad.ok).toBe(false);

    const [coffeeRes, analyticsRes, compareRes] = await Promise.all([
      getCoffeeHistory(
        new NextRequest(`http://localhost:3000/api/coffee/history?symbol=${coffeeSymMulti}&range=2y`)
      ),
      getAnalyticsHistory(
        new NextRequest(`http://localhost:3000/api/analytics/history?symbol=${goldSymMulti}&range=invalid`)
      ),
      getAnalyticsCompare(
        new NextRequest(`http://localhost:3000/api/analytics/compare?symbols=${goldSymMulti}&range=bad`)
      ),
    ]);

    for (const res of [coffeeRes, analyticsRes, compareRes]) {
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.success).toBe(false);
      expect(body.error).toContain('range');
    }

    const validRes = await getAnalyticsHistory(
      new NextRequest(`http://localhost:3000/api/analytics/history?symbol=${goldSymMulti}`)
    );
    expect(validRes.status).toBe(200);
  });

  it('2. /api/prices/world đặt Cache-Control theo tham số fresh=1 và toàn bộ /api/admin/* dùng Cache-Control: no-store', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline test')));

    const cachedWorldRes = await getWorldGoldPrice(
      new NextRequest('http://localhost:3000/api/prices/world')
    );
    expect(cachedWorldRes.status).toBe(200);
    expect(cachedWorldRes.headers.get('Cache-Control')).toBe(
      'public, s-maxage=60, stale-while-revalidate=300'
    );

    const freshWorldRes = await getWorldGoldPrice(
      new NextRequest('http://localhost:3000/api/prices/world?fresh=1')
    );
    expect(freshWorldRes.status).toBe(200);
    expect(freshWorldRes.headers.get('Cache-Control')).toBe('no-store');

    const adminCookieHeaders = { Cookie: `${AUTH_COOKIE_NAME}=${adminToken}` };
    const adminResponses = await Promise.all([
      getAdminStats(new Request('http://localhost:3000/api/admin/stats', { headers: adminCookieHeaders })),
      getAdminCrawls(new Request('http://localhost:3000/api/admin/crawls', { headers: adminCookieHeaders })),
      getAdminAlerts(new Request('http://localhost:3000/api/admin/alerts', { headers: adminCookieHeaders })),
      getAdminAlertLogs(new Request('http://localhost:3000/api/admin/alert-logs', { headers: adminCookieHeaders })),
      getAdminUsers(
        new Request(`http://localhost:3000/api/admin/users?q=${encodeURIComponent(regularEmail)}`, {
          headers: adminCookieHeaders,
        })
      ),
    ]);

    for (const res of adminResponses) {
      expect(res.status).toBe(200);
      expect(res.headers.get('Cache-Control')).toBe('no-store');
    }

    const usersPayload = await adminResponses[4].json();
    expect(usersPayload.data.some((u: { email: string }) => u.email === regularEmail)).toBe(true);

    const unauthorizedAdminRes = await getAdminStats(
      new Request('http://localhost:3000/api/admin/stats')
    );
    expect(unauthorizedAdminRes.status).toBe(401);
    expect(unauthorizedAdminRes.headers.get('Cache-Control')).toBe('no-store');
  });

  it('3. POST /api/auth/login và /api/auth/register chặn yêu cầu cross-origin bằng HTTP 403 CSRF', async () => {
    const crossOriginHeaders = {
      'Content-Type': 'application/json',
      Origin: 'https://evil-attacker.example',
      Host: 'localhost:3000',
    };

    const [loginCsrfRes, registerCsrfRes] = await Promise.all([
      postLogin(
        new Request('http://localhost:3000/api/auth/login', {
          method: 'POST',
          headers: crossOriginHeaders,
          body: JSON.stringify({ email: regularEmail, password: 'Password123!' }),
        })
      ),
      postRegister(
        new Request('http://localhost:3000/api/auth/register', {
          method: 'POST',
          headers: crossOriginHeaders,
          body: JSON.stringify({ email: regularEmail, password: 'Password123!' }),
        })
      ),
    ]);

    expect(loginCsrfRes.status).toBe(403);
    expect(registerCsrfRes.status).toBe(403);

    const sameOriginLoginRes = await postLogin(
      new Request('http://localhost:3000/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost:3000',
          Host: 'localhost:3000',
        },
        body: JSON.stringify({ email: '', password: '' }),
      })
    );
    expect(sameOriginLoginRes.status).toBe(400);
  });

  it('4. POST/DELETE /api/alerts và /api/portfolio trả header rate-limit và chặn 429 khi vượt ngưỡng 60 req/phút', async () => {
    const authHeaders = {
      'Content-Type': 'application/json',
      Cookie: `${AUTH_COOKIE_NAME}=${regularToken}`,
    };

    const createAlertRes = await postAlert(
      new Request('http://localhost:3000/api/alerts', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          symbol: 'SJC_1L',
          targetPrice: 90,
          condition: 'ABOVE',
          channel: 'EMAIL',
        }),
      })
    );
    expect(createAlertRes.status).toBe(200);
    expect(createAlertRes.headers.get('X-RateLimit-Limit')).toBe('60');
    expect(createAlertRes.headers.get('X-RateLimit-Remaining')).toBe('59');
    const createdAlert = await createAlertRes.json();
    expect(createdAlert.data?.id).toBeTruthy();

    const patchAlertRes = await patchAlert(
      new Request(`http://localhost:3000/api/alerts?id=${createdAlert.data.id}`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({ targetPrice: 91 }),
      })
    );
    expect(patchAlertRes.status).toBe(200);
    expect(patchAlertRes.headers.get('X-RateLimit-Remaining')).toBe('58');

    const delAlertRes = await deleteAlert(
      new Request(`http://localhost:3000/api/alerts?id=${createdAlert.data.id}`, {
        method: 'DELETE',
        headers: { Cookie: `${AUTH_COOKIE_NAME}=${regularToken}` },
      })
    );
    expect(delAlertRes.status).toBe(200);
    expect(delAlertRes.headers.get('X-RateLimit-Remaining')).toBe('57');

    // Tiêu thụ 57 lượt còn lại trên /api/alerts
    for (let i = 0; i < 57; i += 1) {
      await postAlert(
        new Request('http://localhost:3000/api/alerts', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({}),
        })
      );
    }

    const alertsThrottledRes = await patchAlert(
      new Request('http://localhost:3000/api/alerts?id=nonexistent', {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({}),
      })
    );
    expect(alertsThrottledRes.status).toBe(429);
    expect(alertsThrottledRes.headers.get('X-RateLimit-Remaining')).toBe('0');
    expect(Number(alertsThrottledRes.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1);

    // Kiểm tra bucket riêng cho /api/portfolio vẫn hoạt động và cũng chặn ở lượt thứ 61
    const createPortfolioRes = await postPortfolio(
      new Request('http://localhost:3000/api/portfolio', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          symbol: 'SJC_1L',
          quantity: 1,
          avgBuyPrice: 82,
        }),
      })
    );
    expect(createPortfolioRes.status).toBe(200);
    expect(createPortfolioRes.headers.get('X-RateLimit-Remaining')).toBe('59');
    const createdHolding = await createPortfolioRes.json();

    const patchPortfolioRes = await patchPortfolio(
      new Request(`http://localhost:3000/api/portfolio?id=${createdHolding.createdId}`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({ quantity: 2 }),
      })
    );
    expect(patchPortfolioRes.status).toBe(200);
    expect(patchPortfolioRes.headers.get('X-RateLimit-Remaining')).toBe('58');

    const delPortfolioRes = await deletePortfolio(
      new Request(`http://localhost:3000/api/portfolio?id=${createdHolding.createdId}`, {
        method: 'DELETE',
        headers: { Cookie: `${AUTH_COOKIE_NAME}=${regularToken}` },
      })
    );
    expect(delPortfolioRes.status).toBe(200);
    expect(delPortfolioRes.headers.get('X-RateLimit-Remaining')).toBe('57');

    for (let i = 0; i < 57; i += 1) {
      await postPortfolio(
        new Request('http://localhost:3000/api/portfolio', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ items: [] }),
        })
      );
    }

    const portfolioThrottledRes = await patchPortfolio(
      new Request('http://localhost:3000/api/portfolio?id=nonexistent', {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({}),
      })
    );
    expect(portfolioThrottledRes.status).toBe(429);
    expect(portfolioThrottledRes.headers.get('X-RateLimit-Remaining')).toBe('0');
  });

  it('5. buildContainsFilter tự động bật mode insensitive cho PostgreSQL và giữ nguyên cho SQLite', () => {
    expect(isPostgresDatabaseUrl('file:./dev.db')).toBe(false);
    expect(isPostgresDatabaseUrl('postgresql://user:pass@localhost:5432/goldpulse')).toBe(true);
    expect(isPostgresDatabaseUrl('postgres://user:pass@db.host.internal/gp')).toBe(true);

    expect(buildContainsFilter('Sjc', 'file:./dev.db')).toEqual({ contains: 'Sjc' });
    expect(buildContainsFilter('Sjc', 'postgresql://user:pass@localhost:5432/goldpulse')).toEqual({
      contains: 'Sjc',
      mode: 'insensitive',
    });
  });

  it('6. getLatestPricesData và getLatestCoffeePricesData chỉ thực thi 1 truy vấn SQL Window Function duy nhất và tính đúng delta/spread', async () => {
    const queryRawSpy = vi.spyOn(prisma, '$queryRaw');
    const goldFindManySpy = vi.spyOn(prisma.goldPrice, 'findMany');
    const coffeeFindManySpy = vi.spyOn(prisma.coffeePrice, 'findMany');

    const latestGold = await getLatestPricesData();
    expect(goldFindManySpy).not.toHaveBeenCalled();
    expect(queryRawSpy).toHaveBeenCalledTimes(1);

    const goldItem = latestGold.data.find((i) => i.symbol === goldSymMulti);
    const goldSingle = latestGold.data.find((i) => i.symbol === goldSymSingle);
    expect(goldItem).toBeDefined();
    expect(goldItem?.buyPrice).toBe(82.0);
    expect(goldItem?.sellPrice).toBe(84.5);
    expect(goldItem?.deltaBuy).toBe(0.75);
    expect(goldItem?.deltaSell).toBe(1.1);
    expect(goldItem?.spread).toBe(2.5);
    expect(goldSingle?.deltaBuy).toBe(0);
    expect(goldSingle?.deltaSell).toBe(0);

    queryRawSpy.mockClear();
    const latestCoffee = await getLatestCoffeePricesData();
    expect(coffeeFindManySpy).not.toHaveBeenCalled();
    expect(queryRawSpy).toHaveBeenCalledTimes(1);

    const coffeeItem = latestCoffee.data.find((i) => i.symbol === coffeeSymMulti);
    const coffeeSingle = latestCoffee.data.find((i) => i.symbol === coffeeSymSingle);
    expect(coffeeItem).toBeDefined();
    expect(coffeeItem?.price).toBe(126000);
    expect(coffeeItem?.delta).toBe(1500);
    expect(coffeeItem?.deltaPercent).toBe(1.2);
    expect(coffeeSingle?.price).toBe(5100.5);
    expect(coffeeSingle?.delta).toBe(0);
    expect(coffeeSingle?.deltaPercent).toBe(0);
  });
});
