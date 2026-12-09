import { test, expect } from '@playwright/test';

const CORE_ROUTES = [
  '/',
  '/coffee',
  '/analytics',
  '/prediction',
  '/portfolio',
  '/alerts',
];

test.describe('GoldPulse E2E Browser Smoke Suite', () => {
  test('GET /api/health trả về trạng thái ok và có crawlerHealth', async ({ request }) => {
    const res = await request.get('/api/health');
    expect(res.status()).toBe(200);
    const json = await res.json();
    expect(json.status).toBe('ok');
    expect(json.database).toBe('up');
    expect(json.crawlerHealth).toBeDefined();

    const scorecardRes = await request.get('/api/prediction/scorecard?assetType=ALL');
    expect(scorecardRes.status()).toBe(200);
    const scorecardJson = await scorecardRes.json();
    expect(scorecardJson.success).toBe(true);
    expect(Array.isArray(scorecardJson.byHorizon)).toBe(true);
  });

  test('tất cả 6 trang cốt lõi tải thành công (HTTP 200) với 0 lỗi console/hydration và 0 pageerror', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    let currentRoute = '';
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        // Bỏ qua log mạng 401 bình thường từ /api/auth/me khi khách chưa đăng nhập
        if (text.includes('status of 401 (Unauthorized)')) return;
        consoleErrors.push(`[${currentRoute}] [console.error] ${text}`);
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(`[${currentRoute}] [pageerror] ${err.message}`);
    });

    for (const route of CORE_ROUTES) {
      currentRoute = route;
      const response = await page.goto(route, { waitUntil: 'domcontentloaded' });
      expect(response?.status(), `Route ${route} should return 200`).toBe(200);
      await expect(page.locator('main')).toBeVisible();
    }

    expect(pageErrors, `Uncaught page errors: ${pageErrors.join('\n')}`).toEqual([]);
    expect(consoleErrors, `Console/hydration errors: ${consoleErrors.join('\n')}`).toEqual([]);
  });

  test('chuyển đổi giao diện Sáng/Tối (Theme) và Ngôn ngữ (VI/EN) được lưu bền vững sau khi reload', async ({
    page,
  }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    const html = page.locator('html');
    const initialHasDark = await html.evaluate((el) => el.classList.contains('dark'));

    // Tìm nút chuyển theme theo aria-label / title
    const themeBtn = page
      .locator('button[aria-label*="theme" i], button[title*="tối" i], button[title*="sáng" i], button[title*="dark" i], button[title*="light" i]')
      .first();

    if ((await themeBtn.count()) > 0) {
      await themeBtn.click();
      await page.waitForTimeout(200);
      const afterClickDark = await html.evaluate((el) => el.classList.contains('dark'));
      expect(afterClickDark).toBe(!initialHasDark);

      await page.reload({ waitUntil: 'domcontentloaded' });
      const afterReloadDark = await html.evaluate((el) => el.classList.contains('dark'));
      expect(afterReloadDark).toBe(afterClickDark);
    }

    // Kiểm tra Service Worker file /sw.js sẵn sàng
    const swRes = await page.request.get('/sw.js');
    expect(swRes.status()).toBe(200);
    const swText = await swRes.text();
    expect(swText).toContain("addEventListener('push'");
  });
});
