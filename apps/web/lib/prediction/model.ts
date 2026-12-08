import {
  AssetType,
  MarketSentimentSummary,
  PredictionFeatureImportance,
  PredictionValidationMetrics,
  TechnicalIndicators,
  WorldCoffeeConversion,
  WorldGoldConversion,
} from '@goldpulse/types';

export interface DampedHoltOptions {
  alpha?: number;
  beta?: number;
  phi?: number; // Hệ số giảm chấn xu hướng (0 < phi <= 1) giúp dự báo 14-30 ngày không tăng/giảm cực đoan
}

export interface DampedHoltOutput {
  forecast: number[];
  lowerBounds: number[];
  upperBounds: number[];
  residualsStd: number;
  level: number;
  trend: number;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Mô hình Damped Holt's Linear Exponential Smoothing cho chân trời 7 / 14 / 30 ngày.
 * Có hệ số giảm chấn phi (mặc định 0.88) để tránh ngoại suy tuyến tính quá đà trên khung trung hạn.
 */
export function calculateDampedHoltForecast(
  historicalPrices: number[],
  days: number,
  options?: DampedHoltOptions
): DampedHoltOutput {
  const alpha = options?.alpha ?? 0.55;
  const beta = options?.beta ?? 0.25;
  const phi = options?.phi ?? 0.88;
  const n = historicalPrices.length;

  if (n < 3) {
    const base = historicalPrices[n - 1] ?? 89.5;
    const baseMargin = Math.max(0.5, round2(base * 0.015));
    return {
      forecast: Array.from({ length: days }, () => round2(base)),
      lowerBounds: Array.from({ length: days }, (_, idx) =>
        round2(Math.max(0, base - baseMargin * Math.sqrt(idx + 1)))
      ),
      upperBounds: Array.from({ length: days }, (_, idx) =>
        round2(base + baseMargin * Math.sqrt(idx + 1))
      ),
      residualsStd: baseMargin,
      level: base,
      trend: 0,
    };
  }

  let level = historicalPrices[0];
  let trend = historicalPrices[1] - historicalPrices[0];
  const fitted: number[] = [level];

  for (let t = 1; t < n; t++) {
    const prevLevel = level;
    const prevTrend = trend;
    const actual = historicalPrices[t];

    const oneStepPred = prevLevel + phi * prevTrend;
    fitted.push(oneStepPred);

    level = alpha * actual + (1 - alpha) * oneStepPred;
    trend = beta * (level - prevLevel) + (1 - beta) * phi * prevTrend;
  }

  let sumSq = 0;
  for (let i = 1; i < n; i++) {
    const err = historicalPrices[i] - fitted[i];
    sumSq += err * err;
  }
  const rawStd = Math.sqrt(sumSq / Math.max(1, n - 1));
  const minFloorStd = Math.max(0.15, historicalPrices[n - 1] * 0.004);
  const std = Math.max(rawStd, minFloorStd);

  const forecast: number[] = [];
  const lowerBounds: number[] = [];
  const upperBounds: number[] = [];

  let cumulativePhi = 0;
  for (let h = 1; h <= days; h++) {
    cumulativePhi += Math.pow(phi, h);
    const predicted = round2(Math.max(0, level + cumulativePhi * trend));
    // Khoảng dự báo 95% mở rộng theo căn bậc hai bước thời gian (h)
    const margin = round2(1.96 * std * Math.sqrt(h));

    forecast.push(predicted);
    lowerBounds.push(round2(Math.max(0, predicted - margin)));
    upperBounds.push(round2(predicted + margin));
  }

  return {
    forecast,
    lowerBounds,
    upperBounds,
    residualsStd: round2(std),
    level: round2(level),
    trend: round2(trend),
  };
}

/**
 * Kiểm định Walk-Forward (Expanding Window 1-step ahead) trên dữ liệu thực tế
 * để đo lường MAE, RMSE và MAPE trung thực mà không rò rỉ dữ liệu tương lai.
 */
export function evaluateWalkForwardMetrics(
  historicalPrices: number[],
  options?: DampedHoltOptions
): PredictionValidationMetrics {
  const minTrainSize = 6;
  const n = historicalPrices.length;

  if (n < minTrainSize + 3) {
    return {
      mae: null,
      rmse: null,
      mape: null,
      sampleSize: Math.max(0, n - minTrainSize),
      verified: false,
      method: 'Walk-Forward Expanding Window (1-step ahead)',
      note: `Cần tối thiểu ${minTrainSize + 3} phiên ngày thực tế để kiểm định MAE/RMSE/MAPE đáng tin cậy (hiện có ${n} phiên).`,
    };
  }

  let absErrSum = 0;
  let sqErrSum = 0;
  let apeSum = 0;
  let validCount = 0;

  for (let i = minTrainSize; i < n; i++) {
    const trainSlice = historicalPrices.slice(0, i);
    const actual = historicalPrices[i];
    const { forecast } = calculateDampedHoltForecast(trainSlice, 1, options);
    const predicted = forecast[0];

    const error = Math.abs(actual - predicted);
    absErrSum += error;
    sqErrSum += error * error;
    if (actual > 0) {
      apeSum += (error / actual) * 100;
    }
    validCount += 1;
  }

  const mae = round2(absErrSum / validCount);
  const rmse = round2(Math.sqrt(sqErrSum / validCount));
  const mape = round2(apeSum / validCount);
  const verified = validCount >= 7;

  return {
    mae,
    rmse,
    mape,
    sampleSize: validCount,
    verified,
    method: 'Walk-Forward Expanding Window (1-step ahead)',
    note: verified
      ? `Đánh giá thực tế trên ${validCount} phiên kiểm định độc lập. Sai số lịch sử không đảm bảo hiệu suất trong tương lai.`
      : `Mới kiểm định trên ${validCount} phiên (cỡ mẫu nhỏ, độ tin cậy thống kê hạn chế — chưa đủ để kết luận độ chính xác cao).`,
  };
}

export interface TunedHoltParams {
  alpha: number;
  beta: number;
  phi: number;
}

/**
 * Tự động dò lưới tham số (alpha, beta, phi) tối ưu theo Walk-Forward RMSE cho từng mã tài sản.
 */
export function autoTuneDampedHoltParams(historicalPrices: number[]): TunedHoltParams {
  const defaultParams: TunedHoltParams = { alpha: 0.55, beta: 0.25, phi: 0.88 };
  const n = historicalPrices.length;
  if (n < 10) {
    return defaultParams;
  }

  const alphas = [0.35, 0.55, 0.75];
  const betas = [0.15, 0.25, 0.4];
  const phis = [0.8, 0.88, 0.94];

  let bestParams = defaultParams;
  let bestRmse = Infinity;

  for (const alpha of alphas) {
    for (const beta of betas) {
      for (const phi of phis) {
        const metrics = evaluateWalkForwardMetrics(historicalPrices, { alpha, beta, phi });
        if (metrics.rmse !== null && metrics.rmse < bestRmse) {
          bestRmse = metrics.rmse;
          bestParams = { alpha, beta, phi };
        }
      }
    }
  }

  return bestParams;
}

export interface MultivariateAdjustmentInput {
  assetType: AssetType;
  symbol: string;
  currentPrice: number;
  baseForecast: number[];
  baseLowerBounds: number[];
  baseUpperBounds: number[];
  indicators: TechnicalIndicators;
  worldGold?: WorldGoldConversion | null;
  worldCoffee?: WorldCoffeeConversion | null;
  sentiment?: MarketSentimentSummary | null;
}

export interface MultivariateAdjustmentOutput {
  forecast: number[];
  lowerBounds: number[];
  upperBounds: number[];
  featureImportance: PredictionFeatureImportance[];
}

/**
 * Kết hợp mô hình chuỗi thời gian đã tinh chỉnh với các yếu tố ngoại sinh (Giá thế giới, Kỹ thuật RSI/SMA, Tâm lý tin tức)
 * và trích xuất Explainable AI Feature Importance (% đóng góp của từng nhóm yếu tố).
 */
export function applyMultivariateFactors(
  input: MultivariateAdjustmentInput
): MultivariateAdjustmentOutput {
  const {
    assetType,
    symbol,
    currentPrice,
    baseForecast,
    baseLowerBounds,
    baseUpperBounds,
    indicators,
    worldGold,
    worldCoffee,
    sentiment,
  } = input;

  const isCoffee = assetType === 'COFFEE';
  const horizon = baseForecast.length;
  const baseEnd = baseForecast[horizon - 1] ?? currentPrice;
  const tsDriftPct = currentPrice > 0 ? ((baseEnd - currentPrice) / currentPrice) * 100 : 0;

  // 1. Động lượng chuỗi thời gian (Time-Series Trend)
  const tsImpact: 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL' =
    tsDriftPct > 0.2 ? 'POSITIVE' : tsDriftPct < -0.2 ? 'NEGATIVE' : 'NEUTRAL';

  // 2. Tín hiệu kỹ thuật RSI(14) & SMA-7/20
  const smaGapPct =
    indicators.sma20 > 0 ? ((indicators.sma7 - indicators.sma20) / indicators.sma20) * 100 : 0;
  let techBias = 0;
  if (indicators.rsi < 38) techBias += 0.004;
  else if (indicators.rsi > 68) techBias -= 0.004;
  techBias += Math.max(-0.004, Math.min(0.004, smaGapPct * 0.001));
  const techImpact: 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL' =
    techBias > 0.001 ? 'POSITIVE' : techBias < -0.001 ? 'NEGATIVE' : 'NEUTRAL';

  // 3. Tương quan giá thế giới & chênh lệch nội - ngoại (World Macro Parity)
  let worldBias = 0;
  let worldDetail = 'Chưa có dữ liệu quy đổi quốc tế trực tuyến.';
  if (isCoffee && worldCoffee) {
    // Nếu giá nội địa đang chiết khấu thấp hơn London quy đổi -> áp lực kéo tăng nhẹ; nếu premium quá cao (>12%) -> hãm đà
    const prem = worldCoffee.premiumPercent;
    if (prem < -3) worldBias = 0.005;
    else if (prem > 12) worldBias = -0.004;
    else worldBias = Math.max(-0.003, Math.min(0.003, -prem * 0.0004));
    worldDetail = `Robusta London $${worldCoffee.robustaUsdPerTon.toFixed(0)}/tấn · Chênh nội-ngoại ${
      prem >= 0 ? '+' : ''
    }${prem.toFixed(1)}%`;
  } else if (!isCoffee && worldGold) {
    const prem = worldGold.premiumPercent;
    if (symbol === 'XAU_USD') {
      worldBias = 0;
      worldDetail = `Giá spot XAU/USD ${worldGold.xauUsdPrice.toFixed(2)} USD/oz`;
    } else {
      // Nếu premium SJC cao (>15%) -> rủi ro điều chỉnh thu hẹp chênh lệch; nếu thấp (<4%) -> lực đỡ tăng
      if (prem > 15) worldBias = -0.005;
      else if (prem < 4) worldBias = 0.004;
      else worldBias = Math.max(-0.003, Math.min(0.003, (8 - prem) * 0.0004));
      worldDetail = `XAU/USD $${worldGold.xauUsdPrice.toFixed(1)}/oz · Premium SJC ${
        prem >= 0 ? '+' : ''
      }${prem.toFixed(1)}%`;
    }
  }
  const worldImpact: 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL' =
    worldBias > 0.001 ? 'POSITIVE' : worldBias < -0.001 ? 'NEGATIVE' : 'NEUTRAL';

  // 4. Tâm lý tin tức AI (News Sentiment 0..100)
  let sentBias = 0;
  let sentDetail = 'Chưa có đủ tin tức phân tích tâm lý.';
  if (sentiment && sentiment.totalAnalyzed > 0) {
    const centered = (sentiment.score - 50) / 50; // [-1, 1]
    sentBias = centered * 0.005;
    sentDetail = `Điểm tâm lý ${sentiment.score}/100 (${sentiment.label}) từ ${sentiment.totalAnalyzed} bài báo`;
  }
  const sentImpact: 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL' =
    sentBias > 0.001 ? 'POSITIVE' : sentBias < -0.001 ? 'NEGATIVE' : 'NEUTRAL';

  // Tổng hợp điều chỉnh ngoại sinh có chặn biên (-1.5% .. +1.5%)
  const totalExogenousBias = Math.max(-0.015, Math.min(0.015, techBias + worldBias + sentBias));

  const forecast: number[] = [];
  const lowerBounds: number[] = [];
  const upperBounds: number[] = [];

  for (let i = 0; i < horizon; i++) {
    const stepFactor = (i + 1) / Math.max(1, horizon);
    const deltaRatio = totalExogenousBias * stepFactor;
    const rawFc = baseForecast[i];
    const adjFc = round2(Math.max(0, rawFc * (1 + deltaRatio)));
    const halfWidth = Math.max(0, (baseUpperBounds[i] - baseLowerBounds[i]) / 2);

    forecast.push(adjFc);
    lowerBounds.push(round2(Math.max(0, adjFc - halfWidth)));
    upperBounds.push(round2(adjFc + halfWidth));
  }

  // Tính Feature Importance (%) tổng = 100
  const rawWeights = [
    {
      key: 'time_series',
      label: 'Động lượng chuỗi thời gian (Tuned Holt)',
      score: 0.35 + Math.min(0.4, Math.abs(tsDriftPct) * 0.06),
      impact: tsImpact,
      detail: `Xu hướng nội tại ${tsDriftPct >= 0 ? '+' : ''}${tsDriftPct.toFixed(2)}% trên khung ${horizon} ngày`,
    },
    {
      key: 'world_macro',
      label: isCoffee ? 'Sàn ICE Quốc tế & Tỷ giá' : 'Giá Vàng Thế giới XAU/USD & Premium',
      score: (isCoffee ? Boolean(worldCoffee) : Boolean(worldGold))
        ? 0.28 + Math.abs(worldBias) * 35
        : 0.1,
      impact: worldImpact,
      detail: worldDetail,
    },
    {
      key: 'technical',
      label: 'Chỉ báo kỹ thuật (RSI-14 & SMA-7/20)',
      score: 0.2 + Math.abs(techBias) * 30,
      impact: techImpact,
      detail: `RSI(14) = ${indicators.rsi} · Phân kỳ SMA ±${indicators.volatility}%`,
    },
    {
      key: 'news_sentiment',
      label: 'Tâm lý tin tức & chính sách (AI Sentiment)',
      score: sentiment && sentiment.totalAnalyzed > 0 ? 0.18 + Math.abs(sentBias) * 35 : 0.08,
      impact: sentImpact,
      detail: sentDetail,
    },
  ];

  const weightSum = rawWeights.reduce((acc, w) => acc + w.score, 0) || 1;
  const featureImportance: PredictionFeatureImportance[] = rawWeights.map((w, idx) => {
    const pct =
      idx === rawWeights.length - 1
        ? 0 // Tính phần bù ở bước dưới để tổng luôn đúng 100
        : Math.round((w.score / weightSum) * 100);
    return {
      key: w.key,
      label: w.label,
      weightPercent: pct,
      impact: w.impact,
      detail: w.detail,
    };
  });
  const allocated = featureImportance
    .slice(0, -1)
    .reduce((acc, item) => acc + item.weightPercent, 0);
  featureImportance[featureImportance.length - 1].weightPercent = Math.max(1, 100 - allocated);
  featureImportance.sort((a, b) => b.weightPercent - a.weightPercent);

  return {
    forecast,
    lowerBounds,
    upperBounds,
    featureImportance,
  };
}
