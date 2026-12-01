import {
  ChatCitation,
  ChatHighlightMetric,
  ChatHistoryTurn,
  ChatProviderMode,
  ChatResponsePayload,
} from '@goldpulse/types';
import {
  ChatMarketContext,
  normalizeVietnameseText,
  serializeMarketContextForPrompt,
} from './chat-context';

export const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
const GEMINI_TIMEOUT_MS = 15_000;

export const CHAT_DISCLAIMER =
  'Thông tin từ trợ lý AI GoldPulse dựa trên dữ liệu thị trường thực tế và chỉ mang tính tham khảo, không phải lời khuyên đầu tư tài chính.';

export const DEFAULT_SUGGESTED_QUESTIONS = [
  'Giá vàng SJC, DOJI, PNJ hôm nay thế nào?',
  'Chênh lệch vàng SJC với thế giới là bao nhiêu?',
  'Phân tích xu hướng dự báo 5 ngày tới',
  'Tóm tắt tin tức chính sách NHNN mới nhất',
];

const SYSTEM_INSTRUCTION = [
  'Bạn là Trợ lý AI Tài chính của nền tảng GoldPulse (chuyên theo dõi giá vàng Việt Nam SJC, DOJI, PNJ, vàng thế giới XAU/USD, dự báo định lượng và tin tức chính sách NHNN).',
  'QUY TẮC BẮT BUỘC:',
  '1. Chỉ sử dụng số liệu giá, chỉ báo RSI/SMA, chênh lệch và tin tức có trong khối [DỮ LIỆU THỊ TRƯỜNG GOLDPULSE] được cung cấp. TUYỆT ĐỐI không tự bịa số liệu hoặc giá vàng mới.',
  '2. Trả lời bằng tiếng Việt rõ ràng, súc tích, chuyên nghiệp theo phong cách fintech, dùng gạch đầu dòng ngắn gọn dễ đọc (tối đa ~180 từ trừ khi người dùng yêu cầu phân tích sâu).',
  '3. Đơn vị giá vàng trong nước là "triệu VNĐ/lượng", vàng thế giới là "USD/oz". Luôn nêu rõ cả giá Mua vào và Bán ra khi báo giá.',
  '4. Không đưa ra cam kết lợi nhuận hay lời khuyên "chắc chắn nên mua/bán". Khi người dùng hỏi có nên mua/bán không, hãy trình bày khách quan dựa trên spread, chênh lệch nội-ngoại, RSI/SMA và nhấn mạnh đây là thông tin tham khảo.',
  '5. Nếu người dùng hỏi chủ đề hoàn toàn ngoài phạm vi vàng/tài chính hoặc dữ liệu không có trong hệ thống, hãy trả lời lịch sự và gợi ý các chủ đề GoldPulse hỗ trợ.',
].join('\n');

export type GeminiFetcher = (
  url: string,
  init: RequestInit
) => Promise<{
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
}>;

interface ChatIntentFlags {
  asksWorld: boolean;
  asksForecast: boolean;
  asksNews: boolean;
  asksAlert: boolean;
  asksPrice: boolean;
  asksSpread: boolean;
}

function detectIntentFlags(message: string): ChatIntentFlags {
  const n = normalizeVietnameseText(message);

  const asksWorld = /(the gioi|xau|usd|quoc te|noi ngoai|quy doi|premium|kitco)/.test(n);
  const asksForecast = /(du bao|xu huong|rsi|sma|ky thuat|holt|tuong lai|ngay toi|tuan toi|nen mua|nen ban|tich san|chot loi|tang hay giam)/.test(n);
  const asksNews = /(tin tuc|tin moi|chinh sach|nhnn|ngan hang nha nuoc|cafef|nghi dinh|dau thau|bao chi|su kien)/.test(n);
  const asksAlert = /(canh bao|alert|thong bao|email|nhac gia|dat muc)/.test(n);
  const asksSpread = /(spread|chenh lech mua ban|mua ban|chenh lech)/.test(n);
  const asksPrice = /(gia|sjc|doji|pnj|nhan|vang mieng|hom nay|bao nhieu|cao nhat|thap nhat|so sanh)/.test(n);

  return {
    asksWorld,
    asksForecast,
    asksNews,
    asksAlert,
    asksPrice,
    asksSpread,
  };
}

function formatTrendSignalLabel(signal: 'ACCUMULATE' | 'TAKE_PROFIT' | 'NEUTRAL'): string {
  if (signal === 'ACCUMULATE') return 'Tích sản / Theo dõi mua (ACCUMULATE)';
  if (signal === 'TAKE_PROFIT') return 'Thận trọng / Chốt lời (TAKE_PROFIT)';
  return 'Trung lập / Quan sát (NEUTRAL)';
}

/**
 * Chọn các chỉ số nổi bật (metric chips) phù hợp với câu hỏi để hiển thị trực quan trên UI
 */
export function buildHighlightMetrics(
  message: string,
  ctx: ChatMarketContext
): ChatHighlightMetric[] {
  const flags = detectIntentFlags(message);
  const metrics: ChatHighlightMetric[] = [];

  const targetItem =
    ctx.prices.find((p) => p.symbol === ctx.targetSymbol) ||
    ctx.prices.find((p) => p.symbol === 'SJC_1L') ||
    ctx.prices[0];

  if (targetItem && (flags.asksPrice || flags.asksSpread || (!flags.asksNews && !flags.asksAlert))) {
    metrics.push({
      label: `${targetItem.symbol} (Bán ra)`,
      value: `${targetItem.sellPrice.toFixed(2)} tr`,
      subtext: `Mua ${targetItem.buyPrice.toFixed(2)} | Spread ${targetItem.spread.toFixed(2)} tr`,
    });
  }

  if (ctx.worldGold && (flags.asksWorld || flags.asksSpread || (!flags.asksNews && !flags.asksAlert && metrics.length < 2))) {
    const sign = ctx.worldGold.premiumVnd > 0 ? '+' : '';
    metrics.push({
      label: 'Vàng TG quy đổi',
      value: `${ctx.worldGold.convertedVndPerTael.toFixed(2)} tr`,
      subtext: `Chênh SJC ${sign}${ctx.worldGold.premiumVnd.toFixed(2)} tr (${sign}${ctx.worldGold.premiumPercent.toFixed(1)}%)`,
    });
  }

  if (ctx.forecast && (flags.asksForecast || metrics.length < 2)) {
    const lastFc = ctx.forecast.forecastPoints[ctx.forecast.forecastPoints.length - 1];
    metrics.push({
      label: `Dự báo ${ctx.forecast.forecastDays}N (${ctx.forecast.symbol})`,
      value: lastFc ? `${lastFc.forecastPrice.toFixed(2)} tr` : `${ctx.forecast.currentPrice.toFixed(2)} tr`,
      subtext: `RSI ${ctx.forecast.indicators.rsi} · ${ctx.forecast.indicators.trendSignal}`,
    });
  }

  return metrics.slice(0, 3);
}

/**
 * Chọn trích dẫn tin tức liên quan khi người dùng hỏi về tin tức/chính sách hoặc tổng quan
 */
export function buildRelevantCitations(
  message: string,
  ctx: ChatMarketContext
): ChatCitation[] {
  const flags = detectIntentFlags(message);
  if (!flags.asksNews && (flags.asksPrice || flags.asksWorld || flags.asksForecast || flags.asksAlert)) {
    return [];
  }

  return ctx.news.slice(0, 3).map((item) => ({
    title: item.title,
    source: item.source,
    url: item.url,
    publishedAt:
      typeof item.publishedAt === 'string'
        ? item.publishedAt
        : item.publishedAt.toISOString(),
  }));
}

/**
 * Gợi ý các câu hỏi tiếp theo dựa trên ngữ cảnh hiện tại
 */
export function buildSuggestedQuestions(message: string, ctx: ChatMarketContext): string[] {
  const flags = detectIntentFlags(message);
  const suggestions: string[] = [];

  if (!flags.asksWorld) {
    suggestions.push('Chênh lệch vàng SJC và thế giới hiện tại?');
  }
  if (!flags.asksForecast) {
    suggestions.push(`Phân tích RSI và dự báo 5 ngày cho ${ctx.targetSymbol}`);
  }
  if (!flags.asksNews) {
    suggestions.push('Tóm tắt tin tức chính sách NHNN mới nhất');
  }
  if (!flags.asksPrice) {
    suggestions.push('So sánh giá SJC, DOJI và PNJ hôm nay');
  }
  if (!flags.asksAlert) {
    suggestions.push(
      ctx.user
        ? 'Xem các cảnh báo giá đang bật của tôi'
        : 'Làm sao để đặt cảnh báo giá vàng qua Email?'
    );
  }

  return suggestions.slice(0, 3);
}

/**
 * Bộ trả lời nội bộ (Deterministic Local Fallback) dùng dữ liệu thật từ DB GoldPulse
 * khi chưa cấu hình GEMINI_API_KEY hoặc khi Gemini API tạm lỗi/quá tải.
 */
export function generateLocalFallbackReply(
  message: string,
  ctx: ChatMarketContext
): string {
  const flags = detectIntentFlags(message);
  const parts: string[] = [];

  const targetItem =
    ctx.prices.find((p) => p.symbol === ctx.targetSymbol) ||
    ctx.prices.find((p) => p.symbol === 'SJC_1L') ||
    ctx.prices[0];

  // 1. Cảnh báo giá cá nhân
  if (flags.asksAlert) {
    if (ctx.user) {
      if (ctx.userAlerts.length > 0) {
        const lines = ctx.userAlerts.map(
          (a) =>
            `• **${a.symbol}**: Thông báo khi giá **${a.condition === 'ABOVE' ? 'vượt trên' : 'rơi xuống dưới'} ${a.targetPrice.toFixed(2)} triệu VNĐ/lượng**`
        );
        parts.push(`Các cảnh báo giá đang bật của bạn (${ctx.user.email}):\n${lines.join('\n')}`);
      } else {
        parts.push(
          `Tài khoản **${ctx.user.email}** hiện chưa có cảnh báo giá nào đang kích hoạt. Bạn có thể bấm nút **"Cảnh báo giá"** trên thanh điều hướng để tạo quy tắc nhận thông báo qua Email.`
        );
      }
    } else {
      parts.push(
        'Để thiết lập **Cảnh báo giá vàng qua Email** (tự động gửi khi giá vượt ngưỡng hoặc giảm dưới mức mục tiêu), bạn hãy đăng nhập tài khoản GoldPulse và bấm nút **"Cảnh báo giá"** ở góc trên bên phải.'
      );
    }
  }

  // 2. Giá vàng trong nước & Spread
  if (flags.asksPrice || (flags.asksSpread && !flags.asksWorld)) {
    if (ctx.prices.length > 0) {
      const normalized = normalizeVietnameseText(message);
      const asksComparison =
        normalized.includes('so sanh') ||
        normalized.includes('tat ca') ||
        (normalized.includes('sjc') && (normalized.includes('doji') || normalized.includes('pnj'))) ||
        (!normalized.includes('doji') && !normalized.includes('pnj') && !normalized.includes('nhan'));

      const selectedList = asksComparison
        ? ctx.prices.slice(0, 5)
        : [targetItem].filter((x): x is NonNullable<typeof x> => Boolean(x));

      const lines = selectedList.map((p) => {
        const deltaText =
          p.deltaSell === 0
            ? 'đi ngang'
            : `${p.deltaSell > 0 ? '+' : ''}${p.deltaSell.toFixed(2)} tr`;
        return `• **${p.name}** (${p.symbol}): Mua **${p.buyPrice.toFixed(2)}** — Bán **${p.sellPrice.toFixed(2)}** triệu VNĐ/lượng (Spread: ${p.spread.toFixed(2)} tr, biến động bán: ${deltaText})`;
      });
      parts.push(`**Giá vàng trong nước mới nhất trên GoldPulse:**\n${lines.join('\n')}`);
    } else {
      parts.push('Hiện hệ thống chưa có bản ghi giá vàng mới trong cơ sở dữ liệu.');
    }
  }

  // 3. Vàng thế giới & chênh lệch nội - ngoại
  if (flags.asksWorld) {
    if (ctx.worldGold) {
      const wg = ctx.worldGold;
      const sign = wg.premiumVnd > 0 ? '+' : '';
      const modeNote = wg.isLive ? 'dữ liệu trực tuyến' : 'dữ liệu tham chiếu ngoại tuyến';
      parts.push(
        `**Quy đổi Vàng Thế giới & Chênh lệch SJC** (${modeNote}):\n` +
          `• Giá **XAU/USD**: **${wg.xauUsdPrice.toFixed(2)} USD/oz** (tỷ giá USD/VND: ${wg.usdVndRate.toLocaleString('vi-VN')} đ)\n` +
          `• Quy đổi tương đương: **${wg.convertedVndPerTael.toFixed(2)} triệu VNĐ/lượng**\n` +
          `• Giá bán SJC 1L hiện tại: **${wg.sjcSellPrice.toFixed(2)} triệu VNĐ/lượng**\n` +
          `• Chênh lệch nội – ngoại: **${sign}${wg.premiumVnd.toFixed(2)} triệu VNĐ/lượng (${sign}${wg.premiumPercent.toFixed(2)}%)**`
      );
    } else {
      parts.push('Hiện chưa lấy được dữ liệu quy đổi vàng thế giới XAU/USD.');
    }
  }

  // 4. Dự báo định lượng & Chỉ báo kỹ thuật
  if (flags.asksForecast) {
    if (ctx.forecast) {
      const fc = ctx.forecast;
      const lastPoint = fc.forecastPoints[fc.forecastPoints.length - 1];
      const deltaForecast = lastPoint
        ? Math.round((lastPoint.forecastPrice - fc.currentPrice) * 100) / 100
        : 0;
      const deltaSign = deltaForecast > 0 ? '+' : '';

      parts.push(
        `**Phân tích định lượng & Dự báo ${fc.forecastDays} ngày (${fc.symbol}):**\n` +
          `• Giá hiện tại: **${fc.currentPrice.toFixed(2)} triệu VNĐ/lượng**` +
          (lastPoint
            ? ` → Dự báo Holt's Linear sau ${fc.forecastDays} ngày: **${lastPoint.forecastPrice.toFixed(2)} triệu** (${deltaSign}${deltaForecast.toFixed(2)} tr; vùng tin cậy 95%: ${lastPoint.lowerBound.toFixed(2)} – ${lastPoint.upperBound.toFixed(2)} tr)`
            : '') +
          `\n• Chỉ báo kỹ thuật: **RSI(14) = ${fc.indicators.rsi}** | **SMA-7 = ${fc.indicators.sma7.toFixed(2)}** | **SMA-20 = ${fc.indicators.sma20.toFixed(2)}** | Biến động: ${fc.indicators.volatility}%\n` +
          `• Tín hiệu tham khảo: **${formatTrendSignalLabel(fc.indicators.trendSignal)}** — ${fc.indicators.signalReason}`
      );
    } else {
      parts.push('Hiện chưa đủ chuỗi lịch sử giá để tính toán dự báo định lượng.');
    }
  }

  // 5. Tin tức & Chính sách
  if (flags.asksNews) {
    if (ctx.news.length > 0) {
      const newsLines = ctx.news.slice(0, 3).map((n, idx) => {
        const shortSummary = n.summary.length > 140 ? `${n.summary.slice(0, 137)}...` : n.summary;
        return `${idx + 1}. **[${n.source}] ${n.title}** — ${shortSummary}`;
      });
      parts.push(`**Tin tức chính sách & thị trường vàng mới nhất:**\n${newsLines.join('\n')}`);
    } else {
      parts.push('Hiện chưa có bản tin chính sách nào được cập nhật trong hệ thống.');
    }
  }

  // 6. Fallback tổng quan (lời chào hoặc câu hỏi chung)
  if (parts.length === 0) {
    const overviewLines: string[] = [
      'Xin chào! Tôi là **Trợ lý AI GoldPulse**. Dưới đây là tóm tắt nhanh thị trường hiện tại:',
    ];
    if (targetItem) {
      overviewLines.push(
        `• **${targetItem.name} (${targetItem.symbol})**: Mua **${targetItem.buyPrice.toFixed(2)}** — Bán **${targetItem.sellPrice.toFixed(2)}** triệu VNĐ/lượng (Spread: ${targetItem.spread.toFixed(2)} tr)`
      );
    }
    if (ctx.worldGold) {
      const sign = ctx.worldGold.premiumVnd > 0 ? '+' : '';
      overviewLines.push(
        `• **Vàng thế giới quy đổi**: **${ctx.worldGold.convertedVndPerTael.toFixed(2)} triệu VNĐ/lượng** (chênh SJC ${sign}${ctx.worldGold.premiumVnd.toFixed(2)} tr)`
      );
    }
    if (ctx.forecast) {
      overviewLines.push(
        `• **Tín hiệu kỹ thuật (${ctx.forecast.symbol})**: RSI(14) = **${ctx.forecast.indicators.rsi}** · **${formatTrendSignalLabel(ctx.forecast.indicators.trendSignal)}**`
      );
    }
    if (ctx.news[0]) {
      overviewLines.push(`• **Tin nổi bật [${ctx.news[0].source}]**: ${ctx.news[0].title}`);
    }
    overviewLines.push(
      '\nBạn có thể hỏi tôi về giá SJC/DOJI/PNJ, chênh lệch thế giới, dự báo xu hướng hoặc tin chính sách NHNN.'
    );
    parts.push(overviewLines.join('\n'));
  }

  return parts.join('\n\n');
}

interface GeminiCandidateResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
      }>;
    };
  }>;
  error?: {
    message?: string;
  };
}

/**
 * Gọi Google Gemini REST API (generateContent) với ngữ cảnh thị trường GoldPulse
 */
export async function callGeminiApi(params: {
  apiKey: string;
  model: string;
  message: string;
  history: ChatHistoryTurn[];
  marketContextText: string;
  fetcher?: GeminiFetcher;
  timeoutMs?: number;
}): Promise<string> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    params.model
  )}:generateContent?key=${encodeURIComponent(params.apiKey)}`;

  const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];

  for (const turn of params.history) {
    contents.push({
      role: turn.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: turn.content }],
    });
  }

  contents.push({
    role: 'user',
    parts: [
      {
        text: `[DỮ LIỆU THỊ TRƯỜNG GOLDPULSE HIỆN TẠI]\n${params.marketContextText}\n\n[CÂU HỎI CỦA NGƯỜI DÙNG]\n${params.message}`,
      },
    ],
  });

  const payload = {
    systemInstruction: {
      parts: [{ text: SYSTEM_INSTRUCTION }],
    },
    contents,
    generationConfig: {
      temperature: 0.3,
      topP: 0.9,
      maxOutputTokens: 700,
    },
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), params.timeoutMs ?? GEMINI_TIMEOUT_MS);

  try {
    const fetchFn: GeminiFetcher =
      params.fetcher ??
      (async (url, init) => {
        const res = await fetch(url, init);
        return {
          ok: res.ok,
          status: res.status,
          json: () => res.json(),
        };
      });

    const response = await fetchFn(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    const data = (await response.json()) as GeminiCandidateResponse;

    if (!response.ok) {
      const apiErr = data?.error?.message || `HTTP ${response.status}`;
      throw new Error(`Gemini API trả về lỗi: ${apiErr}`);
    }

    const replyText = data?.candidates?.[0]?.content?.parts
      ?.map((p) => p.text || '')
      .join('')
      .trim();

    if (!replyText) {
      throw new Error('Gemini API không trả về nội dung văn bản hợp lệ');
    }

    return replyText;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Điều phối tạo câu trả lời cho Trợ lý AI GoldPulse:
 * - Ưu tiên gọi Gemini API khi có GEMINI_API_KEY
 * - Tự động fallback sang bộ phân tích dữ liệu nội bộ (Local Fallback) nếu thiếu key hoặc Gemini lỗi
 */
export async function generateChatReply(
  input: {
    message: string;
    history?: ChatHistoryTurn[];
    context: ChatMarketContext;
  },
  options?: {
    apiKey?: string;
    model?: string;
    fetcher?: GeminiFetcher;
    timeoutMs?: number;
  }
): Promise<ChatResponsePayload> {
  const apiKey = (options?.apiKey !== undefined ? options.apiKey : process.env.GEMINI_API_KEY)?.trim() || '';
  const model = (options?.model || process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL).trim();
  const history = input.history ?? [];

  const metrics = buildHighlightMetrics(input.message, input.context);
  const citations = buildRelevantCitations(input.message, input.context);
  const suggestedQuestions = buildSuggestedQuestions(input.message, input.context);

  let mode: ChatProviderMode = 'local-fallback';
  let reply: string;

  if (apiKey) {
    try {
      const marketContextText = serializeMarketContextForPrompt(input.context);
      reply = await callGeminiApi({
        apiKey,
        model,
        message: input.message,
        history,
        marketContextText,
        fetcher: options?.fetcher,
        timeoutMs: options?.timeoutMs,
      });
      mode = 'gemini';
    } catch (error) {
      console.warn('[AI CHATBOX] Gemini API gặp lỗi, chuyển sang chế độ dữ liệu nội bộ:', error);
      reply = generateLocalFallbackReply(input.message, input.context);
      mode = 'local-fallback';
    }
  } else {
    reply = generateLocalFallbackReply(input.message, input.context);
    mode = 'local-fallback';
  }

  return {
    success: true,
    reply,
    mode,
    model: mode === 'gemini' ? model : 'goldpulse-local-v1',
    citations,
    metrics,
    suggestedQuestions,
    disclaimer: CHAT_DISCLAIMER,
    generatedAt: new Date().toISOString(),
  };
}
