import { prisma } from '@goldpulse/database';
import {
  AiPredictionResponse,
  AlertCondition,
  ChatMarketScope,
  CoffeePriceItem,
  GoldPriceItem,
  NewsItem,
  PortfolioSummary,
  PriceForecastResponse,
  PriceHistoryPoint,
  PriceUnit,
  UserSession,
  WorldCoffeeConversion,
  WorldGoldConversion,
} from '@goldpulse/types';
import { getLatestPricesData, getNewsData, getPriceHistoryData } from './api-services';
import { getCoffeePriceHistoryData, getLatestCoffeePricesData } from './coffee-service';
import { getForecastData } from './forecasting-engine';
import { getUserPortfolioSummary } from './portfolio-service';
import { getQuantityUnitLabel } from './portfolio-math';
import { getAiPredictionData } from './prediction';
import { fetchWorldGoldSnapshot } from './world-gold-service';
import { fetchWorldCoffeeSnapshot } from './world-coffee-service';
import {
  DEFAULT_FALLBACK_COFFEE_VN_AVG,
  DEFAULT_FALLBACK_SJC_SELL,
  DEFAULT_REFERENCE_ARABICA_USC_LB,
  DEFAULT_REFERENCE_ROBUSTA_USD_TON,
  isCoffeeSymbol,
} from './market-constants';
import { formatCoffeePrice, formatPriceByUnit } from './formatters';

export interface UserActiveAlertSummary {
  symbol: string;
  assetType?: 'GOLD' | 'COFFEE';
  unit?: PriceUnit;
  targetPrice: number;
  condition: AlertCondition;
  percentThreshold?: number | null;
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
  scope?: ChatMarketScope;
  updatedAt: string;
  prices: GoldPriceItem[];
  worldGold: WorldGoldConversion | null;
  forecast: PriceForecastResponse | null;
  prediction?: AiPredictionResponse | null;
  trend7d?: PriceTrend7dSummary | null;
  trend30d?: PriceTrend7dSummary | null;
  history30dPoints?: PriceHistoryPoint[];
  news: NewsItem[];
  coffeePrices?: CoffeePriceItem[];
  worldCoffee?: WorldCoffeeConversion | null;
  coffeePrediction?: AiPredictionResponse | null;
  coffeeTrend7d?: PriceTrend7dSummary | null;
  coffeeTrend30d?: PriceTrend7dSummary | null;
  coffeeHistory30dPoints?: PriceHistoryPoint[];
  coffeeNews?: NewsItem[];
  portfolio?: PortfolioSummary | null;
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

const COFFEE_MESSAGE_REGEX =
  /(ca phe|\bcafe\b|\bcoffee\b|robusta|arabica|dak lak|daklak|dak nong|daknong|gia lai|gialai|lam dong|lamdong|tay nguyen|vicofa|san london|san new york|coffee_)/;

export function isCoffeeChatMessage(message: string, fallbackSymbol?: string): boolean {
  const normalized = normalizeVietnameseText(message);
  if (COFFEE_MESSAGE_REGEX.test(normalized)) {
    return true;
  }
  return Boolean(fallbackSymbol && isCoffeeSymbol(fallbackSymbol));
}

/**
 * Suy luận mã sản phẩm trọng tâm (Vàng hoặc Cà phê) từ câu hỏi của người dùng
 */
export function detectTargetSymbol(message: string, fallbackSymbol?: string): string {
  const normalized = normalizeVietnameseText(message);

  // 1. Nhận diện thực thể Cà phê trước khi kiểm tra Vàng
  if (normalized.includes('coffee_robusta_london') || normalized.includes('robusta') || normalized.includes('san london')) {
    return 'COFFEE_ROBUSTA_LONDON';
  }
  if (normalized.includes('coffee_arabica_ny') || normalized.includes('arabica') || normalized.includes('san new york')) {
    return 'COFFEE_ARABICA_NY';
  }
  if (normalized.includes('coffee_dak_lak') || normalized.includes('dak lak') || normalized.includes('daklak')) {
    return 'COFFEE_DAK_LAK';
  }
  if (normalized.includes('coffee_dak_nong') || normalized.includes('dak nong') || normalized.includes('daknong')) {
    return 'COFFEE_DAK_NONG';
  }
  if (normalized.includes('coffee_gia_lai') || normalized.includes('gia lai') || normalized.includes('gialai')) {
    return 'COFFEE_GIA_LAI';
  }
  if (normalized.includes('coffee_lam_dong') || normalized.includes('lam dong') || normalized.includes('lamdong')) {
    return 'COFFEE_LAM_DONG';
  }
  if (
    normalized.includes('coffee_vn_avg') ||
    normalized.includes('ca phe') ||
    /\bcafe\b/.test(normalized) ||
    /\bcoffee\b/.test(normalized) ||
    normalized.includes('tay nguyen') ||
    normalized.includes('vicofa')
  ) {
    return 'COFFEE_VN_AVG';
  }

  // 2. Nhận diện thực thể Vàng
  if (normalized.includes('sjc_nhan') || (normalized.includes('sjc') && normalized.includes('nhan'))) {
    return 'SJC_NHAN';
  }
  if (
    normalized.includes('doji_hcm') ||
    (normalized.includes('doji') &&
      (normalized.includes('hcm') || normalized.includes('sai gon') || normalized.includes('tp')))
  ) {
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
  if (normalized.includes('btmc_nhan') || ((normalized.includes('btmc') || normalized.includes('bao tin minh chau')) && normalized.includes('nhan'))) {
    return 'BTMC_NHAN';
  }
  if (normalized.includes('btmc') || normalized.includes('bao tin minh chau')) {
    return 'BTMC_SJC';
  }
  if (normalized.includes('nhan') && !normalized.includes('nhnn')) {
    return 'SJC_NHAN';
  }
  if (normalized.includes('sjc')) {
    return 'SJC_1L';
  }

  return fallbackSymbol || 'SJC_1L';
}

function summarizeHistoryPoints(symbol: string, pts: PriceHistoryPoint[]): PriceTrend7dSummary | null {
  if (pts.length < 2) return null;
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
  return {
    symbol,
    pointsCount: pts.length,
    startSellPrice,
    endSellPrice,
    highSellPrice,
    lowSellPrice,
    changeVnd,
    changePercent,
  };
}

const PORTFOLIO_MESSAGE_REGEX =
  /(danh muc|tai san|lai lo|loi lo|lai hay lo|portfolio|lo vang|lo ca phe|dang nam giu|so huu|gia von|ty trong)/;

export function isPortfolioChatMessage(message: string): boolean {
  const normalized = normalizeVietnameseText(message);
  return PORTFOLIO_MESSAGE_REGEX.test(normalized);
}

const CHAT_CONTEXT_CACHE_TTL_MS = 45_000;

interface CachedMarketSnapshot {
  expiresAt: number;
  updatedAt: string;
  prices: ChatMarketContext['prices'];
  worldGold: WorldGoldConversion | null;
  forecast: ChatMarketContext['forecast'];
  prediction: ChatMarketContext['prediction'];
  trend7d: PriceTrend7dSummary | null;
  trend30d: PriceTrend7dSummary | null;
  history30dPoints: PriceHistoryPoint[];
  news: ChatMarketContext['news'];
  coffeePrices?: ChatMarketContext['coffeePrices'];
  worldCoffee?: WorldCoffeeConversion | null;
  coffeePrediction?: ChatMarketContext['coffeePrediction'];
  coffeeTrend7d?: PriceTrend7dSummary | null;
  coffeeTrend30d?: PriceTrend7dSummary | null;
  coffeeHistory30dPoints?: PriceHistoryPoint[];
  coffeeNews?: ChatMarketContext['coffeeNews'];
}

const marketContextCache = new Map<string, CachedMarketSnapshot>();

export function clearChatContextCache(): void {
  marketContextCache.clear();
}

export interface ChatContextRequirements {
  needsForecast: boolean;
  needsHistory: boolean;
  needsNews: boolean;
  needsWorld: boolean;
}

/**
 * Xác định các khối dữ liệu nặng thực sự cần nạp dựa trên ý định câu hỏi,
 * giúp tránh chạy Damped Holt / Walk-Forward / external fetch cho câu hỏi tra giá nhanh.
 */
export function detectContextRequirements(message: string): ChatContextRequirements {
  const n = normalizeVietnameseText(message);
  if (!n) {
    return { needsForecast: true, needsHistory: true, needsNews: true, needsWorld: true };
  }

  const asksOverview =
    /(tong quan|tom tat|tinh hinh thi truong|thi truong hom nay|phan tich sau|phan tich thi truong|nhan dinh)/.test(
      n
    );
  const needsForecast =
    asksOverview ||
    /(du bao|xu huong|rsi|sma|holt|ky thuat|nen mua|nen ban|tang hay giam|ngay toi|tuan toi|tich san|chot loi|dinh luong)/.test(
      n
    );
  const needsHistory =
    needsForecast ||
    /(30 ngay|7 ngay|1 thang|thang qua|tuan qua|lich su|bien dong|so sanh|bieu do|chart|trong \d+ ngay)/.test(
      n
    );
  const needsNews =
    asksOverview ||
    /(tin tuc|tin moi|nhnn|ngan hang nha nuoc|chinh sach|cafef|bao chi|vicofa|xuat khau|mua vu|tam ly|sentiment|tai sao|vi sao|nguyen nhan|ly do)/.test(
      n
    );
  const needsWorld =
    asksOverview ||
    /(the gioi|xau|kitco|noi ngoai|premium|chenh lech|usd|quoc te|quy doi|robusta|arabica|london|new york|\bice\b|tai sao|vi sao)/.test(
      n
    );

  return { needsForecast, needsHistory, needsNews, needsWorld };
}

/**
 * Thu thập ảnh chụp dữ liệu thị trường thực tế từ các service nội bộ của GoldPulse:
 * - Tối ưu tốc độ bằng In-Memory TTL Cache (45s) cho dữ liệu thị trường công khai
 * - Lazy-load các tác vụ nặng (AI Prediction, Forecast, History 30d, News, World Snapshot) theo ý định câu hỏi
 * - Dữ liệu cá nhân (portfolio, userAlerts) luôn truy vấn tươi theo từng user
 */
export async function buildChatMarketContext(options: {
  message: string;
  selectedSymbol?: string;
  scope?: ChatMarketScope;
  user?: UserSession | null;
}): Promise<ChatMarketContext> {
  const scope = options.scope;
  const fallbackSymbol =
    options.selectedSymbol || (scope === 'COFFEE' ? 'COFFEE_VN_AVG' : 'SJC_1L');
  const targetSymbol = detectTargetSymbol(options.message, fallbackSymbol);
  const user = options.user ?? null;
  const isCoffeeTarget = isCoffeeSymbol(targetSymbol);
  const shouldLoadCoffee =
    scope === 'COFFEE' ||
    scope === 'ALL' ||
    isCoffeeTarget ||
    isCoffeeChatMessage(options.message, options.selectedSymbol);
  const goldTargetSymbol = isCoffeeTarget ? 'SJC_1L' : targetSymbol;
  const coffeeTargetSymbol = isCoffeeTarget ? targetSymbol : 'COFFEE_VN_AVG';
  const reqs = detectContextRequirements(options.message);

  // Dữ liệu cá nhân luôn truy vấn tươi (song song với cache lookup / market fetch)
  const userDataPromise = Promise.allSettled([
    user
      ? prisma.priceAlert.findMany({
          where: { userId: user.id, isActive: true },
          orderBy: { createdAt: 'desc' },
          take: 8,
          select: {
            symbol: true,
            assetType: true,
            unit: true,
            targetPrice: true,
            condition: true,
            percentThreshold: true,
          },
        })
      : Promise.resolve([]),
    user ? getUserPortfolioSummary(user.id) : Promise.resolve(null),
  ]);

  const cacheKey = [
    goldTargetSymbol,
    coffeeTargetSymbol,
    shouldLoadCoffee ? 'C1' : 'C0',
    reqs.needsForecast ? 'F1' : 'F0',
    reqs.needsHistory ? 'H1' : 'H0',
    reqs.needsNews ? 'N1' : 'N0',
    reqs.needsWorld ? 'W1' : 'W0',
  ].join(':');

  const now = Date.now();
  const cached = marketContextCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    const [alertsResult, portfolioResult] = await userDataPromise;
    const userAlerts: UserActiveAlertSummary[] =
      alertsResult.status === 'fulfilled'
        ? alertsResult.value.map((a) => ({
            symbol: a.symbol,
            assetType: (a.assetType === 'COFFEE' ? 'COFFEE' : 'GOLD') as 'GOLD' | 'COFFEE',
            unit: a.unit as PriceUnit,
            targetPrice: a.targetPrice,
            condition: a.condition as AlertCondition,
            percentThreshold: a.percentThreshold,
          }))
        : [];
    const portfolio: PortfolioSummary | null =
      portfolioResult.status === 'fulfilled' && portfolioResult.value ? portfolioResult.value : null;

    return {
      targetSymbol,
      scope,
      updatedAt: cached.updatedAt,
      prices: cached.prices,
      worldGold: cached.worldGold,
      forecast: cached.forecast,
      prediction: cached.prediction,
      trend7d: cached.trend7d,
      trend30d: cached.trend30d,
      history30dPoints: cached.history30dPoints,
      news: cached.news,
      coffeePrices: cached.coffeePrices,
      worldCoffee: cached.worldCoffee,
      coffeePrediction: cached.coffeePrediction,
      coffeeTrend7d: cached.coffeeTrend7d,
      coffeeTrend30d: cached.coffeeTrend30d,
      coffeeHistory30dPoints: cached.coffeeHistory30dPoints,
      coffeeNews: cached.coffeeNews,
      portfolio,
      userAlerts,
      user,
    };
  }

  const [
    pricesResult,
    newsResult,
    forecastResult,
    predictionResult,
    history30dResult,
    coffeePricesResult,
    coffeeNewsResult,
    coffeePredictionResult,
    coffeeHistory30dResult,
    userDataResults,
  ] = await Promise.all([
    Promise.resolve(getLatestPricesData()).then(
      (value) => ({ status: 'fulfilled' as const, value }),
      (reason) => ({ status: 'rejected' as const, reason })
    ),
    reqs.needsNews
      ? getNewsData(1, 5, { category: 'GOLD' }).then(
          (value) => ({ status: 'fulfilled' as const, value }),
          (reason) => ({ status: 'rejected' as const, reason })
        )
      : Promise.resolve({ status: 'fulfilled' as const, value: { data: [] } }),
    reqs.needsForecast
      ? getForecastData(goldTargetSymbol, 5).then(
          (value) => ({ status: 'fulfilled' as const, value }),
          (reason) => ({ status: 'rejected' as const, reason })
        )
      : Promise.resolve({ status: 'fulfilled' as const, value: null }),
    reqs.needsForecast
      ? getAiPredictionData(goldTargetSymbol, 7).then(
          (value) => ({ status: 'fulfilled' as const, value }),
          (reason) => ({ status: 'rejected' as const, reason })
        )
      : Promise.resolve({ status: 'fulfilled' as const, value: null }),
    reqs.needsHistory
      ? getPriceHistoryData(goldTargetSymbol, '30d').then(
          (value) => ({ status: 'fulfilled' as const, value }),
          (reason) => ({ status: 'rejected' as const, reason })
        )
      : Promise.resolve({ status: 'fulfilled' as const, value: { data: [] as PriceHistoryPoint[] } }),
    shouldLoadCoffee
      ? getLatestCoffeePricesData().then(
          (value) => ({ status: 'fulfilled' as const, value }),
          (reason) => ({ status: 'rejected' as const, reason })
        )
      : Promise.resolve({ status: 'fulfilled' as const, value: null }),
    shouldLoadCoffee && reqs.needsNews
      ? getNewsData(1, 5, { category: 'COFFEE' }).then(
          (value) => ({ status: 'fulfilled' as const, value }),
          (reason) => ({ status: 'rejected' as const, reason })
        )
      : Promise.resolve({ status: 'fulfilled' as const, value: null }),
    shouldLoadCoffee && reqs.needsForecast
      ? getAiPredictionData(coffeeTargetSymbol, 7).then(
          (value) => ({ status: 'fulfilled' as const, value }),
          (reason) => ({ status: 'rejected' as const, reason })
        )
      : Promise.resolve({ status: 'fulfilled' as const, value: null }),
    shouldLoadCoffee && reqs.needsHistory
      ? getCoffeePriceHistoryData(coffeeTargetSymbol, '30d').then(
          (value) => ({ status: 'fulfilled' as const, value }),
          (reason) => ({ status: 'rejected' as const, reason })
        )
      : Promise.resolve({ status: 'fulfilled' as const, value: null }),
    userDataPromise,
  ]);

  const [alertsResult, portfolioResult] = userDataResults;

  const prices = pricesResult.status === 'fulfilled' ? pricesResult.value.data : [];
  const goldUpdatedAt =
    pricesResult.status === 'fulfilled' ? pricesResult.value.updatedAt : new Date().toISOString();

  const sjcItem = prices.find((p) => p.symbol === 'SJC_1L') || prices[0];
  let worldGold: WorldGoldConversion | null = null;
  if (reqs.needsWorld) {
    try {
      worldGold = await fetchWorldGoldSnapshot(sjcItem?.sellPrice ?? DEFAULT_FALLBACK_SJC_SELL);
    } catch {
      worldGold = null;
    }
  }

  const news = newsResult.status === 'fulfilled' ? newsResult.value.data : [];
  const forecast = forecastResult.status === 'fulfilled' ? forecastResult.value : null;
  const prediction = predictionResult.status === 'fulfilled' ? predictionResult.value : null;

  const history30dPoints =
    history30dResult.status === 'fulfilled' ? history30dResult.value.data : [];
  const trend30d = summarizeHistoryPoints(goldTargetSymbol, history30dPoints);
  const trend7d = summarizeHistoryPoints(goldTargetSymbol, history30dPoints.slice(-7));

  const coffeePrices =
    coffeePricesResult.status === 'fulfilled' && coffeePricesResult.value
      ? coffeePricesResult.value.data
      : undefined;
  const coffeeUpdatedAt =
    coffeePricesResult.status === 'fulfilled' && coffeePricesResult.value
      ? coffeePricesResult.value.updatedAt
      : null;

  let worldCoffee: WorldCoffeeConversion | null = null;
  if (shouldLoadCoffee && reqs.needsWorld) {
    const vnAvg =
      coffeePrices?.find((c) => c.symbol === 'COFFEE_VN_AVG')?.price ??
      coffeePrices?.find((c) => c.unit === 'VND_PER_KG')?.price ??
      DEFAULT_FALLBACK_COFFEE_VN_AVG;
    const dbRobusta =
      coffeePrices?.find((c) => c.symbol === 'COFFEE_ROBUSTA_LONDON')?.price ??
      DEFAULT_REFERENCE_ROBUSTA_USD_TON;
    const dbArabica =
      coffeePrices?.find((c) => c.symbol === 'COFFEE_ARABICA_NY')?.price ??
      DEFAULT_REFERENCE_ARABICA_USC_LB;
    try {
      worldCoffee = await fetchWorldCoffeeSnapshot(vnAvg, {
        fallbackRobusta: dbRobusta,
        fallbackArabica: dbArabica,
      });
    } catch {
      worldCoffee = null;
    }
  }

  const coffeeNews =
    coffeeNewsResult.status === 'fulfilled' && coffeeNewsResult.value
      ? coffeeNewsResult.value.data
      : undefined;
  const coffeePrediction =
    coffeePredictionResult.status === 'fulfilled' && coffeePredictionResult.value
      ? coffeePredictionResult.value
      : null;
  const coffeeHistory30dPoints: PriceHistoryPoint[] | undefined =
    coffeeHistory30dResult.status === 'fulfilled' && coffeeHistory30dResult.value
      ? coffeeHistory30dResult.value.data.map((pt) => ({
          timestamp: pt.timestamp,
          buyPrice: pt.price,
          sellPrice: pt.price,
        }))
      : undefined;
  const coffeeTrend30d = coffeeHistory30dPoints
    ? summarizeHistoryPoints(coffeeTargetSymbol, coffeeHistory30dPoints)
    : null;
  const coffeeTrend7d = coffeeHistory30dPoints
    ? summarizeHistoryPoints(coffeeTargetSymbol, coffeeHistory30dPoints.slice(-7))
    : null;

  const updatedAt = isCoffeeTarget && coffeeUpdatedAt ? coffeeUpdatedAt : goldUpdatedAt;

  // Lưu cache thị trường công khai trong 45s (giới hạn tối đa 32 entries tránh phình bộ nhớ)
  if (prices.length > 0) {
    if (marketContextCache.size >= 32) {
      const oldestKey = marketContextCache.keys().next().value;
      if (oldestKey) marketContextCache.delete(oldestKey);
    }
    marketContextCache.set(cacheKey, {
      expiresAt: Date.now() + CHAT_CONTEXT_CACHE_TTL_MS,
      updatedAt,
      prices,
      worldGold,
      forecast,
      prediction,
      trend7d,
      trend30d,
      history30dPoints,
      news,
      coffeePrices,
      worldCoffee,
      coffeePrediction,
      coffeeTrend7d,
      coffeeTrend30d,
      coffeeHistory30dPoints,
      coffeeNews,
    });
  }

  const userAlerts: UserActiveAlertSummary[] =
    alertsResult.status === 'fulfilled'
      ? alertsResult.value.map((a) => ({
          symbol: a.symbol,
          assetType: (a.assetType === 'COFFEE' ? 'COFFEE' : 'GOLD') as 'GOLD' | 'COFFEE',
          unit: a.unit as PriceUnit,
          targetPrice: a.targetPrice,
          condition: a.condition as AlertCondition,
          percentThreshold: a.percentThreshold,
        }))
      : [];

  const portfolio: PortfolioSummary | null =
    portfolioResult.status === 'fulfilled' && portfolioResult.value
      ? portfolioResult.value
      : null;

  return {
    targetSymbol,
    scope,
    updatedAt,
    prices,
    worldGold,
    forecast,
    prediction,
    trend7d,
    trend30d,
    history30dPoints,
    news,
    coffeePrices,
    worldCoffee,
    coffeePrediction,
    coffeeTrend7d,
    coffeeTrend30d,
    coffeeHistory30dPoints,
    coffeeNews,
    portfolio,
    userAlerts,
    user,
  };
}

/**
 * Chuyển đổi bối cảnh thị trường thành đoạn tóm tắt có cấu trúc để làm dữ liệu đầu vào (grounding) cho Gemini.
 * Khi truyền thêm `message`, hàm tự động nén ngữ cảnh (bỏ các khối không liên quan như Cà phê/Tin tức/Cảnh báo)
 * để giảm Input Tokens và tăng tốc độ phản hồi của LLM.
 */
export function serializeMarketContextForPrompt(ctx: ChatMarketContext, message?: string): string {
  const sections: string[] = [];
  const normalizedMsg = message ? normalizeVietnameseText(message) : '';
  const hasFilter = Boolean(normalizedMsg);

  const asksCoffee =
    !hasFilter ||
    isCoffeeChatMessage(message || '') ||
    ctx.scope === 'COFFEE' ||
    /(tong quan|tom tat|danh muc|tai san|mo phong|so sanh)/.test(normalizedMsg);
  const asksGold =
    !hasFilter ||
    !isCoffeeChatMessage(message || '') ||
    /(vang|gold|sjc|doji|pnj|btmc|24k|9999|xau|kitco|chi vang|luong vang|tong quan|tom tat|danh muc|tai san|mo phong|so sanh)/.test(
      normalizedMsg
    );
  const reqs = hasFilter
    ? detectContextRequirements(message || '')
    : { needsForecast: true, needsHistory: true, needsNews: true, needsWorld: true };
  const asksAlert =
    !hasFilter || /(canh bao|alert|nhac gia|dat muc|thong bao)/.test(normalizedMsg);
  const asksPortfolio =
    !hasFilter ||
    isPortfolioChatMessage(message || '') ||
    /(mo phong|what-if|tong quan|tom tat)/.test(normalizedMsg);

  const updatedDate = new Date(ctx.updatedAt);
  const ageHours = Number.isNaN(updatedDate.getTime())
    ? 0
    : Math.max(0, Math.round((Date.now() - updatedDate.getTime()) / (60 * 60 * 1000)));
  const freshnessNote =
    ageHours >= 24
      ? ` | CẢNH BÁO DỮ LIỆU CŨ: Bản ghi mới nhất trong DB đã cách hiện tại ~${Math.round(ageHours / 24)} ngày (hôm nay là ${new Date().toISOString().slice(0, 10)})`
      : '';

  sections.push(
    `Thời điểm dữ liệu GoldPulse: ${ctx.updatedAt}${ctx.scope ? ` | Phạm vi thị trường đang chọn: ${ctx.scope}` : ''}${freshnessNote}`
  );

  if (asksGold) {
    if (ctx.prices.length > 0) {
      const priceLines = ctx.prices.map((p) => {
        const deltaSign = p.deltaSell > 0 ? '+' : '';
        const buyPerChi = (p.buyPrice / 10).toFixed(2);
        const sellPerChi = (p.sellPrice / 10).toFixed(2);
        return `- ${p.name} (${p.symbol} | ${p.source}): Mua ${p.buyPrice.toFixed(2)} | Bán ${p.sellPrice.toFixed(2)} triệu VNĐ/lượng (1 chỉ: Mua ${buyPerChi} — Bán ${sellPerChi} tr/chỉ) | Spread ${p.spread.toFixed(2)} tr | Biến động bán ${deltaSign}${p.deltaSell.toFixed(2)} tr`;
      });
      sections.push(`1. GIÁ VÀNG TRONG NƯỚC MỚI NHẤT:\n${priceLines.join('\n')}`);
    } else {
      sections.push('1. GIÁ VÀNG TRONG NƯỚC: Chưa có dữ liệu trong cơ sở dữ liệu.');
    }
  }

  if (asksGold && reqs.needsWorld && ctx.worldGold) {
    const wg = ctx.worldGold;
    const statusLabel = wg.isLive ? 'Trực tuyến' : 'Tham chiếu ngoại tuyến';
    const premSign = wg.premiumVnd > 0 ? '+' : '';
    sections.push(
      `2. GIÁ VÀNG THẾ GIỚI & CHÊNH LỆCH NỘI - NGOẠI (${statusLabel}):\n` +
        `- XAU/USD: ${wg.xauUsdPrice.toFixed(2)} USD/oz | Tỷ giá USD/VND: ${wg.usdVndRate.toLocaleString('vi-VN')} VNĐ\n` +
        `- Quy đổi thế giới (chưa thuế/phí): ${wg.convertedVndPerTael.toFixed(2)} triệu VNĐ/lượng\n` +
        `- Giá bán SJC 1L: ${wg.sjcSellPrice.toFixed(2)} triệu VNĐ/lượng\n` +
        `- Chênh lệch nội - ngoại: ${premSign}${wg.premiumVnd.toFixed(2)} triệu VNĐ/lượng (${premSign}${wg.premiumPercent.toFixed(2)}%)`
    );
  }

  if (asksGold && reqs.needsHistory && ctx.trend7d) {
    const t = ctx.trend7d;
    const sign = t.changeVnd > 0 ? '+' : '';
    sections.push(
      `2.5. BIẾN ĐỘNG 7 NGÀY GẦN NHẤT (${t.symbol} - ${t.pointsCount} phiên):\n` +
        `- Giá bán đầu kỳ → hiện tại: ${t.startSellPrice.toFixed(2)} → ${t.endSellPrice.toFixed(2)} triệu VNĐ/lượng (${sign}${t.changeVnd.toFixed(2)} tr | ${sign}${t.changePercent.toFixed(2)}%)\n` +
        `- Biên độ 7 ngày (Thấp nhất – Cao nhất): ${t.lowSellPrice.toFixed(2)} – ${t.highSellPrice.toFixed(2)} triệu VNĐ/lượng`
    );
  }

  if (asksGold && reqs.needsHistory && ctx.trend30d) {
    const t30 = ctx.trend30d;
    const sign = t30.changeVnd > 0 ? '+' : '';
    sections.push(
      `2.6. BIẾN ĐỘNG 30 NGÀY GẦN NHẤT (${t30.symbol} - ${t30.pointsCount} phiên):\n` +
        `- Giá bán đầu kỳ → hiện tại: ${t30.startSellPrice.toFixed(2)} → ${t30.endSellPrice.toFixed(2)} triệu VNĐ/lượng (${sign}${t30.changeVnd.toFixed(2)} tr | ${sign}${t30.changePercent.toFixed(2)}%)\n` +
        `- Biên độ 30 ngày (Thấp nhất – Cao nhất): ${t30.lowSellPrice.toFixed(2)} – ${t30.highSellPrice.toFixed(2)} triệu VNĐ/lượng`
    );
  }

  if (asksGold && reqs.needsForecast && ctx.prediction) {
    const pr = ctx.prediction;
    const valStr =
      pr.validation.mae !== null
        ? `Walk-Forward (${pr.validation.sampleSize} phiên): MAE=${pr.validation.mae}, RMSE=${pr.validation.rmse}, MAPE=${pr.validation.mape}%`
        : pr.validation.note;
    sections.push(
      `3. MODULE AI PREDICTION (${pr.symbol} - ${pr.horizonDays} ngày - ${pr.modelName}):\n` +
        `- Xu hướng: ${pr.trend} | Hiện tại: ${pr.currentPrice.toFixed(2)} → Dự báo: ${pr.predictedEndPrice.toFixed(2)} ${pr.unit} (${pr.expectedChangePercent >= 0 ? '+' : ''}${pr.expectedChangePercent.toFixed(2)}%, độ bất định 95%: ±${pr.uncertaintyPercent.toFixed(2)}%)\n` +
        `- Kiểm định sai số: ${valStr}\n` +
        `- Lý giải: ${pr.explanation.whySummary}`
    );
  } else if (asksGold && reqs.needsForecast && ctx.forecast) {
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

  if (asksGold && reqs.needsNews && ctx.news.length > 0) {
    const newsLines = ctx.news.slice(0, 4).map((n, idx) => {
      const dateStr =
        typeof n.publishedAt === 'string'
          ? n.publishedAt.slice(0, 10)
          : n.publishedAt.toISOString().slice(0, 10);
      return `${idx + 1}. [${n.source} | ${dateStr}] ${n.title} — ${n.summary}`;
    });
    sections.push(`4. TIN TỨC CHÍNH SÁCH MỚI NHẤT:\n${newsLines.join('\n')}`);
  }

  if (asksAlert) {
    if (ctx.user) {
      const alertText =
        ctx.userAlerts.length > 0
          ? ctx.userAlerts
              .map((a) =>
                a.condition === 'PERCENT_UP' || a.condition === 'PERCENT_DOWN'
                  ? `- ${a.symbol}: ${a.condition === 'PERCENT_UP' ? 'Tăng' : 'Giảm'} ≥ ${a.percentThreshold ?? 0}%`
                  : `- ${a.symbol}: ${a.condition === 'ABOVE' ? 'Vượt trên' : 'Dưới'} ${formatPriceByUnit(
                      a.targetPrice,
                      a.unit ?? 'MILLION_VND_PER_TAEL',
                      'vi'
                    )}`
              )
              .join('\n')
          : 'Người dùng chưa thiết lập cảnh báo giá nào đang bật.';
      sections.push(`5. CẢNH BÁO GIÁ CỦA NGƯỜI DÙNG (${ctx.user.name || ctx.user.email}):\n${alertText}`);
    } else {
      sections.push('5. TRẠNG THÁI TÀI KHOẢN: Khách vãng lai (chưa đăng nhập).');
    }
  }

  if (asksCoffee && ctx.coffeePrices && ctx.coffeePrices.length > 0) {
    const coffeeLines = ctx.coffeePrices.map((c) => {
      const sign = c.delta > 0 ? '+' : '';
      return `- ${c.name} (${c.symbol} | ${c.region}): ${formatCoffeePrice(c.price, c.unit, 'vi')} | Biến động ${sign}${c.delta} (${sign}${c.deltaPercent.toFixed(2)}%)`;
    });
    sections.push(`6. GIÁ CÀ PHÊ TÂY NGUYÊN & SÀN QUỐC TẾ MỚI NHẤT:\n${coffeeLines.join('\n')}`);
  }

  if (asksCoffee && reqs.needsWorld && ctx.worldCoffee) {
    const wc = ctx.worldCoffee;
    const statusLabel = wc.isLive ? 'Trực tuyến' : 'Tham chiếu DB/ngoại tuyến';
    const sign = wc.premiumVnd >= 0 ? '+' : '';
    sections.push(
      `7. QUY ĐỔI CÀ PHÊ THẾ GIỚI (ICE) & CHÊNH LỆCH TÂY NGUYÊN (${statusLabel}):\n` +
        `- Robusta London: $${wc.robustaUsdPerTon.toFixed(2)}/tấn → Quy đổi ~${wc.robustaVndPerKg.toLocaleString('vi-VN')} đ/kg\n` +
        `- Arabica New York: ${wc.arabicaUscPerLb.toFixed(2)} USc/lb → Quy đổi ~${wc.arabicaVndPerKg.toLocaleString('vi-VN')} đ/kg\n` +
        `- Tỷ giá USD/VND: ${wc.usdVndRate.toLocaleString('vi-VN')} VNĐ | TB Tây Nguyên: ${wc.domesticAvgVndPerKg.toLocaleString('vi-VN')} đ/kg\n` +
        `- Chênh lệch Tây Nguyên vs London quy đổi: ${sign}${wc.premiumVnd.toLocaleString('vi-VN')} đ/kg (${sign}${wc.premiumPercent.toFixed(2)}%)`
    );
  }

  if (asksCoffee && reqs.needsHistory && ctx.coffeeTrend30d) {
    const ct30 = ctx.coffeeTrend30d;
    const sign = ct30.changeVnd > 0 ? '+' : '';
    sections.push(
      `8. BIẾN ĐỘNG CÀ PHÊ 30 NGÀY GẦN NHẤT (${ct30.symbol} - ${ct30.pointsCount} phiên):\n` +
        `- Đầu kỳ → hiện tại: ${ct30.startSellPrice.toLocaleString('vi-VN')} → ${ct30.endSellPrice.toLocaleString('vi-VN')} (${sign}${ct30.changePercent.toFixed(2)}%)\n` +
        `- Biên độ 30 ngày: ${ct30.lowSellPrice.toLocaleString('vi-VN')} – ${ct30.highSellPrice.toLocaleString('vi-VN')}`
    );
  }

  if (asksCoffee && reqs.needsForecast && ctx.coffeePrediction) {
    const cpr = ctx.coffeePrediction;
    const valStr =
      cpr.validation.mae !== null
        ? `Walk-Forward (${cpr.validation.sampleSize} phiên): MAE=${cpr.validation.mae}, RMSE=${cpr.validation.rmse}, MAPE=${cpr.validation.mape}%`
        : cpr.validation.note;
    sections.push(
      `8.5. DỰ BÁO AI CÀ PHÊ (${cpr.symbol} - ${cpr.horizonDays} ngày - ${cpr.modelName}):\n` +
        `- Xu hướng: ${cpr.trend} | Hiện tại: ${cpr.currentPrice.toLocaleString('vi-VN')} → Dự báo: ${cpr.predictedEndPrice.toLocaleString('vi-VN')} ${cpr.unit} (${cpr.expectedChangePercent >= 0 ? '+' : ''}${cpr.expectedChangePercent.toFixed(2)}%, bất định ±${cpr.uncertaintyPercent.toFixed(2)}%)\n` +
        `- Kiểm định: ${valStr}\n` +
        `- Lý giải: ${cpr.explanation.whySummary}`
    );
  }

  if (asksCoffee && reqs.needsNews && ctx.coffeeNews && ctx.coffeeNews.length > 0) {
    const coffeeNewsLines = ctx.coffeeNews.slice(0, 4).map((n, idx) => {
      const dateStr =
        typeof n.publishedAt === 'string'
          ? n.publishedAt.slice(0, 10)
          : n.publishedAt.toISOString().slice(0, 10);
      return `${idx + 1}. [${n.source} | ${dateStr}] ${n.title} — ${n.summary}`;
    });
    sections.push(`9. TIN TỨC THỊ TRƯỜNG CÀ PHÊ MỚI NHẤT:\n${coffeeNewsLines.join('\n')}`);
  }

  if (asksPortfolio && ctx.user && ctx.portfolio) {
    const pf = ctx.portfolio;
    if (pf.holdingsCount > 0) {
      const pnlSign = pf.totalPnlVnd >= 0 ? '+' : '';
      const lotLines = pf.holdings.slice(0, 8).map((item) => {
        const sign = item.pnlVnd >= 0 ? '+' : '';
        const qtyUnit = getQuantityUnitLabel(item.quantityUnit, 'vi');
        return (
          `- ${item.symbol} (${item.assetType}): ${item.quantity} ${qtyUnit} | ` +
          `Giá vốn ${formatPriceByUnit(item.avgBuyPrice, item.priceUnit, 'vi')} | ` +
          `Định giá hiện tại ${formatPriceByUnit(item.currentPrice, item.priceUnit, 'vi')} | ` +
          `Lãi/Lỗ ${sign}${Math.round(item.pnlVnd).toLocaleString('vi-VN')} VNĐ (${sign}${item.pnlPercent.toFixed(2)}%)`
        );
      });
      sections.push(
        `10. DANH MỤC TÀI SẢN CỦA NGƯỜI DÙNG (${pf.holdingsCount} lô | Quy đổi VNĐ):\n` +
          `- Tổng giá trị hiện tại: ${Math.round(pf.totalValueVnd).toLocaleString('vi-VN')} VNĐ (Vàng ${pf.goldAllocationPercent.toFixed(1)}% · Cà phê ${pf.coffeeAllocationPercent.toFixed(1)}%)\n` +
          `- Tổng giá vốn đầu tư: ${Math.round(pf.totalCostVnd).toLocaleString('vi-VN')} VNĐ\n` +
          `- Tổng Lãi/Lỗ tạm tính: ${pnlSign}${Math.round(pf.totalPnlVnd).toLocaleString('vi-VN')} VNĐ (${pnlSign}${pf.totalPnlPercent.toFixed(2)}%)\n` +
          `${lotLines.join('\n')}`
      );
    } else {
      sections.push(
        '10. DANH MỤC TÀI SẢN CỦA NGƯỜI DÙNG: Người dùng chưa thêm lô Vàng hoặc Cà phê nào tại trang /portfolio.'
      );
    }
  }

  return sections.join('\n\n');
}
