import {
  AssetType,
  MarketSentimentSummary,
  NewsItem,
  PredictionExplanation,
  PredictionFeatureImportance,
  PredictionHorizonDays,
  PredictionUnitLabel,
  PredictionValidationMetrics,
  TechnicalIndicators,
  WorldCoffeeConversion,
  WorldGoldConversion,
} from '@goldpulse/types';

interface ExplainerInput {
  symbol: string;
  assetType?: AssetType;
  displayName: string;
  unit: PredictionUnitLabel;
  horizonDays: PredictionHorizonDays;
  currentPrice: number;
  predictedEndPrice: number;
  expectedChangePercent: number;
  trend: 'UP' | 'DOWN' | 'SIDEWAYS';
  uncertaintyPercent: number;
  indicators: TechnicalIndicators;
  validation: PredictionValidationMetrics;
  worldGold: WorldGoldConversion | null;
  worldCoffee?: WorldCoffeeConversion | null;
  recentNews: NewsItem[];
  sentimentSummary?: MarketSentimentSummary | null;
  featureImportance?: PredictionFeatureImportance[];
  tunedParams?: { alpha: number; beta: number; phi: number };
  isDemoData: boolean;
}

function formatExplainPrice(value: number, unit: PredictionUnitLabel): string {
  if (unit === 'VNĐ/kg') {
    return Math.round(value).toLocaleString('vi-VN');
  }
  return value.toFixed(2);
}

/**
 * Tạo lời giải thích định lượng rõ ràng, trung thực cho kết quả dự báo giá vàng:
 * - Vì sao mô hình dự báo Tăng / Giảm / Đi ngang?
 * - Các yếu tố vĩ mô & kỹ thuật ảnh hưởng.
 * - Các rủi ro cần lưu ý.
 */
export function buildPredictionExplanation(input: ExplainerInput): PredictionExplanation {
  const {
    assetType = 'GOLD',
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
    recentNews,
    sentimentSummary,
    featureImportance,
    tunedParams,
    isDemoData,
  } = input;

  const isCoffee = assetType === 'COFFEE';

  const trendText =
    trend === 'UP'
      ? `tăng nhẹ (+${expectedChangePercent.toFixed(2)}%)`
      : trend === 'DOWN'
      ? `điều chỉnh giảm (${expectedChangePercent.toFixed(2)}%)`
      : `đi ngang dao động hẹp (${expectedChangePercent >= 0 ? '+' : ''}${expectedChangePercent.toFixed(2)}%)`;

  const smaContext =
    indicators.sma7 >= indicators.sma20
      ? `đường ngắn hạn SMA-7 (${formatExplainPrice(indicators.sma7, unit)}) đang duy trì phía trên SMA-20 (${formatExplainPrice(indicators.sma20, unit)})`
      : `đường ngắn hạn SMA-7 (${formatExplainPrice(indicators.sma7, unit)}) đang nằm dưới SMA-20 (${formatExplainPrice(indicators.sma20, unit)})`;

  const rsiContext =
    indicators.rsi > 70
      ? `RSI(14) = ${indicators.rsi} đang trong vùng quá mua`
      : indicators.rsi < 35
      ? `RSI(14) = ${indicators.rsi} đang trong vùng quá bán`
      : `RSI(14) = ${indicators.rsi} ở vùng trung tính cân bằng`;

  const tunedLabel = tunedParams
    ? ` (Auto-Tuned α=${tunedParams.alpha}, β=${tunedParams.beta}, φ=${tunedParams.phi})`
    : '';
  const topDriverNote =
    featureImportance && featureImportance.length > 0
      ? ` Nhóm yếu tố chi phối lớn nhất là "${featureImportance[0].label}" (${featureImportance[0].weightPercent}%).`
      : '';

  const whySummary =
    `Mô hình Đa biến & Damped Holt${tunedLabel} dự phóng ${displayName} có xu hướng ${trendText} trong ${horizonDays} ngày tới ` +
    `(từ ${formatExplainPrice(currentPrice, unit)} về vùng kỳ vọng ${formatExplainPrice(predictedEndPrice, unit)} ${unit}). ` +
    `Kết quả này phản ánh động lượng giá gần nhất khi ${smaContext} và ${rsiContext}.${topDriverNote}` +
    (isDemoData
      ? ' Lưu ý: chuỗi lịch sử tham chiếu đang chạy ở chế độ DEMO do chưa đủ dữ liệu lịch sử lưu trữ.'
      : '');

  const drivers: string[] = [
    `Động lượng kỹ thuật: ${smaContext}; biên độ phân kỳ SMA hiện ở mức ±${indicators.volatility}%.`,
    `Sức mạnh xung lực: ${rsiContext} — cho tín hiệu tham khảo ${indicators.trendSignal}.`,
  ];

  if (sentimentSummary && sentimentSummary.totalAnalyzed > 0) {
    drivers.push(
      `Tâm lý tin tức AI: Chỉ số ${sentimentSummary.score}/100 (${sentimentSummary.label}) trên ${sentimentSummary.totalAnalyzed} bài báo (${sentimentSummary.bullishCount} tích cực, ${sentimentSummary.bearishCount} áp lực giảm).`
    );
  }

  if (isCoffee) {
    if (worldCoffee) {
      const sign = worldCoffee.premiumVnd >= 0 ? '+' : '';
      drivers.push(
        `Tương quan sàn quốc tế (ICE): Robusta London ở mức $${worldCoffee.robustaUsdPerTon.toFixed(
          0
        )}/tấn (quy đổi ~${worldCoffee.robustaVndPerKg.toLocaleString(
          'vi-VN'
        )} đ/kg) và Arabica NY ${worldCoffee.arabicaUscPerLb.toFixed(
          2
        )} USc/lb với tỷ giá ${worldCoffee.usdVndRate.toLocaleString(
          'vi-VN'
        )} đ; chênh lệch Tây Nguyên – London hiện là ${sign}${worldCoffee.premiumVnd.toLocaleString(
          'vi-VN'
        )} đ/kg (${sign}${worldCoffee.premiumPercent.toFixed(1)}%).`
      );
    }

    if (recentNews.length > 0) {
      drivers.push(
        `Bối cảnh tin tức ngành cà phê gần nhất: [${recentNews[0].source}] "${recentNews[0].title}".`
      );
    } else {
      drivers.push(
        'Yếu tố cung cầu cà phê: tiến độ thu hoạch vụ mới Tây Nguyên, thời tiết tại các bang trồng cà phê Brazil, tồn kho đạt chuẩn sàn ICE và biến động đồng Real Brazil (BRL/USD).'
      );
    }
  } else {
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
  }

  const risks: string[] = [
    `Độ bất định mở rộng theo thời gian: khoảng dự báo 95% ở ngày thứ ${horizonDays} có biên độ ±${uncertaintyPercent.toFixed(
      2
    )}%. Dự báo càng xa (14–30 ngày) độ bất định càng lớn.`,
    isCoffee
      ? 'Rủi ro thời tiết & cung cầu nông sản: hạn hán/sương giá tại Brazil, mưa trái mùa Tây Nguyên, biến động tồn kho ICE hoặc quy định xuất khẩu EUDR có thể đảo chiều giá cà phê nhanh hơn mô hình chuỗi thời gian dự tính.'
      : 'Rủi ro sốc chính sách & địa chính trị: các đợt bán vàng bình ổn, thay đổi Nghị định 24 hoặc dữ liệu lạm phát Mỹ có thể đảo chiều xu hướng đột ngột mà mô hình chuỗi thời gian thuần túy không lường trước được.',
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
