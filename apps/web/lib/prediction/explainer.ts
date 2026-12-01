import {
  NewsItem,
  PredictionExplanation,
  PredictionHorizonDays,
  PredictionValidationMetrics,
  TechnicalIndicators,
  WorldGoldConversion,
} from '@goldpulse/types';

interface ExplainerInput {
  symbol: string;
  displayName: string;
  unit: 'triệu VNĐ/lượng' | 'USD/oz';
  horizonDays: PredictionHorizonDays;
  currentPrice: number;
  predictedEndPrice: number;
  expectedChangePercent: number;
  trend: 'UP' | 'DOWN' | 'SIDEWAYS';
  uncertaintyPercent: number;
  indicators: TechnicalIndicators;
  validation: PredictionValidationMetrics;
  worldGold: WorldGoldConversion | null;
  recentNews: NewsItem[];
  isDemoData: boolean;
}

/**
 * Tạo lời giải thích định lượng rõ ràng, trung thực cho kết quả dự báo giá vàng:
 * - Vì sao mô hình dự báo Tăng / Giảm / Đi ngang?
 * - Các yếu tố vĩ mô & kỹ thuật ảnh hưởng.
 * - Các rủi ro cần lưu ý.
 */
export function buildPredictionExplanation(input: ExplainerInput): PredictionExplanation {
  const {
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
    recentNews,
    isDemoData,
  } = input;

  const trendText =
    trend === 'UP'
      ? `tăng nhẹ (+${expectedChangePercent.toFixed(2)}%)`
      : trend === 'DOWN'
      ? `điều chỉnh giảm (${expectedChangePercent.toFixed(2)}%)`
      : `đi ngang dao động hẹp (${expectedChangePercent >= 0 ? '+' : ''}${expectedChangePercent.toFixed(2)}%)`;

  const smaContext =
    indicators.sma7 >= indicators.sma20
      ? `đường ngắn hạn SMA-7 (${indicators.sma7.toFixed(2)}) đang duy trì phía trên SMA-20 (${indicators.sma20.toFixed(2)})`
      : `đường ngắn hạn SMA-7 (${indicators.sma7.toFixed(2)}) đang nằm dưới SMA-20 (${indicators.sma20.toFixed(2)})`;

  const rsiContext =
    indicators.rsi > 70
      ? `RSI(14) = ${indicators.rsi} đang trong vùng quá mua`
      : indicators.rsi < 35
      ? `RSI(14) = ${indicators.rsi} đang trong vùng quá bán`
      : `RSI(14) = ${indicators.rsi} ở vùng trung tính cân bằng`;

  const whySummary =
    `Mô hình Damped Holt's Linear dự phóng ${displayName} có xu hướng ${trendText} trong ${horizonDays} ngày tới ` +
    `(từ ${currentPrice.toFixed(2)} về vùng kỳ vọng ${predictedEndPrice.toFixed(2)} ${unit}). ` +
    `Kết quả này phản ánh động lượng giá gần nhất khi ${smaContext} và ${rsiContext}.` +
    (isDemoData
      ? ' Lưu ý: chuỗi lịch sử tham chiếu đang chạy ở chế độ DEMO do chưa đủ dữ liệu lịch sử lưu trữ.'
      : '');

  const drivers: string[] = [
    `Động lượng kỹ thuật: ${smaContext}; biên độ phân kỳ SMA hiện ở mức ±${indicators.volatility}%.`,
    `Sức mạnh xung lực: ${rsiContext} — cho tín hiệu tham khảo ${indicators.trendSignal}.`,
  ];

  if (worldGold) {
    const sign = worldGold.premiumVnd > 0 ? '+' : '';
    drivers.push(
      `Tương quan quốc tế: XAU/USD hiện ở mức ${worldGold.xauUsdPrice.toFixed(
        2
      )} USD/oz (tỷ giá ${worldGold.usdVndRate.toLocaleString(
        'vi-VN'
      )} đ), kéo chênh lệch nội – ngoại SJC ở mức ${sign}${worldGold.premiumVnd.toFixed(
        2
      )} tr (${sign}${worldGold.premiumPercent.toFixed(1)}%).`
    );
  }

  if (recentNews.length > 0) {
    drivers.push(
      `Bối cảnh tin tức/chính sách gần nhất: [${recentNews[0].source}] "${recentNews[0].title}".`
    );
  } else {
    drivers.push(
      'Yếu tố vĩ mô: chính sách điều hành lãi suất của Fed, biến động chỉ số DXY và thông điệp điều hành thị trường vàng của Ngân hàng Nhà nước.'
    );
  }

  const risks: string[] = [
    `Độ bất định mở rộng theo thời gian: khoảng dự báo 95% ở ngày thứ ${horizonDays} có biên độ ±${uncertaintyPercent.toFixed(
      2
    )}%. Dự báo càng xa (14–30 ngày) độ bất định càng lớn.`,
    'Rủi ro sốc chính sách & địa chính trị: các đợt bán vàng bình ổn, thay đổi Nghị định 24 hoặc dữ liệu lạm phát Mỹ có thể đảo chiều xu hướng đột ngột mà mô hình chuỗi thời gian thuần túy không lường trước được.',
  ];

  if (validation.mape !== null) {
    risks.push(
      `Sai số kiểm định lịch sử (Walk-Forward trên ${validation.sampleSize} phiên): MAE = ${validation.mae} ${unit}, RMSE = ${validation.rmse}, MAPE = ${validation.mape}%. Hiệu suất quá khứ không đảm bảo độ chính xác trong tương lai.`
    );
  } else {
    risks.push(
      'Cỡ mẫu kiểm định chưa đủ lớn để khẳng định độ chính xác cao; chỉ sử dụng kết quả cho mục đích tham khảo.'
    );
  }

  return {
    whySummary,
    drivers,
    risks,
    generatedBy: 'quantitative-engine',
  };
}
