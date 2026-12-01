import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  CHAT_MAX_HISTORY_TURNS,
  CHAT_MAX_MESSAGE_LENGTH,
  validateChatRequest,
} from '../lib/validators';
import {
  ChatMarketContext,
  detectTargetSymbol,
  serializeMarketContextForPrompt,
} from '../lib/chat-context';
import {
  BALANCED_GEMINI_MODEL,
  CHAT_DISCLAIMER,
  DEFAULT_GEMINI_MODEL,
  generateChatReply,
  generateLocalFallbackReply,
  resolveGeminiModelChain,
} from '../lib/chat-service';
import { clearRateLimitStore } from '../lib/rate-limit';

function createSampleMarketContext(overrides?: Partial<ChatMarketContext>): ChatMarketContext {
  return {
    targetSymbol: 'SJC_1L',
    updatedAt: '2026-12-01T06:00:00.000Z',
    prices: [
      {
        id: 'p1',
        symbol: 'SJC_1L',
        name: 'Vàng miếng SJC 1L - 10L',
        source: 'SJC',
        buyPrice: 87.5,
        sellPrice: 89.5,
        deltaBuy: 0.5,
        deltaSell: 0.5,
        spread: 2.0,
        updatedAt: '2026-12-01T06:00:00.000Z',
      },
      {
        id: 'p2',
        symbol: 'DOJI_HN',
        name: 'Vàng miếng DOJI Hà Nội',
        source: 'DOJI',
        buyPrice: 87.3,
        sellPrice: 89.2,
        deltaBuy: 0.2,
        deltaSell: 0.2,
        spread: 1.9,
        updatedAt: '2026-12-01T06:00:00.000Z',
      },
      {
        id: 'p3',
        symbol: 'PNJ_24K',
        name: 'Vàng nhẫn PNJ 24K',
        source: 'PNJ',
        buyPrice: 85.8,
        sellPrice: 86.9,
        deltaBuy: -0.1,
        deltaSell: -0.1,
        spread: 1.1,
        updatedAt: '2026-12-01T06:00:00.000Z',
      },
    ],
    worldGold: {
      xauUsdPrice: 2700,
      usdVndRate: 25400,
      convertedVndPerTael: 82.68,
      sjcSellPrice: 89.5,
      premiumVnd: 6.82,
      premiumPercent: 8.25,
      isLive: true,
      source: 'Gold-API + Open-ER',
      updatedAt: '2026-12-01T06:00:00.000Z',
    },
    forecast: {
      success: true,
      symbol: 'SJC_1L',
      currentPrice: 89.5,
      forecastDays: 5,
      indicators: {
        rsi: 58.4,
        sma7: 88.9,
        sma20: 87.6,
        trendSignal: 'NEUTRAL',
        signalReason: 'Giá đang duy trì phía trên SMA-7 và SMA-20 với RSI ở vùng trung tính.',
        volatility: 1.45,
      },
      forecastPoints: [
        {
          timestamp: '2026-12-02T00:00:00.000Z',
          forecastPrice: 89.8,
          lowerBound: 88.9,
          upperBound: 90.7,
          confidence: 0.95,
        },
        {
          timestamp: '2026-12-06T00:00:00.000Z',
          forecastPrice: 90.6,
          lowerBound: 89.0,
          upperBound: 92.2,
          confidence: 0.95,
        },
      ],
      historicalPoints: [],
    },
    news: [
      {
        id: 'n1',
        title: 'NHNN tiếp tục điều hành ổn định thị trường vàng miếng SJC',
        summary: 'Ngân hàng Nhà nước nhấn mạnh giải pháp thu hẹp chênh lệch giá vàng trong nước và thế giới.',
        source: 'SBV',
        url: 'https://sbv.gov.vn/webcenter/portal/vi/menu/trangchu/tin-tuc/1',
        publishedAt: '2026-12-01T02:00:00.000Z',
      },
    ],
    userAlerts: [],
    user: null,
    ...overrides,
  };
}

describe('AI Financial Chatbox — Validators & Context Helpers', () => {
  it('1. validateChatRequest chấp nhận payload hợp lệ và cắt lịch sử theo giới hạn', () => {
    const longHistory = Array.from({ length: 12 }, (_, idx) => ({
      role: idx % 2 === 0 ? 'user' : 'assistant',
      content: `Tin nhắn ${idx}`,
    }));

    const result = validateChatRequest({
      message: '  Giá vàng SJC hôm nay thế nào?  ',
      history: longHistory,
      selectedSymbol: 'SJC_1L',
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.message).toBe('Giá vàng SJC hôm nay thế nào?');
      expect(result.value.selectedSymbol).toBe('SJC_1L');
      expect(result.value.history).toHaveLength(CHAT_MAX_HISTORY_TURNS);
      expect(result.value.history[0].content).toBe('Tin nhắn 4');
    }
  });

  it('2. validateChatRequest từ chối câu hỏi rỗng, quá dài, symbol hoặc modelTier sai định dạng', () => {
    expect(validateChatRequest({ message: '   ' }).ok).toBe(false);
    expect(validateChatRequest({ message: 'a'.repeat(CHAT_MAX_MESSAGE_LENGTH + 1) }).ok).toBe(false);
    expect(validateChatRequest({ message: 'Giá vàng?', selectedSymbol: 'bad-symbol!' }).ok).toBe(false);
    expect(validateChatRequest({ message: 'Giá vàng?', modelTier: 'ultra-invalid' }).ok).toBe(false);
    expect(validateChatRequest(null).ok).toBe(false);

    const balancedValid = validateChatRequest({ message: 'Giá vàng?', modelTier: 'balanced' });
    expect(balancedValid.ok).toBe(true);
    if (balancedValid.ok) {
      expect(balancedValid.value.modelTier).toBe('balanced');
    }
  });

  it('3. detectTargetSymbol nhận diện chính xác SJC, DOJI, PNJ, vàng nhẫn', () => {
    expect(detectTargetSymbol('Giá DOJI hôm nay bao nhiêu?')).toBe('DOJI_HN');
    expect(detectTargetSymbol('Giá vàng DOJI TP HCM?')).toBe('DOJI_HCM');
    expect(detectTargetSymbol('Giá vàng PNJ 24K hôm nay')).toBe('PNJ_24K');
    expect(detectTargetSymbol('Giá vàng nhẫn tròn trơn')).toBe('SJC_NHAN');
    expect(detectTargetSymbol('Tin tức NHNN mới nhất', 'DOJI_HN')).toBe('DOJI_HN');
  });

  it('4. serializeMarketContextForPrompt xuất đủ các khối dữ liệu grounding gồm biến động 7 ngày', () => {
    const ctx = createSampleMarketContext({
      trend7d: {
        symbol: 'SJC_1L',
        pointsCount: 7,
        startSellPrice: 88.0,
        endSellPrice: 89.5,
        highSellPrice: 89.8,
        lowSellPrice: 87.9,
        changeVnd: 1.5,
        changePercent: 1.7,
      },
      user: { id: 'u1', email: 'user@goldpulse.vn', name: 'An', role: 'USER' },
      userAlerts: [{ symbol: 'SJC_1L', targetPrice: 91, condition: 'ABOVE' }],
    });
    const text = serializeMarketContextForPrompt(ctx);

    expect(text).toContain('GIÁ VÀNG TRONG NƯỚC MỚI NHẤT');
    expect(text).toContain('89.50');
    expect(text).toContain('GIÁ VÀNG THẾ GIỚI & CHÊNH LỆCH');
    expect(text).toContain('BIẾN ĐỘNG 7 NGÀY GẦN NHẤT (SJC_1L');
    expect(text).toContain('+1.50 tr');
    expect(text).toContain('DỰ BÁO ĐỊNH LƯỢNG (SJC_1L');
    expect(text).toContain('TIN TỨC CHÍNH SÁCH MỚI NHẤT');
    expect(text).toContain('CẢNH BÁO GIÁ CỦA NGƯỜI DÙNG');
  });
});

describe('AI Financial Chatbox — Local Fallback & Gemini Provider', () => {
  it('5. Local Fallback trả lời chính xác giá vàng, thế giới, dự báo, tin tức và cảnh báo', () => {
    const ctx = createSampleMarketContext({
      user: { id: 'u1', email: 'investor@goldpulse.vn', name: 'Nhà đầu tư', role: 'USER' },
      userAlerts: [{ symbol: 'SJC_1L', targetPrice: 92, condition: 'ABOVE' }],
    });

    const priceReply = generateLocalFallbackReply('So sánh giá SJC, DOJI và PNJ hôm nay', ctx);
    expect(priceReply).toContain('89.50');
    expect(priceReply).toContain('DOJI');
    expect(priceReply).toContain('PNJ');

    const worldReply = generateLocalFallbackReply('Chênh lệch vàng thế giới với SJC là bao nhiêu?', ctx);
    expect(worldReply).toContain('2700.00 USD/oz');
    expect(worldReply).toContain('82.68');
    expect(worldReply).toContain('+6.82');

    const forecastReply = generateLocalFallbackReply('Dự báo xu hướng RSI 5 ngày tới', ctx);
    expect(forecastReply).toContain('90.60');
    expect(forecastReply).toContain('RSI(14) = 58.4');

    const newsReply = generateLocalFallbackReply('Tin tức chính sách NHNN mới nhất', ctx);
    expect(newsReply).toContain('NHNN tiếp tục điều hành ổn định thị trường vàng miếng SJC');

    const alertReply = generateLocalFallbackReply('Xem các cảnh báo giá đang bật của tôi', ctx);
    expect(alertReply).toContain('investor@goldpulse.vn');
    expect(alertReply).toContain('92.00');
  });

  it('6. generateChatReply gọi Gemini API khi có GEMINI_API_KEY và trả mode = gemini', async () => {
    const ctx = createSampleMarketContext();
    let capturedUrl = '';
    let capturedBody = '';

    const mockFetcher = vi.fn(async (url: string, init: RequestInit) => {
      capturedUrl = url;
      capturedBody = String(init.body || '');
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: 'Hiện tại SJC 1L đang mua vào **87.50** và bán ra **89.50 triệu VNĐ/lượng**.',
                  },
                ],
              },
            },
          ],
        }),
      };
    });

    const response = await generateChatReply(
      {
        message: 'Giá SJC hôm nay bao nhiêu?',
        history: [{ role: 'user', content: 'Chào trợ lý' }],
        context: ctx,
      },
      {
        apiKey: 'test_gemini_key_123',
        model: DEFAULT_GEMINI_MODEL,
        fetcher: mockFetcher,
      }
    );

    expect(mockFetcher).toHaveBeenCalledTimes(1);
    expect(capturedUrl).toContain(DEFAULT_GEMINI_MODEL);
    expect(capturedUrl).toContain('key=test_gemini_key_123');
    expect(capturedBody).toContain('DỮ LIỆU THỊ TRƯỜNG GOLDPULSE');
    expect(response.success).toBe(true);
    expect(response.mode).toBe('gemini');
    expect(response.model).toBe(DEFAULT_GEMINI_MODEL);
    expect(response.reply).toContain('89.50');
    expect(response.disclaimer).toBe(CHAT_DISCLAIMER);
    expect(response.metrics && response.metrics.length).toBeGreaterThan(0);
  });

  it('7. generateChatReply tự động fallback sang chế độ nội bộ khi Gemini API lỗi hoặc thiếu key', async () => {
    const ctx = createSampleMarketContext();

    // Thiếu API key -> chạy local-fallback ngay lập tức
    const noKeyRes = await generateChatReply(
      { message: 'Tóm tắt tin tức NHNN mới nhất', context: ctx },
      { apiKey: '' }
    );
    expect(noKeyRes.success).toBe(true);
    expect(noKeyRes.mode).toBe('local-fallback');
    expect(noKeyRes.citations).toHaveLength(1);
    expect(noKeyRes.citations?.[0].source).toBe('SBV');

    // Gemini trả HTTP 500 trên toàn bộ chuỗi model -> tự động fallback nội bộ không lỗi
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const failingFetcher = vi.fn(async () => ({
      ok: false,
      status: 500,
      json: async () => ({ error: { message: 'Internal error' } }),
    }));

    const fallbackRes = await generateChatReply(
      { message: 'Chênh lệch vàng SJC với thế giới?', context: ctx },
      {
        apiKey: 'test_key',
        model: DEFAULT_GEMINI_MODEL,
        fallbackModels: [BALANCED_GEMINI_MODEL],
        fetcher: failingFetcher,
      }
    );
    warnSpy.mockRestore();

    expect(failingFetcher).toHaveBeenCalledTimes(2);
    expect(fallbackRes.success).toBe(true);
    expect(fallbackRes.mode).toBe('local-fallback');
    expect(fallbackRes.reply).toContain('+6.82');
  });

  it('7b. resolveGeminiModelChain ưu tiên model mạnh nhất và tự động chuyển model dự phòng khi model chính báo 404', async () => {
    const deepChain = resolveGeminiModelChain({
      modelTier: 'deep',
      envPrimaryModel: '',
      envFallbackModels: '',
    });
    expect(deepChain[0]).toBe('gemini-2.5-pro');
    expect(deepChain).toContain('gemini-2.5-flash');
    expect(deepChain).toContain('gemini-2.0-flash');

    const balancedChain = resolveGeminiModelChain({
      modelTier: 'balanced',
      envBalancedModel: '',
      envFallbackModels: '',
    });
    expect(balancedChain[0]).toBe('gemini-2.5-flash');

    const ctx = createSampleMarketContext();
    const calledModels: string[] = [];
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const cascadingFetcher = vi.fn(async (url: string) => {
      calledModels.push(url);
      if (url.includes('gemini-2.5-pro')) {
        return {
          ok: false,
          status: 404,
          json: async () => ({ error: { message: 'Model not enabled for this key' } }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [{ text: 'Phân tích thành công từ model dự phòng mạnh mẽ.' }],
              },
            },
          ],
        }),
      };
    });

    const res = await generateChatReply(
      { message: 'Phân tích thị trường vàng hôm nay', context: ctx, modelTier: 'deep' },
      {
        apiKey: 'test_key',
        model: 'gemini-2.5-pro',
        fallbackModels: ['gemini-2.5-flash', 'gemini-2.0-flash'],
        fetcher: cascadingFetcher,
      }
    );
    warnSpy.mockRestore();

    expect(calledModels).toHaveLength(2);
    expect(calledModels[0]).toContain('gemini-2.5-pro');
    expect(calledModels[1]).toContain('gemini-2.5-flash');
    expect(res.success).toBe(true);
    expect(res.mode).toBe('gemini');
    expect(res.model).toBe('gemini-2.5-flash');
    expect(res.reply).toContain('Phân tích thành công');
  });

  it('7c. Khi hỏi nội dung không có thông tin hoặc ngoài phạm vi (Bitcoin, thời tiết, BTMC) -> trả lời không biết, không tự đổ bảng giá', async () => {
    const ctx = createSampleMarketContext();
    const mockFetcher = vi.fn();

    // 1. Hỏi Bitcoin & thời tiết (dù có chữ "giá", "hôm nay", "bao nhiêu")
    const offTopicRes = await generateChatReply(
      {
        message: 'Giá Bitcoin hôm nay bao nhiêu và thời tiết Hà Nội thế nào?',
        context: ctx,
      },
      { apiKey: 'test_key', fetcher: mockFetcher }
    );
    expect(mockFetcher).not.toHaveBeenCalled();
    expect(offTopicRes.success).toBe(true);
    expect(offTopicRes.reply?.toLowerCase()).toContain('không');
    expect(offTopicRes.reply).not.toContain('89.50');
    expect(offTopicRes.metrics).toEqual([]);
    expect(offTopicRes.citations).toEqual([]);

    // 2. Hỏi kiến thức chung không liên quan vàng
    const generalUnknownRes = await generateChatReply(
      {
        message: 'Giá phở bò Hà Nội hôm nay bao nhiêu?',
        context: ctx,
      },
      { apiKey: '' }
    );
    expect(generalUnknownRes.reply?.toLowerCase()).toContain('không');
    expect(generalUnknownRes.reply).not.toContain('89.50');
    expect(generalUnknownRes.metrics).toEqual([]);

    // 3. Hỏi thương hiệu vàng không có trong DB (Bảo Tín Minh Châu)
    const btmcRes = await generateChatReply(
      {
        message: 'Giá vàng Bảo Tín Minh Châu hôm nay bao nhiêu?',
        context: ctx,
      },
      { apiKey: 'test_key', fetcher: mockFetcher }
    );
    expect(mockFetcher).not.toHaveBeenCalled();
    expect(btmcRes.reply).toContain('Bảo Tín Minh Châu');
    expect(btmcRes.reply?.toLowerCase()).toContain('không có thông tin');
    expect(btmcRes.reply).not.toContain('89.50');
    expect(btmcRes.metrics).toEqual([]);

    // 4. Lời chào đơn thuần không tự ý đổ bảng giá
    const greetingRes = await generateChatReply(
      {
        message: 'Xin chào',
        context: ctx,
      },
      { apiKey: '' }
    );
    expect(greetingRes.reply).toContain('Trợ lý AI GoldPulse');
    expect(greetingRes.reply).not.toContain('89.50');
    expect(greetingRes.metrics).toEqual([]);
  });
});

describe('API Route POST /api/chat — Integration & Rate Limiting', () => {
  beforeEach(() => {
    clearRateLimitStore();
    vi.restoreAllMocks();
  });

  it('8. Trả HTTP 400 cho payload không hợp lệ và HTTP 429 khi vượt quá giới hạn tần suất', async () => {
    const { POST } = await import('../app/api/chat/route');

    const badReq = new Request('http://localhost:3000/api/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-forwarded-for': '203.0.113.99',
      },
      body: JSON.stringify({ message: '' }),
    });
    const badRes = await POST(badReq);
    expect(badRes.status).toBe(400);
    const badJson = await badRes.json();
    expect(badJson.success).toBe(false);

    // Gửi tiếp 14 request nữa (tổng 15) cùng IP -> request thứ 16 phải nhận 429
    for (let i = 0; i < 14; i++) {
      await POST(
        new Request('http://localhost:3000/api/chat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-forwarded-for': '203.0.113.99',
          },
          body: JSON.stringify({ message: '' }),
        })
      );
    }

    const rateLimitedRes = await POST(
      new Request('http://localhost:3000/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-forwarded-for': '203.0.113.99',
        },
        body: JSON.stringify({ message: 'Giá SJC?' }),
      })
    );
    expect(rateLimitedRes.status).toBe(429);
    expect(rateLimitedRes.headers.get('Retry-After')).toBeTruthy();
  });

  it('9. Trả HTTP 200 kèm headers bảo mật/rate-limit và nội dung trả lời thực tế', async () => {
    const origKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;

    try {
      const { POST } = await import('../app/api/chat/route');
      const req = new Request('http://localhost:3000/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-forwarded-for': '198.51.100.42',
        },
        body: JSON.stringify({
          message: 'Giá vàng SJC hôm nay bao nhiêu?',
          history: [],
          selectedSymbol: 'SJC_1L',
        }),
      });

      const res = await POST(req);
      expect(res.status).toBe(200);
      expect(res.headers.get('Cache-Control')).toBe('no-store');
      expect(res.headers.get('X-RateLimit-Limit')).toBe('15');

      const data = await res.json();
      expect(data.success).toBe(true);
      expect(data.mode).toBe('local-fallback');
      expect(typeof data.reply).toBe('string');
      expect(data.reply.length).toBeGreaterThan(20);
      expect(data.disclaimer).toBe(CHAT_DISCLAIMER);
      expect(Array.isArray(data.dataSources)).toBe(true);
      expect(data.dataSources.length).toBeGreaterThan(0);
      expect(data.dataUpdatedAt).toBeTruthy();
    } finally {
      if (origKey !== undefined) {
        process.env.GEMINI_API_KEY = origKey;
      }
    }
  });
});

describe('AI Financial Chatbox — Phase 4 Fintech Intelligence Upgrades', () => {
  it('10. Phân tích biến động 30 ngày trả kèm số liệu trend30d và biểu đồ history_30d', async () => {
    const ctx = createSampleMarketContext({
      trend30d: {
        symbol: 'SJC_1L',
        pointsCount: 15,
        startSellPrice: 86.0,
        endSellPrice: 89.5,
        highSellPrice: 90.1,
        lowSellPrice: 85.8,
        changeVnd: 3.5,
        changePercent: 4.07,
      },
      history30dPoints: [
        { timestamp: '2026-11-10T00:00:00.000Z', buyPrice: 84.0, sellPrice: 86.0 },
        { timestamp: '2026-11-20T00:00:00.000Z', buyPrice: 86.2, sellPrice: 88.0 },
        { timestamp: '2026-12-01T00:00:00.000Z', buyPrice: 87.5, sellPrice: 89.5 },
      ],
    });

    const res = await generateChatReply(
      { message: 'Phân tích biến động giá vàng trong 30 ngày qua', context: ctx },
      { apiKey: '' }
    );

    expect(res.success).toBe(true);
    expect(res.reply).toContain('+3.50 tr');
    expect(res.reply).toContain('+4.07%');
    expect(res.reply).toContain('15 phiên thực tế');
    expect(res.chart?.type).toBe('history_30d');
    expect(res.chart?.data).toHaveLength(3);
    expect(res.dataSources?.length).toBeGreaterThan(0);
    expect(res.dataUpdatedAt).toBe(ctx.updatedAt);
  });

  it('11. So sánh SJC và PNJ trả chênh lệch cụ thể và biểu đồ brand_comparison', async () => {
    const ctx = createSampleMarketContext();
    const res = await generateChatReply(
      { message: 'So sánh giá SJC và PNJ', context: ctx },
      { apiKey: '' }
    );

    expect(res.success).toBe(true);
    expect(res.reply).toContain('SJC_1L');
    expect(res.reply).toContain('PNJ_24K');
    expect(res.reply).toContain('+2.60 triệu VNĐ/lượng');
    expect(res.chart?.type).toBe('brand_comparison');
    expect(res.chart?.data.map((d) => d.label)).toEqual(['SJC_1L', 'PNJ_24K']);
  });

  it('12. Giải thích nguyên nhân chênh lệch giá vàng trong nước và thế giới dựa trên số liệu thật', async () => {
    const ctx = createSampleMarketContext();
    const res = await generateChatReply(
      { message: 'Tại sao giá vàng trong nước chênh lệch với thế giới?', context: ctx },
      { apiKey: '' }
    );

    expect(res.success).toBe(true);
    expect(res.reply).toContain('2700.00 USD/oz');
    expect(res.reply).toContain('+6.82');
    expect(res.reply).toContain('Nghị định 24');
    expect(res.reply).toContain('thuế');
    expect(res.dataSources?.some((s) => s.includes('Vàng TG'))).toBe(true);
  });

  it('13. Tích hợp module AI Prediction (MAE/RMSE/MAPE + chart prediction) và cảnh báo phần trăm', async () => {
    const ctx = createSampleMarketContext({
      prediction: {
        success: true,
        symbol: 'SJC_1L',
        displayName: 'Vàng miếng SJC 1L - 10L',
        unit: 'triệu VNĐ/lượng',
        horizonDays: 7,
        currentPrice: 89.5,
        predictedEndPrice: 91.2,
        expectedChange: 1.7,
        expectedChangePercent: 1.9,
        trend: 'UP',
        uncertaintyPercent: 2.15,
        confidenceLevel: 0.95,
        modelName: "Damped Holt's Linear Trend",
        isDemoData: false,
        dataNotice: null,
        indicators: {
          rsi: 58.4,
          sma7: 88.9,
          sma20: 87.6,
          trendSignal: 'NEUTRAL',
          signalReason: 'Giá duy trì trên SMA-7 và SMA-20.',
          volatility: 1.45,
        },
        validation: {
          mae: 0.42,
          rmse: 0.58,
          mape: 0.49,
          sampleSize: 22,
          verified: true,
          method: 'Walk-Forward 1-Step Expanding Window',
          note: 'Đánh giá Walk-Forward trên 22 phiên.',
        },
        historicalPoints: [
          { timestamp: '2026-11-30T00:00:00.000Z', buyPrice: 87.0, sellPrice: 89.0 },
          { timestamp: '2026-12-01T00:00:00.000Z', buyPrice: 87.5, sellPrice: 89.5 },
        ],
        forecastPoints: [
          { timestamp: '2026-12-02T00:00:00.000Z', forecastPrice: 89.9, lowerBound: 88.9, upperBound: 90.9, confidence: 0.95 },
          { timestamp: '2026-12-08T00:00:00.000Z', forecastPrice: 91.2, lowerBound: 89.2, upperBound: 93.2, confidence: 0.95 },
        ],
        explanation: {
          whySummary: 'Đà tăng ngắn hạn được hỗ trợ bởi SMA-7 nằm trên SMA-20 và lực cầu ổn định.',
          drivers: ['Giá XAU/USD tăng tích cực'],
          risks: ['Chênh lệch nội - ngoại còn cao dễ bị điều chỉnh ngắn hạn.'],
          generatedBy: 'quantitative-engine',
        },
        updatedAt: '2026-12-01T06:00:00.000Z',
      },
      user: { id: 'u2', email: 'pro@goldpulse.vn', name: 'Pro', role: 'USER' },
      userAlerts: [
        { symbol: 'SJC_1L', targetPrice: 91.29, condition: 'PERCENT_UP', percentThreshold: 2.0 },
      ],
    });

    const predRes = await generateChatReply(
      { message: 'Giá vàng đang có xu hướng tăng hay giảm?', context: ctx },
      { apiKey: '' }
    );
    expect(predRes.success).toBe(true);
    expect(predRes.reply).toContain('91.20');
    expect(predRes.reply).toContain('MAE **0.42**');
    expect(predRes.reply).toContain('MAPE **0.49%**');
    expect(predRes.chart?.type).toBe('prediction');
    expect(predRes.chart?.data.length).toBeGreaterThanOrEqual(4);
    expect(predRes.dataSources?.some((s) => s.includes('AI Prediction'))).toBe(true);

    const alertRes = await generateChatReply(
      { message: 'Xem các cảnh báo giá đang bật của tôi', context: ctx },
      { apiKey: '' }
    );
    expect(alertRes.reply).toContain('tăng ≥ 2%');
  });
});
