// 1. Crawler & Adapter Interfaces (Gold Price)
export interface ScrapedGoldPrice {
  symbol: string;
  name: string;
  buyPrice: number;   // Triệu VNĐ / lượng (chuẩn hóa theo triệu VNĐ/lượng ví dụ 88.5 = 88.500.000đ)
  sellPrice: number;  // Triệu VNĐ / lượng
  source: string;     // SJC, DOJI, PNJ
}

export interface IGoldPriceAdapter {
  readonly source: string;
  fetchPrices(): Promise<ScrapedGoldPrice[]>;
}

// 2. Crawler & Adapter Interfaces (News & Policy)
export interface ScrapedNewsItem {
  title: string;
  summary: string;
  source: string;
  url: string;
  publishedAt: Date | string;
}

export interface INewsAdapter {
  readonly source: string;
  fetchNews(): Promise<ScrapedNewsItem[]>;
}

export interface NewsCrawlResult {
  success: boolean;
  totalSaved: number;
  totalSkipped: number;
  logs: CrawlLogItem[];
  timestamp: string;
}

export interface CrawlLogItem {
  id?: string;
  source: string;
  status: 'SUCCESS' | 'PARTIAL' | 'FAILED';
  itemsCount: number;
  error?: string | null;
  createdAt?: Date | string;
}

export interface CrawlResult {
  success: boolean;
  totalSaved: number;
  logs: CrawlLogItem[];
  timestamp: string;
}

// 3. Gold Price API DTOs
export interface GoldPriceItem {
  id?: string;
  symbol: string;
  name: string;
  source: string;
  buyPrice: number;
  sellPrice: number;
  deltaBuy: number;
  deltaSell: number;
  spread: number;
  updatedAt: string | Date;
}

export interface LatestPricesResponse {
  success: boolean;
  updatedAt: string;
  data: GoldPriceItem[];
}

export interface PriceHistoryPoint {
  timestamp: string;
  buyPrice: number;
  sellPrice: number;
}

export interface PriceHistoryResponse {
  success: boolean;
  symbol: string;
  range: '7d' | '30d';
  data: PriceHistoryPoint[];
}

// 4. News & Policy DTOs
export interface NewsItem {
  id: string;
  title: string;
  summary: string;
  source: string;
  url: string;
  publishedAt: string | Date;
  createdAt?: string | Date;
}

export interface NewsPaginationResponse {
  success: boolean;
  pagination: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
  };
  sources?: string[];
  data: NewsItem[];
}

// 5. Market Overview & Dashboard DTOs
export interface MarketOverviewStats {
  sjcBuyPrice: number;
  sjcSellPrice: number;
  deltaBuy: number;
  deltaSell: number;
  spread: number;
  marketTrend: 'UP' | 'DOWN' | 'STABLE';
  lastUpdated: string;
}

// 6. AI & Machine Learning Price Forecasting DTOs
export interface ForecastPoint {
  timestamp: string;
  forecastPrice: number;
  lowerBound: number;
  upperBound: number;
  confidence: number;
}

export interface TechnicalIndicators {
  rsi: number;              // Relative Strength Index 14 ngày (0 - 100)
  sma7: number;             // Simple Moving Average 7 ngày
  sma20: number;            // Simple Moving Average 20 ngày
  trendSignal: 'ACCUMULATE' | 'TAKE_PROFIT' | 'NEUTRAL'; // Tín hiệu gợi ý thị trường
  signalReason: string;     // Lý giải chi tiết từ mô hình định lượng
  volatility: number;       // Biên độ biến động giá gần nhất (%)
}

export interface PriceForecastResponse {
  success: boolean;
  symbol: string;
  currentPrice: number;
  forecastDays: number;
  indicators: TechnicalIndicators;
  forecastPoints: ForecastPoint[];
  historicalPoints: PriceHistoryPoint[];
}

// 7. User Authentication & Profile DTOs
export interface UserSession {
  id: string;
  email: string;
  name?: string | null;
  role: 'USER' | 'ADMIN';
}

export interface RegisterRequest {
  email: string;
  password: string;
  name?: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface AuthResponse {
  success: boolean;
  user?: UserSession;
  token?: string;
  error?: string;
}

// 8. Price Alert Engine DTOs
export interface PriceAlertItem {
  id: string;
  userId: string;
  symbol: string;
  targetPrice: number;
  condition: 'ABOVE' | 'BELOW';
  channel: string;
  isActive: boolean;
  lastTriggeredAt?: string | null;
  createdAt: string;
}

export interface CreateAlertRequest {
  symbol: string;
  targetPrice: number;
  condition: 'ABOVE' | 'BELOW';
}

export interface AlertCheckResult {
  totalChecked: number;
  totalTriggered: number;
  triggeredAlertIds: string[];
  totalFailed?: number;
  failedAlertIds?: string[];
}

// 9. Admin Dashboard DTOs
export interface AdminSystemStats {
  totalUsers: number;
  totalAlerts: number;
  activeAlerts: number;
  totalCrawls: number;
  successfulCrawls: number;
  totalNews: number;
  totalPriceRecords: number;
  totalAlertLogs: number;
}

export interface AdminUserItem {
  id: string;
  email: string;
  name: string | null;
  role: string;
  alertsCount: number;
  createdAt: string;
}

export interface AdminAlertItem {
  id: string;
  userId: string;
  userEmail: string;
  userName: string | null;
  symbol: string;
  targetPrice: number;
  condition: string;
  isActive: boolean;
  lastTriggeredAt: string | null;
  createdAt: string;
}

export interface AdminAlertLogItem {
  id: string;
  alertId: string;
  symbol: string;
  condition: string;
  targetPrice: number;
  sentPrice: number;
  sentToEmail: string;
  status: string;
  message: string | null;
  createdAt: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
}

// 10. World Gold (XAU/USD) & Domestic Premium DTOs
export interface WorldGoldConversion {
  xauUsdPrice: number;         // USD / troy ounce
  usdVndRate: number;          // VNĐ / USD
  convertedVndPerTael: number; // Triệu VNĐ / lượng (1 lượng = 1.205653 troy oz)
  sjcSellPrice: number;        // Giá bán SJC 1L (triệu VNĐ / lượng)
  premiumVnd: number;          // Chênh lệch nội - ngoại (triệu VNĐ / lượng)
  premiumPercent: number;      // Phần trăm chênh lệch (%)
  isLive: boolean;             // true nếu lấy thành công từ nguồn quốc tế trực tuyến
  source: string;
  updatedAt: string;
}

// 11. Realtime Market Streaming (SSE / Polling) DTOs
export type PriceChangeDirection = 'up' | 'down' | 'changed';

export type RealtimeConnectionMode = 'sse' | 'polling' | 'reconnecting' | 'paused';

export interface RealtimeMarketSnapshot {
  prices: GoldPriceItem[];
  worldGold: WorldGoldConversion | null;
  updatedAt: string;
  serverTime: string;
  version: string;
}

// 12. AI Financial Assistant Chatbox DTOs
export type ChatRole = 'user' | 'assistant';

export type ChatProviderMode = 'gemini' | 'local-fallback';

export type ChatModelTier = 'deep' | 'balanced';

export interface ChatCitation {
  title: string;
  source: string;
  url: string;
  publishedAt?: string;
}

export interface ChatHighlightMetric {
  label: string;
  value: string;
  subtext?: string;
}

export interface ChatMessageItem {
  id: string;
  role: ChatRole;
  content: string;
  createdAt: string;
  mode?: ChatProviderMode;
  model?: string;
  citations?: ChatCitation[];
  metrics?: ChatHighlightMetric[];
  suggestedQuestions?: string[];
}

export interface ChatHistoryTurn {
  role: ChatRole;
  content: string;
}

export interface ChatRequestPayload {
  message: string;
  history?: ChatHistoryTurn[];
  selectedSymbol?: string;
  modelTier?: ChatModelTier;
}

export interface ChatResponsePayload {
  success: boolean;
  reply?: string;
  mode?: ChatProviderMode;
  model?: string;
  citations?: ChatCitation[];
  metrics?: ChatHighlightMetric[];
  suggestedQuestions?: string[];
  disclaimer?: string;
  generatedAt?: string;
  error?: string;
}



