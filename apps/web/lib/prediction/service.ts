import { prisma } from '@goldpulse/database';
import {
  AiPredictionResponse,
  ForecastPoint,
  PredictionHorizonDays,
  PriceHistoryPoint,
  WorldCoffeeConversion,
  WorldGoldConversion,
} from '@goldpulse/types';
import {
  calculateRSI,
  calculateSMA,
  generateTechnicalSignal,
} from '../forecasting-engine';
import { getNewsData } from '../api-services';
import { computeMarketSentimentSummary } from '../news-intelligence';
import { fetchWorldGoldSnapshot } from '../world-gold-service';
import { fetchWorldCoffeeSnapshot } from '../world-coffee-service';
import {
  ALL_PREDICTION_SYMBOL_OPTIONS,
  DEFAULT_FALLBACK_COFFEE_VN_AVG,
  DEFAULT_FALLBACK_SJC_SELL,
  DEFAULT_REFERENCE_ARABICA_USC_LB,
  DEFAULT_REFERENCE_ROBUSTA_USD_TON,
  getPredictionUnitLabel,
  isCoffeeSymbol,
} from '../market-constants';
import {
  applyMultivariateFactors,
  autoTuneDampedHoltParams,
  calculateDampedHoltForecast,
  evaluateWalkForwardMetrics,
} from './model';
import { recordAndSummarizePredictionAudit } from './audit';
import { buildPredictionExplanation } from './explainer';

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function normalizePredictionHorizon(raw: number | string | null | undefined): PredictionHorizonDays {
  const n = typeof raw === 'number' ? raw : Number.parseInt(String(raw ?? ''), 10);
  if (n === 14) return 14;
  if (n === 30) return 30;
  return 7;
}

/**
 * Tạo chuỗi tham chiếu DEMO minh bạch cho XAU_USD khi DB chưa tích lũy lịch sử ngày XAU_USD.
 * Chỉ dùng khi đánh dấu isDemoData = true để người dùng không nhầm với dữ liệu lịch sử thật.
 */
function buildTransparentWorldDemoSeries(anchorSpotPrice: number, days = 20): PriceHistoryPoint[] {
  const now = Date.now();
  const points: PriceHistoryPoint[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const dt = new Date(now - i * 24 * 60 * 60 * 1000);
    // Dao động nhẹ có quy luật quanh giá spot thực tế để minh họa mô hình ở chế độ DEMO
    const wave = Math.sin((days - i) * 0.45) * (anchorSpotPrice * 0.008);
    const drift = -i * (anchorSpotPrice * 0.0005);
    const val = i === 0 ? anchorSpotPrice : round2(anchorSpotPrice + wave + drift);
    points.push({
      timestamp: dt.toISOString(),
      buyPrice: round2(val - 2),
      sellPrice: val,
    });
  }
  return points;
}

/**
 * Thử gọi microservice Python ML (Prophet / XGBoost) nếu được cấu hình qua AI_PREDICTION_SERVICE_URL.
 */
async function tryExternalMlService(
  symbol: string,
  days: PredictionHorizonDays,
  prices: number[]
): Promise<{
  modelName: string;
  forecast: number[];
  lowerBounds: number[];
  upperBounds: number[];
} | null> {
  const serviceUrl = process.env.AI_PREDICTION_SERVICE_URL?.trim().replace(/\/+$/, '');
  if (!serviceUrl) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5_000);

  try {
    const res = await fetch(`${serviceUrl}/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ symbol, days, historicalPrices: prices }),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      modelName?: string;
      forecast?: number[];
      lowerBounds?: number[];
      upperBounds?: number[];
    };
    if (
      Array.isArray(json.forecast) &&
      json.forecast.length === days &&
      Array.isArray(json.lowerBounds) &&
      Array.isArray(json.upperBounds)
    ) {
      return {
        modelName: json.modelName || 'External Python ML Service',
        forecast: json.forecast,
        lowerBounds: json.lowerBounds,
        upperBounds: json.upperBounds,
      };
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Module AI Price Prediction độc lập hỗ trợ Vàng (SJC, DOJI, PNJ, BTMC, XAU_USD)
 * và Cà phê (Tây Nguyên, Đắk Lắk, Lâm Đồng, Gia Lai, Đắk Nông, Robusta London, Arabica NY) cho 7 / 14 / 30 ngày.
 */
export async function getAiPredictionData(
  rawSymbol = 'SJC_1L',
  rawDays: number | string = 7
): Promise<AiPredictionResponse> {
  const symbol = rawSymbol.trim().toUpperCase();
  const horizonDays = normalizePredictionHorizon(rawDays);
  const isCoffee = isCoffeeSymbol(symbol);
  const assetType = isCoffee ? 'COFFEE' : 'GOLD';
  const isWorldGold = symbol === 'XAU_USD';
  const symbolMeta = ALL_PREDICTION_SYMBOL_OPTIONS.find((s) => s.symbol === symbol);
  const displayName = symbolMeta?.label || symbol;
  const unit = getPredictionUnitLabel(symbol);

  // Lấy tối đa 90 ngày dữ liệu lịch sử thực từ DB
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - 90);

  const [historicalPointsRaw, newsResp, sentimentSummary] = await Promise.all([
    isCoffee
      ? prisma.coffeePrice
          .findMany({
            where: { symbol, createdAt: { gte: startDate } },
            orderBy: { createdAt: 'asc' },
          })
          .then((rows) =>
            rows.map((r) => ({
              createdAt: r.createdAt,
              buyPrice: r.price,
              sellPrice: r.price,
            }))
          )
      : prisma.goldPrice.findMany({
          where: { symbol, createdAt: { gte: startDate } },
          orderBy: { createdAt: 'asc' },
        }),
    getNewsData(1, 3, { category: isCoffee ? 'COFFEE' : 'GOLD' }).catch(() => ({ data: [] })),
    computeMarketSentimentSummary(isCoffee ? 'COFFEE' : 'GOLD').catch(() => null),
  ]);

  const dailyMap = new Map<string, PriceHistoryPoint>();
  for (const r of historicalPointsRaw) {
    const key = r.createdAt.toISOString().slice(0, 10);
    dailyMap.set(key, {
      timestamp: r.createdAt.toISOString(),
      buyPrice: r.buyPrice,
      sellPrice: r.sellPrice,
    });
  }

  let historicalPoints = Array.from(dailyMap.values());
  let isDemoData = false;
  let dataNotice: string | null = null;

  let worldGold: WorldGoldConversion | null = null;
  let worldCoffee: WorldCoffeeConversion | null = null;

  if (isCoffee) {
    const latestVnAvg =
      unit === 'VNĐ/kg' && historicalPoints.length > 0
        ? historicalPoints[historicalPoints.length - 1].sellPrice
        : DEFAULT_FALLBACK_COFFEE_VN_AVG;
    try {
      worldCoffee = await fetchWorldCoffeeSnapshot(latestVnAvg, {
        fallbackRobusta: DEFAULT_REFERENCE_ROBUSTA_USD_TON,
        fallbackArabica: DEFAULT_REFERENCE_ARABICA_USC_LB,
      });
    } catch {
      worldCoffee = null;
    }

    if (historicalPoints.length < 5) {
      dataNotice = `Cơ sở dữ liệu hiện chỉ có ${historicalPoints.length} phiên ngày thực tế cho mã cà phê ${symbol}. Cần thêm dữ liệu tích lũy để nâng cao độ tin cậy kiểm định.`;
    }
  } else {
    const latestSjcRecord =
      !isWorldGold && symbol === 'SJC_1L' && historicalPoints.length > 0
        ? historicalPoints[historicalPoints.length - 1].sellPrice
        : DEFAULT_FALLBACK_SJC_SELL;

    try {
      worldGold = await fetchWorldGoldSnapshot(latestSjcRecord);
    } catch {
      worldGold = null;
    }

    if (isWorldGold && historicalPoints.length < 5) {
      const anchor = worldGold?.xauUsdPrice ?? 2700;
      historicalPoints = buildTransparentWorldDemoSeries(anchor, 20);
      isDemoData = true;
      dataNotice = worldGold?.isLive
        ? `Chế độ DEMO chuỗi lịch sử XAU/USD: neo theo giá spot trực tuyến ${anchor.toFixed(2)} USD/oz do DB chưa tích lũy đủ lịch sử XAU/USD theo ngày.`
        : `Chế độ DEMO XAU/USD (ngoại tuyến): sử dụng mốc tham chiếu ${anchor.toFixed(2)} USD/oz do chưa có chuỗi lịch sử XAU/USD trong DB.`;
    } else if (!isWorldGold && historicalPoints.length < 5) {
      dataNotice = `Cơ sở dữ liệu hiện chỉ có ${historicalPoints.length} phiên ngày thực tế cho mã ${symbol}. Cần thêm dữ liệu tích lũy để nâng cao độ tin cậy kiểm định.`;
    }
  }

  const sellPrices = historicalPoints.map((p) => p.sellPrice);
  const fallbackPrice = isCoffee
    ? unit === 'USD/tấn'
      ? DEFAULT_REFERENCE_ROBUSTA_USD_TON
      : unit === 'USc/lb'
      ? DEFAULT_REFERENCE_ARABICA_USC_LB
      : DEFAULT_FALLBACK_COFFEE_VN_AVG
    : isWorldGold
    ? 2700
    : DEFAULT_FALLBACK_SJC_SELL;
  const currentPrice = sellPrices[sellPrices.length - 1] ?? fallbackPrice;

  // Chỉ báo kỹ thuật (Wilder RSI + SMA)
  const rsi = calculateRSI(sellPrices, 14);
  const sma7 = calculateSMA(sellPrices, 7);
  const sma20 = calculateSMA(sellPrices, 20);
  const signalInfo = generateTechnicalSignal(rsi, sma7, sma20, currentPrice);

  const indicators = {
    rsi,
    sma7,
    sma20,
    trendSignal: signalInfo.signal,
    signalReason: signalInfo.reason,
    volatility: signalInfo.volatility,
  };

  // Auto-Tuning Damped Holt + Multivariate Adjustment (Giá thế giới, Kỹ thuật, Tâm lý tin tức)
  const tunedParams = autoTuneDampedHoltParams(sellPrices);
  const externalMl = await tryExternalMlService(symbol, horizonDays, sellPrices);
  const localForecast = calculateDampedHoltForecast(sellPrices, horizonDays, tunedParams);

  const multivariate = applyMultivariateFactors({
    assetType,
    symbol,
    currentPrice,
    baseForecast: externalMl?.forecast ?? localForecast.forecast,
    baseLowerBounds: externalMl?.lowerBounds ?? localForecast.lowerBounds,
    baseUpperBounds: externalMl?.upperBounds ?? localForecast.upperBounds,
    indicators,
    worldGold,
    worldCoffee,
    sentiment: sentimentSummary,
  });

  const modelName =
    externalMl?.modelName ||
    `Multivariate Damped Holt (α=${tunedParams.alpha}, β=${tunedParams.beta}, φ=${tunedParams.phi})`;
  const forecastValues = externalMl ? externalMl.forecast : multivariate.forecast;
  const lowerBounds = externalMl ? externalMl.lowerBounds : multivariate.lowerBounds;
  const upperBounds = externalMl ? externalMl.upperBounds : multivariate.upperBounds;

  const lastDate =
    historicalPoints.length > 0
      ? new Date(historicalPoints[historicalPoints.length - 1].timestamp)
      : new Date();

  const forecastPoints: ForecastPoint[] = forecastValues.map((val, idx) => {
    const nextDate = new Date(lastDate);
    nextDate.setDate(nextDate.getDate() + (idx + 1));
    return {
      timestamp: nextDate.toISOString(),
      forecastPrice: val,
      lowerBound: lowerBounds[idx],
      upperBound: upperBounds[idx],
      confidence: 95,
    };
  });

  const lastPoint = forecastPoints[forecastPoints.length - 1];
  const predictedEndPrice = lastPoint?.forecastPrice ?? currentPrice;
  const expectedChange = round2(predictedEndPrice - currentPrice);
  const expectedChangePercent =
    currentPrice > 0 ? round2((expectedChange / currentPrice) * 100) : 0;

  const trend: 'UP' | 'DOWN' | 'SIDEWAYS' =
    expectedChangePercent >= 0.4
      ? 'UP'
      : expectedChangePercent <= -0.4
      ? 'DOWN'
      : 'SIDEWAYS';

  const halfBand = lastPoint ? (lastPoint.upperBound - lastPoint.lowerBound) / 2 : 0;
  const uncertaintyPercent =
    predictedEndPrice > 0 ? round2((halfBand / predictedEndPrice) * 100) : 0;

  const validation = isDemoData
    ? {
        mae: null,
        rmse: null,
        mape: null,
        sampleSize: 0,
        verified: false,
        method: 'Walk-Forward Expanding Window (1-step ahead)',
        note: 'Không tính chỉ số MAE/RMSE/MAPE trên chuỗi DEMO để tránh gây hiểu nhầm về độ chính xác mô hình.',
      }
    : evaluateWalkForwardMetrics(sellPrices, tunedParams);

  const auditSummary = await recordAndSummarizePredictionAudit({
    symbol,
    assetType,
    horizonDays,
    modelName,
    basePrice: currentPrice,
    predictedPrice: predictedEndPrice,
    expectedChangePercent,
    lowerBound: lastPoint?.lowerBound ?? predictedEndPrice,
    upperBound: lastPoint?.upperBound ?? predictedEndPrice,
    targetDate: lastPoint ? new Date(lastPoint.timestamp) : new Date(),
    isDemoData,
  });

  const explanation = buildPredictionExplanation({
    symbol,
    assetType,
    displayName,
    unit,
    horizonDays,
    currentPrice,
    predictedEndPrice,
    expectedChangePercent,
    trend,
    uncertaintyPercent,
    indicators,
    validation,
    worldGold,
    worldCoffee,
    recentNews: newsResp.data || [],
    sentimentSummary,
    featureImportance: multivariate.featureImportance,
    tunedParams,
    isDemoData,
  });

  return {
    success: true,
    symbol,
    assetType,
    displayName,
    unit,
    horizonDays,
    modelName,
    tunedParams,
    featureImportance: multivariate.featureImportance,
    auditSummary,
    isDemoData,
    dataNotice,
    currentPrice,
    predictedEndPrice,
    expectedChange,
    expectedChangePercent,
    trend,
    uncertaintyPercent,
    confidenceLevel: 95,
    indicators,
    validation,
    explanation,
    historicalPoints,
    forecastPoints,
    updatedAt: lastDate.toISOString(),
  };
}
