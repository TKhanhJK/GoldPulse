import { prisma } from '@goldpulse/database';
import {
  GoldPriceItem,
  NewsItem,
  PriceForecastResponse,
  UserSession,
  WorldGoldConversion,
} from '@goldpulse/types';
import { getLatestPricesData, getNewsData, getPriceHistoryData } from './api-services';
import { getForecastData } from './forecasting-engine';
import { fetchWorldGoldSnapshot } from './world-gold-service';

export interface UserActiveAlertSummary {
  symbol: string;
  targetPrice: number;
  condition: 'ABOVE' | 'BELOW';
}

export interface PriceTrend7dSummary {
  symbol: string;
  pointsCount: number;
  startSellPrice: number;
  endSellPrice: number;
  highSellPrice: number;
  lowSellPrice: number;
  changeVnd: number;
  changePercent: number;
}

export interface ChatMarketContext {
  targetSymbol: string;
  updatedAt: string;
  prices: GoldPriceItem[];
  worldGold: WorldGoldConversion | null;
  forecast: PriceForecastResponse | null;
  trend7d?: PriceTrend7dSummary | null;
  news: NewsItem[];
  userAlerts: UserActiveAlertSummary[];
  user: UserSession | null;
}

/**
 * Chuẩn hóa chuỗi tiếng Việt về chữ thường không dấu để đối khớp intent chính xác
 */
export function normalizeVietnameseText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

/**
 * Suy luận mã sản phẩm vàng trọng tâm từ câu hỏi của người dùng
 */
export function detectTargetSymbol(message: string, fallbackSymbol?: string): string {
  const normalized = normalizeVietnameseText(message);

  if (normalized.includes('sjc_nhan') || (normalized.includes('sjc') && normalized.includes('nhan'))) {
    return 'SJC_NHAN';
  }
  if (normalized.includes('doji_hcm') || (normalized.includes('doji') && (normalized.includes('hcm') || normalized.includes('sai gon') || normalized.includes('tp')))) {
    return 'DOJI_HCM';
  }
  if (normalized.includes('doji_nhan') || (normalized.includes('doji') && normalized.includes('nhan'))) {
    return 'DOJI_NHAN';
  }
  if (normalized.includes('doji')) {
    return 'DOJI_HN';
  }
  if (normalized.includes('pnj_trangsuc') || (normalized.includes('pnj') && normalized.includes('trang suc'))) {
    return 'PNJ_TRANGSUC';
  }
  if (normalized.includes('pnj')) {
    return 'PNJ_24K';
  }
  if (normalized.includes('nhan') && !normalized.includes('nhnn')) {
    return 'SJC_NHAN';
  }
  if (normalized.includes('sjc')) {
    return 'SJC_1L';
  }

  return fallbackSymbol || 'SJC_1L';
}

/**
 * Thu thập ảnh chụp dữ liệu thị trường thực tế từ các service nội bộ của GoldPulse.
 * Dùng Promise.allSettled để cách ly lỗi nếu một thành phần tạm gián đoạn.
 */
export async function buildChatMarketContext(options: {
  message: string;
  selectedSymbol?: string;
  user?: UserSession | null;
}): Promise<ChatMarketContext> {
  const targetSymbol = detectTargetSymbol(options.message, options.selectedSymbol);
  const user = options.user ?? null;

  const [pricesResult, newsResult, forecastResult, history7dResult, alertsResult] = await Promise.allSettled([
    getLatestPricesData(),
    getNewsData(1, 5),
    getForecastData(targetSymbol, 5),
    getPriceHistoryData(targetSymbol, '7d'),
    user
      ? prisma.priceAlert.findMany({
          where: { userId: user.id, isActive: true },
          orderBy: { createdAt: 'desc' },
          take: 5,
          select: { symbol: true, targetPrice: true, condition: true },
        })
      : Promise.resolve([]),
  ]);

  const prices = pricesResult.status === 'fulfilled' ? pricesResult.value.data : [];
  const updatedAt =
    pricesResult.status === 'fulfilled'
      ? pricesResult.value.updatedAt
      : new Date().toISOString();

  const sjcItem = prices.find((p) => p.symbol === 'SJC_1L') || prices[0];
  let worldGold: WorldGoldConversion | null = null;
  try {
    worldGold = await fetchWorldGoldSnapshot(sjcItem?.sellPrice ?? 89.5);
  } catch {
    worldGold = null;
  }

  const news = newsResult.status === 'fulfilled' ? newsResult.value.data : [];
  const forecast = forecastResult.status === 'fulfilled' ? forecastResult.value : null;

  let trend7d: PriceTrend7dSummary | null = null;
  if (history7dResult.status === 'fulfilled' && history7dResult.value.data.length >= 2) {
    const pts = history7dResult.value.data;
    const sellPrices = pts.map((p) => p.sellPrice);
    const startSellPrice = sellPrices[0];
    const endSellPrice = sellPrices[sellPrices.length - 1];
    const highSellPrice = Math.max(...sellPrices);
    const lowSellPrice = Math.min(...sellPrices);
    const changeVnd = Math.round((endSellPrice - startSellPrice) * 100) / 100;
    const changePercent =
      startSellPrice > 0
        ? Math.round(((endSellPrice - startSellPrice) / startSellPrice) * 10000) / 100
        : 0;
    trend7d = {
      symbol: targetSymbol,
      pointsCount: pts.length,
      startSellPrice,
      endSellPrice,
      highSellPrice,
      lowSellPrice,
      changeVnd,
      changePercent,
    };
  }

  const userAlerts: UserActiveAlertSummary[] =
    alertsResult.status === 'fulfilled'
      ? alertsResult.value.map((a) => ({
          symbol: a.symbol,
          targetPrice: a.targetPrice,
          condition: a.condition === 'BELOW' ? 'BELOW' : 'ABOVE',
        }))
      : [];

  return {
    targetSymbol,
    updatedAt,
    prices,
    worldGold,
    forecast,
    trend7d,
    news,
    userAlerts,
    user,
  };
}

/**
 * Chuyển đổi bối cảnh thị trường thành đoạn tóm tắt có cấu trúc để làm dữ liệu đầu vào (grounding) cho Gemini
 */
export function serializeMarketContextForPrompt(ctx: ChatMarketContext): string {
  const sections: string[] = [];

  sections.push(`Thời điểm dữ liệu GoldPulse: ${ctx.updatedAt}`);

  if (ctx.prices.length > 0) {
    const priceLines = ctx.prices.map((p) => {
      const deltaSign = p.deltaSell > 0 ? '+' : '';
      return `- ${p.name} (${p.symbol} | ${p.source}): Mua ${p.buyPrice.toFixed(2)} | Bán ${p.sellPrice.toFixed(2)} triệu VNĐ/lượng | Spread ${p.spread.toFixed(2)} tr | Biến động bán ${deltaSign}${p.deltaSell.toFixed(2)} tr`;
    });
    sections.push(`1. GIÁ VÀNG TRONG NƯỚC MỚI NHẤT:\n${priceLines.join('\n')}`);
  } else {
    sections.push('1. GIÁ VÀNG TRONG NƯỚC: Chưa có dữ liệu trong cơ sở dữ liệu.');
  }

  if (ctx.worldGold) {
    const wg = ctx.worldGold;
    const statusLabel = wg.isLive ? 'Trực tuyến' : 'Tham chiếu ngoại tuyến';
    const premSign = wg.premiumVnd > 0 ? '+' : '';
    sections.push(
      `2. GIÁ VÀNG THẾ GIỚI & CHÊNH LỆCH NỘI - NGOẠI (${statusLabel}):\n` +
        `- XAU/USD: ${wg.xauUsdPrice.toFixed(2)} USD/oz | Tỷ giá USD/VND: ${wg.usdVndRate.toLocaleString('vi-VN')} VNĐ\n` +
        `- Quy đổi thế giới: ${wg.convertedVndPerTael.toFixed(2)} triệu VNĐ/lượng\n` +
        `- Giá bán SJC 1L: ${wg.sjcSellPrice.toFixed(2)} triệu VNĐ/lượng\n` +
        `- Chênh lệch nội - ngoại: ${premSign}${wg.premiumVnd.toFixed(2)} triệu VNĐ/lượng (${premSign}${wg.premiumPercent.toFixed(2)}%)`
    );
  }

  if (ctx.trend7d) {
    const t = ctx.trend7d;
    const sign = t.changeVnd > 0 ? '+' : '';
    sections.push(
      `2.5. BIẾN ĐỘNG 7 NGÀY GẦN NHẤT (${t.symbol} - ${t.pointsCount} phiên):\n` +
        `- Giá bán đầu kỳ → hiện tại: ${t.startSellPrice.toFixed(2)} → ${t.endSellPrice.toFixed(2)} triệu VNĐ/lượng (${sign}${t.changeVnd.toFixed(2)} tr | ${sign}${t.changePercent.toFixed(2)}%)\n` +
        `- Biên độ 7 ngày (Thấp nhất – Cao nhất): ${t.lowSellPrice.toFixed(2)} – ${t.highSellPrice.toFixed(2)} triệu VNĐ/lượng`
    );
  }

  if (ctx.forecast) {
    const fc = ctx.forecast;
    const lastPoint = fc.forecastPoints[fc.forecastPoints.length - 1];
    const forecastSummary = lastPoint
      ? `Dự báo sau ${fc.forecastDays} ngày: ${lastPoint.forecastPrice.toFixed(2)} triệu (khoảng tin cậy 95%: ${lastPoint.lowerBound.toFixed(2)} - ${lastPoint.upperBound.toFixed(2)} triệu)`
      : 'Chưa đủ dữ liệu dự báo';
    sections.push(
      `3. DỰ BÁO ĐỊNH LƯỢNG (${fc.symbol} - Holt's Linear & Kỹ thuật):\n` +
        `- Giá hiện tại: ${fc.currentPrice.toFixed(2)} triệu VNĐ/lượng\n` +
        `- ${forecastSummary}\n` +
        `- RSI(14): ${fc.indicators.rsi} | SMA-7: ${fc.indicators.sma7.toFixed(2)} | SMA-20: ${fc.indicators.sma20.toFixed(2)} | Độ biến động: ${fc.indicators.volatility}%\n` +
        `- Tín hiệu mô hình: ${fc.indicators.trendSignal} — ${fc.indicators.signalReason}`
    );
  }

  if (ctx.news.length > 0) {
    const newsLines = ctx.news.slice(0, 4).map((n, idx) => {
      const dateStr = typeof n.publishedAt === 'string' ? n.publishedAt.slice(0, 10) : n.publishedAt.toISOString().slice(0, 10);
      return `${idx + 1}. [${n.source} | ${dateStr}] ${n.title} — ${n.summary}`;
    });
    sections.push(`4. TIN TỨC CHÍNH SÁCH MỚI NHẤT:\n${newsLines.join('\n')}`);
  }

  if (ctx.user) {
    const alertText =
      ctx.userAlerts.length > 0
        ? ctx.userAlerts
            .map(
              (a) =>
                `- ${a.symbol}: ${a.condition === 'ABOVE' ? 'Vượt trên' : 'Dưới'} ${a.targetPrice.toFixed(2)} triệu VNĐ/lượng`
            )
            .join('\n')
        : 'Người dùng chưa thiết lập cảnh báo giá nào đang bật.';
    sections.push(`5. CẢNH BÁO GIÁ CỦA NGƯỜI DÙNG (${ctx.user.name || ctx.user.email}):\n${alertText}`);
  } else {
    sections.push('5. TRẠNG THÁI TÀI KHOẢN: Khách vãng lai (chưa đăng nhập).');
  }

  return sections.join('\n\n');
}
