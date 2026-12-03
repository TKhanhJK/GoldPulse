import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { NextRequest } from 'next/server';
import { prisma } from '@goldpulse/database';
import { CoffeeNewsAdapter, NewsCrawlerService } from '@goldpulse/crawler';
import { createToken } from '../lib/auth';
import { POST as postAlertRoute, GET as getAlertsRoute, PATCH as patchAlertRoute } from '../app/api/alerts/route';
import { GET as getNewsRoute } from '../app/api/news/route';
import { checkAndTriggerPriceAlerts } from '../lib/alert-engine';
import { generateAlertEmailHtml } from '../lib/email-service';
import {
  ChatMarketContext,
  detectTargetSymbol,
  serializeMarketContextForPrompt,
} from '../lib/chat-context';
import { generateChatReply } from '../lib/chat-service';

describe('Phase 3 Coffee Alerts, Coffee News & Dual-Asset AI Chatbox Tests', () => {
  let userId = '';
  let userToken = '';
  let createdAlertId = '';
  const TEST_COFFEE_SYMBOL = 'COFFEE_TEST_ALERT';
  const TEST_NEWS_URL = `https://test-coffee-news.example.com/bai-${Date.now()}`;

  beforeAll(async () => {
    const user = await prisma.user.create({
      data: {
        email: `coffee_investor_${Date.now()}@goldpulse.vn`,
        passwordHash: 'hashed_pw',
        name: 'Coffee Investor',
        role: 'USER',
      },
    });
    userId = user.id;
    userToken = createToken({
      id: user.id,
      email: user.email,
      name: user.name,
      role: 'USER',
    });

    await prisma.coffeePrice.create({
      data: {
        symbol: TEST_COFFEE_SYMBOL,
        name: 'Cà phê Đắk Lắk Cảnh Báo Test',
        region: 'Đắk Lắk',
        coffeeType: 'ROBUSTA',
        price: 126500,
        unit: 'VND_PER_KG',
        currency: 'VND',
        source: 'COFFEE_GIACAPHE',
      },
    });
  });

  afterAll(async () => {
    if (userId) {
      await prisma.user.delete({ where: { id: userId } });
    }
    await prisma.coffeePrice.deleteMany({ where: { symbol: TEST_COFFEE_SYMBOL } });
    await prisma.news.deleteMany({ where: { url: TEST_NEWS_URL } });
    await prisma.crawlLog.deleteMany({ where: { source: 'MOCK_COFFEE_NEWS' } });
  });

  it('1. Tạo, chỉnh sửa và kích hoạt cảnh báo giá cà phê theo VNĐ/kg (> 10.000) cùng Notification & Email HTML', async () => {
    const createReq = new Request('http://localhost:3000/api/alerts', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userToken}`,
      },
      body: JSON.stringify({
        symbol: TEST_COFFEE_SYMBOL,
        condition: 'ABOVE',
        targetPrice: 125000,
      }),
    });

    const createRes = await postAlertRoute(createReq);
    expect(createRes.status).toBe(200);
    const createdJson = await createRes.json();
    expect(createdJson.success).toBe(true);
    expect(createdJson.data.assetType).toBe('COFFEE');
    expect(createdJson.data.unit).toBe('VND_PER_KG');
    expect(createdJson.data.targetPrice).toBe(125000);
    createdAlertId = createdJson.data.id;

    // Chỉnh sửa ngưỡng targetPrice sang 126000 VNĐ/kg
    const patchRes = await patchAlertRoute(
      new Request(`http://localhost:3000/api/alerts?id=${createdAlertId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userToken}`,
        },
        body: JSON.stringify({ targetPrice: 126000 }),
      })
    );
    expect(patchRes.status).toBe(200);

    // Chạy engine kiểm tra cảnh báo cà phê (giá hiện tại 126500 >= 126000 -> kích hoạt)
    const checkResult = await checkAndTriggerPriceAlerts([], {
      assetType: 'COFFEE',
    });
    expect(checkResult.triggeredAlertIds).toContain(createdAlertId);

    const notifs = await prisma.notification.findMany({
      where: { userId, alertId: createdAlertId },
    });
    expect(notifs.length).toBeGreaterThanOrEqual(1);
    expect(notifs[0].title).toContain('đ/kg');
    expect(notifs[0].message).toContain('126.500');

    // Kiểm tra GET /api/alerts trả đầy đủ assetType & unit
    const listRes = await getAlertsRoute(
      new Request('http://localhost:3000/api/alerts', {
        headers: { Authorization: `Bearer ${userToken}` },
      })
    );
    const listJson = await listRes.json();
    const matched = listJson.data.find((a: { id: string }) => a.id === createdAlertId);
    expect(matched?.assetType).toBe('COFFEE');
    expect(matched?.unit).toBe('VND_PER_KG');

    // Kiểm tra Email HTML cho cà phê dùng đúng đơn vị đ/kg và link /coffee
    const html = generateAlertEmailHtml({
      email: 'coffee@goldpulse.vn',
      symbol: 'COFFEE_DAK_LAK',
      symbolName: 'Cà phê Đắk Lắk',
      assetType: 'COFFEE',
      unit: 'VND_PER_KG',
      condition: 'ABOVE',
      targetPrice: 126000,
      currentPrice: 126500,
    });
    expect(html).toContain('đ/kg');
    expect(html).toContain('/coffee');
    expect(html).not.toContain('tr/lượng');
  });

  it('2. CoffeeNewsAdapter bóc tách tin cà phê và GET /api/news?category=COFFEE lọc đúng danh mục', async () => {
    const adapter = new CoffeeNewsAdapter();
    const sampleHtml = `
      <article class="post">
        <h2><a href="/tin-tuc/gia-ca-phe-robusta-tang-manh">Giá cà phê Robusta Tây Nguyên tăng mạnh vượt mốc 125.000 đồng/kg</a></h2>
        <p class="excerpt">Nguồn cung hạn chế đẩy giá cà phê Đắk Lắk tăng cao.</p>
      </article>
    `;
    const parsed = adapter.parseHtml(sampleHtml);
    expect(parsed.length).toBe(1);
    expect(parsed[0].category).toBe('COFFEE');

    // Lưu tin test category = COFFEE qua NewsCrawlerService
    const crawler = new NewsCrawlerService([
      {
        source: 'MOCK_COFFEE_NEWS',
        fetchNews: async () => [
          {
            title: 'Xuất khẩu cà phê Robusta Việt Nam lập đỉnh mới',
            summary: 'Tây Nguyên bước vào vụ thu hoạch mới với giá thu mua tích cực.',
            source: 'MOCK_COFFEE_NEWS',
            url: TEST_NEWS_URL,
            category: 'COFFEE',
            publishedAt: new Date(),
          },
        ],
      },
    ]);
    const crawlRes = await crawler.crawlAllNews();
    expect(crawlRes.totalSaved).toBe(1);

    const coffeeNewsRes = await getNewsRoute(
      new NextRequest('http://localhost:3000/api/news?category=COFFEE&limit=10')
    );
    expect(coffeeNewsRes.status).toBe(200);
    const coffeeNewsJson = await coffeeNewsRes.json();
    expect(coffeeNewsJson.data.some((n: { url: string }) => n.url === TEST_NEWS_URL)).toBe(true);
    expect(
      coffeeNewsJson.data.every((n: { category: string }) => n.category === 'COFFEE')
    ).toBe(true);
  });

  it('3. AI Chatbox nhận diện đúng câu hỏi cà phê, trả số liệu + biểu đồ mini và vẫn chặn off-topic', async () => {
    expect(detectTargetSymbol('Giá cà phê Đắk Lắk hôm nay bao nhiêu?')).toBe('COFFEE_DAK_LAK');
    expect(detectTargetSymbol('Giá Robusta London quy đổi VNĐ/kg?')).toBe('COFFEE_ROBUSTA_LONDON');
    expect(detectTargetSymbol('Giá Arabica New York hôm nay?')).toBe('COFFEE_ARABICA_NY');

    const sampleCoffeeCtx: ChatMarketContext = {
      targetSymbol: 'COFFEE_DAK_LAK',
      updatedAt: '2026-12-03T06:00:00.000Z',
      prices: [],
      worldGold: null,
      forecast: null,
      news: [],
      coffeePrices: [
        {
          symbol: 'COFFEE_VN_AVG',
          name: 'Cà phê Tây Nguyên (Trung bình)',
          region: 'Tây Nguyên',
          coffeeType: 'DOMESTIC_AVG',
          price: 124500,
          delta: 800,
          deltaPercent: 0.65,
          unit: 'VND_PER_KG',
          currency: 'VND',
          source: 'COFFEE_GIACAPHE',
          updatedAt: '2026-12-03T06:00:00.000Z',
        },
        {
          symbol: 'COFFEE_DAK_LAK',
          name: 'Cà phê Đắk Lắk (Robusta nhân xô)',
          region: 'Đắk Lắk',
          coffeeType: 'ROBUSTA',
          price: 125000,
          delta: 1000,
          deltaPercent: 0.81,
          unit: 'VND_PER_KG',
          currency: 'VND',
          source: 'COFFEE_GIACAPHE',
          updatedAt: '2026-12-03T06:00:00.000Z',
        },
        {
          symbol: 'COFFEE_LAM_DONG',
          name: 'Cà phê Lâm Đồng',
          region: 'Lâm Đồng',
          coffeeType: 'ROBUSTA',
          price: 123800,
          delta: 600,
          deltaPercent: 0.49,
          unit: 'VND_PER_KG',
          currency: 'VND',
          source: 'COFFEE_GIACAPHE',
          updatedAt: '2026-12-03T06:00:00.000Z',
        },
      ],
      worldCoffee: {
        robustaUsdPerTon: 4850,
        arabicaUscPerLb: 295,
        usdVndRate: 25400,
        robustaVndPerKg: 123190,
        arabicaVndPerKg: 165200,
        domesticAvgVndPerKg: 124500,
        premiumVnd: 1310,
        premiumPercent: 1.06,
        isLive: true,
        source: 'ICE Futures & Open ER-API',
        updatedAt: '2026-12-03T06:00:00.000Z',
      },
      coffeeNews: [
        {
          id: 'cn1',
          title: 'Giá cà phê Tây Nguyên duy trì vùng cao lịch sử',
          summary: 'Tồn kho đạt chuẩn ICE thấp tiếp tục hỗ trợ giá Robusta.',
          source: 'Vicofa',
          url: 'https://vicofa.org.vn/news/1',
          category: 'COFFEE',
          publishedAt: '2026-12-03T02:00:00.000Z',
        },
      ],
      userAlerts: [],
      user: null,
    };

    const promptText = serializeMarketContextForPrompt(sampleCoffeeCtx);
    expect(promptText).toContain('GIÁ CÀ PHÊ TÂY NGUYÊN');
    expect(promptText).toContain('Robusta London');

    // Hỏi so sánh giá cà phê các tỉnh Tây Nguyên (local fallback không cần Gemini API key)
    const cmpReply = await generateChatReply(
      {
        message: 'So sánh giá cà phê Đắk Lắk và Lâm Đồng hôm nay',
        context: sampleCoffeeCtx,
      },
      { apiKey: '' }
    );
    expect(cmpReply.success).toBe(true);
    expect(cmpReply.reply).toContain('125.000');
    expect(cmpReply.reply).toContain('123.800');
    expect(cmpReply.chart?.type).toBe('brand_comparison');
    expect(cmpReply.chart?.unit).toBe('VNĐ/kg');

    // Vẫn chặn câu hỏi ngoài phạm vi (Bitcoin)
    const offTopicReply = await generateChatReply(
      {
        message: 'Giá Bitcoin hôm nay bao nhiêu?',
        context: sampleCoffeeCtx,
      },
      { apiKey: '' }
    );
    expect(offTopicReply.model).toBe('goldpulse-guard-v1');
    expect(offTopicReply.reply).toContain('không biết');
  });
});
