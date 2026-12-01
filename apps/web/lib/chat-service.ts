import {
  ChatCitation,
  ChatHighlightMetric,
  ChatHistoryTurn,
  ChatModelTier,
  ChatProviderMode,
  ChatResponsePayload,
} from '@goldpulse/types';
import {
  ChatMarketContext,
  normalizeVietnameseText,
  serializeMarketContextForPrompt,
} from './chat-context';

export const DEFAULT_GEMINI_MODEL = 'gemini-4-carbon';
export const BALANCED_GEMINI_MODEL = 'gemini-4-neon';
export const DEFAULT_GEMINI_FALLBACK_MODELS = [
  'gemini-4-neon',
  'gemini-2.5-pro',
  'gemini-2.5-flash',
] as const;

const GEMINI_TIMEOUT_MS = 25_000;

export const CHAT_DISCLAIMER =
  'Thông tin từ trợ lý AI GoldPulse dựa trên dữ liệu thị trường thực tế và chỉ mang tính tham khảo, không phải lời khuyên đầu tư tài chính.';

export const DEFAULT_SUGGESTED_QUESTIONS = [
  'Giá vàng SJC, DOJI, PNJ hôm nay thế nào?',
  'Chênh lệch vàng SJC với thế giới là bao nhiêu?',
  'Phân tích xu hướng dự báo 5 ngày tới',
  'Tóm tắt tin tức chính sách NHNN mới nhất',
];

const SYSTEM_INSTRUCTION = [
  'Bạn là Chuyên gia Phân tích Tài chính AI của nền tảng GoldPulse (chuyên theo dõi giá vàng Việt Nam SJC, DOJI, PNJ, vàng thế giới XAU/USD, biến động 7 ngày, dự báo định lượng Holt\'s Linear/RSI/SMA và tin tức chính sách NHNN).',
  'QUY TẮC BẮT BUỘC:',
  '1. Chỉ sử dụng số liệu giá, biến động 7 ngày, chỉ báo RSI/SMA, chênh lệch và tin tức có trong khối [DỮ LIỆU THỊ TRƯỜNG GOLDPULSE] được cung cấp. TUYỆT ĐỐI không tự bịa số liệu hoặc giá vàng mới.',
  '2. Trả lời bằng tiếng Việt sắc sảo, có chiều sâu phân tích tài chính (kết nối hợp lý giữa spread mua-bán, chênh lệch nội-ngoại, xu hướng 7 ngày, RSI/SMA và bối cảnh tin NHNN), trình bày mạch lạc bằng gạch đầu dòng và chữ **in đậm** cho số liệu quan trọng.',
  '3. Đơn vị giá vàng trong nước là "triệu VNĐ/lượng", vàng thế giới là "USD/oz". Luôn nêu rõ cả giá Mua vào và Bán ra khi báo giá.',
  '4. Không đưa ra cam kết lợi nhuận hay lời khuyên "chắc chắn nên mua/bán". Khi người dùng hỏi có nên mua/bán không, hãy phân tích đa chiều rủi ro (spread, premium nội-ngoại, vùng RSI) và nhấn mạnh đây là thông tin tham khảo.',
  '5. QUY TẮC TRUNG THỰC KHI KHÔNG CÓ THÔNG TIN: Nếu câu hỏi nằm ngoài phạm vi vàng/GoldPulse (như Bitcoin, chứng khoán, thời tiết, giá hàng hóa khác, kiến thức đời sống...) HOẶC hỏi dữ liệu không tồn tại trong khối [DỮ LIỆU THỊ TRƯỜNG GOLDPULSE] (ví dụ: thương hiệu vàng khác như Bảo Tín Minh Châu/Phú Quý, giá lịch sử năm cũ không có trong dữ liệu), bạn BẮT BUỘC phải trả lời thẳng là "Tôi không biết / không có thông tin về nội dung này" và TUYỆT ĐỐI KHÔNG tự ý liệt kê bảng giá vàng không liên quan.',
].join('\n');

/**
 * Xây dựng danh sách model Gemini theo thứ tự ưu tiên từ mạnh nhất đến dự phòng
 * để tự động chuyển tiếp khi khóa API chưa mở quyền model frontier hoặc gặp 429/5xx.
 */
export function resolveGeminiModelChain(options?: {
  modelTier?: ChatModelTier;
  explicitModel?: string;
  envPrimaryModel?: string;
  envBalancedModel?: string;
  envFallbackModels?: string;
}): string[] {
  const tier: ChatModelTier = options?.modelTier ?? 'deep';
  const primaryFromEnv =
    tier === 'balanced'
      ? (options?.envBalancedModel ?? process.env.GEMINI_BALANCED_MODEL)?.trim()
      : (options?.envPrimaryModel ?? process.env.GEMINI_MODEL)?.trim();

  const defaultForTier = tier === 'balanced' ? BALANCED_GEMINI_MODEL : DEFAULT_GEMINI_MODEL;
  const primary = options?.explicitModel?.trim() || primaryFromEnv || defaultForTier;

  const customFallbacksRaw = (options?.envFallbackModels ?? process.env.GEMINI_FALLBACK_MODELS)?.trim();
  const fallbacks = customFallbacksRaw
    ? customFallbacksRaw
        .split(',')
        .map((m) => m.trim())
        .filter(Boolean)
    : [...DEFAULT_GEMINI_FALLBACK_MODELS];

  const uniqueChain: string[] = [];
  for (const candidate of [primary, ...fallbacks]) {
    if (candidate && !uniqueChain.includes(candidate)) {
      uniqueChain.push(candidate);
    }
  }
  return uniqueChain;
}

export type GeminiFetcher = (
  url: string,
  init: RequestInit
) => Promise<{
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
}>;

const UNSUPPORTED_GOLD_BRANDS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /(bao tin minh chau|\bbtmc\b)/, label: 'Bảo Tín Minh Châu' },
  { pattern: /(bao tin manh hai|\bbtmh\b)/, label: 'Bảo Tín Mạnh Hải' },
  { pattern: /phu quy/, label: 'Phú Quý' },
  { pattern: /mi hong/, label: 'Mi Hồng' },
  { pattern: /ngoc tham/, label: 'Ngọc Thẩm' },
  { pattern: /(sacombank|\bsbj\b)/, label: 'Sacombank (SBJ)' },
  { pattern: /eximbank/, label: 'Eximbank' },
  { pattern: /vietinbank/, label: 'VietinBank Gold' },
  { pattern: /vietcombank/, label: 'Vietcombank' },
];

const OFF_TOPIC_PATTERN =
  /(bitcoin|\bbtc\b|ethereum|\beth\b|crypto|tien ao|tien dien tu|\bcoin\b|binance|solana|usdt|chung khoan|co phieu|vnindex|vn-index|bat dong san|nha dat|thoi tiet|nhiet do|du bao mua|mua bao|bong da|world cup|ty so|the thao|xo so|vietlott|lo de|gia xang|xang dau|dau tho|iphone|samsung|dien thoai|xe may|\bo to\b|vinfast|kim cuong|\bxag\b|nau an|mon an|du lich|y te|thuoc men|benh vien|lap trinh|\bcode\b|python|javascript|phim anh|ca si|dien vien|thu do)/;

interface ChatIntentFlags {
  asksWorld: boolean;
  asksForecast: boolean;
  asksNews: boolean;
  asksAlert: boolean;
  asksPrice: boolean;
  asksSpread: boolean;
  asksGreeting: boolean;
  asksOverview: boolean;
  hasGoldEntity: boolean;
  hasTrackedBrand: boolean;
  hasOffTopic: boolean;
  unsupportedBrand: string | null;
  isOutOfScope: boolean;
}

function detectUnsupportedBrand(normalized: string, ctx?: ChatMarketContext): string | null {
  for (const item of UNSUPPORTED_GOLD_BRANDS) {
    if (item.pattern.test(normalized)) {
      // Nếu DB thực sự có nguồn này thì không coi là unsupported
      const existsInDb = ctx?.prices.some(
        (p) =>
          item.pattern.test(normalizeVietnameseText(p.source)) ||
          item.pattern.test(normalizeVietnameseText(p.name))
      );
      if (!existsInDb) {
        return item.label;
      }
    }
  }
  return null;
}

function detectIntentFlags(message: string, ctx?: ChatMarketContext): ChatIntentFlags {
  const n = normalizeVietnameseText(message);
  const lowerOriginal = message.toLowerCase();

  const hasOffTopic = OFF_TOPIC_PATTERN.test(n);
  const hasRingGoldKeyword =
    lowerOriginal.includes('nhẫn') ||
    /(vang nhan|nhan tron|nhan 9999|nhan 24k|sjc_nhan|doji_nhan)/.test(n);
  const hasTrackedBrand = /\b(sjc|doji|pnj|sjc_1l|sjc_nhan|doji_hn|doji_hcm|doji_nhan|pnj_24k|pnj_trangsuc)\b/.test(n);
  const unsupportedBrand = detectUnsupportedBrand(n, ctx);

  const hasGoldEntity =
    hasTrackedBrand ||
    hasRingGoldKeyword ||
    /(vang|gold|24k|9999|luong vang|chi vang|spread|xau|kitco|nhnn|ngan hang nha nuoc|cafef|goldpulse|\brsi\b|\bsma\b|holt|tich san|chot loi)/.test(n);

  const asksGreeting =
    !hasOffTopic &&
    !hasGoldEntity &&
    /^(xin chao|chao|hello|hi|hey|alo|ban la ai|ban lam duoc gi|ban co the giup gi|giup toi|huong dan)(\s|[?!.,]|$)/.test(n);

  const asksOverview =
    !hasOffTopic &&
    /(tom tat thi truong|tong quan thi truong|thi truong vang hom nay|tinh hinh vang hom nay)/.test(n);

  // Nếu chứa chủ đề ngoài lề và KHÔNG nhắc tới vàng/GoldPulse -> hoàn toàn ngoài phạm vi
  if (hasOffTopic && !hasGoldEntity) {
    return {
      asksWorld: false,
      asksForecast: false,
      asksNews: false,
      asksAlert: false,
      asksPrice: false,
      asksSpread: false,
      asksGreeting: false,
      asksOverview: false,
      hasGoldEntity: false,
      hasTrackedBrand: false,
      hasOffTopic: true,
      unsupportedBrand,
      isOutOfScope: true,
    };
  }

  const asksWorld =
    /(xau|kitco|noi ngoai|premium|vang the gioi|gia the gioi|the gioi quy doi)/.test(n) ||
    (/(the gioi|usd|quoc te|quy doi)/.test(n) && hasGoldEntity);

  const asksForecast =
    !hasOffTopic &&
    (/(rsi|sma|holt|tich san|chot loi)/.test(n) ||
      (/(du bao|xu huong|ky thuat|nen mua|nen ban|tang hay giam|ngay toi|tuan toi)/.test(n) &&
        (hasGoldEntity || /(du bao (gia|xu huong|\d+ ngay)|xu huong (\d+ ngay|thi truong|du bao))/.test(n))));

  const asksNews =
    !hasOffTopic &&
    (/(nhnn|ngan hang nha nuoc|cafef|dau thau|nghi dinh|chinh sach)/.test(n) ||
      (/(tin tuc|tin moi|bao chi)/.test(n) && (hasGoldEntity || /(chinh sach|nhnn|thi truong)/.test(n))));

  const asksAlert =
    !hasOffTopic &&
    (/(canh bao|alert|nhac gia|dat muc)/.test(n) ||
      (/(thong bao|email)/.test(n) && hasGoldEntity));

  const asksSpread =
    /(spread|chenh lech mua ban)/.test(n) || (/(chenh lech|mua ban)/.test(n) && hasGoldEntity);

  const asksPrice =
    !unsupportedBrand &&
    hasGoldEntity &&
    (hasTrackedBrand ||
      hasRingGoldKeyword ||
      /(gia vang|bang gia|vang mieng|hom nay|bao nhieu|cao nhat|thap nhat|so sanh|mua vao|ban ra)/.test(n));

  const hasAnyDomainIntent =
    asksWorld || asksForecast || asksNews || asksAlert || asksPrice || asksSpread || asksOverview;

  const isOutOfScope =
    (Boolean(unsupportedBrand) && !hasTrackedBrand) ||
    (!hasAnyDomainIntent && !asksGreeting);

  return {
    asksWorld,
    asksForecast,
    asksNews,
    asksAlert,
    asksPrice,
    asksSpread,
    asksGreeting,
    asksOverview,
    hasGoldEntity,
    hasTrackedBrand,
    hasOffTopic,
    unsupportedBrand,
    isOutOfScope,
  };
}

/**
 * Tạo phản hồi trung thực khi không có thông tin hoặc câu hỏi nằm ngoài phạm vi dữ liệu GoldPulse
 */
export function buildUnknownInfoReply(unsupportedBrand?: string | null): string {
  if (unsupportedBrand) {
    return (
      `Xin lỗi, tôi **không có thông tin** về giá vàng của **${unsupportedBrand}** trong hệ thống GoldPulse.\n\n` +
      `Hiện tại GoldPulse chỉ cập nhật dữ liệu thực từ **SJC**, **DOJI** và **PNJ**. Bạn có muốn kiểm tra giá của một trong các thương hiệu này không?`
    );
  }

  return (
    'Xin lỗi, tôi **không biết** hoặc **không có thông tin** về câu hỏi này vì nội dung nằm ngoài dữ liệu của hệ thống GoldPulse.\n\n' +
    'Tôi chỉ có thể trả lời chính xác dựa trên dữ liệu thực có trên GoldPulse như: giá vàng **SJC, DOJI, PNJ**, quy đổi vàng thế giới **XAU/USD**, biến động 7 ngày & dự báo **RSI/SMA**, tin tức chính sách **NHNN** và **cảnh báo giá cá nhân**.'
  );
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
  const flags = detectIntentFlags(message, ctx);
  if (flags.isOutOfScope || flags.asksGreeting) {
    return [];
  }

  const metrics: ChatHighlightMetric[] = [];

  const targetItem =
    ctx.prices.find((p) => p.symbol === ctx.targetSymbol) ||
    ctx.prices.find((p) => p.symbol === 'SJC_1L') ||
    ctx.prices[0];

  if (targetItem && (flags.asksPrice || flags.asksSpread || flags.asksOverview)) {
    metrics.push({
      label: `${targetItem.symbol} (Bán ra)`,
      value: `${targetItem.sellPrice.toFixed(2)} tr`,
      subtext: `Mua ${targetItem.buyPrice.toFixed(2)} | Spread ${targetItem.spread.toFixed(2)} tr`,
    });
  }

  if (ctx.worldGold && (flags.asksWorld || flags.asksSpread || flags.asksOverview)) {
    const sign = ctx.worldGold.premiumVnd > 0 ? '+' : '';
    metrics.push({
      label: 'Vàng TG quy đổi',
      value: `${ctx.worldGold.convertedVndPerTael.toFixed(2)} tr`,
      subtext: `Chênh SJC ${sign}${ctx.worldGold.premiumVnd.toFixed(2)} tr (${sign}${ctx.worldGold.premiumPercent.toFixed(1)}%)`,
    });
  }

  if (ctx.forecast && (flags.asksForecast || flags.asksOverview)) {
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
  const flags = detectIntentFlags(message, ctx);
  if (flags.isOutOfScope || flags.asksGreeting) {
    return [];
  }
  if (!flags.asksNews && !flags.asksOverview) {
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
  const flags = detectIntentFlags(message, ctx);
  const suggestions: string[] = [];

  if (flags.isOutOfScope || flags.asksGreeting) {
    return DEFAULT_SUGGESTED_QUESTIONS.slice(0, 3);
  }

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
  const flags = detectIntentFlags(message, ctx);

  // Nếu câu hỏi ngoài phạm vi hoặc hỏi thương hiệu không có trong DB -> trả lời thẳng là không biết/không có thông tin
  if (flags.isOutOfScope) {
    return buildUnknownInfoReply(flags.unsupportedBrand);
  }

  // Lời chào đơn thuần -> giới thiệu ngắn gọn, không tự ý đổ bảng giá
  if (flags.asksGreeting) {
    return (
      'Xin chào! Tôi là **Trợ lý AI GoldPulse**.\n\n' +
      'Bạn có thể hỏi tôi về giá vàng **SJC, DOJI, PNJ**, chênh lệch vàng thế giới **XAU/USD**, biến động 7 ngày, dự báo **RSI/SMA**, tin tức chính sách **NHNN** hoặc **cảnh báo giá** của bạn.'
    );
  }

  const parts: string[] = [];

  // Nếu người dùng hỏi trộn lẫn chủ đề ngoài lề cùng với vàng -> nói rõ phần không biết trước
  if (flags.hasOffTopic && flags.hasGoldEntity) {
    parts.push(
      'Tôi **không có thông tin** về các chủ đề nằm ngoài dữ liệu vàng của GoldPulse. Riêng với dữ liệu vàng có trong hệ thống:'
    );
  } else if (flags.unsupportedBrand && flags.hasTrackedBrand) {
    parts.push(
      `Tôi **không có thông tin** giá vàng của **${flags.unsupportedBrand}** trong hệ thống GoldPulse. Dưới đây là dữ liệu của thương hiệu đang được hỗ trợ:`
    );
  }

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

  // 6. Chỉ tóm tắt tổng quan khi người dùng thực sự hỏi tổng quan thị trường vàng
  if (parts.length === 0) {
    if (flags.asksOverview) {
      const overviewLines: string[] = ['**Tóm tắt nhanh thị trường vàng trên GoldPulse:**'];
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
      parts.push(overviewLines.join('\n'));
    } else {
      // Không khớp thông tin nào -> trả lời trung thực là không biết / không có thông tin
      return buildUnknownInfoReply(flags.unsupportedBrand);
    }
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
  maxOutputTokens?: number;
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
      temperature: 0.25,
      topP: 0.9,
      maxOutputTokens: params.maxOutputTokens ?? 1500,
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
 * - Ưu tiên gọi chuỗi model Gemini mạnh nhất (mặc định gemini-4-carbon -> gemini-4-neon -> gemini-2.5-pro -> gemini-2.5-flash)
 * - Tự động fallback sang bộ phân tích dữ liệu nội bộ (Local Fallback) nếu thiếu key hoặc tất cả model Gemini đều lỗi
 */
export async function generateChatReply(
  input: {
    message: string;
    history?: ChatHistoryTurn[];
    context: ChatMarketContext;
    modelTier?: ChatModelTier;
  },
  options?: {
    apiKey?: string;
    model?: string;
    fallbackModels?: string[];
    fetcher?: GeminiFetcher;
    timeoutMs?: number;
  }
): Promise<ChatResponsePayload> {
  const apiKey = (options?.apiKey !== undefined ? options.apiKey : process.env.GEMINI_API_KEY)?.trim() || '';
  const modelTier: ChatModelTier = input.modelTier ?? 'deep';
  const modelChain = options?.fallbackModels
    ? Array.from(
        new Set([
          options.model?.trim() || (modelTier === 'balanced' ? BALANCED_GEMINI_MODEL : DEFAULT_GEMINI_MODEL),
          ...options.fallbackModels.map((m) => m.trim()).filter(Boolean),
        ])
      )
    : resolveGeminiModelChain({
        modelTier,
        explicitModel: options?.model,
      });

  const maxOutputTokens = modelTier === 'balanced' ? 1000 : 1500;
  const history = input.history ?? [];
  const intentFlags = detectIntentFlags(input.message, input.context);

  const metrics = buildHighlightMetrics(input.message, input.context);
  const citations = buildRelevantCitations(input.message, input.context);
  const suggestedQuestions = buildSuggestedQuestions(input.message, input.context);

  // Chặn sớm các câu hỏi rõ ràng ngoài phạm vi dữ liệu GoldPulse hoặc thương hiệu không có trong DB:
  // Trả lời thẳng "không biết / không có thông tin", không tự động đổ bảng giá hay gọi LLM tốn token.
  const shouldShortCircuitUnknown =
    (Boolean(intentFlags.unsupportedBrand) && !intentFlags.hasTrackedBrand) ||
    (intentFlags.isOutOfScope && (intentFlags.hasOffTopic || history.length === 0));

  if (shouldShortCircuitUnknown) {
    return {
      success: true,
      reply: buildUnknownInfoReply(intentFlags.unsupportedBrand),
      mode: 'local-fallback',
      model: 'goldpulse-guard-v1',
      citations: [],
      metrics: [],
      suggestedQuestions,
      disclaimer: CHAT_DISCLAIMER,
      generatedAt: new Date().toISOString(),
    };
  }

  let mode: ChatProviderMode = 'local-fallback';
  let usedModel = 'goldpulse-local-v1';
  let reply = '';

  if (apiKey) {
    const marketContextText = serializeMarketContextForPrompt(input.context);

    for (const candidateModel of modelChain) {
      try {
        reply = await callGeminiApi({
          apiKey,
          model: candidateModel,
          message: input.message,
          history,
          marketContextText,
          maxOutputTokens,
          fetcher: options?.fetcher,
          timeoutMs: options?.timeoutMs,
        });
        mode = 'gemini';
        usedModel = candidateModel;
        break;
      } catch (error) {
        console.warn(
          `[AI CHATBOX] Model "${candidateModel}" gặp lỗi, thử model dự phòng tiếp theo:`,
          error
        );
      }
    }

    if (mode !== 'gemini') {
      reply = generateLocalFallbackReply(input.message, input.context);
    }
  } else {
    reply = generateLocalFallbackReply(input.message, input.context);
  }

  return {
    success: true,
    reply,
    mode,
    model: usedModel,
    citations,
    metrics,
    suggestedQuestions,
    disclaimer: CHAT_DISCLAIMER,
    generatedAt: new Date().toISOString(),
  };
}
