import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '@goldpulse/database';
import {
  analyzeNewsArticleWithAi,
  analyzeNewsSentimentDeterministic,
  NewsCrawlerService,
} from '@goldpulse/crawler';
import type { INewsAdapter } from '@goldpulse/types';
import { getNewsData } from '../lib/api-services';
import { getMarketInsights } from '../lib/analytics-service';
import {
  clearDailyAiBriefingCache,
  computeMarketSentimentSummary,
  generateDailyAiBriefing,
} from '../lib/news-intelligence';
import { buildDailyMarketDigestSnapshot } from '../lib/daily-digest-service';
import { executeChatTool } from '../lib/chat-tools';
import type { ChatMarketContext } from '../lib/chat-context';

describe('AI News Intelligence — Sentiment, Anomaly Attribution, Daily Briefing & Copilot Tool', () => {
  const originalEnv = { ...process.env };
  const createdNewsUrls: string[] = [];
  const createdGoldSymbols: string[] = [];

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.GEMINI_API_KEY;
    clearDailyAiBriefingCache();
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    process.env = { ...originalEnv };
    clearDailyAiBriefingCache();

    if (createdNewsUrls.length > 0) {
      await prisma.news.deleteMany({ where: { url: { in: createdNewsUrls.splice(0) } } });
    }
    if (createdGoldSymbols.length > 0) {
      await prisma.goldPrice.deleteMany({
        where: { symbol: { in: createdGoldSymbols.splice(0) } },
      });
    }
  });

  it('1. Phân loại Sentiment & Impact Score deterministic cho tin Vàng và Cà phê + tích hợp vào NewsCrawlerService', async () => {
    const bullCoffee = analyzeNewsSentimentDeterministic({
      title: 'Hạn hán tại Brazil đẩy giá cà phê Robusta lập đỉnh kỷ lục, tồn kho ICE giảm sâu',
      summary: 'Nguồn cung thiếu hụt khiến giá cà phê Tây Nguyên tăng mạnh vượt 128.000 đ/kg.',
      source: 'Giacaphe',
      category: 'COFFEE',
    });
    expect(bullCoffee.sentiment).toBe('BULLISH');
    expect(bullCoffee.impactScore).toBeGreaterThanOrEqual(4);
    expect(bullCoffee.tags).toContain('Thời tiết Brazil');
    expect(bullCoffee.tags).toContain('Sàn ICE');

    const bearGold = analyzeNewsSentimentDeterministic({
      title: 'NHNN tăng cung đấu thầu vàng miếng, giá SJC hạ nhiệt và giảm mạnh',
      summary: 'Thực hiện Nghị định 24 nhằm bình ổn thị trường, chênh lệch thu hẹp.',
      source: 'SBV',
      category: 'GOLD',
    });
    expect(bearGold.sentiment).toBe('BEARISH');
    expect(bearGold.impactScore).toBeGreaterThanOrEqual(4);
    expect(bearGold.tags).toContain('NHNN');
    expect(bearGold.tags).toContain('Nghị định 24');

    // Kiểm tra analyzeNewsArticleWithAi gọi Gemini Flash JSON Output khi có key
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        sentiment: 'BULLISH',
                        impactScore: 5,
                        tags: ['Fed/Lãi suất', 'XAU/USD'],
                        aiSummary: 'Kỳ vọng Fed cắt giảm lãi suất thúc đẩy giá vàng tăng.',
                      }),
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      )
    );
    const geminiMeta = await analyzeNewsArticleWithAi(
      {
        title: 'Fed phát tín hiệu cắt giảm lãi suất',
        summary: 'Đồng USD suy yếu hỗ trợ vàng thế giới.',
        source: 'CafeF',
        category: 'GOLD',
      },
      { apiKey: 'mock-gemini-key' }
    );
    expect(geminiMeta.provider).toBe('gemini');
    expect(geminiMeta.sentiment).toBe('BULLISH');
    expect(geminiMeta.impactScore).toBe(5);
    expect(geminiMeta.tags).toEqual(['Fed/Lãi suất', 'XAU/USD']);

    // Kiểm tra NewsCrawlerService tự động gắn AI metadata khi lưu DB
    vi.restoreAllMocks();
    const testUrl = `https://example.com/news-ai-${Date.now()}`;
    createdNewsUrls.push(testUrl);

    const mockAdapter: INewsAdapter = {
      source: 'MockNewsAI',
      async fetchNews() {
        return [
          {
            title: 'Giá vàng SJC tăng vọt lập đỉnh mới khi nhu cầu tích trữ cao',
            summary: 'Thị trường vàng bứt phá mạnh đầu tuần.',
            source: 'MockNewsAI',
            url: testUrl,
            category: 'GOLD',
            publishedAt: new Date(),
          },
        ];
      },
    };

    const crawler = new NewsCrawlerService([mockAdapter]);
    const crawlRes = await crawler.crawlAllNews();
    expect(crawlRes.totalSaved).toBe(1);

    const saved = await prisma.news.findUnique({ where: { url: testUrl } });
    expect(saved?.sentiment).toBe('BULLISH');
    expect(saved?.impactScore).toBeGreaterThanOrEqual(3);
    expect(saved?.aiSummary).toBeTruthy();
    expect(saved?.analyzedAt).toBeInstanceOf(Date);
  });

  it('2. getNewsData lọc được theo sentiment & trả về MarketSentimentSummary chính xác', async () => {
    const stamp = Date.now();
    const urls = [
      `https://example.com/sent-bull-${stamp}`,
      `https://example.com/sent-bear-${stamp}`,
    ];
    createdNewsUrls.push(...urls);

    await prisma.news.createMany({
      data: [
        {
          title: 'Tin tích cực cà phê Robusta tăng mạnh kỷ lục',
          summary: 'Tồn kho ICE giảm sâu, giá Robusta tăng vọt.',
          source: 'Vicofa',
          url: urls[0],
          category: 'COFFEE',
          sentiment: 'BULLISH',
          impactScore: 5,
          tags: JSON.stringify(['Sàn ICE', 'Xuất khẩu']),
          publishedAt: new Date(),
        },
        {
          title: 'Áp lực thu hoạch rộ khiến giá cà phê giảm nhẹ',
          summary: 'Nguồn cung dồi dào gây áp lực chốt lời.',
          source: 'Giacaphe',
          url: urls[1],
          category: 'COFFEE',
          sentiment: 'BEARISH',
          impactScore: 2,
          tags: JSON.stringify(['Vụ mùa Tây Nguyên']),
          publishedAt: new Date(),
        },
      ],
    });

    const filteredBull = await getNewsData(1, 10, {
      category: 'COFFEE',
      sentiment: 'BULLISH',
    });
    expect(filteredBull.data.every((item) => item.sentiment === 'BULLISH')).toBe(true);
    expect(filteredBull.sentimentSummary?.totalAnalyzed).toBeGreaterThanOrEqual(2);
    expect(filteredBull.sentimentSummary?.score).toBeGreaterThanOrEqual(0);
    expect(filteredBull.sentimentSummary?.score).toBeLessThanOrEqual(100);

    const coffeeSummary = await computeMarketSentimentSummary('COFFEE');
    expect(coffeeSummary.category).toBe('COFFEE');
    expect(coffeeSummary.bullishCount).toBeGreaterThanOrEqual(1);
    expect(coffeeSummary.topTags.length).toBeGreaterThan(0);
  });

  it('3. getMarketInsights gắn AI Anomaly Attribution & tin tức liên quan cho phiên Z-Score bất thường', async () => {
    const sym = `TEST_ANOM_${Date.now().toString().slice(-6)}`;
    createdGoldSymbols.push(sym);

    const now = Date.now();
    const basePrices = [85.0, 85.1, 85.0, 85.2, 85.1, 85.0, 85.1, 85.2, 85.1, 91.8];
    await prisma.goldPrice.createMany({
      data: basePrices.map((sell, idx) => ({
        symbol: sym,
        name: 'Vàng Test Anomaly',
        buyPrice: sell - 1.5,
        sellPrice: sell,
        source: 'SJC',
        createdAt: new Date(now - (basePrices.length - 1 - idx) * 24 * 60 * 60 * 1000),
      })),
    });

    const newsUrl = `https://example.com/anom-news-${Date.now()}`;
    createdNewsUrls.push(newsUrl);
    await prisma.news.create({
      data: {
        title: 'Giá vàng SJC tăng vọt đột biến phiên cuối tuần',
        summary: 'Nhu cầu mua tăng mạnh kéo giá vàng lập đỉnh.',
        source: 'CafeF',
        url: newsUrl,
        category: 'GOLD',
        sentiment: 'BULLISH',
        impactScore: 5,
        publishedAt: new Date(now),
      },
    });

    const insights = await getMarketInsights(sym);
    expect(insights.anomalies.length).toBeGreaterThanOrEqual(1);
    expect(insights.anomalies[0].aiAttribution).toBeTruthy();
    expect(insights.anomalies[0].aiAttribution).toContain('Z=');
    expect(insights.anomalies[0].relatedNews?.length).toBeGreaterThanOrEqual(1);
  });

  it('4. generateDailyAiBriefing tạo nhận định AI có cache theo phiên & gắn vào buildDailyMarketDigestSnapshot', async () => {
    const digest = await buildDailyMarketDigestSnapshot('MORNING');
    expect(digest.aiBriefing).toBeTruthy();
    expect(digest.aiBriefing).toContain('Nhận định AI phiên');

    const cachedSecond = await generateDailyAiBriefing({
      sessionLabel: digest.sessionLabel,
      generatedAt: digest.generatedAt,
      goldRows: digest.goldRows,
      coffeeRows: digest.coffeeRows,
      worldSummary: digest.worldSummary,
    });
    expect(cachedSecond).toBe(digest.aiBriefing);
  });

  it('5. Công cụ analyze_market_sentiment hoạt động trong Agentic Copilot', async () => {
    const dummyCtx: ChatMarketContext = {
      targetSymbol: 'SJC_1L',
      updatedAt: new Date().toISOString(),
      prices: [],
      worldGold: null,
      forecast: null,
      news: [],
      userAlerts: [],
      user: null,
    };

    const res = await executeChatTool(
      'analyze_market_sentiment',
      { category: 'GOLD' },
      dummyCtx,
      {
        computeMarketSentimentSummary: async () => ({
          category: 'GOLD',
          score: 72,
          label: 'BULLISH',
          totalAnalyzed: 8,
          bullishCount: 5,
          bearishCount: 1,
          neutralCount: 2,
          topTags: ['Vĩ mô Fed/USD', 'NHNN'],
          headlineInsight: 'Tâm lý thị trường vàng tích cực nhờ kỳ vọng hạ lãi suất.',
        }),
      }
    );

    expect(res.trace.status).toBe('completed');
    expect(res.result.score).toBe(72);
    expect(res.replyMarkdown).toContain('72/100');
    expect(res.replyMarkdown).toContain('BULLISH');
  });
});
