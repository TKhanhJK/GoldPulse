// 0. Common Multi-Asset Enums (Gold & Coffee)
export type AssetType = 'GOLD' | 'COFFEE';

export type PriceUnit =
  | 'MILLION_VND_PER_TAEL'
  | 'USD_PER_OZ'
  | 'VND_PER_KG'
  | 'USD_PER_TON'
  | 'USC_PER_LB';

export type NewsCategory = 'GOLD' | 'COFFEE';

export type CoffeeType = 'ROBUSTA' | 'ARABICA' | 'DOMESTIC_AVG';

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
export type NewsSentiment = 'BULLISH' | 'BEARISH' | 'NEUTRAL';

export interface ScrapedNewsItem {
  title: string;
  summary: string;
  source: string;
  url: string;
  category?: NewsCategory;
  publishedAt: Date | string;
  sentiment?: NewsSentiment;
  impactScore?: number;
  aiSummary?: string;
  tags?: string[];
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

export type HistoryRange = '7d' | '30d' | '90d' | '6m' | '1y';

export interface PriceHistoryPoint {
  timestamp: string;
  buyPrice: number;
  sellPrice: number;
}

export interface PriceHistoryResponse {
  success: boolean;
  symbol: string;
  range: HistoryRange;
  data: PriceHistoryPoint[];
}

// 4. News & Policy DTOs
export interface NewsItem {
  id: string;
  title: string;
  summary: string;
  source: string;
  url: string;
  category?: NewsCategory;
  sentiment?: NewsSentiment | null;
  impactScore?: number | null;
  aiSummary?: string | null;
  tags?: string[];
  analyzedAt?: string | Date | null;
  publishedAt: string | Date;
  createdAt?: string | Date;
}

export interface MarketSentimentSummary {
  category: 'ALL' | NewsCategory;
  score: number; // 0 (Rất bi quan) -> 50 (Trung lập) -> 100 (Rất tích cực/tăng)
  label: NewsSentiment;
  totalAnalyzed: number;
  bullishCount: number;
  bearishCount: number;
  neutralCount: number;
  topTags: string[];
  headlineInsight: string;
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
  sentimentSummary?: MarketSentimentSummary;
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
export type AuthProviderType = 'LOCAL' | 'GOOGLE' | 'BOTH';
export type AlertChannel = 'EMAIL' | 'TELEGRAM' | 'BOTH';

export interface UserSession {
  id: string;
  email: string;
  name?: string | null;
  role: 'USER' | 'ADMIN';
  avatarUrl?: string | null;
  authProvider?: AuthProviderType;
  hasPassword?: boolean;
  googleLinked?: boolean;
  telegramChatId?: string | null;
  telegramEnabled?: boolean;
  dailyDigestEnabled?: boolean;
}

export interface AuthProvidersResponse {
  success: boolean;
  google: {
    enabled: boolean;
  };
  telegram?: {
    enabled: boolean;
    botUsername?: string | null;
  };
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
export type AlertCondition = 'ABOVE' | 'BELOW' | 'PERCENT_UP' | 'PERCENT_DOWN';

export interface PriceAlertItem {
  id: string;
  userId: string;
  symbol: string;
  assetType?: AssetType;
  unit?: PriceUnit;
  targetPrice: number;
  condition: AlertCondition;
  percentThreshold?: number | null;
  baselinePrice?: number | null;
  channel: string;
  isActive: boolean;
  lastTriggeredAt?: string | null;
  createdAt: string;
}

export interface CreateAlertRequest {
  symbol: string;
  assetType?: AssetType;
  unit?: PriceUnit;
  targetPrice?: number;
  condition: AlertCondition;
  percentThreshold?: number;
  baselinePrice?: number;
  channel?: AlertChannel;
}

export interface UpdateAlertRequest {
  symbol?: string;
  targetPrice?: number;
  condition?: AlertCondition;
  percentThreshold?: number | null;
  baselinePrice?: number | null;
  channel?: AlertChannel;
  isActive?: boolean;
}

export interface InAppNotificationItem {
  id: string;
  userId: string;
  alertId?: string | null;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  createdAt: string;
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
  totalCoffeePriceRecords?: number;
  totalAlertLogs: number;
}

export interface AdminUserItem {
  id: string;
  email: string;
  name: string | null;
  role: string;
  authProvider?: AuthProviderType;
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

export type ChatMarketScope = 'ALL' | 'GOLD' | 'COFFEE';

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

export interface ChatChartPoint {
  label: string;
  value: number | null;
  secondaryValue?: number | null;
}

export interface ChatChartData {
  type: 'history_30d' | 'brand_comparison' | 'prediction' | 'cross_asset_comparison';
  title: string;
  unit: string;
  primaryLabel: string;
  secondaryLabel?: string;
  assetTheme?: 'gold' | 'coffee' | 'mixed';
  data: ChatChartPoint[];
}

export type ChatToolName =
  | 'get_price_history'
  | 'run_prediction'
  | 'compare_assets'
  | 'simulate_portfolio'
  | 'draft_price_alert'
  | 'analyze_market_sentiment';

export interface ChatToolCallTrace {
  id: string;
  name: ChatToolName;
  label: string;
  args: Record<string, unknown>;
  status: 'running' | 'completed' | 'failed';
  summary?: string;
  durationMs?: number;
}

export interface ChatAlertDraftAction {
  type: 'CREATE_PRICE_ALERT';
  symbol: string;
  symbolName?: string;
  assetType: AssetType;
  unit: PriceUnit;
  condition: AlertCondition;
  targetPrice?: number;
  percentThreshold?: number;
  channel: AlertChannel;
  summary: string;
  requiresLogin: boolean;
}

export type ChatStreamEvent =
  | { type: 'status'; message: string }
  | { type: 'tool_start'; tool: ChatToolCallTrace }
  | { type: 'tool_result'; tool: ChatToolCallTrace }
  | { type: 'delta'; text: string }
  | { type: 'done'; payload: ChatResponsePayload }
  | { type: 'error'; error: string };

export interface ChatMessageItem {
  id: string;
  role: ChatRole;
  content: string;
  createdAt: string;
  mode?: ChatProviderMode;
  model?: string;
  citations?: ChatCitation[];
  metrics?: ChatHighlightMetric[];
  chart?: ChatChartData;
  dataSources?: string[];
  dataUpdatedAt?: string;
  suggestedQuestions?: string[];
  toolCalls?: ChatToolCallTrace[];
  actionDraft?: ChatAlertDraftAction;
}

export interface ChatHistoryTurn {
  role: ChatRole;
  content: string;
}

export interface ChatRequestPayload {
  message: string;
  history?: ChatHistoryTurn[];
  selectedSymbol?: string;
  scope?: ChatMarketScope;
  modelTier?: ChatModelTier;
  stream?: boolean;
  previousInteractionId?: string;
}

export interface ChatResponsePayload {
  success: boolean;
  reply?: string;
  mode?: ChatProviderMode;
  model?: string;
  interactionId?: string;
  citations?: ChatCitation[];
  metrics?: ChatHighlightMetric[];
  chart?: ChatChartData;
  dataSources?: string[];
  dataUpdatedAt?: string;
  suggestedQuestions?: string[];
  toolCalls?: ChatToolCallTrace[];
  actionDraft?: ChatAlertDraftAction;
  disclaimer?: string;
  generatedAt?: string;
  error?: string;
}

// 13. Advanced Gold Market Analytics DTOs
export interface HistorySummaryStats {
  latestBuy: number;
  latestSell: number;
  highestSell: number;
  lowestSell: number;
  averageSell: number;
  averageSpread: number;
  changeVnd: number;
  changePercent: number;
  requestedDays: number;
  actualDaysAvailable: number;
  isPartialData: boolean;
}

export interface AnalyticsHistoryResponse {
  success: boolean;
  symbol: string;
  assetType?: AssetType;
  unit?: PriceUnit;
  range: HistoryRange;
  summary: HistorySummaryStats;
  data: PriceHistoryPoint[];
  updatedAt: string;
}

export interface BrandComparisonEntry {
  symbol: string;
  name: string;
  source: string;
  unit?: PriceUnit;
  buyPrice: number;
  sellPrice: number;
  spread: number;
  deltaSell: number;
  updatedAt: string;
  hasLiveData: boolean;
}

export interface BrandComparisonSeriesPoint {
  date: string;
  [symbol: string]: string | number | null;
}

export interface BrandComparisonResponse {
  success: boolean;
  assetType?: AssetType;
  unit?: PriceUnit;
  range: HistoryRange;
  symbols: string[];
  brands: BrandComparisonEntry[];
  missingSymbols: string[];
  series: BrandComparisonSeriesPoint[];
  updatedAt: string;
}

export interface MarketAnomalyItem {
  date: string;
  symbol: string;
  sellPrice: number;
  dailyChangeVnd: number;
  dailyChangePercent: number;
  zScore: number;
  direction: 'SPIKE_UP' | 'DROP_DOWN';
  note: string;
  aiAttribution?: string;
  relatedNews?: Array<{
    title: string;
    source: string;
    url: string;
    sentiment?: NewsSentiment | null;
  }>;
}

export interface PeriodPerformance {
  changeVnd: number | null;
  changePercent: number | null;
  daysCovered: number;
}

export interface MarketInsightsResponse {
  success: boolean;
  symbol: string;
  assetType?: AssetType;
  unit?: PriceUnit;
  trendDirection: 'UP' | 'DOWN' | 'SIDEWAYS';
  performance: {
    daily: PeriodPerformance;
    weekly: PeriodPerformance;
    monthly: PeriodPerformance;
  };
  spreadStats: {
    currentSpread: number;
    averageSpread: number;
    minSpread: number;
    maxSpread: number;
    widestBrand: { symbol: string; source: string; spread: number } | null;
    narrowestBrand: { symbol: string; source: string; spread: number } | null;
  };
  anomalies: MarketAnomalyItem[];
  summaryText: string;
  updatedAt: string;
}

// 14. AI Gold Price Prediction Module DTOs
export type PredictionHorizonDays = 7 | 14 | 30;

export interface PredictionValidationMetrics {
  mae: number | null;
  rmse: number | null;
  mape: number | null;
  sampleSize: number;
  verified: boolean;
  method: string;
  note: string;
}

export interface PredictionExplanation {
  whySummary: string;
  drivers: string[];
  risks: string[];
  generatedBy: 'quantitative-engine' | 'gemini' | 'external-ml';
}

export type PredictionUnitLabel =
  | 'triệu VNĐ/lượng'
  | 'USD/oz'
  | 'VNĐ/kg'
  | 'USD/tấn'
  | 'USc/lb';

export interface PredictionFeatureImportance {
  key: string;
  label: string;
  weightPercent: number;
  impact: 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL';
  detail: string;
}

export interface PredictionAuditLogItem {
  id: string;
  symbol: string;
  horizonDays: number;
  snapshotDate: string;
  targetDate: string;
  basePrice: number;
  predictedPrice: number;
  actualPrice: number | null;
  absError: number | null;
  ape: number | null;
  directionCorrect: boolean | null;
  evaluatedAt: string | null;
}

export interface PredictionAuditSummary {
  totalLogged: number;
  evaluatedCount: number;
  avgApe: number | null;
  directionalAccuracy: number | null;
  recentLogs: PredictionAuditLogItem[];
}

export interface AiPredictionResponse {
  success: boolean;
  symbol: string;
  assetType?: AssetType;
  displayName: string;
  unit: PredictionUnitLabel;
  horizonDays: PredictionHorizonDays;
  modelName: string;
  tunedParams?: {
    alpha: number;
    beta: number;
    phi: number;
  };
  featureImportance?: PredictionFeatureImportance[];
  auditSummary?: PredictionAuditSummary;
  isDemoData: boolean;
  dataNotice: string | null;
  currentPrice: number;
  predictedEndPrice: number;
  expectedChange: number;
  expectedChangePercent: number;
  trend: 'UP' | 'DOWN' | 'SIDEWAYS';
  uncertaintyPercent: number;
  confidenceLevel: number;
  indicators: TechnicalIndicators;
  validation: PredictionValidationMetrics;
  explanation: PredictionExplanation;
  historicalPoints: PriceHistoryPoint[];
  forecastPoints: ForecastPoint[];
  updatedAt: string;
}

// 15. Coffee Market Crawler & API DTOs
export interface ScrapedCoffeePrice {
  symbol: string;
  name: string;
  region: string;
  coffeeType: CoffeeType;
  price: number;
  unit: 'VND_PER_KG' | 'USD_PER_TON' | 'USC_PER_LB';
  currency: 'VND' | 'USD' | 'USC';
  source: string;
}

export interface ICoffeePriceAdapter {
  readonly source: string;
  fetchPrices(): Promise<ScrapedCoffeePrice[]>;
}

export interface CoffeePriceItem {
  id?: string;
  symbol: string;
  name: string;
  region: string;
  coffeeType: CoffeeType;
  price: number;
  delta: number;
  deltaPercent: number;
  unit: 'VND_PER_KG' | 'USD_PER_TON' | 'USC_PER_LB';
  currency: 'VND' | 'USD' | 'USC';
  source: string;
  updatedAt: string | Date;
}

export interface LatestCoffeePricesResponse {
  success: boolean;
  updatedAt: string;
  data: CoffeePriceItem[];
}

export interface CoffeeHistoryPoint {
  timestamp: string;
  price: number;
}

export interface CoffeeHistoryResponse {
  success: boolean;
  symbol: string;
  unit: 'VND_PER_KG' | 'USD_PER_TON' | 'USC_PER_LB';
  range: HistoryRange;
  data: CoffeeHistoryPoint[];
}

export interface WorldCoffeeConversion {
  robustaUsdPerTon: number;       // USD / tấn (ICE London)
  arabicaUscPerLb: number;        // US cent / lb (ICE New York)
  usdVndRate: number;             // VNĐ / USD
  robustaVndPerKg: number;        // Quy đổi Robusta London sang VNĐ / kg
  arabicaVndPerKg: number;        // Quy đổi Arabica NY sang VNĐ / kg
  domesticAvgVndPerKg: number;    // Giá cà phê trung bình Tây Nguyên (VNĐ / kg)
  premiumVnd: number;             // Chênh lệch Tây Nguyên - Robusta London quy đổi (VNĐ / kg)
  premiumPercent: number;         // Phần trăm chênh lệch (%)
  isLive: boolean;                // true nếu lấy thành công từ nguồn quốc tế trực tuyến
  source: string;
  updatedAt: string;
}

// 16. Portfolio Holdings & P&L Tracker DTOs (Gold & Coffee)
export type HoldingQuantityUnit = 'TAEL' | 'KG' | 'TON' | 'LB';

export type GoldWeightInputUnit = 'TAEL' | 'CHI' | 'GRAM' | 'OZ';
export type CoffeeWeightInputUnit = 'KG' | 'QUINTAL' | 'TON' | 'BAG_60KG' | 'LB';

export interface PortfolioHoldingInput {
  symbol: string;
  assetType?: AssetType;
  quantity: number;          // Đã chuẩn hóa theo base unit của symbol
  quantityUnit?: HoldingQuantityUnit;
  avgBuyPrice: number;       // Giá vốn theo đơn vị giá chuẩn của symbol
  priceUnit?: PriceUnit;
  boughtAt?: string;
  note?: string | null;
}

export interface PortfolioHoldingItem {
  id: string;
  symbol: string;
  name: string;
  assetType: AssetType;
  quantity: number;
  quantityUnit: HoldingQuantityUnit;
  avgBuyPrice: number;
  priceUnit: PriceUnit;
  currentPrice: number;      // Giá định giá hiện tại (Vàng: giá mua vào của tiệm; Cà phê: giá hiện hành)
  valuationBasis: 'BUY_PRICE' | 'SPOT_PRICE';
  costBasisVnd: number;      // Tổng vốn quy đổi VNĐ
  currentValueVnd: number;   // Giá trị hiện tại quy đổi VNĐ
  pnlVnd: number;            // Lãi / Lỗ (VNĐ)
  pnlPercent: number;        // Lãi / Lỗ (%)
  allocationPercent: number; // Tỷ trọng trong tổng danh mục (%)
  boughtAt: string;
  note?: string | null;
  createdAt?: string;
}

export interface PortfolioSummary {
  holdingsCount: number;
  totalCostVnd: number;
  totalValueVnd: number;
  totalPnlVnd: number;
  totalPnlPercent: number;
  goldCostVnd: number;
  goldValueVnd: number;
  goldPnlVnd: number;
  goldAllocationPercent: number;
  coffeeCostVnd: number;
  coffeeValueVnd: number;
  coffeePnlVnd: number;
  coffeeAllocationPercent: number;
  usdVndRate: number;
  updatedAt: string;
  holdings: PortfolioHoldingItem[];
}

export interface PortfolioResponse {
  success: boolean;
  summary?: PortfolioSummary;
  error?: string;
}

// 17. Multimodal Receipt / Weigh-Ticket OCR DTOs
export interface ScannedReceiptDraft {
  assetType: AssetType;
  symbol: string;
  quantity: number;
  inputUnit: GoldWeightInputUnit | CoffeeWeightInputUnit;
  avgBuyPrice: number;
  boughtAt: string;
  note: string;
  merchantOrSource?: string;
  confidence: number; // 0..100
  provider: 'gemini-vision' | 'local-parser';
  rawSummary: string;
}

export interface ScanReceiptResponse {
  success: boolean;
  draft?: ScannedReceiptDraft;
  error?: string;
}

// 18. AI Prediction Accuracy Scorecard & Leaderboard DTOs
export type PredictionTrustGrade = 'A' | 'B' | 'C' | 'PENDING';

export interface ScorecardOverallStats {
  totalLogged: number;
  evaluatedCount: number;
  pendingCount: number;
  directionalAccuracy: number | null; // %
  avgApe: number | null; // %
  avgMae: number | null;
  bandHitRate: number | null; // % giá thực tế nằm trong [lowerBound, upperBound]
  trustGrade: PredictionTrustGrade;
}

export interface SymbolScorecardRow {
  symbol: string;
  assetType: AssetType;
  totalLogged: number;
  evaluatedCount: number;
  directionalAccuracy: number | null;
  avgApe: number | null;
  avgMae: number | null;
  bandHitRate: number | null;
  trustGrade: PredictionTrustGrade;
  lastEvaluatedAt: string | null;
}

export interface HorizonAccuracyStat {
  horizonDays: PredictionHorizonDays;
  totalLogged: number;
  evaluatedCount: number;
  directionalAccuracy: number | null;
  avgApe: number | null;
  bandHitRate: number | null;
}

export interface ScorecardTimelinePoint {
  id: string;
  symbol: string;
  assetType: AssetType;
  horizonDays: number;
  snapshotDate: string;
  targetDate: string;
  basePrice: number;
  predictedPrice: number;
  actualPrice: number;
  lowerBound: number;
  upperBound: number;
  absError: number;
  ape: number | null;
  directionCorrect: boolean;
  withinBand: boolean;
}

export interface PredictionScorecardResponse {
  success: boolean;
  generatedAt: string;
  filters: {
    assetType: 'ALL' | AssetType;
    horizonDays: PredictionHorizonDays | null;
    symbol: string | null;
  };
  overall: ScorecardOverallStats;
  byHorizon: HorizonAccuracyStat[];
  leaderboard: SymbolScorecardRow[];
  timelineSymbol: string | null;
  timeline: ScorecardTimelinePoint[];
}




