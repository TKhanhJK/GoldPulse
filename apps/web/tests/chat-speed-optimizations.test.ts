import { afterEach, describe, expect, it } from 'vitest';
import type { ChatStreamEvent } from '@goldpulse/types';
import {
  buildChatMarketContext,
  clearChatContextCache,
  detectContextRequirements,
  serializeMarketContextForPrompt,
  type ChatMarketContext,
} from '../lib/chat-context';
import {
  generateChatReply,
  isFastLookupQuestion,
} from '../lib/chat-service';

function createFullMockContext(): ChatMarketContext {
  return {
    targetSymbol: 'SJC_1L',
    scope: 'ALL',
    updatedAt: new Date().toISOString(),
    prices: [
      {
        id: 'g1',
        symbol: 'SJC_1L',
        name: 'Vàng miếng SJC 1L',
        source: 'SJC',
        buyPrice: 90.0,
        sellPrice: 92.0,
        deltaBuy: 0.5,
        deltaSell: 0.5,
        spread: 2.0,
        updatedAt: new Date().toISOString(),
      },
    ],
    worldGold: {
      xauUsdPrice: 2700,
      usdVndRate: 25450,
      convertedVndPerTael: 82.8,
      sjcSellPrice: 92.0,
      premiumVnd: 9.2,
      premiumPercent: 11.1,
      isLive: true,
      source: 'Kitco',
      updatedAt: new Date().toISOString(),
    },
    forecast: null,
    prediction: null,
    trend7d: {
      symbol: 'SJC_1L',
      pointsCount: 7,
      startSellPrice: 90,
      endSellPrice: 92,
      highSellPrice: 92.5,
      lowSellPrice: 89.5,
      changeVnd: 2,
      changePercent: 2.22,
    },
    trend30d: {
      symbol: 'SJC_1L',
      pointsCount: 30,
      startSellPrice: 87,
      endSellPrice: 92,
      highSellPrice: 92.5,
      lowSellPrice: 86.5,
      changeVnd: 5,
      changePercent: 5.75,
    },
    history30dPoints: [],
    news: [
      {
        id: 'n1',
        title: 'NHNN cập nhật chính sách quản lý thị trường vàng',
        summary: 'Tóm tắt chính sách điều hành thị trường vàng mới nhất.',
        url: 'https://example.com/nhnn',
        source: 'VnExpress',
        category: 'GOLD',
        publishedAt: new Date().toISOString(),
      },
    ],
    coffeePrices: [
      {
        id: 'c1',
        symbol: 'COFFEE_DAK_LAK',
        name: 'Cà phê Đắk Lắk',
        region: 'Đắk Lắk',
        coffeeType: 'ROBUSTA',
        price: 125000,
        unit: 'VND_PER_KG',
        currency: 'VND',
        source: 'GIACAPHE',
        delta: 1000,
        deltaPercent: 0.8,
        updatedAt: new Date().toISOString(),
      },
    ],
    worldCoffee: null,
    coffeePrediction: null,
    coffeeTrend7d: null,
    coffeeTrend30d: null,
    coffeeHistory30dPoints: undefined,
    coffeeNews: [
      {
        id: 'cn1',
        title: 'Giá cà phê Tây Nguyên tăng nhẹ đầu tuần',
        summary: 'Nguồn cung Robusta vẫn eo hẹp.',
        url: 'https://example.com/coffee',
        source: 'CafeF',
        category: 'COFFEE',
        publishedAt: new Date().toISOString(),
      },
    ],
    portfolio: null,
    userAlerts: [],
    user: null,
  };
}

describe('Chatbox Speed Optimizations — Lazy Context, Compression, Smart Routing & Real Gemini SSE', () => {
  afterEach(() => {
    clearChatContextCache();
  });

  it('1. detectContextRequirements chỉ nạp dữ liệu nặng khi câu hỏi thực sự cần', () => {
    const quick = detectContextRequirements('Giá 1 chỉ vàng SJC hôm nay bao nhiêu?');
    expect(quick.needsForecast).toBe(false);
    expect(quick.needsHistory).toBe(false);
    expect(quick.needsNews).toBe(false);
    expect(quick.needsWorld).toBe(false);

    const deep = detectContextRequirements(
      'Dự báo xu hướng giá vàng SJC 7 ngày tới, chênh lệch thế giới XAU/USD và tin tức NHNN'
    );
    expect(deep.needsForecast).toBe(true);
    expect(deep.needsHistory).toBe(true);
    expect(deep.needsNews).toBe(true);
    expect(deep.needsWorld).toBe(true);
  });

  it('2. serializeMarketContextForPrompt nén ngữ cảnh theo ý định, bỏ khối không liên quan', () => {
    const ctx = createFullMockContext();
    const fullPrompt = serializeMarketContextForPrompt(ctx);
    const compressedPrompt = serializeMarketContextForPrompt(
      ctx,
      'Giá 1 chỉ vàng SJC hôm nay bao nhiêu?'
    );

    expect(compressedPrompt).toContain('SJC_1L');
    expect(compressedPrompt).not.toContain('GIÁ CÀ PHÊ TÂY NGUYÊN');
    expect(compressedPrompt).not.toContain('TIN TỨC CHÍNH SÁCH');
    expect(compressedPrompt).not.toContain('TRẠNG THÁI TÀI KHOẢN');
    expect(compressedPrompt.length).toBeLessThan(fullPrompt.length * 0.55);
  });

  it('3. Smart Model Routing định tuyến câu hỏi tra giá nhanh sang model cân bằng và giữ model chuyên sâu cho phân tích', async () => {
    expect(isFastLookupQuestion('Giá 1 chỉ vàng SJC hôm nay bao nhiêu?', 0)).toBe(true);
    expect(isFastLookupQuestion('Phân tích xu hướng và dự báo giá vàng SJC tuần tới', 0)).toBe(false);
    expect(isFastLookupQuestion('Giá vàng SJC hôm nay', 1)).toBe(false);

    const ctx = createFullMockContext();
    const prevPrimary = process.env.GEMINI_MODEL;
    const prevBalanced = process.env.GEMINI_BALANCED_MODEL;
    const prevFallbacks = process.env.GEMINI_FALLBACK_MODELS;
    process.env.GEMINI_MODEL = 'gemini-4-hydrogen';
    process.env.GEMINI_BALANCED_MODEL = 'gemini-3.5-flash-lite';
    process.env.GEMINI_FALLBACK_MODELS = 'gemini-3.5-flash-lite';

    try {
      const calledUrls: string[] = [];
      const mockFetcher = async (url: string) => {
        calledUrls.push(url);
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [
              {
                content: {
                  role: 'model',
                  parts: [{ text: 'Giá 1 chỉ vàng SJC là **9.20 triệu VNĐ/chỉ**.' }],
                },
              },
            ],
          }),
        };
      };

      const quickRes = await generateChatReply(
        { message: 'Giá 1 chỉ vàng SJC hôm nay bao nhiêu?', context: ctx, modelTier: 'deep' },
        { apiKey: 'test-key', fetcher: mockFetcher }
      );
      expect(quickRes.model).toBe('gemini-3.5-flash-lite');
      expect(calledUrls[0]).toContain('gemini-3.5-flash-lite');

      const deepRes = await generateChatReply(
        {
          message: 'Phân tích nguyên nhân chênh lệch vàng nội ngoại và dự báo xu hướng tuần tới',
          context: ctx,
          modelTier: 'deep',
        },
        { apiKey: 'test-key', fetcher: mockFetcher }
      );
      expect(deepRes.model).toBe('gemini-4-hydrogen');
      expect(calledUrls[1]).toContain('gemini-4-hydrogen');
    } finally {
      if (prevPrimary === undefined) delete process.env.GEMINI_MODEL;
      else process.env.GEMINI_MODEL = prevPrimary;
      if (prevBalanced === undefined) delete process.env.GEMINI_BALANCED_MODEL;
      else process.env.GEMINI_BALANCED_MODEL = prevBalanced;
      if (prevFallbacks === undefined) delete process.env.GEMINI_FALLBACK_MODELS;
      else process.env.GEMINI_FALLBACK_MODELS = prevFallbacks;
    }
  });

  it('4. Streaming thật từ Gemini (:streamGenerateContent?alt=sse) đẩy delta trực tiếp và lọc bỏ part thought=true', async () => {
    const ctx = createFullMockContext();
    const encoder = new TextEncoder();
    const sseBody = new ReadableStream<Uint8Array>({
      start(controller) {
        const frames = [
          'data: {"candidates":[{"content":{"role":"model","parts":[{"text":"Suy luận nội bộ...","thought":true}]}}]}\n\n',
          'data: {"candidates":[{"content":{"role":"model","parts":[{"text":"Giá vàng SJC hôm nay "}]}}]}\n\n',
          'data: {"candidates":[{"content":{"role":"model","parts":[{"text":"là **92.00 triệu VNĐ/lượng**."}]}}]}\n\n',
        ];
        for (const frame of frames) {
          controller.enqueue(encoder.encode(frame));
        }
        controller.close();
      },
    });

    let requestedUrl = '';
    const receivedDeltas: string[] = [];

    const res = await generateChatReply(
      {
        message: 'Phân tích giá vàng SJC hôm nay',
        context: ctx,
        modelTier: 'deep',
      },
      {
        apiKey: 'test-stream-key',
        model: 'gemini-4-hydrogen',
        fallbackModels: ['gemini-3.5-flash-lite'],
        fetcher: async (url) => {
          requestedUrl = url;
          return {
            ok: true,
            status: 200,
            json: async () => ({}),
            body: sseBody,
          };
        },
        onEvent: (evt: ChatStreamEvent) => {
          if (evt.type === 'delta') {
            receivedDeltas.push(evt.text);
          }
        },
      }
    );

    expect(requestedUrl).toContain(':streamGenerateContent?alt=sse');
    expect(res.mode).toBe('gemini');
    expect(res.reply).toBe('Giá vàng SJC hôm nay là **92.00 triệu VNĐ/lượng**.');
    // Đảm bảo chỉ nhận đúng 2 chunk live từ Gemini (không bị emitChunkedTextDelta lặp lại) và không lộ thought
    expect(receivedDeltas).toEqual(['Giá vàng SJC hôm nay ', 'là **92.00 triệu VNĐ/lượng**.']);
  });

  it('5. buildChatMarketContext hỗ trợ lazy-load và TTL cache cho truy vấn lặp lại', async () => {
    clearChatContextCache();
    const first = await buildChatMarketContext({
      message: 'Giá vàng SJC hôm nay bao nhiêu?',
      scope: 'GOLD',
    });
    expect(first.prediction).toBeNull();
    expect(first.forecast).toBeNull();
    expect(first.worldGold).toBeNull();

    const second = await buildChatMarketContext({
      message: 'Giá vàng SJC hôm nay bao nhiêu?',
      scope: 'GOLD',
    });
    expect(second.prediction).toBeNull();
    expect(second.forecast).toBeNull();
    expect(second.worldGold).toBeNull();
    expect(second.prices.length).toBe(first.prices.length);
    if (first.prices.length > 0) {
      expect(second.updatedAt).toBe(first.updatedAt);
    }
  });
});
