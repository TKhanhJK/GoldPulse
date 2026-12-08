import {
  AiPredictionResponse,
  AlertChannel,
  AlertCondition,
  AnalyticsHistoryResponse,
  BrandComparisonResponse,
  ChatAlertDraftAction,
  ChatChartData,
  ChatHighlightMetric,
  ChatToolCallTrace,
  ChatToolName,
  HistoryRange,
  MarketSentimentSummary,
  NewsCategory,
  PredictionHorizonDays,
  PriceUnit,
} from '@goldpulse/types';
import { getAnalyticsHistory, getBrandComparisonData } from './analytics-service';
import {
  ChatMarketContext,
  detectTargetSymbol,
  normalizeVietnameseText,
} from './chat-context';
import { formatPriceByUnit } from './formatters';
import {
  ALL_PREDICTION_SYMBOL_OPTIONS,
  getAssetTypeForSymbol,
  getPriceUnitForSymbol,
  isCoffeeSymbol,
} from './market-constants';
import { computeMarketSentimentSummary } from './news-intelligence';
import { getAiPredictionData, normalizePredictionHorizon } from './prediction';
import { isValidGoldSymbol, parseTargetPrice } from './validators';

export interface GeminiFunctionDeclaration {
  name: ChatToolName;
  description: string;
  parameters: {
    type: 'OBJECT';
    properties: Record<
      string,
      {
        type: 'STRING' | 'NUMBER' | 'ARRAY';
        description: string;
        enum?: string[];
        items?: { type: 'STRING' };
      }
    >;
    required?: string[];
  };
}

export const GEMINI_TOOL_DECLARATIONS: GeminiFunctionDeclaration[] = [
  {
    name: 'get_price_history',
    description:
      'Truy vấn dữ liệu lịch sử giá và thống kê (đầu kỳ, cuối kỳ, đỉnh, đáy, % thay đổi) cho một mã Vàng hoặc Cà phê trên GoldPulse theo các khung 7d, 30d, 90d, 6m hoặc 1y.',
    parameters: {
      type: 'OBJECT',
      properties: {
        symbol: {
          type: 'STRING',
          description:
            'Mã tài sản: SJC_1L, SJC_NHAN, DOJI_HN, DOJI_HCM, PNJ_24K, BTMC_SJC, COFFEE_VN_AVG, COFFEE_DAK_LAK, COFFEE_LAM_DONG, COFFEE_GIA_LAI, COFFEE_DAK_NONG, COFFEE_ROBUSTA_LONDON, COFFEE_ARABICA_NY.',
        },
        range: {
          type: 'STRING',
          description: 'Khung thời gian lịch sử cần truy vấn.',
          enum: ['7d', '30d', '90d', '6m', '1y'],
        },
      },
      required: ['symbol', 'range'],
    },
  },
  {
    name: 'run_prediction',
    description:
      'Chạy mô hình định lượng Damped Holt + Walk-Forward Backtest (MAE/RMSE/MAPE) để dự báo giá Vàng hoặc Cà phê trong 7, 14 hoặc 30 ngày tới.',
    parameters: {
      type: 'OBJECT',
      properties: {
        symbol: {
          type: 'STRING',
          description:
            'Mã tài sản cần dự báo (VD: SJC_1L, DOJI_HN, PNJ_24K, XAU_USD, COFFEE_VN_AVG, COFFEE_DAK_LAK, COFFEE_ROBUSTA_LONDON, COFFEE_ARABICA_NY).',
        },
        days: {
          type: 'NUMBER',
          description: 'Số ngày dự báo: 7, 14 hoặc 30.',
        },
      },
      required: ['symbol', 'days'],
    },
  },
  {
    name: 'compare_assets',
    description:
      'So sánh giá hoặc hiệu suất biến động (%) giữa 2 đến 4 mã tài sản (cùng nhóm Vàng/Cà phê hoặc so sánh chéo Vàng vs Cà phê) trong một khung thời gian.',
    parameters: {
      type: 'OBJECT',
      properties: {
        symbols: {
          type: 'ARRAY',
          description: 'Danh sách 2 đến 4 mã tài sản cần so sánh (VD: ["SJC_1L", "COFFEE_VN_AVG"]).',
          items: { type: 'STRING' },
        },
        range: {
          type: 'STRING',
          description: 'Khung thời gian so sánh.',
          enum: ['7d', '30d', '90d', '6m', '1y'],
        },
      },
      required: ['symbols'],
    },
  },
  {
    name: 'simulate_portfolio',
    description:
      'Mô phỏng kịch bản biến động giá (What-If Stress Test) lên danh mục Vàng & Cà phê của người dùng để tính giá trị dự phóng, chênh lệch VNĐ và lãi/lỗ mới.',
    parameters: {
      type: 'OBJECT',
      properties: {
        goldShockPercent: {
          type: 'NUMBER',
          description: 'Phần trăm biến động giả định của giá Vàng (VD: -5 nghĩa là giảm 5%, 8 nghĩa là tăng 8%).',
        },
        coffeeShockPercent: {
          type: 'NUMBER',
          description: 'Phần trăm biến động giả định của giá Cà phê (VD: 10 nghĩa là tăng 10%, -4 nghĩa là giảm 4%).',
        },
        usdVndShockPercent: {
          type: 'NUMBER',
          description: 'Phần trăm biến động giả định của tỷ giá USD/VND (tùy chọn, VD: 2 nghĩa là tăng 2%).',
        },
      },
    },
  },
  {
    name: 'draft_price_alert',
    description:
      'Soạn sẵn một thẻ xác nhận tạo Cảnh báo Giá (Price Alert) cho Vàng hoặc Cà phê để người dùng bấm Xác nhận 1 chạm. Không tự ý lưu vào DB trước khi người dùng xác nhận.',
    parameters: {
      type: 'OBJECT',
      properties: {
        symbol: {
          type: 'STRING',
          description: 'Mã tài sản cần đặt cảnh báo (VD: SJC_1L, COFFEE_DAK_LAK, COFFEE_ROBUSTA_LONDON).',
        },
        condition: {
          type: 'STRING',
          description: 'Điều kiện cảnh báo.',
          enum: ['ABOVE', 'BELOW', 'PERCENT_UP', 'PERCENT_DOWN'],
        },
        targetPrice: {
          type: 'NUMBER',
          description:
            'Mức giá mục tiêu (bắt buộc với ABOVE/BELOW). Vàng tính theo triệu VNĐ/lượng (VD: 85), Cà phê Tây Nguyên tính theo VNĐ/kg (VD: 125000).',
        },
        percentThreshold: {
          type: 'NUMBER',
          description: 'Ngưỡng biến động phần trăm > 0 và <= 100 (bắt buộc với PERCENT_UP/PERCENT_DOWN).',
        },
        channel: {
          type: 'STRING',
          description: 'Kênh nhận cảnh báo (mặc định EMAIL hoặc BOTH nếu user đã bật Telegram).',
          enum: ['EMAIL', 'TELEGRAM', 'BOTH'],
        },
      },
      required: ['symbol', 'condition'],
    },
  },
  {
    name: 'analyze_market_sentiment',
    description:
      'Phân tích Chỉ số Tâm lý Thị trường (0-100, BULLISH/NEUTRAL/BEARISH), số lượng tin tích cực/tiêu cực và chủ đề nóng từ kho tin tức Vàng hoặc Cà phê.',
    parameters: {
      type: 'OBJECT',
      properties: {
        category: {
          type: 'STRING',
          description: 'Nhóm thị trường cần đo tâm lý tin tức.',
          enum: ['ALL', 'GOLD', 'COFFEE'],
        },
      },
    },
  },
];

export interface ChatToolDependencies {
  getAnalyticsHistory?: (symbol: string, range: HistoryRange) => Promise<AnalyticsHistoryResponse>;
  getBrandComparisonData?: (symbols: string[], range: HistoryRange) => Promise<BrandComparisonResponse>;
  getAiPredictionData?: (symbol: string, days: PredictionHorizonDays) => Promise<AiPredictionResponse>;
  computeMarketSentimentSummary?: (category?: 'ALL' | NewsCategory) => Promise<MarketSentimentSummary>;
}

export interface ChatToolExecutionOutput {
  trace: ChatToolCallTrace;
  result: Record<string, unknown>;
  chart?: ChatChartData;
  metrics?: ChatHighlightMetric[];
  actionDraft?: ChatAlertDraftAction;
  dataSources?: string[];
  replyMarkdown?: string;
}

export interface PlannedLocalToolCall {
  name: ChatToolName;
  args: Record<string, unknown>;
}

const VALID_RANGES = new Set<HistoryRange>(['7d', '30d', '90d', '6m', '1y']);
const VALID_CONDITIONS = new Set<AlertCondition>(['ABOVE', 'BELOW', 'PERCENT_UP', 'PERCENT_DOWN']);
const VALID_CHANNELS = new Set<AlertChannel>(['EMAIL', 'TELEGRAM', 'BOTH']);

const TOOL_LABELS: Record<ChatToolName, string> = {
  get_price_history: 'Truy vấn lịch sử giá',
  run_prediction: 'Chạy mô hình dự báo AI',
  compare_assets: 'So sánh đa tài sản',
  simulate_portfolio: 'Mô phỏng kịch bản danh mục',
  draft_price_alert: 'Soạn quy tắc cảnh báo giá',
  analyze_market_sentiment: 'Phân tích tâm lý tin tức AI',
};

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function formatShortDate(isoOrDate: string): string {
  const part = isoOrDate.slice(0, 10);
  const segs = part.split('-');
  return segs.length === 3 ? `${segs[2]}/${segs[1]}` : part;
}

function normalizeRange(raw: unknown): HistoryRange {
  if (typeof raw === 'string') {
    const trimmed = raw.trim().toLowerCase() as HistoryRange;
    if (VALID_RANGES.has(trimmed)) return trimmed;
  }
  return '30d';
}

function formatRangeLabel(range: HistoryRange): string {
  if (range === '7d') return '7 ngày';
  if (range === '30d') return '30 ngày';
  if (range === '90d') return '90 ngày';
  if (range === '6m') return '6 tháng';
  return '1 năm';
}

function getUnitShortLabel(unit: PriceUnit): string {
  switch (unit) {
    case 'VND_PER_KG':
      return 'VNĐ/kg';
    case 'USD_PER_TON':
      return 'USD/tấn';
    case 'USC_PER_LB':
      return 'USc/lb';
    case 'USD_PER_OZ':
      return 'USD/oz';
    default:
      return 'triệu VNĐ/lượng';
  }
}

export function normalizeToolSymbol(raw: unknown, fallback = 'SJC_1L'): string {
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  const trimmed = raw.trim();
  const upper = trimmed.toUpperCase();
  if (isValidGoldSymbol(upper)) {
    if (upper === 'SJC') return 'SJC_1L';
    if (upper === 'DOJI') return 'DOJI_HN';
    if (upper === 'PNJ') return 'PNJ_24K';
    if (upper === 'BTMC') return 'BTMC_SJC';
    if (upper === 'COFFEE') return 'COFFEE_VN_AVG';
    return upper;
  }
  return detectTargetSymbol(trimmed, fallback);
}

function getSymbolDisplayName(symbol: string): string {
  const found = ALL_PREDICTION_SYMBOL_OPTIONS.find((item) => item.symbol === symbol);
  return found?.label ?? symbol;
}

function toNumber(raw: unknown): number | undefined {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string' && raw.trim() !== '') {
    const parsed = Number(raw.replace(/,/g, '.'));
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

function clampShock(value: number): number {
  return Math.max(-80, Math.min(200, round2(value)));
}

export function getToolDisplayLabel(name: ChatToolName): string {
  return TOOL_LABELS[name] || name;
}

/**
 * Thực thi một công cụ Agentic (deterministic, kết nối trực tiếp service thật của GoldPulse)
 */
export async function executeChatTool(
  name: ChatToolName,
  args: Record<string, unknown>,
  ctx: ChatMarketContext,
  deps?: ChatToolDependencies
): Promise<ChatToolExecutionOutput> {
  const startedAt = Date.now();
  const traceId = `tool_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const label = getToolDisplayLabel(name);

  const historyFn = deps?.getAnalyticsHistory ?? getAnalyticsHistory;
  const compareFn = deps?.getBrandComparisonData ?? getBrandComparisonData;
  const predictFn = deps?.getAiPredictionData ?? getAiPredictionData;
  const sentimentFn = deps?.computeMarketSentimentSummary ?? computeMarketSentimentSummary;

  try {
    if (name === 'get_price_history') {
      const symbol = normalizeToolSymbol(args.symbol, ctx.targetSymbol || 'SJC_1L');
      const range = normalizeRange(args.range);
      const history = await historyFn(symbol, range);
      const unit = history.unit ?? getPriceUnitForSymbol(symbol);
      const unitLabel = getUnitShortLabel(unit);
      const s = history.summary;
      const sign = s.changePercent >= 0 ? '+' : '';
      const rangeText = formatRangeLabel(range);

      const chart: ChatChartData | undefined =
        history.data.length >= 2
          ? {
              type: 'history_30d',
              assetTheme: isCoffeeSymbol(symbol) ? 'coffee' : 'gold',
              title: `Lịch sử giá ${symbol} (${rangeText} · ${history.data.length} phiên)`,
              unit: unitLabel,
              primaryLabel: isCoffeeSymbol(symbol) ? 'Giá cà phê' : 'Giá bán ra',
              data: history.data.slice(-45).map((pt) => ({
                label: formatShortDate(pt.timestamp),
                value: pt.sellPrice,
              })),
            }
          : undefined;

      const metrics: ChatHighlightMetric[] = [
        {
          label: `Biến động ${rangeText} (${symbol})`,
          value: `${sign}${s.changePercent.toFixed(2)}%`,
          subtext: `${s.actualDaysAvailable} phiên · Đáy ${formatPriceByUnit(s.lowestSell, unit, 'vi')} – Đỉnh ${formatPriceByUnit(s.highestSell, unit, 'vi')}`,
        },
        {
          label: `Giá mới nhất (${symbol})`,
          value: formatPriceByUnit(s.latestSell, unit, 'vi'),
          subtext: `TB ${rangeText}: ${formatPriceByUnit(s.averageSell, unit, 'vi')}`,
        },
      ];

      const summary = `${symbol} (${rangeText}): ${sign}${s.changePercent.toFixed(2)}% qua ${s.actualDaysAvailable} phiên`;
      const partialNote = s.isPartialData
        ? `\n• *Lưu ý dữ liệu*: DB hiện có **${s.actualDaysAvailable}/${s.requestedDays} phiên thực tế** trong khung ${rangeText}.`
        : '';

      const replyMarkdown =
        `**Phân tích lịch sử giá ${getSymbolDisplayName(symbol)} (${symbol} — khung ${rangeText}):**\n` +
        `• Giá mới nhất: **${formatPriceByUnit(s.latestSell, unit, 'vi')}** | Thay đổi toàn kỳ: **${sign}${s.changePercent.toFixed(2)}%**\n` +
        `• Biên độ ${rangeText}: Thấp nhất **${formatPriceByUnit(s.lowestSell, unit, 'vi')}** — Cao nhất **${formatPriceByUnit(s.highestSell, unit, 'vi')}** (Trung bình: **${formatPriceByUnit(s.averageSell, unit, 'vi')}**)` +
        partialNote;

      return {
        trace: {
          id: traceId,
          name,
          label,
          args: { symbol, range },
          status: 'completed',
          summary,
          durationMs: Date.now() - startedAt,
        },
        result: {
          symbol,
          range,
          unit: unitLabel,
          summary: s,
          pointsCount: history.data.length,
          updatedAt: history.updatedAt,
        },
        chart,
        metrics,
        dataSources: [`Lịch sử ${symbol} (${rangeText} · GoldPulse DB)`],
        replyMarkdown,
      };
    }

    if (name === 'run_prediction') {
      const symbol = normalizeToolSymbol(args.symbol, ctx.targetSymbol || 'SJC_1L');
      const days = normalizePredictionHorizon(toNumber(args.days) ?? 7);
      const pred = await predictFn(symbol, days);
      const sign = pred.expectedChangePercent >= 0 ? '+' : '';
      const unit = getPriceUnitForSymbol(symbol);

      const histSlice = pred.historicalPoints.slice(-10);
      const chartPoints: ChatChartData['data'] = histSlice.map((pt, idx) => ({
        label: formatShortDate(pt.timestamp),
        value: pt.sellPrice,
        secondaryValue: idx === histSlice.length - 1 ? pt.sellPrice : null,
      }));
      for (const fp of pred.forecastPoints) {
        chartPoints.push({
          label: formatShortDate(fp.timestamp),
          value: null,
          secondaryValue: fp.forecastPrice,
        });
      }

      const chart: ChatChartData | undefined =
        chartPoints.length >= 2
          ? {
              type: 'prediction',
              assetTheme: isCoffeeSymbol(symbol) ? 'coffee' : 'gold',
              title: `AI Prediction ${days} ngày — ${symbol}`,
              unit: pred.unit,
              primaryLabel: 'Giá thực tế',
              secondaryLabel: `Dự báo ${days}N`,
              data: chartPoints,
            }
          : undefined;

      const metrics: ChatHighlightMetric[] = [
        {
          label: `AI Dự báo ${days}N (${symbol})`,
          value: formatPriceByUnit(pred.predictedEndPrice, unit, 'vi'),
          subtext: `${sign}${pred.expectedChangePercent.toFixed(2)}% · Bất định ±${pred.uncertaintyPercent.toFixed(1)}%`,
        },
      ];
      if (pred.validation.mape !== null) {
        metrics.push({
          label: `Kiểm định Walk-Forward (${pred.validation.sampleSize}N)`,
          value: `MAPE ${pred.validation.mape}%`,
          subtext: `MAE ${pred.validation.mae} · RMSE ${pred.validation.rmse}`,
        });
      }

      const valText =
        pred.validation.mae !== null
          ? `MAE **${pred.validation.mae}** | RMSE **${pred.validation.rmse}** | MAPE **${pred.validation.mape}%** (${pred.validation.sampleSize} phiên)`
          : pred.validation.note;

      const trendVi =
        pred.trend === 'UP' ? 'Tăng (UP)' : pred.trend === 'DOWN' ? 'Giảm (DOWN)' : 'Đi ngang (SIDEWAYS)';

      const replyMarkdown =
        `**Kết quả AI Prediction ${days} ngày (${pred.displayName} — ${pred.modelName}):**\n` +
        `• Xu hướng dự phóng: **${trendVi}** | Hiện tại **${formatPriceByUnit(pred.currentPrice, unit, 'vi')}** → Mục tiêu ${days}N **${formatPriceByUnit(pred.predictedEndPrice, unit, 'vi')}** (**${sign}${pred.expectedChangePercent.toFixed(2)}%**, độ bất định 95%: ±${pred.uncertaintyPercent.toFixed(2)}%)\n` +
        `• Kiểm định Walk-Forward: ${valText}\n` +
        `• Chỉ báo kỹ thuật: **RSI(14) = ${pred.indicators.rsi}** · **SMA-7 = ${pred.indicators.sma7}** · **SMA-20 = ${pred.indicators.sma20}**\n` +
        `• Lý giải: ${pred.explanation.whySummary}`;

      return {
        trace: {
          id: traceId,
          name,
          label,
          args: { symbol, days },
          status: 'completed',
          summary: `${symbol} ${days}N → ${pred.trend} (${sign}${pred.expectedChangePercent.toFixed(2)}%)`,
          durationMs: Date.now() - startedAt,
        },
        result: {
          symbol,
          horizonDays: days,
          modelName: pred.modelName,
          currentPrice: pred.currentPrice,
          predictedEndPrice: pred.predictedEndPrice,
          expectedChangePercent: pred.expectedChangePercent,
          trend: pred.trend,
          uncertaintyPercent: pred.uncertaintyPercent,
          validation: pred.validation,
          indicators: pred.indicators,
          explanation: pred.explanation.whySummary,
          risks: pred.explanation.risks,
        },
        chart,
        metrics,
        dataSources: [`AI Prediction ${days}N (${pred.modelName})`],
        replyMarkdown,
      };
    }

    if (name === 'compare_assets') {
      const rawSymbols = Array.isArray(args.symbols) ? args.symbols : [];
      const normalizedList = Array.from(
        new Set(rawSymbols.map((s) => normalizeToolSymbol(s)).filter(Boolean))
      ).slice(0, 4);
      const symbols =
        normalizedList.length >= 2 ? normalizedList : ['SJC_1L', 'COFFEE_VN_AVG'];
      const range = normalizeRange(args.range);
      const rangeText = formatRangeLabel(range);

      const hasGold = symbols.some((s) => !isCoffeeSymbol(s));
      const hasCoffee = symbols.some((s) => isCoffeeSymbol(s));

      if (hasGold && hasCoffee) {
        const primarySym = symbols.find((s) => !isCoffeeSymbol(s)) || symbols[0];
        const secondarySym = symbols.find((s) => isCoffeeSymbol(s)) || symbols[1];
        const [histA, histB] = await Promise.all([
          historyFn(primarySym, range),
          historyFn(secondarySym, range),
        ]);

        const mapA = new Map<string, number>();
        for (const p of histA.data) {
          if (p.sellPrice > 0) mapA.set(p.timestamp.slice(0, 10), p.sellPrice);
        }
        const mapB = new Map<string, number>();
        for (const p of histB.data) {
          if (p.sellPrice > 0) mapB.set(p.timestamp.slice(0, 10), p.sellPrice);
        }

        const commonDays = Array.from(mapA.keys())
          .filter((d) => mapB.has(d))
          .sort();

        const points: ChatChartData['data'] = [];
        if (commonDays.length >= 2) {
          const baseA = mapA.get(commonDays[0])!;
          const baseB = mapB.get(commonDays[0])!;
          for (const d of commonDays.slice(-45)) {
            points.push({
              label: formatShortDate(d),
              value: round2(((mapA.get(d)! - baseA) / baseA) * 100),
              secondaryValue: round2(((mapB.get(d)! - baseB) / baseB) * 100),
            });
          }
        }

        const chart: ChatChartData | undefined =
          points.length >= 2
            ? {
                type: 'cross_asset_comparison',
                assetTheme: 'mixed',
                title: `So sánh (%) ${primarySym} vs ${secondarySym} (${rangeText})`,
                unit: '%',
                primaryLabel: `${primarySym} (%)`,
                secondaryLabel: `${secondarySym} (%)`,
                data: points,
              }
            : undefined;

        const signA = histA.summary.changePercent >= 0 ? '+' : '';
        const signB = histB.summary.changePercent >= 0 ? '+' : '';
        const metrics: ChatHighlightMetric[] = [
          {
            label: `${primarySym} (${rangeText})`,
            value: `${signA}${histA.summary.changePercent.toFixed(2)}%`,
            subtext: `${histA.summary.actualDaysAvailable} phiên`,
          },
          {
            label: `${secondarySym} (${rangeText})`,
            value: `${signB}${histB.summary.changePercent.toFixed(2)}%`,
            subtext: `${histB.summary.actualDaysAvailable} phiên`,
          },
        ];

        const diffPct = round2(histA.summary.changePercent - histB.summary.changePercent);
        const winner =
          diffPct > 0.2 ? primarySym : diffPct < -0.2 ? secondarySym : 'tương đương nhau';

        const replyMarkdown =
          `**So sánh hiệu suất chéo Vàng vs Cà phê (khung ${rangeText}):**\n` +
          `• **${primarySym}**: **${signA}${histA.summary.changePercent.toFixed(2)}%** (${histA.summary.actualDaysAvailable} phiên, giá mới nhất **${formatPriceByUnit(histA.summary.latestSell, getPriceUnitForSymbol(primarySym), 'vi')}**)\n` +
          `• **${secondarySym}**: **${signB}${histB.summary.changePercent.toFixed(2)}%** (${histB.summary.actualDaysAvailable} phiên, giá mới nhất **${formatPriceByUnit(histB.summary.latestSell, getPriceUnitForSymbol(secondarySym), 'vi')}**)\n` +
          `• Nhận xét: Trong khung ${rangeText}, **${winner}** có tỷ suất tăng trưởng vượt trội hơn (chênh lệch hiệu suất **${Math.abs(diffPct).toFixed(2)} điểm %**).`;

        return {
          trace: {
            id: traceId,
            name,
            label,
            args: { symbols: [primarySym, secondarySym], range },
            status: 'completed',
            summary: `${primarySym} (${signA}${histA.summary.changePercent.toFixed(1)}%) vs ${secondarySym} (${signB}${histB.summary.changePercent.toFixed(1)}%)`,
            durationMs: Date.now() - startedAt,
          },
          result: {
            range,
            mode: 'cross_asset',
            primary: { symbol: primarySym, summary: histA.summary },
            secondary: { symbol: secondarySym, summary: histB.summary },
          },
          chart,
          metrics,
          dataSources: [`So sánh chéo ${primarySym} vs ${secondarySym} (${rangeText})`],
          replyMarkdown,
        };
      }

      const comparison = await compareFn(symbols, range);
      const unit = comparison.unit ?? getPriceUnitForSymbol(symbols[0]);
      const unitLabel = getUnitShortLabel(unit);
      const chart: ChatChartData | undefined =
        comparison.brands.length >= 2
          ? {
              type: 'brand_comparison',
              assetTheme: comparison.assetType === 'COFFEE' ? 'coffee' : 'gold',
              title: `So sánh ${comparison.brands.map((b) => b.symbol).join(' vs ')} (${rangeText})`,
              unit: unitLabel,
              primaryLabel: comparison.assetType === 'COFFEE' ? 'Giá hiện hành' : 'Giá bán ra',
              secondaryLabel: comparison.assetType === 'COFFEE' ? undefined : 'Giá mua vào',
              data: comparison.brands.map((b) => ({
                label: b.symbol,
                value: b.sellPrice,
                secondaryValue: comparison.assetType === 'COFFEE' ? undefined : b.buyPrice,
              })),
            }
          : undefined;

      const lines = comparison.brands.map(
        (b) =>
          `• **${b.name} (${b.symbol})**: **${formatPriceByUnit(b.sellPrice, unit, 'vi')}**` +
          (comparison.assetType === 'GOLD'
            ? ` (Mua vào ${b.buyPrice.toFixed(2)} · Spread ${b.spread.toFixed(2)} tr)`
            : '')
      );

      const replyMarkdown =
        `**So sánh đa thương hiệu / khu vực (khung ${rangeText}):**\n` +
        (lines.length > 0 ? lines.join('\n') : 'Chưa đủ dữ liệu cho các mã được yêu cầu.');

      return {
        trace: {
          id: traceId,
          name,
          label,
          args: { symbols, range },
          status: 'completed',
          summary: `So sánh ${comparison.brands.length} mã (${rangeText})`,
          durationMs: Date.now() - startedAt,
        },
        result: {
          range,
          assetType: comparison.assetType,
          unit: unitLabel,
          brands: comparison.brands,
          missingSymbols: comparison.missingSymbols,
        },
        chart,
        metrics: comparison.brands.slice(0, 2).map((b) => ({
          label: b.symbol,
          value: formatPriceByUnit(b.sellPrice, unit, 'vi'),
          subtext:
            comparison.assetType === 'GOLD'
              ? `Spread ${b.spread.toFixed(2)} tr`
              : b.source,
        })),
        dataSources: [`So sánh ${symbols.join(', ')} (${rangeText})`],
        replyMarkdown,
      };
    }

    if (name === 'simulate_portfolio') {
      const goldShock = clampShock(toNumber(args.goldShockPercent) ?? 0);
      const coffeeShock = clampShock(toNumber(args.coffeeShockPercent) ?? 0);
      const fxShock = clampShock(toNumber(args.usdVndShockPercent) ?? 0);

      const pf = ctx.portfolio;
      const isRealPortfolio = Boolean(ctx.user && pf && pf.holdingsCount > 0);

      const currentGoldVnd = isRealPortfolio
        ? pf!.goldValueVnd
        : Math.round((ctx.prices[0]?.buyPrice ?? 87.5) * 1_000_000);
      const currentCoffeeVnd = isRealPortfolio
        ? pf!.coffeeValueVnd
        : Math.round((ctx.coffeePrices?.[0]?.price ?? 125_000) * 500);
      const currentTotalVnd = isRealPortfolio
        ? pf!.totalValueVnd
        : currentGoldVnd + currentCoffeeVnd;
      const totalCostVnd = isRealPortfolio ? pf!.totalCostVnd : currentTotalVnd;

      const fxMultiplier = 1 + fxShock / 100;
      const projectedGoldVnd = Math.round(currentGoldVnd * (1 + goldShock / 100) * (1 + (fxShock * 0.5) / 100));
      const projectedCoffeeVnd = Math.round(currentCoffeeVnd * (1 + coffeeShock / 100) * fxMultiplier);
      const projectedTotalVnd = projectedGoldVnd + projectedCoffeeVnd;
      const deltaVnd = projectedTotalVnd - currentTotalVnd;
      const deltaPercent = currentTotalVnd > 0 ? round2((deltaVnd / currentTotalVnd) * 100) : 0;
      const projectedPnlVnd = projectedTotalVnd - totalCostVnd;
      const projectedPnlPercent = totalCostVnd > 0 ? round2((projectedPnlVnd / totalCostVnd) * 100) : 0;

      const deltaSign = deltaVnd >= 0 ? '+' : '';
      const pnlSign = projectedPnlVnd >= 0 ? '+' : '';
      const scenarioParts = [
        goldShock !== 0 ? `Vàng ${goldShock > 0 ? '+' : ''}${goldShock}%` : null,
        coffeeShock !== 0 ? `Cà phê ${coffeeShock > 0 ? '+' : ''}${coffeeShock}%` : null,
        fxShock !== 0 ? `USD/VND ${fxShock > 0 ? '+' : ''}${fxShock}%` : null,
      ].filter(Boolean);
      const scenarioLabel = scenarioParts.length > 0 ? scenarioParts.join(', ') : 'Giữ nguyên (0%)';

      const chart: ChatChartData = {
        type: 'brand_comparison',
        assetTheme: 'mixed',
        title: `Mô phỏng Danh mục (${scenarioLabel})`,
        unit: 'triệu VNĐ',
        primaryLabel: 'Dự phóng',
        secondaryLabel: 'Hiện tại',
        data: [
          {
            label: 'Vàng',
            value: round2(projectedGoldVnd / 1_000_000),
            secondaryValue: round2(currentGoldVnd / 1_000_000),
          },
          {
            label: 'Cà phê',
            value: round2(projectedCoffeeVnd / 1_000_000),
            secondaryValue: round2(currentCoffeeVnd / 1_000_000),
          },
          {
            label: 'Tổng',
            value: round2(projectedTotalVnd / 1_000_000),
            secondaryValue: round2(currentTotalVnd / 1_000_000),
          },
        ],
      };

      const metrics: ChatHighlightMetric[] = [
        {
          label: 'Giá trị dự phóng',
          value: `${projectedTotalVnd.toLocaleString('vi-VN')} ₫`,
          subtext: `Biến động ${deltaSign}${deltaVnd.toLocaleString('vi-VN')} ₫ (${deltaSign}${deltaPercent.toFixed(2)}%)`,
        },
        {
          label: isRealPortfolio ? 'Lãi/Lỗ dự phóng' : 'Danh mục mẫu (1 lượng + 500kg)',
          value: `${pnlSign}${projectedPnlVnd.toLocaleString('vi-VN')} ₫`,
          subtext: `${pnlSign}${projectedPnlPercent.toFixed(2)}% so với giá vốn`,
        },
      ];

      const headerNote = isRealPortfolio
        ? `**Mô phỏng What-If Danh mục của bạn (${pf!.holdingsCount} lô — Kịch bản: ${scenarioLabel}):**`
        : `**Mô phỏng What-If Minh họa (1 lượng Vàng + 500 kg Cà phê — Kịch bản: ${scenarioLabel}):**\n• *Lưu ý*: Bạn chưa đăng nhập hoặc chưa có tài sản tại **/portfolio**, hệ thống tạm tính trên danh mục mẫu để bạn hình dung tác động.`;

      const replyMarkdown =
        `${headerNote}\n` +
        `• Giá trị hiện tại: **${Math.round(currentTotalVnd).toLocaleString('vi-VN')} ₫** → Dự phóng: **${projectedTotalVnd.toLocaleString('vi-VN')} ₫**\n` +
        `• Chênh lệch giá trị: **${deltaSign}${deltaVnd.toLocaleString('vi-VN')} ₫** (**${deltaSign}${deltaPercent.toFixed(2)}%**)\n` +
        `• Chi tiết phân bổ dự phóng: Vàng **${projectedGoldVnd.toLocaleString('vi-VN')} ₫** · Cà phê **${projectedCoffeeVnd.toLocaleString('vi-VN')} ₫**\n` +
        (isRealPortfolio
          ? `• Lãi/Lỗ tạm tính sau kịch bản: **${pnlSign}${projectedPnlVnd.toLocaleString('vi-VN')} ₫** (**${pnlSign}${projectedPnlPercent.toFixed(2)}%**)`
          : '• Hãy đăng nhập và thêm lô nắm giữ tại **/portfolio** để mô phỏng chính xác theo tài sản thật của bạn.');

      return {
        trace: {
          id: traceId,
          name,
          label,
          args: {
            goldShockPercent: goldShock,
            coffeeShockPercent: coffeeShock,
            usdVndShockPercent: fxShock,
          },
          status: 'completed',
          summary: `${scenarioLabel} → ${deltaSign}${deltaPercent.toFixed(2)}% (${deltaSign}${Math.round(deltaVnd / 1_000_000 * 100) / 100} tr)`,
          durationMs: Date.now() - startedAt,
        },
        result: {
          isRealPortfolio,
          scenario: { goldShockPercent: goldShock, coffeeShockPercent: coffeeShock, usdVndShockPercent: fxShock },
          currentTotalVnd,
          projectedTotalVnd,
          deltaVnd,
          deltaPercent,
          projectedGoldVnd,
          projectedCoffeeVnd,
          projectedPnlVnd,
          projectedPnlPercent,
        },
        chart,
        metrics,
        dataSources: [isRealPortfolio ? 'Mô phỏng What-If (/portfolio)' : 'Mô phỏng What-If (Mẫu tham chiếu)'],
        replyMarkdown,
      };
    }

    if (name === 'draft_price_alert') {
      const symbol = normalizeToolSymbol(args.symbol, ctx.targetSymbol || 'SJC_1L');
      const assetType = getAssetTypeForSymbol(symbol);
      const unit = getPriceUnitForSymbol(symbol);
      const rawCondition = typeof args.condition === 'string' ? args.condition.trim().toUpperCase() : 'BELOW';
      const condition: AlertCondition = VALID_CONDITIONS.has(rawCondition as AlertCondition)
        ? (rawCondition as AlertCondition)
        : 'BELOW';

      const defaultChannel: AlertChannel =
        ctx.user?.telegramEnabled && ctx.user?.telegramChatId ? 'BOTH' : 'EMAIL';
      const rawChannel = typeof args.channel === 'string' ? args.channel.trim().toUpperCase() : defaultChannel;
      let channel: AlertChannel = VALID_CHANNELS.has(rawChannel as AlertChannel)
        ? (rawChannel as AlertChannel)
        : defaultChannel;
      if ((channel === 'TELEGRAM' || channel === 'BOTH') && !ctx.user?.telegramChatId) {
        channel = 'EMAIL';
      }

      const isPercent = condition === 'PERCENT_UP' || condition === 'PERCENT_DOWN';
      const maxAllowed = assetType === 'COFFEE' ? 10_000_000 : 10_000;

      let targetPrice: number | undefined;
      let percentThreshold: number | undefined;

      if (isPercent) {
        const pct = toNumber(args.percentThreshold);
        percentThreshold = pct && pct > 0 && pct <= 100 ? round2(pct) : 2;
      } else {
        const parsed = parseTargetPrice(args.targetPrice, { max: maxAllowed });
        if (parsed === null) {
          throw new Error(
            `Mức giá mục tiêu chưa hợp lệ cho mã ${symbol}. Vui lòng nêu rõ mức giá (VD: 85 triệu với vàng hoặc 125000 đ/kg với cà phê).`
          );
        }
        targetPrice = parsed;
      }

      const symbolName = getSymbolDisplayName(symbol);
      const condText =
        condition === 'ABOVE'
          ? `vượt trên ${formatPriceByUnit(targetPrice!, unit, 'vi')}`
          : condition === 'BELOW'
            ? `rơi xuống dưới ${formatPriceByUnit(targetPrice!, unit, 'vi')}`
            : condition === 'PERCENT_UP'
              ? `tăng ≥ ${percentThreshold}%`
              : `giảm ≥ ${percentThreshold}%`;

      const summary = `Cảnh báo ${symbolName} (${symbol}) khi giá ${condText} qua kênh ${channel}`;
      const actionDraft: ChatAlertDraftAction = {
        type: 'CREATE_PRICE_ALERT',
        symbol,
        symbolName,
        assetType,
        unit,
        condition,
        targetPrice,
        percentThreshold,
        channel,
        summary,
        requiresLogin: !ctx.user,
      };

      const replyMarkdown =
        `Tôi đã soạn sẵn quy tắc **Cảnh báo Giá Thông minh** cho bạn:\n` +
        `• Tài sản: **${symbolName}** (\`${symbol}\`)\n` +
        `• Điều kiện: Khi giá **${condText}**\n` +
        `• Kênh nhận thông báo: **${channel}** (kèm In-App Notification)\n` +
        (ctx.user
          ? '• Vui lòng nhấn nút **Xác nhận tạo cảnh báo** ở thẻ bên dưới để kích hoạt ngay vào tài khoản của bạn.'
          : '• Bạn cần **đăng nhập tài khoản GoldPulse** trước khi lưu cảnh báo này vào hệ thống.');

      return {
        trace: {
          id: traceId,
          name,
          label,
          args: { symbol, condition, targetPrice, percentThreshold, channel },
          status: 'completed',
          summary,
          durationMs: Date.now() - startedAt,
        },
        result: {
          readyForConfirmation: true,
          actionDraft,
        },
        actionDraft,
        dataSources: ['Agentic Alert Action Builder'],
        replyMarkdown,
      };
    }

    if (name === 'analyze_market_sentiment') {
      const rawCat = typeof args.category === 'string' ? args.category.trim().toUpperCase() : 'ALL';
      const category: 'ALL' | NewsCategory =
        rawCat === 'GOLD' || rawCat === 'COFFEE' ? rawCat : 'ALL';
      const summary = await sentimentFn(category);
      const moodVi =
        summary.label === 'BULLISH'
          ? 'Tích cực / Hỗ trợ tăng (BULLISH)'
          : summary.label === 'BEARISH'
            ? 'Thận trọng / Áp lực giảm (BEARISH)'
            : 'Trung tính / Cân bằng (NEUTRAL)';

      const metrics: ChatHighlightMetric[] = [
        {
          label: `Tâm lý tin tức (${category})`,
          value: `${summary.score}/100`,
          subtext: `${summary.label} · ${summary.totalAnalyzed} bài báo`,
        },
        {
          label: 'Phân bố sắc thái',
          value: `${summary.bullishCount}↑ / ${summary.neutralCount}• / ${summary.bearishCount}↓`,
          subtext: summary.topTags.slice(0, 3).join(', ') || 'Tin thị trường',
        },
      ];

      const replyMarkdown =
        `**Phân tích Tâm lý Tin tức Thị trường (${category}):**\n` +
        `• Chỉ số tâm lý AI: **${summary.score}/100 — ${moodVi}**\n` +
        `• Thống kê ${summary.totalAnalyzed} bài phân tích gần nhất: **${summary.bullishCount}** tin tích cực, **${summary.neutralCount}** trung tính, **${summary.bearishCount}** tin gây áp lực giảm.\n` +
        (summary.topTags.length > 0
          ? `• Chủ đề nóng nổi bật: **${summary.topTags.join('**, **')}**.\n`
          : '') +
        `• Đánh giá: ${summary.headlineInsight}`;

      return {
        trace: {
          id: traceId,
          name,
          label,
          args: { category },
          status: 'completed',
          summary: `${category}: ${summary.score}/100 (${summary.label})`,
          durationMs: Date.now() - startedAt,
        },
        result: {
          ...summary,
        },
        metrics,
        dataSources: [`AI News Sentiment (${summary.totalAnalyzed} bài)`],
        replyMarkdown,
      };
    }

    throw new Error(`Công cụ "${name}" chưa được hỗ trợ`);
  } catch (error) {
    const errMessage = error instanceof Error ? error.message : 'Lỗi thực thi công cụ';
    return {
      trace: {
        id: traceId,
        name,
        label,
        args,
        status: 'failed',
        summary: errMessage,
        durationMs: Date.now() - startedAt,
      },
      result: { error: errMessage },
    };
  }
}

function parseRangeFromVietnamese(normalized: string): HistoryRange | null {
  if (/(1 nam|mot nam|\b1y\b|12 thang|365 ngay)/.test(normalized)) return '1y';
  if (/(6 thang|sau thang|\b6m\b|180 ngay|nua nam)/.test(normalized)) return '6m';
  if (/(90 ngay|3 thang|ba thang|\b90d\b)/.test(normalized)) return '90d';
  return null;
}

function parseExtendedPredictionDays(normalized: string): PredictionHorizonDays | null {
  if (!/(du bao|xu huong|du phong|prediction|forecast)/.test(normalized)) return null;
  if (/(30 ngay|1 thang|mot thang|thang toi)/.test(normalized)) return 30;
  if (/(14 ngay|2 tuan|hai tuan)/.test(normalized)) return 14;
  return null;
}

function extractShockForKeyword(normalized: string, keywordRegex: RegExp): number | null {
  const match = normalized.match(
    new RegExp(
      `(?:${keywordRegex.source})[^0-9+-]{0,24}(tang|giam|\\+|-)\\s*(\\d+(?:[.,]\\d+)?)\\s*%`
    )
  );
  if (!match) return null;
  const dir = match[1];
  const val = Number(match[2].replace(',', '.'));
  if (!Number.isFinite(val)) return null;
  return dir === 'giam' || dir === '-' ? -val : val;
}

function parseAlertDraftFromMessage(
  message: string,
  ctx: ChatMarketContext
): Record<string, unknown> | null {
  const normalized = normalizeVietnameseText(message);
  const asksCreateAlert =
    /(dat|tao|thiet lap|them|cai|bat)\s+(?:giup\s+toi\s+|cho\s+toi\s+)?(?:mot\s+)?(?:quy tac\s+)?(canh bao|alert|nhac gia)/.test(
      normalized
    ) ||
    /(nhac|bao)\s+(?:toi|giup)\s+khi\s+(?:gia\s+)?/.test(normalized);

  if (!asksCreateAlert) return null;

  const symbol = detectTargetSymbol(message, ctx.targetSymbol || 'SJC_1L');
  const assetType = getAssetTypeForSymbol(symbol);

  // Kiểm tra điều kiện phần trăm trước
  const pctMatch = normalized.match(
    /(tang|giam|len|xuong)\s*(?:tren|hon|tu|>=)?\s*(\d+(?:[.,]\d+)?)\s*%/
  );
  if (pctMatch) {
    const dir = pctMatch[1];
    const pct = Number(pctMatch[2].replace(',', '.'));
    if (Number.isFinite(pct) && pct > 0 && pct <= 100) {
      const condition: AlertCondition =
        dir === 'giam' || dir === 'xuong' ? 'PERCENT_DOWN' : 'PERCENT_UP';
      return {
        symbol,
        condition,
        percentThreshold: pct,
        channel: normalized.includes('telegram') ? 'TELEGRAM' : undefined,
      };
    }
  }

  // Kiểm tra điều kiện giá mục tiêu
  const isBelow = /(duoi|thap hon|giam xuong|roi xuong|ve muc|<=|<)/.test(normalized);
  const condition: AlertCondition = isBelow ? 'BELOW' : 'ABOVE';

  // Hỗ trợ: "85 triệu", "85.5 tr", "125.000", "125000", "125k", "5000 usd"
  const priceMatch = normalized.match(
    /(?:duoi|tren|vuot|cham|dat|ve|muc|len|xuong|>=|<=|>|<)\s*(?:muc\s+|gia\s+)?(\d+(?:[.,]\d+)?)\s*(k|nghin|ngan|trieu|tr|d|dong|vnd|usd|\$)?/
  );
  if (!priceMatch) return null;

  const rawNumStr = priceMatch[1];
  const unitHint = priceMatch[2] || '';
  let numericVal: number;

  if (/^\d{1,3}\.\d{3}$/.test(rawNumStr) && assetType === 'COFFEE') {
    // 125.000 -> 125000 VNĐ/kg
    numericVal = Number(rawNumStr.replace(/\./g, ''));
  } else {
    numericVal = Number(rawNumStr.replace(',', '.'));
  }

  if (!Number.isFinite(numericVal) || numericVal <= 0) return null;

  if (assetType === 'COFFEE' && getPriceUnitForSymbol(symbol) === 'VND_PER_KG') {
    if (unitHint === 'k' || unitHint === 'nghin' || unitHint === 'ngan' || numericVal < 1000) {
      numericVal = Math.round(numericVal * 1000);
    }
  } else if (assetType === 'GOLD' && numericVal > 1_000_000) {
    // Người dùng gõ 85000000 -> quy về 85 triệu VNĐ/lượng
    numericVal = round2(numericVal / 1_000_000);
  }

  return {
    symbol,
    condition,
    targetPrice: numericVal,
    channel: normalized.includes('telegram') ? 'TELEGRAM' : undefined,
  };
}

/**
 * Bộ lập kế hoạch công cụ cục bộ (Local Agentic Planner) cho chế độ Local Fallback hoặc bổ sung công cụ khi không gọi được Gemini Function Calling.
 * Bảo toàn 100% hành vi chuẩn cho các câu hỏi thường ngày; kích hoạt công cụ chuyên sâu cho:
 * 1. Tạo/đặt cảnh báo giá 1 chạm (draft_price_alert)
 * 2. Mô phỏng kịch bản danh mục What-If (simulate_portfolio)
 * 3. Truy vấn lịch sử dài hạn 90d / 6m / 1y (get_price_history / compare_assets)
 * 4. Dự báo trung hạn 14 ngày / 30 ngày (run_prediction)
 */
export function detectLocalAgenticTools(
  message: string,
  ctx: ChatMarketContext
): PlannedLocalToolCall[] {
  const normalized = normalizeVietnameseText(message);
  const calls: PlannedLocalToolCall[] = [];

  // 1. Tạo cảnh báo giá qua ngôn ngữ tự nhiên
  const alertArgs = parseAlertDraftFromMessage(message, ctx);
  if (alertArgs) {
    calls.push({ name: 'draft_price_alert', args: alertArgs });
    return calls;
  }

  // 1.5. Phân tích tâm lý tin tức thị trường
  const asksSentiment =
    /(tam ly|sentiment|tich cuc hay tieu cuc|sac thai tin tuc|chi so tam ly)/.test(normalized) &&
    /(thi truong|tin tuc|vang|ca phe|coffee|gold|nhnn|tuan nay|hom nay)/.test(normalized);
  if (asksSentiment) {
    const hasGold = /(vang|sjc|doji|pnj|gold|nhnn)/.test(normalized);
    const hasCoffee = /(ca phe|cafe|coffee|robusta|arabica|tay nguyen)/.test(normalized);
    const category: 'ALL' | NewsCategory =
      hasCoffee && !hasGold ? 'COFFEE' : hasGold && !hasCoffee ? 'GOLD' : 'ALL';
    calls.push({
      name: 'analyze_market_sentiment',
      args: { category },
    });
    return calls;
  }

  // 2. Mô phỏng What-If danh mục
  const asksSimulation =
    /(mo phong|kich ban|what-if|what if|stress test|gia su|neu.*(tang|giam).*%)/.test(normalized) &&
    /(danh muc|tai san|portfolio|vang|ca phe|robusta|sjc|ty gia|usd)/.test(normalized);

  if (asksSimulation) {
    let goldShock = extractShockForKeyword(normalized, /vang|sjc|doji|pnj|xau/);
    let coffeeShock = extractShockForKeyword(normalized, /ca phe|cafe|coffee|robusta|arabica|tay nguyen|dak lak/);
    const fxShock = extractShockForKeyword(normalized, /ty gia|usd\/vnd|usd/);

    // Nếu người dùng chỉ nói chung "mô phỏng danh mục giảm 5%"
    if (goldShock === null && coffeeShock === null && fxShock === null) {
      const generic = normalized.match(/(tang|giam|\+|-)\s*(\d+(?:[.,]\d+)?)\s*%/);
      if (generic) {
        const val = Number(generic[2].replace(',', '.'));
        const signed = generic[1] === 'giam' || generic[1] === '-' ? -val : val;
        goldShock = signed;
        coffeeShock = signed;
      } else {
        goldShock = -5;
        coffeeShock = 5;
      }
    }

    calls.push({
      name: 'simulate_portfolio',
      args: {
        goldShockPercent: goldShock ?? 0,
        coffeeShockPercent: coffeeShock ?? 0,
        usdVndShockPercent: fxShock ?? 0,
      },
    });
    return calls;
  }

  // 3. Dự báo trung hạn 14 / 30 ngày
  const extPredDays = parseExtendedPredictionDays(normalized);
  if (extPredDays) {
    const symbol = detectTargetSymbol(message, ctx.targetSymbol || 'SJC_1L');
    calls.push({
      name: 'run_prediction',
      args: { symbol, days: extPredDays },
    });
    return calls;
  }

  // 4. Lịch sử dài hạn (90 ngày / 6 tháng / 1 năm) hoặc so sánh chéo khung dài hạn
  const extendedRange = parseRangeFromVietnamese(normalized);
  if (extendedRange) {
    const hasGold = /(vang|sjc|doji|pnj|btmc|gold|xau)/.test(normalized);
    const hasCoffee = /(ca phe|cafe|coffee|robusta|arabica|dak lak|tay nguyen)/.test(normalized);
    if (hasGold && hasCoffee && /(so sanh|vs|giua)/.test(normalized)) {
      calls.push({
        name: 'compare_assets',
        args: { symbols: ['SJC_1L', 'COFFEE_VN_AVG'], range: extendedRange },
      });
      return calls;
    }

    const symbol = detectTargetSymbol(message, ctx.targetSymbol || 'SJC_1L');
    calls.push({
      name: 'get_price_history',
      args: { symbol, range: extendedRange },
    });
    return calls;
  }

  return calls;
}
