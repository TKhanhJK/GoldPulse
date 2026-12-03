import { describe, it, expect } from 'vitest';
import type { PortfolioSummary } from '@goldpulse/types';
import { validateChatRequest } from '../lib/validators';
import {
  ChatMarketContext,
  serializeMarketContextForPrompt,
} from '../lib/chat-context';
import { generateChatReply } from '../lib/chat-service';

function createDualAssetContext(overrides?: Partial<ChatMarketContext>): ChatMarketContext {
  const samplePortfolio: PortfolioSummary = {
    holdingsCount: 2,
    totalCostVnd: 230_000_000,
    totalValueVnd: 247_500_000,
    totalPnlVnd: 17_500_000,
    totalPnlPercent: 7.61,
    goldCostVnd: 170_000_000,
    goldValueVnd: 185_000_000,
    goldPnlVnd: 15_000_000,
    goldAllocationPercent: 74.75,
    coffeeCostVnd: 60_000_000,
    coffeeValueVnd: 62_500_000,
    coffeePnlVnd: 2_500_000,
    coffeeAllocationPercent: 25.25,
    usdVndRate: 25400,
    holdings: [
      {
        id: 'h1',
        assetType: 'GOLD',
        symbol: 'SJC_1L',
        name: 'Vàng miếng SJC 1L - 10L',
        quantity: 2,
        quantityUnit: 'TAEL',
        avgBuyPrice: 85.0,
        priceUnit: 'MILLION_VND_PER_TAEL',
        currentPrice: 92.5,
        valuationBasis: 'BUY_PRICE',
        costBasisVnd: 170_000_000,
        currentValueVnd: 185_000_000,
        pnlVnd: 15_000_000,
        pnlPercent: 8.82,
        allocationPercent: 74.75,
        boughtAt: '2026-10-15T00:00:00.000Z',
        note: 'Lô SJC mẫu',
        createdAt: '2026-10-15T00:00:00.000Z',
      },
      {
        id: 'h2',
        assetType: 'COFFEE',
        symbol: 'COFFEE_DAK_LAK',
        name: 'Cà phê Đắk Lắk (Robusta nhân xô)',
        quantity: 500,
        quantityUnit: 'KG',
        avgBuyPrice: 120000,
        priceUnit: 'VND_PER_KG',
        currentPrice: 125000,
        valuationBasis: 'SPOT_PRICE',
        costBasisVnd: 60_000_000,
        currentValueVnd: 62_500_000,
        pnlVnd: 2_500_000,
        pnlPercent: 4.17,
        allocationPercent: 25.25,
        boughtAt: '2026-11-01T00:00:00.000Z',
        note: 'Lô Robusta Đắk Lắk',
        createdAt: '2026-11-01T00:00:00.000Z',
      },
    ],
    updatedAt: '2026-12-03T06:00:00.000Z',
  };

  return {
    targetSymbol: 'SJC_1L',
    scope: 'ALL',
    updatedAt: '2026-12-03T06:00:00.000Z',
    prices: [
      {
        id: 'p1',
        symbol: 'SJC_1L',
        name: 'Vàng miếng SJC 1L - 10L',
        source: 'SJC',
        buyPrice: 92.5,
        sellPrice: 94.5,
        deltaBuy: 0.5,
        deltaSell: 0.5,
        spread: 2.0,
        updatedAt: '2026-12-03T06:00:00.000Z',
      },
    ],
    worldGold: {
      xauUsdPrice: 2720,
      usdVndRate: 25400,
      convertedVndPerTael: 83.29,
      sjcSellPrice: 94.5,
      premiumVnd: 11.21,
      premiumPercent: 13.46,
      isLive: true,
      source: 'Gold-API + Open-ER',
      updatedAt: '2026-12-03T06:00:00.000Z',
    },
    forecast: null,
    trend30d: {
      symbol: 'SJC_1L',
      pointsCount: 3,
      startSellPrice: 90.0,
      endSellPrice: 94.5,
      highSellPrice: 94.5,
      lowSellPrice: 90.0,
      changeVnd: 4.5,
      changePercent: 5.0,
    },
    history30dPoints: [
      { timestamp: '2026-11-10T00:00:00.000Z', buyPrice: 88.0, sellPrice: 90.0 },
      { timestamp: '2026-11-20T00:00:00.000Z', buyPrice: 90.0, sellPrice: 92.0 },
      { timestamp: '2026-12-03T00:00:00.000Z', buyPrice: 92.5, sellPrice: 94.5 },
    ],
    news: [
      {
        id: 'ng1',
        title: 'NHNN giữ ổn định thị trường vàng miếng',
        summary: 'Tiếp tục điều tiết nguồn cung vàng miếng trong nước.',
        source: 'SBV',
        url: 'https://sbv.gov.vn/news/gold-1',
        publishedAt: '2026-12-03T02:00:00.000Z',
      },
    ],
    coffeePrices: [
      {
        symbol: 'COFFEE_VN_AVG',
        name: 'Cà phê Tây Nguyên (Trung bình)',
        region: 'Tây Nguyên',
        coffeeType: 'DOMESTIC_AVG',
        price: 124500,
        delta: 1000,
        deltaPercent: 0.81,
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
        delta: 1200,
        deltaPercent: 0.97,
        unit: 'VND_PER_KG',
        currency: 'VND',
        source: 'COFFEE_GIACAPHE',
        updatedAt: '2026-12-03T06:00:00.000Z',
      },
    ],
    worldCoffee: {
      robustaUsdPerTon: 4880,
      arabicaUscPerLb: 298,
      usdVndRate: 25400,
      robustaVndPerKg: 123952,
      arabicaVndPerKg: 166880,
      domesticAvgVndPerKg: 124500,
      premiumVnd: 548,
      premiumPercent: 0.44,
      isLive: true,
      source: 'ICE Futures & Open ER-API',
      updatedAt: '2026-12-03T06:00:00.000Z',
    },
    coffeeTrend30d: {
      symbol: 'COFFEE_VN_AVG',
      pointsCount: 3,
      startSellPrice: 120000,
      endSellPrice: 124500,
      highSellPrice: 124500,
      lowSellPrice: 120000,
      changeVnd: 4500,
      changePercent: 3.75,
    },
    coffeeHistory30dPoints: [
      { timestamp: '2026-11-10T00:00:00.000Z', buyPrice: 120000, sellPrice: 120000 },
      { timestamp: '2026-11-20T00:00:00.000Z', buyPrice: 121800, sellPrice: 121800 },
      { timestamp: '2026-12-03T00:00:00.000Z', buyPrice: 124500, sellPrice: 124500 },
    ],
    coffeePrediction: {
      success: true,
      symbol: 'COFFEE_VN_AVG',
      displayName: 'Cà phê Tây Nguyên (Trung bình)',
      unit: 'VNĐ/kg',
      horizonDays: 7,
      currentPrice: 124500,
      predictedEndPrice: 127200,
      expectedChange: 2700,
      expectedChangePercent: 2.17,
      trend: 'UP',
      uncertaintyPercent: 2.4,
      confidenceLevel: 0.95,
      modelName: "Damped Holt's Linear Trend",
      isDemoData: false,
      dataNotice: null,
      indicators: {
        rsi: 61.2,
        sma7: 123400,
        sma20: 121200,
        trendSignal: 'ACCUMULATE',
        signalReason: 'Đà tăng ổn định theo Robusta London.',
        volatility: 1.9,
      },
      validation: {
        mae: 850,
        rmse: 1120,
        mape: 0.72,
        sampleSize: 18,
        verified: true,
        method: 'Walk-Forward 1-Step Expanding Window',
        note: 'Walk-Forward 18 phiên.',
      },
      historicalPoints: [
        { timestamp: '2026-12-02T00:00:00.000Z', buyPrice: 123500, sellPrice: 123500 },
        { timestamp: '2026-12-03T00:00:00.000Z', buyPrice: 124500, sellPrice: 124500 },
      ],
      forecastPoints: [
        {
          timestamp: '2026-12-10T00:00:00.000Z',
          forecastPrice: 127200,
          lowerBound: 124100,
          upperBound: 130300,
          confidence: 0.95,
        },
      ],
      explanation: {
        whySummary: 'Tồn kho ICE thấp hỗ trợ giá Robusta duy trì xu hướng tăng nhẹ.',
        drivers: ['Tồn kho London ở mức thấp'],
        risks: ['Áp lực thu hoạch vụ mới tại Tây Nguyên'],
        generatedBy: 'quantitative-engine',
      },
      updatedAt: '2026-12-03T06:00:00.000Z',
    },
    coffeeNews: [
      {
        id: 'nc1',
        title: 'Giá cà phê Tây Nguyên tiếp tục neo cao theo sàn London',
        summary: 'Nguồn cung Robusta toàn cầu vẫn thắt chặt.',
        source: 'Vicofa',
        url: 'https://vicofa.org.vn/news/coffee-1',
        category: 'COFFEE',
        publishedAt: '2026-12-03T02:00:00.000Z',
      },
    ],
    portfolio: samplePortfolio,
    userAlerts: [
      {
        symbol: 'SJC_1L',
        assetType: 'GOLD',
        unit: 'MILLION_VND_PER_TAEL',
        targetPrice: 96,
        condition: 'ABOVE',
      },
      {
        symbol: 'COFFEE_DAK_LAK',
        assetType: 'COFFEE',
        unit: 'VND_PER_KG',
        targetPrice: 126000,
        condition: 'ABOVE',
      },
    ],
    user: { id: 'u-dual', email: 'investor@goldpulse.vn', name: 'Investor', role: 'USER' },
    ...overrides,
  };
}

describe('Wave 3 Dual-Asset AI Chatbox — Scope, Cross-Asset Charts, Portfolio & Mixed Alerts', () => {
  it('1. validateChatRequest kiểm tra hợp lệ tham số scope (ALL | GOLD | COFFEE)', () => {
    const validAll = validateChatRequest({ message: 'Tóm tắt thị trường', scope: 'ALL' });
    expect(validAll.ok).toBe(true);
    if (validAll.ok) expect(validAll.value.scope).toBe('ALL');

    const validCoffee = validateChatRequest({ message: 'Giá cà phê', scope: 'COFFEE' });
    expect(validCoffee.ok).toBe(true);
    if (validCoffee.ok) expect(validCoffee.value.scope).toBe('COFFEE');

    const invalidScope = validateChatRequest({ message: 'Giá vàng', scope: 'CRYPTO' });
    expect(invalidScope.ok).toBe(false);
  });

  it('2. Câu hỏi liên thị trường (Vàng + Cà phê) trả dữ liệu song song và biểu đồ cross_asset_comparison (%)', async () => {
    const ctx = createDualAssetContext();
    const res = await generateChatReply(
      {
        message: 'So sánh biến động 30 ngày giữa giá vàng SJC và cà phê Tây Nguyên',
        context: ctx,
      },
      { apiKey: '' }
    );

    expect(res.success).toBe(true);
    expect(res.reply).toContain('94.50');
    expect(res.reply).toContain('124.500');
    expect(res.reply).toContain('+5.00%');
    expect(res.reply).toContain('+3.75%');
    expect(res.metrics?.length).toBeGreaterThanOrEqual(2);
    expect(res.chart?.type).toBe('cross_asset_comparison');
    expect(res.chart?.unit).toBe('%');
    expect(res.chart?.assetTheme).toBe('mixed');
    expect(res.chart?.data).toHaveLength(3);
    expect(res.chart?.data[0].value).toBe(0);
    expect(res.chart?.data[0].secondaryValue).toBe(0);
    expect(res.chart?.data[2].value).toBe(5);
    expect(res.chart?.data[2].secondaryValue).toBe(3.75);
  });

  it('3. Câu hỏi Danh mục tài sản đọc chính xác tổng giá trị & Lãi/Lỗ khi đăng nhập và nhắc đăng nhập khi là khách', async () => {
    const ctx = createDualAssetContext();
    const promptText = serializeMarketContextForPrompt(ctx);
    expect(promptText).toContain('10. DANH MỤC TÀI SẢN CỦA NGƯỜI DÙNG');
    expect(promptText).toContain('247.500.000');

    const loggedInRes = await generateChatReply(
      { message: 'Danh mục tài sản của tôi đang lãi hay lỗ?', context: ctx },
      { apiKey: '' }
    );
    expect(loggedInRes.success).toBe(true);
    expect(loggedInRes.reply).toContain('247.500.000');
    expect(loggedInRes.reply).toContain('+17.500.000');
    expect(loggedInRes.reply).toContain('+7.61%');
    expect(loggedInRes.reply).toContain('SJC_1L');
    expect(loggedInRes.reply).toContain('COFFEE_DAK_LAK');
    expect(loggedInRes.metrics?.length).toBe(2);
    expect(loggedInRes.dataSources).toContain('Danh mục GoldPulse (/portfolio)');

    const guestRes = await generateChatReply(
      {
        message: 'Danh mục tài sản của tôi đang lãi hay lỗ?',
        context: createDualAssetContext({ user: null, portfolio: null }),
      },
      { apiKey: '' }
    );
    expect(guestRes.success).toBe(true);
    expect(guestRes.reply).toContain('/portfolio');
    expect(guestRes.reply?.toLowerCase()).toContain('đăng nhập');
  });

  it('4. Cảnh báo giá trộn lẫn Vàng + Cà phê hiển thị đúng đơn vị cho từng loại tài sản', async () => {
    const ctx = createDualAssetContext();
    const alertRes = await generateChatReply(
      { message: 'Xem các cảnh báo giá đang bật của tôi', context: ctx },
      { apiKey: '' }
    );

    expect(alertRes.success).toBe(true);
    expect(alertRes.reply).toContain('96.00 triệu VNĐ/lượng');
    expect(alertRes.reply).toContain('126.000 ₫/kg');
    expect(alertRes.reply).not.toContain('126000.00 triệu');
  });

  it('5. Điều hướng theo scope COFFEE/ALL, lời chào đa tài sản và vẫn chặn tuyệt đối off-topic', async () => {
    const coffeeScopeCtx = createDualAssetContext({
      scope: 'COFFEE',
      targetSymbol: 'COFFEE_VN_AVG',
    });

    const coffeeFcRes = await generateChatReply(
      { message: 'Dự báo xu hướng 7 ngày tới', context: coffeeScopeCtx },
      { apiKey: '' }
    );
    expect(coffeeFcRes.reply).toContain('127.200');
    expect(coffeeFcRes.chart?.type).toBe('prediction');
    expect(coffeeFcRes.chart?.assetTheme).toBe('coffee');

    // Khi đang ở scope COFFEE nhưng hỏi trực tiếp vàng SJC -> vẫn ưu tiên trả vàng SJC
    const overrideToGold = await generateChatReply(
      { message: 'Giá vàng SJC hôm nay bao nhiêu?', context: coffeeScopeCtx },
      { apiKey: '' }
    );
    expect(overrideToGold.reply).toContain('94.50');

    // Lời chào giới thiệu đủ Vàng, Cà phê và Danh mục mà không đổ bảng giá
    const greeting = await generateChatReply(
      { message: 'Xin chào', context: createDualAssetContext() },
      { apiKey: '' }
    );
    expect(greeting.reply).toContain('Thị trường Vàng');
    expect(greeting.reply).toContain('Thị trường Cà phê');
    expect(greeting.reply).toContain('Danh mục');
    expect(greeting.reply).not.toContain('94.50');
    expect(greeting.metrics).toEqual([]);

    // Chặn tuyệt đối off-topic kể cả khi scope = ALL
    const offTopic1 = await generateChatReply(
      { message: 'Giá Bitcoin hôm nay bao nhiêu?', context: createDualAssetContext() },
      { apiKey: '' }
    );
    expect(offTopic1.model).toBe('goldpulse-guard-v1');
    expect(offTopic1.metrics).toEqual([]);

    const offTopic2 = await generateChatReply(
      { message: 'Giá phở bò Hà Nội hôm nay bao nhiêu?', context: createDualAssetContext() },
      { apiKey: '' }
    );
    expect(offTopic2.model).toBe('goldpulse-guard-v1');
    expect(offTopic2.metrics).toEqual([]);
  });
});
