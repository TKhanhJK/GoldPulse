import { PredictionValidationMetrics } from '@goldpulse/types';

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
