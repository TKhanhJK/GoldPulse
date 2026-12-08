import {
  ChatAlertDraftAction,
  ChatChartData,
  ChatCitation,
  ChatHighlightMetric,
  ChatHistoryTurn,
  ChatModelTier,
  ChatProviderMode,
  ChatResponsePayload,
  ChatStreamEvent,
  ChatToolCallTrace,
  ChatToolName,
  PriceHistoryPoint,
} from '@goldpulse/types';
import {
  ChatMarketContext,
  normalizeVietnameseText,
  serializeMarketContextForPrompt,
} from './chat-context';
import {
  ChatToolDependencies,
  detectLocalAgenticTools,
  executeChatTool,
  GEMINI_TOOL_DECLARATIONS,
  getToolDisplayLabel,
} from './chat-tools';
import { getPriceUnitForSymbol, isCoffeeSymbol } from './market-constants';
import { formatCoffeeDelta, formatCoffeePrice, formatPriceByUnit } from './formatters';
import { getQuantityUnitLabel } from './portfolio-math';
import {
  callGeminiInteractionsAgent,
  type InteractionsClientLike,
} from './gemini-interactions';

export const DEFAULT_GEMINI_MODEL = 'gemini-2.5-pro';
export const BALANCED_GEMINI_MODEL = 'gemini-2.5-flash';
export const DEFAULT_GEMINI_FALLBACK_MODELS = [
  'gemini-2.5-flash',
  'gemini-2.0-flash',
] as const;

const GEMINI_TIMEOUT_MS = 15_000;
const MAX_GEMINI_HISTORY_TURNS = 6;

export const CHAT_DISCLAIMER =
  'Thông tin từ trợ lý AI GoldPulse dựa trên dữ liệu thị trường thực tế và chỉ mang tính tham khảo, không phải lời khuyên đầu tư tài chính.';

export const DEFAULT_SUGGESTED_QUESTIONS = [
  'So sánh biến động 30 ngày giữa giá vàng SJC và cà phê Tây Nguyên',
  'Giá vàng SJC và PNJ hôm nay thế nào?',
  'Giá cà phê Đắk Lắk và Robusta London hôm nay?',
  'Danh mục tài sản của tôi đang lãi hay lỗ?',
];

const SYSTEM_INSTRUCTION = [
  'Bạn là Chuyên gia Phân tích Tài chính & Hàng hóa AI của nền tảng GoldPulse (chuyên theo dõi 3 mảng dữ liệu thực: (1) Giá vàng Việt Nam SJC, DOJI, PNJ, Bảo Tín Minh Châu khi có dữ liệu, vàng thế giới XAU/USD và tin tức NHNN; (2) Giá cà phê Việt Nam Tây Nguyên Đắk Lắk, Đắk Nông, Gia Lai, Lâm Đồng theo VNĐ/kg, sàn quốc tế Robusta London USD/tấn, Arabica New York USc/lb, dự báo AI Prediction Damped Holt / Walk-Forward và tin tức ngành cà phê; (3) Danh mục tài sản Vàng & Cà phê (Portfolio P&L quy đổi VNĐ) cùng Cảnh báo giá đa tài sản của người dùng).',
  'QUY TẮC BẮT BUỘC:',
  '1. Chỉ sử dụng số liệu giá, biến động 7/30 ngày, chỉ báo RSI/SMA, kết quả AI Prediction, danh mục tài sản, cảnh báo giá và tin tức có trong khối [DỮ LIỆU THỊ TRƯỜNG GOLDPULSE] được cung cấp. TUYỆT ĐỐI không tự bịa số liệu mới.',
  '2. Trả lời bằng tiếng Việt sắc sảo, có chiều sâu phân tích tài chính & hàng hóa, trình bày mạch lạc bằng gạch đầu dòng và chữ **in đậm** cho số liệu quan trọng.',
  '3. Đơn vị bắt buộc chuẩn xác: Vàng trong nước là "triệu VNĐ/lượng" (nêu rõ cả Mua vào và Bán ra; khi người dùng hỏi theo **1 chỉ**, bắt buộc quy đổi thêm `1 chỉ = giá 1 lượng / 10`), Vàng thế giới là "USD/oz"; Cà phê Tây Nguyên là "VNĐ/kg", Robusta London là "USD/tấn", Arabica New York là "USc/lb"; Danh mục tổng hợp quy đổi ra "VNĐ". Khi so sánh Vàng và Cà phê, phải so sánh theo tỷ lệ phần trăm (%) thay đổi chứ không so trực tiếp trị số thô khác đơn vị.',
  '4. Khi người dùng hỏi kiểm chứng ("đúng hay sai", "có phải ... không"), hãy kết luận trực tiếp ngay câu đầu (**Đúng / Sai / Không khớp với dữ liệu GoldPulse**), đối chiếu con số người dùng nêu với số liệu thực tế theo đúng đơn vị, và nêu rõ nếu thời điểm dữ liệu trong DB cũ hơn ngày người dùng hỏi.',
  '5. Không đưa ra cam kết lợi nhuận hay lời khuyên "chắc chắn nên mua/bán". Khi người dùng hỏi có nên mua/bán không, hãy phân tích đa chiều rủi ro và nhấn mạnh đây là thông tin tham khảo.',
  '6. SỬ DỤNG CÔNG CỤ AGENTIC (FUNCTION CALLING): Khi người dùng hỏi lịch sử dài hơn 30 ngày (90d/6m/1y), hãy gọi `get_price_history`; khi hỏi dự báo 14 hoặc 30 ngày hay dự báo cho mã cụ thể, hãy gọi `run_prediction`; khi so sánh đa tài sản/thương hiệu, hãy gọi `compare_assets`; khi yêu cầu mô phỏng kịch bản What-If (tăng/giảm %) lên danh mục, hãy gọi `simulate_portfolio`; khi yêu cầu đặt/tạo cảnh báo giá, hãy gọi `draft_price_alert` để dựng thẻ xác nhận 1 chạm cho người dùng; khi hỏi tâm lý tin tức, hãy gọi `analyze_market_sentiment`.',
  '7. QUY TẮC TRUNG THỰC KHI KHÔNG CÓ THÔNG TIN: Nếu câu hỏi nằm ngoài phạm vi Vàng, Cà phê & Danh mục tài sản trên GoldPulse (như Bitcoin, chứng khoán, thời tiết, xăng dầu, bất động sản, kiến thức đời sống...) HOẶC hỏi dữ liệu không tồn tại trong khối [DỮ LIỆU THỊ TRƯỜNG GOLDPULSE], bạn BẮT BUỘC phải trả lời thẳng là "Tôi không biết / không có thông tin về nội dung này" và TUYỆT ĐỐI KHÔNG tự ý liệt kê bảng giá không liên quan.',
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
  body?: ReadableStream<Uint8Array> | null;
}>;

/**
 * Xác định câu hỏi tra cứu nhanh (hỏi giá, đổi 1 chỉ, spread, chào hỏi, kiểm chứng ngắn)
 * không cần suy luận chuyên sâu hay gọi công cụ Agentic, để định tuyến sang model tốc độ cao (~1s).
 */
export function isFastLookupQuestion(
  message: string,
  plannedLocalToolsCount: number
): boolean {
  if (plannedLocalToolsCount > 0) return false;
  const n = normalizeVietnameseText(message);
  if (!n || n.length > 220) return false;

  const needsDeepReasoning =
    /(phan tich|du bao|xu huong|tai sao|vi sao|nguyen nhan|ly do|nen mua|nen ban|chien luoc|ke hoach|danh muc|tai san|lai lo|mo phong|what-if|so sanh|tong quan|tom tat|tin tuc|chinh sach|nhnn|rsi|sma|holt|30 ngay|lich su)/.test(
      n
    );
  if (needsDeepReasoning) return false;

  return /(gia vang|gia ca phe|1 chi|bao nhieu|hom nay|spread|chenh lech mua ban|sjc|doji|pnj|btmc|dak lak|robusta|arabica|dung hay sai|co phai|xin chao|chao|hello|hi)/.test(
    n
  );
}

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
  asksWhyGap: boolean;
  asksForecast: boolean;
  asksHistory30d: boolean;
  asksComparison: boolean;
  asksNews: boolean;
  asksAlert: boolean;
  asksPrice: boolean;
  asksSpread: boolean;
  asksGreeting: boolean;
  asksOverview: boolean;
  asksPortfolio: boolean;
  asksCrossMarket: boolean;
  hasGoldEntity: boolean;
  hasCoffeeEntity: boolean;
  isCoffeeContext: boolean;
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
    /(vang nhan|nhan tron|nhan 9999|nhan 24k|sjc_nhan|doji_nhan|btmc_nhan)/.test(n);
  const hasBtmcInDb = Boolean(
    ctx?.prices.some(
      (p) =>
        p.source.toUpperCase() === 'BTMC' ||
        p.symbol.toUpperCase().startsWith('BTMC_')
    )
  );
  const baseBrandMatch =
    /\b(sjc|doji|pnj|sjc_1l|sjc_nhan|doji_hn|doji_hcm|doji_nhan|pnj_24k|pnj_trangsuc)\b/.test(n);
  const btmcBrandMatch =
    hasBtmcInDb && /(bao tin minh chau|\bbtmc\b|btmc_sjc|btmc_nhan)/.test(n);
  const hasTrackedBrand = baseBrandMatch || btmcBrandMatch;
  const unsupportedBrand = detectUnsupportedBrand(n, ctx);

  const hasCoffeeEntity =
    /(ca phe|\bcafe\b|\bcoffee\b|robusta|arabica|dak lak|daklak|dak nong|daknong|gia lai|gialai|lam dong|lamdong|tay nguyen|vicofa|san london|san new york|coffee_)/.test(
      n
    );

  const hasGoldEntity =
    hasTrackedBrand ||
    hasRingGoldKeyword ||
    /(vang|gold|24k|9999|luong vang|chi vang|spread|xau|kitco|nhnn|ngan hang nha nuoc|cafef|goldpulse|\brsi\b|\bsma\b|holt|tich san|chot loi)/.test(n);

  const asksPortfolio =
    !hasOffTopic &&
    /(danh muc|tai san|lai lo|loi lo|lai hay lo|portfolio|lo vang|lo ca phe|dang nam giu|so huu|gia von|ty trong)/.test(
      n
    );

  const isCoffeeContext =
    hasCoffeeEntity ||
    (!hasGoldEntity &&
      !asksPortfolio &&
      Boolean(
        ctx &&
          (ctx.scope === 'COFFEE' ||
            (ctx.scope !== 'GOLD' && ctx.scope !== 'ALL' && isCoffeeSymbol(ctx.targetSymbol)))
      ));
  const hasMarketEntity = hasGoldEntity || hasCoffeeEntity;

  const asksGreeting =
    !hasOffTopic &&
    !hasMarketEntity &&
    !asksPortfolio &&
    /^(xin chao|chao|hello|hi|hey|alo|ban la ai|ban lam duoc gi|ban co the giup gi|giup toi|huong dan)(\s|[?!.,]|$)/.test(n);

  const asksOverview =
    !hasOffTopic &&
    /(tom tat thi truong|tong quan thi truong|thi truong hom nay|tinh hinh thi truong|thi truong vang hom nay|tinh hinh vang hom nay|thi truong ca phe hom nay|tinh hinh ca phe hom nay|vang va ca phe|ca phe va vang)/.test(
      n
    );

  // Nếu chứa chủ đề ngoài lề và KHÔNG nhắc tới vàng/cà phê/danh mục/GoldPulse -> hoàn toàn ngoài phạm vi
  if (hasOffTopic && !hasMarketEntity && !asksPortfolio) {
    return {
      asksWorld: false,
      asksWhyGap: false,
      asksForecast: false,
      asksHistory30d: false,
      asksComparison: false,
      asksNews: false,
      asksAlert: false,
      asksPrice: false,
      asksSpread: false,
      asksGreeting: false,
      asksOverview: false,
      asksPortfolio: false,
      asksCrossMarket: false,
      hasGoldEntity: false,
      hasCoffeeEntity: false,
      isCoffeeContext: false,
      hasTrackedBrand: false,
      hasOffTopic: true,
      unsupportedBrand,
      isOutOfScope: true,
    };
  }

  const asksWorld =
    /(xau|kitco|noi ngoai|premium|vang the gioi|gia the gioi|the gioi quy doi|robusta|arabica|san london|san new york|\bice\b)/.test(n) ||
    (/(the gioi|usd|quoc te|quy doi)/.test(n) && hasMarketEntity);

  const asksWhyGap =
    !hasOffTopic &&
    asksWorld &&
    /(tai sao|vi sao|nguyen nhan|ly do)/.test(n);

  const asksHistory30d =
    !hasOffTopic &&
    (/(30 ngay|1 thang|thang qua|lich su gia|bien dong.*(ngay|thang|tuan)|trong \d+ ngay qua)/.test(n) &&
      (hasMarketEntity || /(30 ngay|thang qua|bien dong gia (vang|ca phe)|lich su gia (vang|ca phe))/.test(n)));

  const mentionedBrandsCount = [
    /\bsjc\b/.test(n),
    /\bdoji\b/.test(n),
    /\bpnj\b/.test(n),
    btmcBrandMatch,
  ].filter(Boolean).length;

  const mentionedCoffeeRegionsCount = [
    /(dak lak|daklak)/.test(n),
    /(dak nong|daknong)/.test(n),
    /(gia lai|gialai)/.test(n),
    /(lam dong|lamdong)/.test(n),
    /robusta/.test(n),
    /arabica/.test(n),
  ].filter(Boolean).length;

  const asksComparison =
    !hasOffTopic &&
    hasMarketEntity &&
    (mentionedBrandsCount >= 2 ||
      mentionedCoffeeRegionsCount >= 2 ||
      (/so sanh/.test(n) && (!asksWorld || hasCoffeeEntity)));

  const asksForecast =
    !hasOffTopic &&
    (/(rsi|sma|holt|tich san|chot loi)/.test(n) ||
      (/(du bao|xu huong|ky thuat|nen mua|nen ban|tang hay giam|ngay toi|tuan toi)/.test(n) &&
        (hasMarketEntity || /(du bao (gia|xu huong|\d+ ngay)|xu huong (\d+ ngay|thi truong|du bao))/.test(n))));

  const asksNews =
    !hasOffTopic &&
    (/(nhnn|ngan hang nha nuoc|cafef|dau thau|nghi dinh|chinh sach|vicofa|xuat khau ca phe|mua vu)/.test(n) ||
      (/(tin tuc|tin moi|bao chi)/.test(n) && (hasMarketEntity || /(chinh sach|nhnn|thi truong)/.test(n))));

  const asksAlert =
    !hasOffTopic &&
    (/(canh bao|alert|nhac gia|dat muc)/.test(n) ||
      (/(thong bao|email)/.test(n) && hasMarketEntity));

  const asksSpread =
    /(spread|chenh lech mua ban)/.test(n) || (/(chenh lech|mua ban)/.test(n) && hasGoldEntity);

  const asksPrice =
    !unsupportedBrand &&
    !asksWhyGap &&
    !asksHistory30d &&
    (hasMarketEntity || isCoffeeContext) &&
    (hasTrackedBrand ||
      hasRingGoldKeyword ||
      hasCoffeeEntity ||
      asksComparison ||
      /(gia vang|gia ca phe|bang gia|vang mieng|hom nay|bao nhieu|cao nhat|thap nhat|so sanh|mua vao|ban ra)/.test(n));

  const hasBothAssetsData = Boolean(
    ctx && ctx.prices.length > 0 && ctx.coffeePrices && ctx.coffeePrices.length > 0
  );

  const asksCrossMarket =
    !hasOffTopic &&
    ((hasGoldEntity && hasCoffeeEntity) ||
      (ctx?.scope === 'ALL' &&
        hasBothAssetsData &&
        !hasGoldEntity &&
        !hasCoffeeEntity &&
        !asksPortfolio &&
        !asksGreeting &&
        (asksOverview || asksHistory30d || asksForecast || asksComparison)));

  const hasAnyDomainIntent =
    asksWorld ||
    asksWhyGap ||
    asksForecast ||
    asksHistory30d ||
    asksComparison ||
    asksNews ||
    asksAlert ||
    asksPrice ||
    asksSpread ||
    asksOverview ||
    asksPortfolio ||
    asksCrossMarket;

  const isOutOfScope =
    (Boolean(unsupportedBrand) && !hasTrackedBrand && !hasCoffeeEntity) ||
    (!hasAnyDomainIntent && !asksGreeting);

  return {
    asksWorld,
    asksWhyGap,
    asksForecast,
    asksHistory30d,
    asksComparison,
    asksNews,
    asksAlert,
    asksPrice,
    asksSpread,
    asksGreeting,
    asksOverview,
    asksPortfolio,
    asksCrossMarket,
    hasGoldEntity,
    hasCoffeeEntity,
    isCoffeeContext,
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
      `Hiện tại GoldPulse chỉ cập nhật dữ liệu thực từ **SJC**, **DOJI** và **PNJ** (bên cạnh thị trường **Cà phê Tây Nguyên / ICE**). Bạn có muốn kiểm tra giá của một trong các sản phẩm này không?`
    );
  }

  return (
    'Xin lỗi, tôi **không biết** hoặc **không có thông tin** về câu hỏi này vì nội dung nằm ngoài dữ liệu của hệ thống GoldPulse.\n\n' +
    'Tôi chỉ có thể trả lời chính xác dựa trên dữ liệu thực có trên GoldPulse như: giá vàng **SJC, DOJI, PNJ** & thế giới **XAU/USD**, giá cà phê **Tây Nguyên** (VNĐ/kg) & sàn **Robusta London / Arabica NY**, dự báo **AI Prediction**, tin tức **NHNN / Cà phê**, **danh mục tài sản (Lãi/Lỗ)** và **cảnh báo giá cá nhân**.'
  );
}

function formatTrendSignalLabel(signal: 'ACCUMULATE' | 'TAKE_PROFIT' | 'NEUTRAL'): string {
  if (signal === 'ACCUMULATE') return 'Tích sản / Theo dõi mua (ACCUMULATE)';
  if (signal === 'TAKE_PROFIT') return 'Thận trọng / Chốt lời (TAKE_PROFIT)';
  return 'Trung lập / Quan sát (NEUTRAL)';
}

function formatPredictionTrendLabel(trend: 'UP' | 'DOWN' | 'SIDEWAYS'): string {
  if (trend === 'UP') return 'Tăng (UP)';
  if (trend === 'DOWN') return 'Giảm (DOWN)';
  return 'Đi ngang (SIDEWAYS)';
}

function formatShortDateLabel(isoOrDate: string): string {
  const datePart = isoOrDate.slice(0, 10);
  const parts = datePart.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}`;
  }
  return datePart;
}

export interface FactCheckClaim {
  min: number;
  max: number;
  unit: 'CHI' | 'TAEL';
}

export function detectGoldUnitPreference(message: string): 'CHI' | 'TAEL' {
  const n = normalizeVietnameseText(message);
  if (/(1 chi|mot chi|\/chi|dong\/chi|trieu\/chi|gia chi|moi chi|chi vang)/.test(n)) {
    return 'CHI';
  }
  return 'TAEL';
}

export function detectFactCheckClaim(message: string): FactCheckClaim | null {
  const n = normalizeVietnameseText(message);
  const asksFactCheck =
    /(dung hay sai|co dung khong|co phai.*khong|that khong|chinh xac khong|co that khong|dung khong)/.test(
      n
    );
  if (!asksFactCheck) return null;

  const unit = detectGoldUnitPreference(message);

  // Tìm khoảng số kiểu "13,28 - 13,80 triệu" hoặc "13.28 – 13.80 tr"
  const rangeMatch = message.match(
    /(\d{1,3}(?:[.,]\d{1,2})?)\s*(?:[-–—~]|đến|tới)\s*(\d{1,3}(?:[.,]\d{1,2})?)\s*(?:triệu|trieu|tr)/i
  );
  if (rangeMatch) {
    const a = Number(rangeMatch[1].replace(',', '.'));
    const b = Number(rangeMatch[2].replace(',', '.'));
    if (Number.isFinite(a) && Number.isFinite(b) && a > 0 && b > 0) {
      return { min: Math.min(a, b), max: Math.max(a, b), unit };
    }
  }

  const singleMatch = message.match(/(\d{1,3}(?:[.,]\d{1,2})?)\s*(?:triệu|trieu|tr)/i);
  if (singleMatch) {
    const v = Number(singleMatch[1].replace(',', '.'));
    if (Number.isFinite(v) && v > 0) {
      return { min: v, max: v, unit };
    }
  }

  return null;
}

function selectMentionedGoldProducts(message: string, ctx: ChatMarketContext) {
  const n = normalizeVietnameseText(message);
  const asksSjcBar = /(vang mieng|sjc_1l|mieng sjc)/.test(n);
  const asksRing = /(vang nhan|nhan 9999|nhan tron|sjc_nhan|doji_nhan)/.test(n);
  const asksDoji = /\bdoji\b/.test(n);
  const asksPnj = /\bpnj\b/.test(n);
  const asksBtmc = /(bao tin minh chau|\bbtmc\b)/.test(n);

  const picked: ChatMarketContext['prices'] = [];
  const pushUnique = (item: ChatMarketContext['prices'][number] | undefined) => {
    if (item && !picked.some((p) => p.symbol === item.symbol)) {
      picked.push(item);
    }
  };

  if (asksSjcBar) {
    pushUnique(ctx.prices.find((p) => p.symbol === 'SJC_1L'));
  }
  if (asksRing) {
    pushUnique(ctx.prices.find((p) => p.symbol === 'SJC_NHAN'));
    if (asksDoji) pushUnique(ctx.prices.find((p) => p.symbol === 'DOJI_NHAN'));
    if (asksPnj) pushUnique(ctx.prices.find((p) => p.symbol === 'PNJ_24K'));
  }
  if (asksDoji) {
    pushUnique(ctx.prices.find((p) => p.symbol === 'DOJI_HN') || ctx.prices.find((p) => p.source.toUpperCase() === 'DOJI'));
  }
  if (asksPnj) {
    pushUnique(ctx.prices.find((p) => p.symbol === 'PNJ_24K') || ctx.prices.find((p) => p.source.toUpperCase() === 'PNJ'));
  }
  if (asksBtmc) {
    pushUnique(ctx.prices.find((p) => p.source.toUpperCase() === 'BTMC'));
  }

  return picked;
}

export function buildStalenessNotice(message: string, updatedAt: string): string | null {
  const dbDate = new Date(updatedAt);
  if (Number.isNaN(dbDate.getTime())) return null;

  const dbDayIso = dbDate.toISOString().slice(0, 10);
  const dbDayVn = `${dbDayIso.slice(8, 10)}/${dbDayIso.slice(5, 7)}/${dbDayIso.slice(0, 4)}`;

  // Kiểm tra ngày tường minh người dùng hỏi (VD: 08/12/2026)
  const explicitDateMatch = message.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (explicitDateMatch) {
    const askedDay = explicitDateMatch[1].padStart(2, '0');
    const askedMonth = explicitDateMatch[2].padStart(2, '0');
    const askedYear = explicitDateMatch[3];
    const askedIso = `${askedYear}-${askedMonth}-${askedDay}`;
    if (askedIso !== dbDayIso) {
      return `⚠️ **Lưu ý độ mới dữ liệu**: Bản ghi giá mới nhất hiện có trong GoldPulse DB là ngày **${dbDayVn}** (chưa có phiên ngày **${askedDay}/${askedMonth}/${askedYear}**). Bạn hãy bấm **Làm mới** trên Dashboard hoặc kích hoạt Crawler tại **/admin** để cập nhật bảng giá hôm nay.`;
    }
  }

  return null;
}

function selectComparisonPrices(message: string, ctx: ChatMarketContext) {
  const n = normalizeVietnameseText(message);
  const wantsSjc = /\bsjc\b/.test(n);
  const wantsDoji = /\bdoji\b/.test(n);
  const wantsPnj = /\bpnj\b/.test(n);
  const wantsBtmc = /(bao tin minh chau|\bbtmc\b)/.test(n);

  const requestedBrands: string[] = [];
  if (wantsSjc) requestedBrands.push('SJC');
  if (wantsDoji) requestedBrands.push('DOJI');
  if (wantsPnj) requestedBrands.push('PNJ');
  if (wantsBtmc) requestedBrands.push('BTMC');

  if (requestedBrands.length >= 2) {
    const picked = requestedBrands
      .map((brand) => {
        if (brand === 'SJC') {
          return (
            ctx.prices.find((p) => p.symbol === 'SJC_1L') ||
            ctx.prices.find((p) => p.source.toUpperCase() === 'SJC')
          );
        }
        if (brand === 'DOJI') {
          return (
            ctx.prices.find((p) => p.symbol === 'DOJI_HN') ||
            ctx.prices.find((p) => p.source.toUpperCase() === 'DOJI')
          );
        }
        if (brand === 'PNJ') {
          return (
            ctx.prices.find((p) => p.symbol === 'PNJ_24K') ||
            ctx.prices.find((p) => p.source.toUpperCase() === 'PNJ')
          );
        }
        return (
          ctx.prices.find((p) => p.symbol === 'BTMC_SJC') ||
          ctx.prices.find((p) => p.source.toUpperCase() === 'BTMC')
        );
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    if (picked.length >= 2) {
      return picked;
    }
  }

  return ctx.prices.slice(0, 5);
}

function formatAlertRuleForChat(a: ChatMarketContext['userAlerts'][number]): string {
  if (a.condition === 'PERCENT_UP') {
    return `tăng ≥ ${a.percentThreshold ?? 0}%`;
  }
  if (a.condition === 'PERCENT_DOWN') {
    return `giảm ≥ ${a.percentThreshold ?? 0}%`;
  }
  const unit = a.unit ?? getPriceUnitForSymbol(a.symbol);
  const dirLabel = a.condition === 'ABOVE' ? 'vượt trên' : 'rơi xuống dưới';
  if (unit === 'MILLION_VND_PER_TAEL') {
    return `${dirLabel} ${a.targetPrice.toFixed(2)} triệu VNĐ/lượng`;
  }
  return `${dirLabel} ${formatPriceByUnit(a.targetPrice, unit, 'vi')}`;
}

function buildNormalizedCrossAssetChart(
  goldPoints?: PriceHistoryPoint[],
  coffeePoints?: PriceHistoryPoint[]
): ChatChartData | undefined {
  if (!goldPoints || goldPoints.length < 2 || !coffeePoints || coffeePoints.length < 2) {
    return undefined;
  }

  const goldSlice = goldPoints.slice(-30);
  const coffeeSlice = coffeePoints.slice(-30);

  const goldByDay = new Map<string, number>();
  for (const pt of goldSlice) {
    if (pt.sellPrice > 0) {
      goldByDay.set(pt.timestamp.slice(0, 10), pt.sellPrice);
    }
  }
  const coffeeByDay = new Map<string, number>();
  for (const pt of coffeeSlice) {
    if (pt.sellPrice > 0) {
      coffeeByDay.set(pt.timestamp.slice(0, 10), pt.sellPrice);
    }
  }

  const commonDays = Array.from(goldByDay.keys())
    .filter((day) => coffeeByDay.has(day))
    .sort();

  const chartPoints: ChatChartData['data'] = [];

  if (commonDays.length >= 2) {
    const goldBase = goldByDay.get(commonDays[0])!;
    const coffeeBase = coffeeByDay.get(commonDays[0])!;
    for (const day of commonDays) {
      const g = goldByDay.get(day)!;
      const c = coffeeByDay.get(day)!;
      chartPoints.push({
        label: formatShortDateLabel(day),
        value: Math.round(((g - goldBase) / goldBase) * 10000) / 100,
        secondaryValue: Math.round(((c - coffeeBase) / coffeeBase) * 10000) / 100,
      });
    }
  } else {
    const count = Math.min(goldSlice.length, coffeeSlice.length);
    if (count < 2) return undefined;
    const gAligned = goldSlice.slice(-count);
    const cAligned = coffeeSlice.slice(-count);
    const goldBase = gAligned[0].sellPrice;
    const coffeeBase = cAligned[0].sellPrice;
    if (goldBase <= 0 || coffeeBase <= 0) return undefined;
    for (let i = 0; i < count; i++) {
      chartPoints.push({
        label: formatShortDateLabel(gAligned[i].timestamp),
        value: Math.round(((gAligned[i].sellPrice - goldBase) / goldBase) * 10000) / 100,
        secondaryValue:
          Math.round(((cAligned[i].sellPrice - coffeeBase) / coffeeBase) * 10000) / 100,
      });
    }
  }

  if (chartPoints.length < 2) return undefined;

  return {
    type: 'cross_asset_comparison',
    assetTheme: 'mixed',
    title: `So sánh biến động (%) Vàng SJC vs Cà phê Tây Nguyên (${chartPoints.length} phiên)`,
    unit: '%',
    primaryLabel: 'Vàng SJC (%)',
    secondaryLabel: 'Cà phê TN (%)',
    data: chartPoints,
  };
}

function buildPortfolioReplySection(ctx: ChatMarketContext): string {
  if (!ctx.user) {
    return (
      'Bạn chưa đăng nhập tài khoản GoldPulse nên tôi chưa thể đọc danh mục lưu trên máy chủ.\n\n' +
      '• Bạn hãy **đăng nhập** hoặc mở trang **Danh Mục (/portfolio)** để dùng thử **Chế độ Khách** (lưu trên trình duyệt) và đồng bộ toàn bộ lô **Vàng & Cà phê** vào tài khoản.'
    );
  }

  const pf = ctx.portfolio;
  if (!pf || pf.holdingsCount === 0) {
    return (
      `Tài khoản **${ctx.user.email}** hiện chưa có lô Vàng hoặc Cà phê nào trong danh mục.\n\n` +
      '• Bạn hãy mở trang **Danh Mục (/portfolio)** để thêm lô đầu tiên và theo dõi lãi/lỗ tạm tính theo giá thị trường thực tế.'
    );
  }

  const totalSign = pf.totalPnlVnd >= 0 ? '+' : '';
  const statusLabel = pf.totalPnlVnd >= 0 ? 'đang có LÃI tạm tính' : 'đang tạm LỖ';
  const lines = [
    `**Tổng hợp Danh mục Tài sản của bạn (${ctx.user.email} — ${pf.holdingsCount} lô):**`,
    `• Trạng thái: Danh mục ${statusLabel} **${totalSign}${Math.round(pf.totalPnlVnd).toLocaleString('vi-VN')} ₫** (**${totalSign}${pf.totalPnlPercent.toFixed(2)}%**).`,
    `• Tổng giá trị hiện tại: **${Math.round(pf.totalValueVnd).toLocaleString('vi-VN')} ₫** | Tổng giá vốn: **${Math.round(pf.totalCostVnd).toLocaleString('vi-VN')} ₫**.`,
    `• Tỷ trọng phân bổ: **Vàng ${pf.goldAllocationPercent.toFixed(1)}%** (${Math.round(pf.goldValueVnd).toLocaleString('vi-VN')} ₫) · **Cà phê ${pf.coffeeAllocationPercent.toFixed(1)}%** (${Math.round(pf.coffeeValueVnd).toLocaleString('vi-VN')} ₫).`,
  ];

  const topLots = pf.holdings.slice(0, 5);
  if (topLots.length > 0) {
    lines.push('**Chi tiết từng lô nắm giữ:**');
    for (const item of topLots) {
      const sign = item.pnlVnd >= 0 ? '+' : '';
      const qtyUnit = getQuantityUnitLabel(item.quantityUnit, 'vi');
      lines.push(
        `• **${item.symbol}** (${item.quantity} ${qtyUnit}): Vốn ${formatPriceByUnit(item.avgBuyPrice, item.priceUnit, 'vi')} → Định giá ${formatPriceByUnit(item.currentPrice, item.priceUnit, 'vi')} | **${sign}${Math.round(item.pnlVnd).toLocaleString('vi-VN')} ₫ (${sign}${item.pnlPercent.toFixed(2)}%)**`
      );
    }
  }

  lines.push(
    '*Ghi chú định giá: Vàng được tính theo giá **Mua vào** thực tế của nhà vàng (đã trừ spread); Cà phê tính theo giá thị trường quy đổi VNĐ.*'
  );

  return lines.join('\n');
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

  if (flags.asksPortfolio && ctx.portfolio && ctx.portfolio.holdingsCount > 0) {
    const pf = ctx.portfolio;
    const sign = pf.totalPnlVnd >= 0 ? '+' : '';
    metrics.push({
      label: `Tổng tài sản (${pf.holdingsCount} lô)`,
      value: `${Math.round(pf.totalValueVnd).toLocaleString('vi-VN')} ₫`,
      subtext: `Vốn: ${Math.round(pf.totalCostVnd).toLocaleString('vi-VN')} ₫`,
    });
    metrics.push({
      label: 'Lãi / Lỗ tạm tính',
      value: `${sign}${Math.round(pf.totalPnlVnd).toLocaleString('vi-VN')} ₫`,
      subtext: `${sign}${pf.totalPnlPercent.toFixed(2)}% · Vàng ${pf.goldAllocationPercent.toFixed(0)}% / Cà phê ${pf.coffeeAllocationPercent.toFixed(0)}%`,
    });
    return metrics.slice(0, 3);
  }

  if (flags.asksCrossMarket) {
    const sjc = ctx.prices.find((p) => p.symbol === 'SJC_1L') || ctx.prices[0];
    const coffeeList = ctx.coffeePrices ?? [];
    const vnCoffee =
      coffeeList.find((c) => c.symbol === 'COFFEE_VN_AVG') ||
      coffeeList.find((c) => c.symbol === 'COFFEE_DAK_LAK') ||
      coffeeList[0];

    if (flags.asksHistory30d && (ctx.trend30d || ctx.coffeeTrend30d)) {
      if (ctx.trend30d) {
        const gSign = ctx.trend30d.changePercent >= 0 ? '+' : '';
        metrics.push({
          label: `Vàng ${ctx.trend30d.symbol} (30N)`,
          value: `${gSign}${ctx.trend30d.changePercent.toFixed(2)}%`,
          subtext: `${ctx.trend30d.startSellPrice.toFixed(2)} → ${ctx.trend30d.endSellPrice.toFixed(2)} tr`,
        });
      }
      if (ctx.coffeeTrend30d) {
        const cSign = ctx.coffeeTrend30d.changePercent >= 0 ? '+' : '';
        metrics.push({
          label: `Cà phê ${ctx.coffeeTrend30d.symbol} (30N)`,
          value: `${cSign}${ctx.coffeeTrend30d.changePercent.toFixed(2)}%`,
          subtext: `${Math.round(ctx.coffeeTrend30d.startSellPrice).toLocaleString('vi-VN')} → ${Math.round(ctx.coffeeTrend30d.endSellPrice).toLocaleString('vi-VN')} ₫/kg`,
        });
      }
      return metrics.slice(0, 3);
    }

    if (sjc) {
      metrics.push({
        label: `Vàng ${sjc.symbol} (Bán ra)`,
        value: `${sjc.sellPrice.toFixed(2)} tr/lượng`,
        subtext: `Mua ${sjc.buyPrice.toFixed(2)} · Spread ${sjc.spread.toFixed(2)} tr`,
      });
    }
    if (vnCoffee) {
      metrics.push({
        label: `Cà phê ${vnCoffee.region}`,
        value: formatCoffeePrice(vnCoffee.price, vnCoffee.unit, 'vi'),
        subtext: `${formatCoffeeDelta(vnCoffee.delta, vnCoffee.unit)} (${vnCoffee.deltaPercent >= 0 ? '+' : ''}${vnCoffee.deltaPercent.toFixed(2)}%)`,
      });
    }
    return metrics.slice(0, 3);
  }

  if (flags.isCoffeeContext && !flags.hasGoldEntity) {
    const coffeeList = ctx.coffeePrices ?? [];
    const targetCoffee =
      coffeeList.find((c) => c.symbol === ctx.targetSymbol) ||
      coffeeList.find((c) => c.symbol === 'COFFEE_VN_AVG') ||
      coffeeList[0];

    if (targetCoffee && (flags.asksPrice || flags.asksComparison || flags.asksOverview)) {
      metrics.push({
        label: targetCoffee.region,
        value: formatCoffeePrice(targetCoffee.price, targetCoffee.unit, 'vi'),
        subtext: `Biến động ${formatCoffeeDelta(targetCoffee.delta, targetCoffee.unit)} (${targetCoffee.deltaPercent >= 0 ? '+' : ''}${targetCoffee.deltaPercent.toFixed(2)}%)`,
      });
    }

    if (ctx.worldCoffee && (flags.asksWorld || flags.asksOverview || flags.asksPrice)) {
      const sign = ctx.worldCoffee.premiumVnd >= 0 ? '+' : '';
      metrics.push({
        label: 'Robusta London (quy đổi)',
        value: `${ctx.worldCoffee.robustaVndPerKg.toLocaleString('vi-VN')} ₫/kg`,
        subtext: `$${ctx.worldCoffee.robustaUsdPerTon.toFixed(0)}/tấn · Chênh ${sign}${ctx.worldCoffee.premiumVnd.toLocaleString('vi-VN')} đ`,
      });
    }

    if (ctx.coffeePrediction && (flags.asksForecast || flags.asksOverview)) {
      const sign = ctx.coffeePrediction.expectedChangePercent >= 0 ? '+' : '';
      metrics.push({
        label: `AI Dự báo ${ctx.coffeePrediction.horizonDays}N (${ctx.coffeePrediction.symbol})`,
        value: formatPriceByUnit(
          ctx.coffeePrediction.predictedEndPrice,
          getPriceUnitForSymbol(ctx.coffeePrediction.symbol),
          'vi'
        ),
        subtext: `${sign}${ctx.coffeePrediction.expectedChangePercent.toFixed(2)}% · ±${ctx.coffeePrediction.uncertaintyPercent.toFixed(1)}%`,
      });
    }

    return metrics.slice(0, 3);
  }

  const targetItem =
    ctx.prices.find((p) => p.symbol === ctx.targetSymbol) ||
    ctx.prices.find((p) => p.symbol === 'SJC_1L') ||
    ctx.prices[0];

  const unitPref = detectGoldUnitPreference(message);
  if (targetItem && (flags.asksPrice || flags.asksSpread || flags.asksOverview || flags.asksComparison)) {
    if (unitPref === 'CHI') {
      metrics.push({
        label: `${targetItem.symbol} (1 chỉ · Bán ra)`,
        value: `${(targetItem.sellPrice / 10).toFixed(2)} tr/chỉ`,
        subtext: `Mua ${(targetItem.buyPrice / 10).toFixed(2)} tr/chỉ · 1 lượng: ${targetItem.sellPrice.toFixed(2)} tr`,
      });
    } else {
      metrics.push({
        label: `${targetItem.symbol} (Bán ra)`,
        value: `${targetItem.sellPrice.toFixed(2)} tr`,
        subtext: `Mua ${targetItem.buyPrice.toFixed(2)} | 1 chỉ: ${(targetItem.sellPrice / 10).toFixed(2)} tr`,
      });
    }
  }

  if (ctx.trend30d && flags.asksHistory30d) {
    const sign = ctx.trend30d.changeVnd > 0 ? '+' : '';
    metrics.push({
      label: `Biến động ${ctx.trend30d.pointsCount} phiên (${ctx.trend30d.symbol})`,
      value: `${sign}${ctx.trend30d.changePercent.toFixed(2)}%`,
      subtext: `${sign}${ctx.trend30d.changeVnd.toFixed(2)} tr · ${ctx.trend30d.lowSellPrice.toFixed(2)}–${ctx.trend30d.highSellPrice.toFixed(2)} tr`,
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

  if (ctx.prediction && (flags.asksForecast || flags.asksOverview)) {
    const sign = ctx.prediction.expectedChangePercent > 0 ? '+' : '';
    metrics.push({
      label: `AI Dự báo ${ctx.prediction.horizonDays}N (${ctx.prediction.symbol})`,
      value: `${ctx.prediction.predictedEndPrice.toFixed(2)} tr`,
      subtext: `${sign}${ctx.prediction.expectedChangePercent.toFixed(2)}% · Bất định ±${ctx.prediction.uncertaintyPercent.toFixed(1)}%`,
    });
  } else if (ctx.forecast && (flags.asksForecast || flags.asksOverview)) {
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
 * Xây dựng dữ liệu biểu đồ có cấu trúc (server-side từ DB thật) để render inline trong Chatbox
 * khi người dùng hỏi về biến động 30 ngày, so sánh thương hiệu hoặc dự báo AI.
 */
export function buildChatChartData(
  message: string,
  ctx: ChatMarketContext
): ChatChartData | undefined {
  const flags = detectIntentFlags(message, ctx);
  if (flags.isOutOfScope || flags.asksGreeting) {
    return undefined;
  }

  if (flags.asksCrossMarket) {
    const crossChart = buildNormalizedCrossAssetChart(
      ctx.history30dPoints,
      ctx.coffeeHistory30dPoints
    );
    if (crossChart) {
      return crossChart;
    }
  }

  if (flags.isCoffeeContext && !flags.hasGoldEntity) {
    if (flags.asksHistory30d && ctx.coffeeHistory30dPoints && ctx.coffeeHistory30dPoints.length >= 2) {
      const pts = ctx.coffeeHistory30dPoints.slice(-30);
      const unitLabel = ctx.coffeePrediction?.unit ?? 'VNĐ/kg';
      return {
        type: 'history_30d',
        assetTheme: 'coffee',
        title: `Biến động giá cà phê ${ctx.targetSymbol} (${pts.length} phiên)`,
        unit: unitLabel,
        primaryLabel: 'Giá cà phê',
        data: pts.map((pt) => ({
          label: formatShortDateLabel(pt.timestamp),
          value: pt.sellPrice,
        })),
      };
    }

    if (flags.asksComparison && ctx.coffeePrices && ctx.coffeePrices.length >= 2) {
      const domestic = ctx.coffeePrices.filter(
        (c) => c.unit === 'VND_PER_KG' && c.symbol !== 'COFFEE_VN_AVG'
      );
      if (domestic.length >= 2) {
        return {
          type: 'brand_comparison',
          assetTheme: 'coffee',
          title: 'So sánh giá cà phê nhân xô các tỉnh Tây Nguyên',
          unit: 'VNĐ/kg',
          primaryLabel: 'Giá thu mua (VNĐ/kg)',
          data: domestic.map((c) => ({
            label: c.region,
            value: c.price,
          })),
        };
      }
    }

    if (flags.asksForecast && ctx.coffeePrediction && ctx.coffeePrediction.forecastPoints.length >= 1) {
      const cpr = ctx.coffeePrediction;
      const actuals = cpr.historicalPoints.slice(-8);
      const actualPart =
        actuals.length > 0
          ? actuals.map((pt, idx) => ({
              label: formatShortDateLabel(pt.timestamp),
              value: pt.sellPrice,
              secondaryValue: idx === actuals.length - 1 ? pt.sellPrice : null,
            }))
          : [{ label: 'Hôm nay', value: cpr.currentPrice, secondaryValue: cpr.currentPrice }];

      return {
        type: 'prediction',
        assetTheme: 'coffee',
        title: `Dự báo cà phê ${cpr.horizonDays} ngày — ${cpr.symbol}`,
        unit: cpr.unit,
        primaryLabel: 'Thực tế',
        secondaryLabel: 'Dự báo AI',
        data: [
          ...actualPart,
          ...cpr.forecastPoints.map((pt) => ({
            label: formatShortDateLabel(pt.timestamp),
            value: null,
            secondaryValue: pt.forecastPrice,
          })),
        ],
      };
    }

    return undefined;
  }

  if (flags.asksHistory30d && ctx.history30dPoints && ctx.history30dPoints.length >= 2) {
    const pts = ctx.history30dPoints.slice(-30);
    return {
      type: 'history_30d',
      assetTheme: 'gold',
      title: `Biến động giá ${ctx.targetSymbol} (${pts.length} phiên gần nhất)`,
      unit: 'triệu VNĐ/lượng',
      primaryLabel: 'Bán ra',
      secondaryLabel: 'Mua vào',
      data: pts.map((pt) => ({
        label: formatShortDateLabel(pt.timestamp),
        value: pt.sellPrice,
        secondaryValue: pt.buyPrice,
      })),
    };
  }

  if (flags.asksComparison && ctx.prices.length >= 2) {
    const compared = selectComparisonPrices(message, ctx);
    if (compared.length >= 2) {
      return {
        type: 'brand_comparison',
        assetTheme: 'gold',
        title: 'So sánh giá Mua vào – Bán ra theo thương hiệu',
        unit: 'triệu VNĐ/lượng',
        primaryLabel: 'Bán ra',
        secondaryLabel: 'Mua vào',
        data: compared.map((p) => ({
          label: p.symbol,
          value: p.sellPrice,
          secondaryValue: p.buyPrice,
        })),
      };
    }
  }

  if (flags.asksForecast) {
    if (ctx.prediction && ctx.prediction.forecastPoints.length >= 1) {
      const actuals = ctx.prediction.historicalPoints.slice(-8);
      const actualPart =
        actuals.length > 0
          ? actuals.map((pt, idx) => ({
              label: formatShortDateLabel(pt.timestamp),
              value: pt.sellPrice,
              secondaryValue: idx === actuals.length - 1 ? pt.sellPrice : null,
            }))
          : [
              {
                label: 'Hôm nay',
                value: ctx.prediction.currentPrice,
                secondaryValue: ctx.prediction.currentPrice,
              },
            ];

      const points = [
        ...actualPart,
        ...ctx.prediction.forecastPoints.map((pt) => ({
          label: formatShortDateLabel(pt.timestamp),
          value: null,
          secondaryValue: pt.forecastPrice,
        })),
      ];
      if (points.length >= 2) {
        return {
          type: 'prediction',
          assetTheme: 'gold',
          title: `Dự báo ${ctx.prediction.horizonDays} ngày — ${ctx.prediction.symbol}`,
          unit: ctx.prediction.unit,
          primaryLabel: 'Thực tế',
          secondaryLabel: 'Dự báo AI',
          data: points,
        };
      }
    } else if (ctx.forecast && ctx.forecast.forecastPoints.length >= 1) {
      const hist = ctx.forecast.historicalPoints.slice(-6);
      const actualPart =
        hist.length > 0
          ? hist.map((pt, idx) => ({
              label: formatShortDateLabel(pt.timestamp),
              value: pt.sellPrice,
              secondaryValue: idx === hist.length - 1 ? pt.sellPrice : null,
            }))
          : [
              {
                label: 'Hôm nay',
                value: ctx.forecast.currentPrice,
                secondaryValue: ctx.forecast.currentPrice,
              },
            ];

      return {
        type: 'prediction',
        assetTheme: 'gold',
        title: `Dự báo ${ctx.forecast.forecastDays} ngày — ${ctx.forecast.symbol}`,
        unit: 'triệu VNĐ/lượng',
        primaryLabel: 'Thực tế',
        secondaryLabel: 'Dự báo AI',
        data: [
          ...actualPart,
          ...ctx.forecast.forecastPoints.map((pt) => ({
            label: formatShortDateLabel(pt.timestamp),
            value: null,
            secondaryValue: pt.forecastPrice,
          })),
        ],
      };
    }
  }

  return undefined;
}

/**
 * Liệt kê rõ các nguồn dữ liệu thực tế đã được truy xuất để minh bạch cho người dùng
 */
export function buildDataSources(message: string, ctx: ChatMarketContext): string[] {
  const flags = detectIntentFlags(message, ctx);
  if (flags.isOutOfScope || flags.asksGreeting) {
    return [];
  }

  const sources: string[] = [];

  if (flags.asksPortfolio) {
    sources.push('Danh mục GoldPulse (/portfolio)');
  }

  if (flags.asksCrossMarket) {
    if (ctx.prices.length > 0) {
      const brands = Array.from(new Set(ctx.prices.map((p) => p.source))).join('/');
      sources.push(`GoldPulse Gold DB (${brands})`);
    }
    if (ctx.coffeePrices && ctx.coffeePrices.length > 0) {
      sources.push('GoldPulse Coffee DB (Tây Nguyên & ICE)');
    }
    if (ctx.worldGold && (flags.asksWorld || flags.asksOverview)) {
      sources.push(`Vàng TG (${ctx.worldGold.source})`);
    }
    if (ctx.worldCoffee && (flags.asksWorld || flags.asksOverview)) {
      sources.push(`Sàn Cà phê TG (${ctx.worldCoffee.source})`);
    }
    return sources.length > 0 ? sources : ['GoldPulse Dual-Asset Market Database'];
  }

  if (flags.isCoffeeContext && !flags.hasGoldEntity) {
    if (ctx.coffeePrices && ctx.coffeePrices.length > 0) {
      sources.push('GoldPulse Coffee DB (Tây Nguyên & ICE)');
    }
    if (ctx.worldCoffee && (flags.asksWorld || flags.asksOverview)) {
      sources.push(`Sàn Cà phê TG (${ctx.worldCoffee.source})`);
    }
    if (ctx.coffeePrediction && (flags.asksForecast || flags.asksOverview)) {
      sources.push(`AI Prediction (${ctx.coffeePrediction.modelName})`);
    }
    if (ctx.coffeeNews && ctx.coffeeNews.length > 0 && (flags.asksNews || flags.asksOverview)) {
      const providers = Array.from(new Set(ctx.coffeeNews.map((n) => n.source)))
        .slice(0, 3)
        .join(', ');
      sources.push(`Tin cà phê (${providers})`);
    }
    return sources.length > 0 ? sources : ['GoldPulse Coffee Market Database'];
  }

  if (
    ctx.prices.length > 0 &&
    (flags.asksPrice || flags.asksSpread || flags.asksComparison || flags.asksOverview || flags.asksHistory30d)
  ) {
    const brands = Array.from(new Set(ctx.prices.map((p) => p.source))).join('/');
    sources.push(`GoldPulse DB (${brands})`);
  }

  if (ctx.worldGold && (flags.asksWorld || flags.asksOverview)) {
    sources.push(`Vàng TG (${ctx.worldGold.source})`);
  }

  if ((ctx.prediction || ctx.forecast) && (flags.asksForecast || flags.asksOverview)) {
    sources.push(
      ctx.prediction
        ? `AI Prediction (${ctx.prediction.modelName})`
        : "Định lượng (Holt's Linear + RSI)"
    );
  }

  if (ctx.news.length > 0 && (flags.asksNews || flags.asksOverview)) {
    const newsProviders = Array.from(new Set(ctx.news.map((n) => n.source)))
      .slice(0, 3)
      .join(', ');
    sources.push(`Tin tức (${newsProviders})`);
  }

  if (flags.asksAlert) {
    sources.push('Smart Alert GoldPulse');
  }

  if (sources.length === 0) {
    sources.push('GoldPulse Market Database');
  }

  return sources;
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

  const newsPool =
    flags.asksCrossMarket && ctx.coffeeNews && ctx.coffeeNews.length > 0
      ? [...ctx.news.slice(0, 2), ...ctx.coffeeNews.slice(0, 2)].slice(0, 3)
      : flags.isCoffeeContext && !flags.hasGoldEntity && ctx.coffeeNews && ctx.coffeeNews.length > 0
        ? ctx.coffeeNews
        : ctx.news;

  return newsPool.slice(0, 3).map((item) => ({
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

  if (flags.asksPortfolio) {
    return [
      'So sánh biến động 30 ngày giữa giá vàng SJC và cà phê Tây Nguyên',
      'Dự báo xu hướng giá vàng SJC 7 ngày tới',
      'Dự báo xu hướng giá cà phê Tây Nguyên 7 ngày tới',
    ];
  }

  if (flags.asksCrossMarket) {
    return [
      'Danh mục tài sản của tôi đang lãi hay lỗ?',
      'So sánh giá vàng SJC và PNJ hôm nay',
      'Giá cà phê Robusta London quy đổi VNĐ/kg?',
    ];
  }

  if (flags.isCoffeeContext && !flags.hasGoldEntity) {
    if (!flags.asksComparison) {
      suggestions.push('So sánh giá cà phê các tỉnh Tây Nguyên hôm nay');
    }
    if (!flags.asksWorld) {
      suggestions.push('Giá cà phê Robusta London và Arabica New York quy đổi VNĐ/kg?');
    }
    if (!flags.asksForecast) {
      suggestions.push('Dự báo xu hướng giá cà phê Tây Nguyên 7 ngày tới');
    }
    if (!flags.asksNews) {
      suggestions.push('Tin tức mới nhất về thị trường cà phê');
    }
    return suggestions.slice(0, 3);
  }

  if (!flags.asksComparison) {
    suggestions.push('So sánh giá SJC và PNJ hôm nay');
  }
  if (!flags.asksHistory30d) {
    suggestions.push('Phân tích biến động giá vàng trong 30 ngày qua');
  }
  if (!flags.asksWorld) {
    suggestions.push('Tại sao giá vàng trong nước chênh lệch với thế giới?');
  }
  if (!flags.asksForecast) {
    suggestions.push(`Giá vàng ${ctx.targetSymbol} đang có xu hướng tăng hay giảm?`);
  }
  if (!flags.asksNews) {
    suggestions.push('Tóm tắt tin tức chính sách NHNN mới nhất');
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

  // Nhánh hỏi về Danh mục tài sản & Lãi/Lỗ (Portfolio)
  if (
    flags.asksPortfolio &&
    !flags.asksHistory30d &&
    !flags.asksForecast &&
    !flags.asksWorld &&
    !flags.asksNews
  ) {
    return buildPortfolioReplySection(ctx);
  }

  // Nhánh song song liên thị trường (Vàng + Cà phê trong cùng câu hỏi hoặc scope ALL)
  if (flags.asksCrossMarket) {
    const crossParts: string[] = [];

    if (flags.asksPortfolio) {
      crossParts.push(buildPortfolioReplySection(ctx));
    }

    const sjc = ctx.prices.find((p) => p.symbol === 'SJC_1L') || ctx.prices[0];
    const coffeeList = ctx.coffeePrices ?? [];
    const vnCoffee =
      coffeeList.find((c) => c.symbol === 'COFFEE_VN_AVG') ||
      coffeeList.find((c) => c.symbol === 'COFFEE_DAK_LAK') ||
      coffeeList[0];
    const robusta = coffeeList.find((c) => c.symbol === 'COFFEE_ROBUSTA_LONDON');

    if (flags.asksHistory30d) {
      const lines = ['**So sánh biến động 30 ngày: Vàng SJC vs Cà phê Tây Nguyên:**'];
      if (ctx.trend30d) {
        const gSign = ctx.trend30d.changePercent >= 0 ? '+' : '';
        lines.push(
          `• **Vàng (${ctx.trend30d.symbol} — ${ctx.trend30d.pointsCount} phiên)**: **${ctx.trend30d.startSellPrice.toFixed(2)}** → **${ctx.trend30d.endSellPrice.toFixed(2)} triệu VNĐ/lượng** (**${gSign}${ctx.trend30d.changePercent.toFixed(2)}%**)`
        );
      }
      if (ctx.coffeeTrend30d) {
        const cSign = ctx.coffeeTrend30d.changePercent >= 0 ? '+' : '';
        const cUnit = getPriceUnitForSymbol(ctx.coffeeTrend30d.symbol);
        lines.push(
          `• **Cà phê (${ctx.coffeeTrend30d.symbol} — ${ctx.coffeeTrend30d.pointsCount} phiên)**: **${formatPriceByUnit(ctx.coffeeTrend30d.startSellPrice, cUnit, 'vi')}** → **${formatPriceByUnit(ctx.coffeeTrend30d.endSellPrice, cUnit, 'vi')}** (**${cSign}${ctx.coffeeTrend30d.changePercent.toFixed(2)}%**)`
        );
      }
      if (ctx.trend30d && ctx.coffeeTrend30d) {
        const diffPct =
          Math.round((ctx.trend30d.changePercent - ctx.coffeeTrend30d.changePercent) * 100) / 100;
        const leader =
          diffPct > 0
            ? `Vàng đang tăng vượt trội hơn Cà phê **+${diffPct.toFixed(2)} điểm %**`
            : diffPct < 0
              ? `Cà phê đang tăng vượt trội hơn Vàng **+${Math.abs(diffPct).toFixed(2)} điểm %**`
              : 'Hai thị trường có mức biến động % tương đương nhau';
        lines.push(`→ *Nhận định hiệu suất theo %*: ${leader} (so sánh chuẩn hóa % do khác đơn vị lượng vs kg).`);
      }
      crossParts.push(lines.join('\n'));
    }

    if (flags.asksPrice || flags.asksComparison || flags.asksOverview || crossParts.length === 0) {
      const spotLines = ['**Đối chiếu nhanh thị trường Vàng & Cà phê trên GoldPulse:**'];
      if (sjc) {
        spotLines.push(
          `• **Vàng (${sjc.name})**: Mua **${sjc.buyPrice.toFixed(2)}** — Bán **${sjc.sellPrice.toFixed(2)} triệu VNĐ/lượng** (Spread: ${sjc.spread.toFixed(2)} tr)`
        );
      }
      if (ctx.worldGold) {
        spotLines.push(
          `• **Vàng thế giới XAU/USD**: **${ctx.worldGold.xauUsdPrice.toFixed(2)} USD/oz** (~${ctx.worldGold.convertedVndPerTael.toFixed(2)} tr/lượng)`
        );
      }
      if (vnCoffee) {
        spotLines.push(
          `• **Cà phê (${vnCoffee.name})**: **${formatCoffeePrice(vnCoffee.price, vnCoffee.unit, 'vi')}** (${formatCoffeeDelta(vnCoffee.delta, vnCoffee.unit)} | ${vnCoffee.deltaPercent >= 0 ? '+' : ''}${vnCoffee.deltaPercent.toFixed(2)}%)`
        );
      }
      if (ctx.worldCoffee) {
        spotLines.push(
          `• **Robusta London**: **$${ctx.worldCoffee.robustaUsdPerTon.toFixed(0)}/tấn** (~${ctx.worldCoffee.robustaVndPerKg.toLocaleString('vi-VN')} ₫/kg) · **Arabica NY**: **${ctx.worldCoffee.arabicaUscPerLb.toFixed(2)} USc/lb**`
        );
      } else if (robusta) {
        spotLines.push(
          `• **Robusta London**: **${formatCoffeePrice(robusta.price, robusta.unit, 'vi')}**`
        );
      }
      crossParts.push(spotLines.join('\n'));
    }

    if (flags.asksForecast) {
      const fcLines = ['**So sánh dự báo AI Prediction ngắn hạn (Vàng vs Cà phê):**'];
      if (ctx.prediction) {
        const gSign = ctx.prediction.expectedChangePercent >= 0 ? '+' : '';
        fcLines.push(
          `• **Vàng (${ctx.prediction.symbol}, ${ctx.prediction.horizonDays}N)**: **${formatPredictionTrendLabel(ctx.prediction.trend)}** → **${ctx.prediction.predictedEndPrice.toFixed(2)} ${ctx.prediction.unit}** (**${gSign}${ctx.prediction.expectedChangePercent.toFixed(2)}%**)`
        );
      }
      if (ctx.coffeePrediction) {
        const cSign = ctx.coffeePrediction.expectedChangePercent >= 0 ? '+' : '';
        fcLines.push(
          `• **Cà phê (${ctx.coffeePrediction.symbol}, ${ctx.coffeePrediction.horizonDays}N)**: **${formatPredictionTrendLabel(ctx.coffeePrediction.trend)}** → **${ctx.coffeePrediction.predictedEndPrice.toLocaleString('vi-VN')} ${ctx.coffeePrediction.unit}** (**${cSign}${ctx.coffeePrediction.expectedChangePercent.toFixed(2)}%**)`
        );
      }
      if (fcLines.length > 1) {
        crossParts.push(fcLines.join('\n'));
      }
    }

    return crossParts.join('\n\n');
  }

  // Nhánh trả lời chuyên sâu dành riêng cho thị trường Cà phê (khi người dùng hỏi về cà phê)
  if (flags.isCoffeeContext && !flags.hasGoldEntity) {
    const coffeeParts: string[] = [];
    const coffeeList = ctx.coffeePrices ?? [];
    const targetCoffee =
      coffeeList.find((c) => c.symbol === ctx.targetSymbol) ||
      coffeeList.find((c) => c.symbol === 'COFFEE_VN_AVG') ||
      coffeeList[0];

    if (flags.asksPrice || flags.asksComparison) {
      if (coffeeList.length > 0) {
        const domestic = coffeeList.filter((c) => c.unit === 'VND_PER_KG');
        const intl = coffeeList.filter((c) => c.unit !== 'VND_PER_KG');
        const lines: string[] = [];

        if (flags.asksComparison && domestic.length >= 2) {
          lines.push('**So sánh giá cà phê nhân xô các tỉnh Tây Nguyên hôm nay:**');
          for (const c of domestic) {
            lines.push(
              `• **${c.region}** (${c.symbol}): **${formatCoffeePrice(c.price, c.unit, 'vi')}** (${formatCoffeeDelta(c.delta, c.unit)} | ${c.deltaPercent >= 0 ? '+' : ''}${c.deltaPercent.toFixed(2)}%)`
            );
          }
        } else if (targetCoffee) {
          lines.push(
            `**Giá cà phê cập nhật trên GoldPulse (${targetCoffee.region}):**\n` +
              `• **${targetCoffee.name} (${targetCoffee.symbol})**: **${formatCoffeePrice(targetCoffee.price, targetCoffee.unit, 'vi')}** | Biến động **${formatCoffeeDelta(targetCoffee.delta, targetCoffee.unit)}** (${targetCoffee.deltaPercent >= 0 ? '+' : ''}${targetCoffee.deltaPercent.toFixed(2)}%)`
          );
          const others = domestic
            .filter((c) => c.symbol !== targetCoffee.symbol)
            .slice(0, 4);
          for (const c of others) {
            lines.push(`• **${c.region}**: **${formatCoffeePrice(c.price, c.unit, 'vi')}**`);
          }
        }

        if (intl.length > 0 && !flags.asksComparison) {
          for (const c of intl) {
            lines.push(
              `• **${c.name}**: **${formatCoffeePrice(c.price, c.unit, 'vi')}** (${formatCoffeeDelta(c.delta, c.unit)})`
            );
          }
        }
        coffeeParts.push(lines.join('\n'));
      } else {
        coffeeParts.push('Hiện chưa có bản ghi giá cà phê mới nhất trong cơ sở dữ liệu GoldPulse.');
      }
    }

    if (flags.asksHistory30d) {
      if (ctx.coffeeTrend30d) {
        const t30 = ctx.coffeeTrend30d;
        const unit = getPriceUnitForSymbol(t30.symbol);
        const sign = t30.changePercent > 0 ? '+' : '';
        coffeeParts.push(
          `**Biến động giá cà phê 30 ngày (${t30.symbol} — ${t30.pointsCount} phiên):**\n` +
            `• Đầu kỳ → hiện tại: **${formatPriceByUnit(t30.startSellPrice, unit, 'vi')}** → **${formatPriceByUnit(t30.endSellPrice, unit, 'vi')}** (**${sign}${t30.changePercent.toFixed(2)}%**)\n` +
            `• Biên độ 30 ngày: Thấp nhất **${formatPriceByUnit(t30.lowSellPrice, unit, 'vi')}** — Cao nhất **${formatPriceByUnit(t30.highSellPrice, unit, 'vi')}**`
        );
      } else {
        coffeeParts.push('Chưa đủ tối thiểu 2 phiên lịch sử giá cà phê trong 30 ngày qua để tính toán.');
      }
    }

    if (flags.asksWorld) {
      if (ctx.worldCoffee) {
        const wc = ctx.worldCoffee;
        const sign = wc.premiumVnd >= 0 ? '+' : '';
        const modeNote = wc.isLive ? 'dữ liệu trực tuyến' : 'mốc tham chiếu DB/ngoại tuyến';
        coffeeParts.push(
          `**Quy đổi Cà phê Thế giới (ICE) & Tây Nguyên** (${modeNote}):\n` +
            `• **Robusta London**: **$${wc.robustaUsdPerTon.toFixed(2)}/tấn** → Quy đổi **${wc.robustaVndPerKg.toLocaleString('vi-VN')} ₫/kg**\n` +
            `• **Arabica New York**: **${wc.arabicaUscPerLb.toFixed(2)} USc/lb** → Quy đổi **${wc.arabicaVndPerKg.toLocaleString('vi-VN')} ₫/kg**\n` +
            `• **Tỷ giá USD/VND**: ${wc.usdVndRate.toLocaleString('vi-VN')} đ · **TB Tây Nguyên**: **${wc.domesticAvgVndPerKg.toLocaleString('vi-VN')} ₫/kg**\n` +
            `• **Chênh lệch Tây Nguyên vs London quy đổi**: **${sign}${wc.premiumVnd.toLocaleString('vi-VN')} ₫/kg (${sign}${wc.premiumPercent.toFixed(2)}%)**`
        );
      }
    }

    if (flags.asksForecast) {
      if (ctx.coffeePrediction) {
        const pr = ctx.coffeePrediction;
        const sign = pr.expectedChangePercent > 0 ? '+' : '';
        const valText =
          pr.validation.mae !== null
            ? `MAE **${pr.validation.mae}** | RMSE **${pr.validation.rmse}** | MAPE **${pr.validation.mape}%** (${pr.validation.sampleSize} phiên Walk-Forward)`
            : pr.validation.note;
        coffeeParts.push(
          `**Dự báo AI Cà phê ${pr.horizonDays} ngày (${pr.symbol} — ${pr.modelName}):**\n` +
            `• Xu hướng: **${formatPredictionTrendLabel(pr.trend)}** | Hiện tại **${pr.currentPrice.toLocaleString('vi-VN')}** → Dự báo **${pr.predictedEndPrice.toLocaleString('vi-VN')} ${pr.unit}** (**${sign}${pr.expectedChangePercent.toFixed(2)}%**, độ bất định ±${pr.uncertaintyPercent.toFixed(2)}%)\n` +
            `• Kiểm định: ${valText}\n` +
            `• Lý giải: ${pr.explanation.whySummary}`
        );
      } else {
        coffeeParts.push('Hiện chưa đủ chuỗi lịch sử giá cà phê để chạy dự báo AI.');
      }
    }

    if (flags.asksNews) {
      const cNews = ctx.coffeeNews ?? [];
      if (cNews.length > 0) {
        const newsLines = cNews.slice(0, 3).map((n, idx) => {
          const shortSummary = n.summary.length > 140 ? `${n.summary.slice(0, 137)}...` : n.summary;
          return `${idx + 1}. **[${n.source}] ${n.title}** — ${shortSummary}`;
        });
        coffeeParts.push(`**Tin tức thị trường cà phê mới nhất:**\n${newsLines.join('\n')}`);
      } else {
        coffeeParts.push('Hiện chưa có bản tin cà phê nào được cập nhật trong hệ thống.');
      }
    }

    if (flags.asksAlert) {
      if (ctx.user) {
        const coffeeAlerts = ctx.userAlerts.filter(
          (a) => a.assetType === 'COFFEE' || isCoffeeSymbol(a.symbol)
        );
        coffeeParts.push(
          coffeeAlerts.length > 0
            ? `**Cảnh báo giá cà phê đang bật của bạn (${coffeeAlerts.length}):**\n` +
                coffeeAlerts
                  .map(
                    (a) =>
                      `• **${a.symbol}**: ${a.condition} **${formatPriceByUnit(a.targetPrice, a.unit ?? getPriceUnitForSymbol(a.symbol), 'vi')}**`
                  )
                  .join('\n')
            : 'Bạn chưa bật cảnh báo giá cà phê nào. Bạn có thể tạo nhanh tại trang **/alerts** (chọn tab **Thị trường Cà phê**) hoặc nhấn nút **Cảnh báo cà phê** trên trang **/coffee**.'
        );
      } else {
        coffeeParts.push(
          'Để đặt cảnh báo giá cà phê theo VNĐ/kg, USD/tấn hoặc theo %, bạn hãy đăng nhập và mở trang **/alerts** hoặc nhấn nút **Cảnh báo cà phê** trên trang **/coffee**.'
        );
      }
    }

    if (coffeeParts.length === 0) {
      const overviewLines = ['**Tóm tắt nhanh thị trường cà phê trên GoldPulse:**'];
      if (targetCoffee) {
        overviewLines.push(
          `• **${targetCoffee.name}**: **${formatCoffeePrice(targetCoffee.price, targetCoffee.unit, 'vi')}**`
        );
      }
      if (ctx.worldCoffee) {
        overviewLines.push(
          `• **Robusta London**: **$${ctx.worldCoffee.robustaUsdPerTon.toFixed(0)}/tấn** (~${ctx.worldCoffee.robustaVndPerKg.toLocaleString('vi-VN')} ₫/kg) · **Arabica NY**: **${ctx.worldCoffee.arabicaUscPerLb.toFixed(2)} USc/lb**`
        );
      }
      if (ctx.coffeePrediction) {
        overviewLines.push(
          `• **AI Prediction (${ctx.coffeePrediction.horizonDays}N)**: **${formatPredictionTrendLabel(ctx.coffeePrediction.trend)}** (${ctx.coffeePrediction.predictedEndPrice.toLocaleString('vi-VN')} ${ctx.coffeePrediction.unit})`
        );
      }
      coffeeParts.push(overviewLines.join('\n'));
    }

    return coffeeParts.join('\n\n');
  }

  // Lời chào đơn thuần -> giới thiệu ngắn gọn cả Vàng, Cà phê & Danh mục, không tự ý đổ bảng giá
  if (flags.asksGreeting) {
    return (
      'Xin chào! Tôi là **Trợ lý AI GoldPulse**.\n\n' +
      'Bạn có thể hỏi tôi về:\n' +
      '• **Thị trường Vàng**: giá **SJC, DOJI, PNJ**, quy đổi thế giới **XAU/USD**, biến động 30 ngày, dự báo **AI Prediction** & tin **NHNN**.\n' +
      '• **Thị trường Cà phê**: giá nhân xô **Tây Nguyên** (Đắk Lắk, Đắk Nông, Gia Lai, Lâm Đồng theo **VNĐ/kg**), sàn **Robusta London**, **Arabica New York** & tin ngành cà phê.\n' +
      '• **Danh mục & Cảnh báo**: tổng hợp **Lãi/Lỗ (P&L)** danh mục tài sản của bạn và các **cảnh báo giá** đang bật.'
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

  // 1. Cảnh báo giá cá nhân (hỗ trợ đa đơn vị Vàng & Cà phê)
  if (flags.asksAlert) {
    if (ctx.user) {
      if (ctx.userAlerts.length > 0) {
        const lines = ctx.userAlerts.map(
          (a) => `• **${a.symbol}**: Thông báo khi giá **${formatAlertRuleForChat(a)}**`
        );
        parts.push(`Các cảnh báo giá đang bật của bạn (${ctx.user.email}):\n${lines.join('\n')}`);
      } else {
        parts.push(
          `Tài khoản **${ctx.user.email}** hiện chưa có cảnh báo giá nào đang kích hoạt. Bạn có thể mở trang **Cảnh báo thông minh (/alerts)** để tạo quy tắc nhận thông báo In-App và qua Email cho cả Vàng và Cà phê.`
        );
      }
    } else {
      parts.push(
        'Để thiết lập **Cảnh báo giá thông minh** cho Vàng & Cà phê (theo ngưỡng giá hoặc % tăng/giảm, gửi thông báo In-App & Email), bạn hãy đăng nhập tài khoản GoldPulse và mở trang **Cảnh báo** trên thanh điều hướng.'
      );
    }
  }

  // 1.5. Nếu người dùng hỏi kèm Danh mục tài sản
  if (flags.asksPortfolio) {
    parts.push(buildPortfolioReplySection(ctx));
  }

  // 2. Giá vàng trong nước, Kiểm chứng Đúng/Sai, So sánh thương hiệu & Spread
  const factCheckClaim = detectFactCheckClaim(message);
  const unitPref = detectGoldUnitPreference(message);
  const stalenessNotice = buildStalenessNotice(message, ctx.updatedAt);

  if (factCheckClaim && ctx.prices.length > 0) {
    const mentioned = selectMentionedGoldProducts(message, ctx);
    const compareList =
      mentioned.length > 0 ? mentioned : ctx.prices.slice(0, 3);

    const divisor = factCheckClaim.unit === 'CHI' ? 10 : 1;
    const unitLabel = factCheckClaim.unit === 'CHI' ? 'triệu VNĐ/chỉ' : 'triệu VNĐ/lượng';
    const actualSellValues = compareList.map((p) => p.sellPrice / divisor);
    const minActual = Math.min(...actualSellValues);
    const maxActual = Math.max(...actualSellValues);

    const isMatch =
      maxActual >= factCheckClaim.min * 0.98 && minActual <= factCheckClaim.max * 1.02;
    const claimText =
      factCheckClaim.min === factCheckClaim.max
        ? `${factCheckClaim.min.toFixed(2)} ${unitLabel}`
        : `${factCheckClaim.min.toFixed(2)} – ${factCheckClaim.max.toFixed(2)} ${unitLabel}`;

    const verdictLine = isMatch
      ? `✅ **Kết luận: KHỚP** với dữ liệu hiện có trên GoldPulse (mức bạn nêu **${claimText}** nằm trong vùng giá thực tế **${minActual.toFixed(2)} – ${maxActual.toFixed(2)} ${unitLabel}**).`
      : `❌ **Kết luận: CHƯA KHỚP / SAI** so với dữ liệu hiện có trên GoldPulse! Mức bạn nêu (**${claimText}**) chênh lệch đáng kể so với giá bán ghi nhận trong hệ thống (**${minActual.toFixed(2)} – ${maxActual.toFixed(2)} ${unitLabel}**).`;

    const detailLines = compareList.map((p) => {
      const buyChi = (p.buyPrice / 10).toFixed(2);
      const sellChi = (p.sellPrice / 10).toFixed(2);
      return `• **${p.name}** (${p.symbol}): **1 chỉ**: Mua **${buyChi}** — Bán **${sellChi} tr/chỉ** *(tương đương **${p.buyPrice.toFixed(2)} – ${p.sellPrice.toFixed(2)} tr/lượng**)*`;
    });

    const factBlock = [
      verdictLine,
      '**Đối chiếu số liệu thực tế trong GoldPulse DB:**',
      ...detailLines,
      stalenessNotice,
    ]
      .filter(Boolean)
      .join('\n');

    parts.push(factBlock);
  } else if (flags.asksPrice || flags.asksComparison || (flags.asksSpread && !flags.asksWorld)) {
    if (ctx.prices.length > 0) {
      const normalized = normalizeVietnameseText(message);
      const mentionedProducts = selectMentionedGoldProducts(message, ctx);
      const isMultiBrandView =
        flags.asksComparison ||
        normalized.includes('tat ca') ||
        (!normalized.includes('doji') && !normalized.includes('pnj') && !normalized.includes('btmc') && !normalized.includes('nhan'));

      const selectedList =
        mentionedProducts.length >= 2 && !flags.asksComparison
          ? mentionedProducts
          : isMultiBrandView
            ? selectComparisonPrices(message, ctx)
            : [targetItem].filter((x): x is NonNullable<typeof x> => Boolean(x));

      const lines = selectedList.map((p) => {
        const deltaText =
          p.deltaSell === 0
            ? 'đi ngang'
            : `${p.deltaSell > 0 ? '+' : ''}${p.deltaSell.toFixed(2)} tr`;
        const perChiNote =
          unitPref === 'CHI'
            ? ` | **1 chỉ**: Mua **${(p.buyPrice / 10).toFixed(2)}** — Bán **${(p.sellPrice / 10).toFixed(2)} tr/chỉ**`
            : '';
        return `• **${p.name}** (${p.symbol}): Mua **${p.buyPrice.toFixed(2)}** — Bán **${p.sellPrice.toFixed(2)}** triệu VNĐ/lượng${perChiNote} (Spread: ${p.spread.toFixed(2)} tr, biến động bán: ${deltaText})`;
      });

      let comparisonNote = '';
      if (flags.asksComparison && selectedList.length >= 2) {
        const first = selectedList[0];
        const second = selectedList[1];
        const diffSell = Math.round((first.sellPrice - second.sellPrice) * 100) / 100;
        const diffSign = diffSell > 0 ? '+' : '';
        comparisonNote = `\n→ Chênh lệch giá bán giữa **${first.symbol}** và **${second.symbol}**: **${diffSign}${diffSell.toFixed(2)} triệu VNĐ/lượng**.`;
      }

      parts.push(
        `**${flags.asksComparison ? 'So sánh giá vàng theo thương hiệu' : 'Giá vàng trong nước mới nhất trên GoldPulse'}:**\n${lines.join('\n')}${comparisonNote}${stalenessNotice ? `\n\n${stalenessNotice}` : ''}`
      );
    } else {
      parts.push('Hiện hệ thống chưa có bản ghi giá vàng mới trong cơ sở dữ liệu.');
    }
  }

  // 2.5. Phân tích biến động lịch sử 30 ngày qua
  if (flags.asksHistory30d) {
    if (ctx.trend30d) {
      const t30 = ctx.trend30d;
      const sign = t30.changeVnd > 0 ? '+' : '';
      const partialNote =
        t30.pointsCount < 30
          ? `\n• *Lưu ý dữ liệu*: DB hiện có **${t30.pointsCount} phiên thực tế** trong khung 30 ngày gần nhất (không tự nội suy dữ liệu giả).`
          : '';
      parts.push(
        `**Phân tích biến động lịch sử 30 ngày (${t30.symbol} — ${t30.pointsCount} phiên):**\n` +
          `• Giá bán đầu kỳ → hiện tại: **${t30.startSellPrice.toFixed(2)}** → **${t30.endSellPrice.toFixed(2)} triệu VNĐ/lượng** (**${sign}${t30.changeVnd.toFixed(2)} tr** | **${sign}${t30.changePercent.toFixed(2)}%**)\n` +
          `• Biên độ dao động: Thấp nhất **${t30.lowSellPrice.toFixed(2)}** — Cao nhất **${t30.highSellPrice.toFixed(2)} triệu VNĐ/lượng**` +
          partialNote
      );
    } else {
      parts.push(
        'Hiện cơ sở dữ liệu chưa đủ tối thiểu 2 phiên lịch sử trong 30 ngày qua để tính toán biến động.'
      );
    }
  }

  // 3. Vàng thế giới & chênh lệch nội - ngoại (bao gồm giải thích nguyên nhân)
  if (flags.asksWorld) {
    if (ctx.worldGold) {
      const wg = ctx.worldGold;
      const sign = wg.premiumVnd > 0 ? '+' : '';
      const modeNote = wg.isLive ? 'dữ liệu trực tuyến' : 'dữ liệu tham chiếu ngoại tuyến';
      const baseWorldText =
        `**Quy đổi Vàng Thế giới & Chênh lệch SJC** (${modeNote}):\n` +
        `• Giá **XAU/USD**: **${wg.xauUsdPrice.toFixed(2)} USD/oz** (tỷ giá USD/VND: ${wg.usdVndRate.toLocaleString('vi-VN')} đ)\n` +
        `• Quy đổi tương đương: **${wg.convertedVndPerTael.toFixed(2)} triệu VNĐ/lượng** *(chưa gồm thuế, phí nhập khẩu & gia công)*\n` +
        `• Giá bán SJC 1L hiện tại: **${wg.sjcSellPrice.toFixed(2)} triệu VNĐ/lượng**\n` +
        `• Chênh lệch nội – ngoại: **${sign}${wg.premiumVnd.toFixed(2)} triệu VNĐ/lượng (${sign}${wg.premiumPercent.toFixed(2)}%)**`;

      if (flags.asksWhyGap) {
        parts.push(
          `${baseWorldText}\n\n` +
            `**Nguyên nhân chính tạo ra chênh lệch giá vàng trong nước và thế giới:**\n` +
            `• **Chi phí & thuế chưa tính vào giá quy đổi**: Giá quy đổi từ XAU/USD chưa bao gồm thuế nhập khẩu, bảo hiểm, vận chuyển, chi phí chế tác và biên lợi nhuận kinh doanh.\n` +
            `• **Cơ chế quản lý nguồn cung (Nghị định 24/2012/NĐ-CP)**: Nguồn cung vàng miếng SJC chịu sự điều tiết của Ngân hàng Nhà nước nên phản ứng mạnh khi nhu cầu tích trữ nội địa tăng cao.\n` +
            `• **Tỷ giá USD/VND & tâm lý thị trường**: Biến động tỷ giá và chênh lệch cung – cầu vật chất trong nước khiến mức premium nới rộng hoặc thu hẹp theo từng giai đoạn.`
        );
      } else {
        parts.push(baseWorldText);
      }
    } else {
      parts.push('Hiện chưa lấy được dữ liệu quy đổi vàng thế giới XAU/USD.');
    }
  }

  // 4. Dự báo định lượng (Ưu tiên module AI Prediction, fallback về Forecasting Engine)
  if (flags.asksForecast) {
    if (ctx.prediction) {
      const pr = ctx.prediction;
      const sign = pr.expectedChangePercent > 0 ? '+' : '';
      const valText =
        pr.validation.mae !== null
          ? `MAE **${pr.validation.mae}** | RMSE **${pr.validation.rmse}** | MAPE **${pr.validation.mape}%** (${pr.validation.sampleSize} phiên Walk-Forward)`
          : pr.validation.note;
      const techLine = ctx.forecast
        ? `\n• Chỉ báo kỹ thuật: **RSI(14) = ${ctx.forecast.indicators.rsi}** | **SMA-7 = ${ctx.forecast.indicators.sma7.toFixed(2)}** | **SMA-20 = ${ctx.forecast.indicators.sma20.toFixed(2)}**`
        : '';

      parts.push(
        `**Dự báo AI Prediction ${pr.horizonDays} ngày (${pr.symbol} — ${pr.modelName}):**\n` +
          `• Xu hướng: **${formatPredictionTrendLabel(pr.trend)}** | Hiện tại **${pr.currentPrice.toFixed(2)}** → Dự báo **${pr.predictedEndPrice.toFixed(2)} ${pr.unit}** (**${sign}${pr.expectedChangePercent.toFixed(2)}%**, độ bất định 95%: ±${pr.uncertaintyPercent.toFixed(2)}%)\n` +
          `• Kiểm định mô hình: ${valText}` +
          techLine +
          `\n• Lý giải: ${pr.explanation.whySummary}` +
          (pr.explanation.risks[0] ? `\n• Rủi ro cần lưu ý: ${pr.explanation.risks[0]}` : '')
      );
    } else if (ctx.forecast) {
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
      if (ctx.prediction) {
        overviewLines.push(
          `• **AI Prediction (${ctx.prediction.symbol}, ${ctx.prediction.horizonDays}N)**: **${formatPredictionTrendLabel(ctx.prediction.trend)}** (${ctx.prediction.predictedEndPrice.toFixed(2)} ${ctx.prediction.unit})`
        );
      } else if (ctx.forecast) {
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

interface GeminiFunctionCallPart {
  name?: string;
  args?: Record<string, unknown>;
}

interface GeminiResponsePart {
  text?: string;
  thought?: boolean;
  thoughtSignature?: string;
  functionCall?: GeminiFunctionCallPart;
}

interface GeminiCandidateResponse {
  candidates?: Array<{
    content?: {
      role?: string;
      parts?: GeminiResponsePart[];
    };
  }>;
  error?: {
    message?: string;
  };
}

interface GeminiContentTurn {
  role: 'user' | 'model';
  parts: Array<
    | { text: string }
    | {
        functionCall: { name: string; args: Record<string, unknown> };
        thoughtSignature?: string;
      }
    | { functionResponse: { name: string; response: Record<string, unknown> } }
  >;
}

const ALLOWED_TOOL_NAMES = new Set<ChatToolName>([
  'get_price_history',
  'run_prediction',
  'compare_assets',
  'simulate_portfolio',
  'draft_price_alert',
  'analyze_market_sentiment',
]);

const MAX_AGENT_TOOL_ROUNDS = 3;

function emitChunkedTextDelta(
  text: string,
  onEvent?: (event: ChatStreamEvent) => void
): void {
  if (!onEvent || !text) return;
  const chunkSize = 36;
  for (let i = 0; i < text.length; i += chunkSize) {
    onEvent({ type: 'delta', text: text.slice(i, i + chunkSize) });
  }
}

export interface GeminiAgentLoopResult {
  replyText: string;
  toolCalls: ChatToolCallTrace[];
  chart?: ChatChartData;
  metrics: ChatHighlightMetric[];
  actionDraft?: ChatAlertDraftAction;
  dataSources: string[];
  streamedLive?: boolean;
}

/**
 * Đọc luồng SSE thật từ Gemini (`:streamGenerateContent?alt=sse`),
 * đẩy ngay từng mảnh text không phải `thought` qua `onTextDelta` và gom đủ `parts` cho vòng lặp tool.
 */
async function readGeminiSseParts(
  body: ReadableStream<Uint8Array>,
  onTextDelta?: (text: string) => void
): Promise<{ parts: GeminiResponsePart[]; streamedAnyText: boolean }> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  const collectedParts: GeminiResponsePart[] = [];
  let streamedAnyText = false;

  const processLine = (rawLine: string) => {
    const line = rawLine.trim();
    if (!line.startsWith('data:')) return;
    const jsonStr = line.slice(5).trim();
    if (!jsonStr || jsonStr === '[DONE]') return;

    try {
      const chunk = JSON.parse(jsonStr) as GeminiCandidateResponse;
      const chunkParts = chunk?.candidates?.[0]?.content?.parts ?? [];
      for (const part of chunkParts) {
        collectedParts.push(part);
        if (!part.thought && typeof part.text === 'string' && part.text.length > 0) {
          streamedAnyText = true;
          onTextDelta?.(part.text);
        }
      }
    } catch {
      // Bỏ qua chunk JSON chưa hoàn chỉnh
    }
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        processLine(line);
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) {
      for (const line of buffer.split(/\r?\n/)) {
        processLine(line);
      }
    }
  } finally {
    reader.releaseLock();
  }

  return { parts: collectedParts, streamedAnyText };
}

/**
 * Gọi Google Gemini REST API với vòng lặp Agentic Function Calling (tối đa 3 lượt gọi tool).
 * Tương thích hoàn toàn với phản hồi text trực tiếp nếu model không cần gọi công cụ.
 */
export async function callGeminiAgentWithTools(params: {
  apiKey: string;
  model: string;
  message: string;
  history: ChatHistoryTurn[];
  marketContextText: string;
  context: ChatMarketContext;
  maxOutputTokens?: number;
  fetcher?: GeminiFetcher;
  timeoutMs?: number;
  toolDeps?: ChatToolDependencies;
  onEvent?: (event: ChatStreamEvent) => void;
}): Promise<GeminiAgentLoopResult> {
  const useLiveSse = Boolean(params.onEvent);
  const endpoint = useLiveSse
    ? `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        params.model
      )}:streamGenerateContent?alt=sse&key=${encodeURIComponent(params.apiKey)}`
    : `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        params.model
      )}:generateContent?key=${encodeURIComponent(params.apiKey)}`;

  const contents: GeminiContentTurn[] = [];
  const recentHistory = params.history.slice(-MAX_GEMINI_HISTORY_TURNS);

  for (const turn of recentHistory) {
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

  const fetchFn: GeminiFetcher =
    params.fetcher ??
    (async (url, init) => {
      const res = await fetch(url, init);
      return {
        ok: res.ok,
        status: res.status,
        json: () => res.json(),
        body: res.body,
      };
    });

  const toolCalls: ChatToolCallTrace[] = [];
  let toolChart: ChatChartData | undefined;
  const toolMetrics: ChatHighlightMetric[] = [];
  let toolActionDraft: ChatAlertDraftAction | undefined;
  const toolDataSources: string[] = [];

  for (let round = 0; round <= MAX_AGENT_TOOL_ROUNDS; round++) {
    const payload = {
      systemInstruction: {
        parts: [{ text: SYSTEM_INSTRUCTION }],
      },
      contents,
      tools: [
        {
          functionDeclarations: GEMINI_TOOL_DECLARATIONS,
        },
      ],
      toolConfig: {
        functionCallingConfig: {
          mode: round < MAX_AGENT_TOOL_ROUNDS ? 'AUTO' : 'NONE',
        },
      },
      generationConfig: {
        temperature: 0.25,
        topP: 0.9,
        maxOutputTokens: params.maxOutputTokens ?? 1500,
      },
    };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), params.timeoutMs ?? GEMINI_TIMEOUT_MS);

    let parts: GeminiResponsePart[] = [];
    let streamedLive = false;
    try {
      const response = await fetchFn(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      if (!response.ok) {
        let apiErr = `HTTP ${response.status}`;
        try {
          const errData = (await response.json()) as GeminiCandidateResponse;
          if (errData?.error?.message) apiErr = errData.error.message;
        } catch {
          // Giữ mã HTTP nếu phản hồi lỗi không phải JSON
        }
        throw new Error(`Gemini API trả về lỗi: ${apiErr}`);
      }

      if (useLiveSse && response.body) {
        const sseResult = await readGeminiSseParts(response.body, (deltaText) => {
          params.onEvent?.({ type: 'delta', text: deltaText });
        });
        parts = sseResult.parts;
        streamedLive = sseResult.streamedAnyText;
      } else {
        const data = (await response.json()) as GeminiCandidateResponse;
        parts = data?.candidates?.[0]?.content?.parts ?? [];
      }
    } finally {
      clearTimeout(timer);
    }

    const functionCallParts = parts
      .filter(
        (p): p is GeminiResponsePart & { functionCall: { name: ChatToolName; args?: Record<string, unknown> } } =>
          Boolean(
            p.functionCall &&
              typeof p.functionCall.name === 'string' &&
              ALLOWED_TOOL_NAMES.has(p.functionCall.name as ChatToolName)
          )
      )
      .map((p) => ({
        name: p.functionCall.name,
        args: p.functionCall.args && typeof p.functionCall.args === 'object' ? p.functionCall.args : {},
        thoughtSignature: p.thoughtSignature,
      }));

    if (functionCallParts.length > 0 && round < MAX_AGENT_TOOL_ROUNDS) {
      contents.push({
        role: 'model',
        parts: functionCallParts.map((fc) => ({
          functionCall: { name: fc.name, args: fc.args },
          ...(fc.thoughtSignature ? { thoughtSignature: fc.thoughtSignature } : {}),
        })),
      });

      const responseParts: Array<{
        functionResponse: { name: string; response: Record<string, unknown> };
      }> = [];

      for (const fc of functionCallParts) {
        const runningTrace: ChatToolCallTrace = {
          id: `running_${round}_${fc.name}_${Date.now()}`,
          name: fc.name,
          label: getToolDisplayLabel(fc.name),
          args: fc.args,
          status: 'running',
        };
        params.onEvent?.({ type: 'tool_start', tool: runningTrace });

        const execResult = await executeChatTool(fc.name, fc.args, params.context, params.toolDeps);
        toolCalls.push(execResult.trace);
        params.onEvent?.({ type: 'tool_result', tool: execResult.trace });

        if (execResult.chart) toolChart = execResult.chart;
        if (execResult.metrics?.length) toolMetrics.push(...execResult.metrics);
        if (execResult.actionDraft) toolActionDraft = execResult.actionDraft;
        if (execResult.dataSources?.length) toolDataSources.push(...execResult.dataSources);

        responseParts.push({
          functionResponse: {
            name: fc.name,
            response: execResult.result,
          },
        });
      }

      contents.push({
        role: 'user',
        parts: responseParts,
      });
      continue;
    }

    const replyText = parts
      .filter((p) => !p.thought)
      .map((p) => p.text || '')
      .join('')
      .trim();

    if (!replyText) {
      throw new Error('Gemini API không trả về nội dung văn bản hợp lệ');
    }

    return {
      replyText,
      toolCalls,
      chart: toolChart,
      metrics: toolMetrics,
      actionDraft: toolActionDraft,
      dataSources: toolDataSources,
      streamedLive,
    };
  }

  throw new Error('Gemini Agent vượt quá số lượt gọi công cụ tối đa');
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
      ?.filter((p) => !p.thought)
      .map((p) => p.text || '')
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
 * Điều phối tạo câu trả lời cho Trợ lý AI GoldPulse (Agentic Copilot):
 * - Ưu tiên gọi chuỗi model Gemini kèm Function Calling Tools (get_price_history, run_prediction, compare_assets, simulate_portfolio, draft_price_alert)
 * - Tự động fallback sang bộ Agentic Local Fallback (vẫn thực thi được các công cụ chuyên sâu cục bộ) khi thiếu key hoặc model lỗi
 * - Hỗ trợ callback streaming sự kiện (status / tool_start / tool_result / delta / done) cho SSE
 */
export async function generateChatReply(
  input: {
    message: string;
    history?: ChatHistoryTurn[];
    context: ChatMarketContext;
    modelTier?: ChatModelTier;
    previousInteractionId?: string;
  },
  options?: {
    apiKey?: string;
    model?: string;
    fallbackModels?: string[];
    fetcher?: GeminiFetcher;
    interactionsClient?: InteractionsClientLike;
    timeoutMs?: number;
    toolDeps?: ChatToolDependencies;
    onEvent?: (event: ChatStreamEvent) => void;
  }
): Promise<ChatResponsePayload> {
  const apiKey = (options?.apiKey !== undefined ? options.apiKey : process.env.GEMINI_API_KEY)?.trim() || '';
  const requestedTier: ChatModelTier = input.modelTier ?? 'deep';
  const history = input.history ?? [];
  const intentFlags = detectIntentFlags(input.message, input.context);
  const plannedLocalTools = detectLocalAgenticTools(input.message, input.context);

  // Smart Routing: câu hỏi tra cứu giá nhanh tự động chạy model Cân bằng tốc độ cao (~1s)
  // trừ khi caller ghim đích danh `options.model` hoặc `options.fallbackModels`.
  const effectiveModelTier: ChatModelTier =
    requestedTier === 'deep' &&
    !options?.model &&
    !options?.fallbackModels &&
    isFastLookupQuestion(input.message, plannedLocalTools.length)
      ? 'balanced'
      : requestedTier;

  const modelChain = options?.fallbackModels
    ? Array.from(
        new Set([
          options.model?.trim() || (effectiveModelTier === 'balanced' ? BALANCED_GEMINI_MODEL : DEFAULT_GEMINI_MODEL),
          ...options.fallbackModels.map((m) => m.trim()).filter(Boolean),
        ])
      )
    : resolveGeminiModelChain({
        modelTier: effectiveModelTier,
        explicitModel: options?.model,
      });

  const maxOutputTokens = effectiveModelTier === 'balanced' ? 1500 : 2500;

  let metrics = buildHighlightMetrics(input.message, input.context);
  const citations = buildRelevantCitations(input.message, input.context);
  let chart = buildChatChartData(input.message, input.context);
  let dataSources = buildDataSources(input.message, input.context);
  const suggestedQuestions = buildSuggestedQuestions(input.message, input.context);

  options?.onEvent?.({
    type: 'status',
    message: 'Đang kiểm tra dữ liệu thị trường & lập kế hoạch công cụ...',
  });

  // Chặn sớm các câu hỏi rõ ràng ngoài phạm vi dữ liệu GoldPulse hoặc thương hiệu không có trong DB:
  // Không chặn nếu câu hỏi khớp công cụ Agentic (VD: mô phỏng kịch bản hoặc đặt cảnh báo).
  const shouldShortCircuitUnknown =
    plannedLocalTools.length === 0 &&
    ((Boolean(intentFlags.unsupportedBrand) &&
      !intentFlags.hasTrackedBrand &&
      !intentFlags.hasCoffeeEntity) ||
      (intentFlags.isOutOfScope && (intentFlags.hasOffTopic || history.length === 0)));

  if (shouldShortCircuitUnknown) {
    const unknownReply = buildUnknownInfoReply(intentFlags.unsupportedBrand);
    const payload: ChatResponsePayload = {
      success: true,
      reply: unknownReply,
      mode: 'local-fallback',
      model: 'goldpulse-guard-v1',
      citations: [],
      metrics: [],
      dataSources: [],
      suggestedQuestions,
      disclaimer: CHAT_DISCLAIMER,
      generatedAt: new Date().toISOString(),
    };
    emitChunkedTextDelta(unknownReply, options?.onEvent);
    options?.onEvent?.({ type: 'done', payload });
    return payload;
  }

  let mode: ChatProviderMode = 'local-fallback';
  let usedModel = 'goldpulse-local-v1';
  let reply = '';
  let interactionId: string | undefined;
  let streamedLive = false;
  let toolCalls: ChatToolCallTrace[] = [];
  let actionDraft: ChatAlertDraftAction | undefined;

  if (apiKey) {
    const marketContextText = serializeMarketContextForPrompt(input.context, input.message);
    const useInteractionsApi = Boolean(options?.interactionsClient || !options?.fetcher);

    for (const candidateModel of modelChain) {
      try {
        const agentRes = useInteractionsApi
          ? await callGeminiInteractionsAgent({
              apiKey,
              model: candidateModel,
              systemInstruction: SYSTEM_INSTRUCTION,
              message: input.message,
              history,
              marketContextText,
              context: input.context,
              previousInteractionId: input.previousInteractionId,
              maxOutputTokens,
              toolDeps: options?.toolDeps,
              onEvent: options?.onEvent,
              client: options?.interactionsClient,
            })
          : await callGeminiAgentWithTools({
              apiKey,
              model: candidateModel,
              message: input.message,
              history,
              marketContextText,
              context: input.context,
              maxOutputTokens,
              fetcher: options?.fetcher,
              timeoutMs: options?.timeoutMs,
              toolDeps: options?.toolDeps,
              onEvent: options?.onEvent,
            });
        reply = agentRes.replyText;
        interactionId =
          'interactionId' in agentRes && typeof agentRes.interactionId === 'string'
            ? agentRes.interactionId
            : undefined;
        streamedLive = Boolean(agentRes.streamedLive);
        mode = 'gemini';
        usedModel = candidateModel;
        if (agentRes.toolCalls.length > 0) {
          toolCalls = agentRes.toolCalls;
        }
        if (agentRes.chart) {
          chart = agentRes.chart;
        }
        if (agentRes.metrics.length > 0) {
          metrics = agentRes.metrics.slice(0, 3);
        }
        if (agentRes.actionDraft) {
          actionDraft = agentRes.actionDraft;
        }
        if (agentRes.dataSources.length > 0) {
          dataSources = Array.from(new Set([...agentRes.dataSources, ...dataSources])).slice(0, 4);
        }
        break;
      } catch (error) {
        console.warn(
          `[AI CHATBOX] Model "${candidateModel}" gặp lỗi, thử model dự phòng tiếp theo:`,
          error
        );
      }
    }
  }

  // Nếu ở chế độ Local Fallback (không có API key hoặc tất cả model Gemini lỗi):
  // Thực thi bộ công cụ Agentic cục bộ khi câu hỏi yêu cầu (lịch sử dài hạn, dự báo 14/30N, mô phỏng What-If, soạn cảnh báo 1 chạm).
  if (mode !== 'gemini') {
    if (plannedLocalTools.length > 0) {
      const localParts: string[] = [];
      const localMetrics: ChatHighlightMetric[] = [];
      const localSources: string[] = [];

      for (const planned of plannedLocalTools) {
        const runningTrace: ChatToolCallTrace = {
          id: `local_running_${planned.name}_${Date.now()}`,
          name: planned.name,
          label: getToolDisplayLabel(planned.name),
          args: planned.args,
          status: 'running',
        };
        options?.onEvent?.({ type: 'tool_start', tool: runningTrace });

        const execRes = await executeChatTool(
          planned.name,
          planned.args,
          input.context,
          options?.toolDeps
        );
        toolCalls.push(execRes.trace);
        options?.onEvent?.({ type: 'tool_result', tool: execRes.trace });

        if (execRes.replyMarkdown) localParts.push(execRes.replyMarkdown);
        if (execRes.chart) chart = execRes.chart;
        if (execRes.metrics?.length) localMetrics.push(...execRes.metrics);
        if (execRes.actionDraft) actionDraft = execRes.actionDraft;
        if (execRes.dataSources?.length) localSources.push(...execRes.dataSources);
      }

      if (localParts.length > 0) {
        reply = localParts.join('\n\n');
        usedModel = 'goldpulse-agent-local-v2';
        if (localMetrics.length > 0) metrics = localMetrics.slice(0, 3);
        if (localSources.length > 0) {
          dataSources = Array.from(new Set([...localSources, ...dataSources])).slice(0, 4);
        }
      } else {
        reply = generateLocalFallbackReply(input.message, input.context);
      }
    } else {
      reply = generateLocalFallbackReply(input.message, input.context);
    }
  }

  const finalPayload: ChatResponsePayload = {
    success: true,
    reply,
    mode,
    model: usedModel,
    interactionId,
    citations,
    metrics,
    chart,
    dataSources,
    dataUpdatedAt: input.context.updatedAt,
    suggestedQuestions,
    toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
    actionDraft,
    disclaimer: CHAT_DISCLAIMER,
    generatedAt: new Date().toISOString(),
  };

  if (!streamedLive) {
    emitChunkedTextDelta(reply, options?.onEvent);
  }
  options?.onEvent?.({ type: 'done', payload: finalPayload });

  return finalPayload;
}
