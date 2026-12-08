import type {
  AssetType,
  CoffeeWeightInputUnit,
  GoldWeightInputUnit,
  ScannedReceiptDraft,
} from '@goldpulse/types';
import { detectTargetSymbol, normalizeVietnameseText } from './chat-context';
import {
  DEFAULT_FALLBACK_COFFEE_VN_AVG,
  DEFAULT_FALLBACK_SJC_SELL,
  isCoffeeSymbol,
} from './market-constants';

export const MAX_RECEIPT_IMAGE_BYTES = 5 * 1024 * 1024; // 5MB
export const ALLOWED_RECEIPT_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const VALID_GOLD_UNITS = new Set<GoldWeightInputUnit>(['TAEL', 'CHI', 'GRAM', 'OZ']);
const VALID_COFFEE_UNITS = new Set<CoffeeWeightInputUnit>([
  'KG',
  'QUINTAL',
  'TON',
  'BAG_60KG',
  'LB',
]);

export type ReceiptGeminiFetcher = (
  url: string,
  init: RequestInit
) => Promise<{
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
}>;

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

function normalizeDateIso(raw: string | undefined): string {
  const today = new Date().toISOString().slice(0, 10);
  if (!raw) return today;
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const vnMatch = trimmed.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (vnMatch) {
    const day = vnMatch[1].padStart(2, '0');
    const month = vnMatch[2].padStart(2, '0');
    const year = vnMatch[3];
    return `${year}-${month}-${day}`;
  }
  return today;
}

function parseVnNumber(raw: string): number | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;
  // Định dạng VN có dấu chấm ngăn cách hàng nghìn: 88.500.000 hoặc 125.000
  if (/^\d{1,3}(?:\.\d{3})+$/.test(cleaned)) {
    const n = Number(cleaned.replace(/\./g, ''));
    return Number.isFinite(n) ? n : null;
  }
  // Định dạng thập phân dấu phẩy: 88,5
  if (/^\d+,\d+$/.test(cleaned)) {
    const n = Number(cleaned.replace(',', '.'));
    return Number.isFinite(n) ? n : null;
  }
  const n = Number(cleaned.replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
}

/**
 * Bộ phân tích văn bản hóa đơn / phiếu cân tiếng Việt (Deterministic Fallback & Unit Normalizer)
 */
export function parseReceiptTextFallback(rawText: string): ScannedReceiptDraft | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  const normalized = normalizeVietnameseText(trimmed);
  const inferredSymbol = detectTargetSymbol(trimmed, 'SJC_1L');
  const isCoffee =
    isCoffeeSymbol(inferredSymbol) ||
    /(ca phe|coffee|robusta|arabica|phieu can|nhan xo|dak lak|dak nong|gia lai|lam dong|\bkg\b|\btan\b|\bta\b|bao 60)/.test(
      normalized
    );

  const assetType: AssetType = isCoffee ? 'COFFEE' : 'GOLD';
  const symbol = isCoffee
    ? isCoffeeSymbol(inferredSymbol)
      ? inferredSymbol
      : 'COFFEE_DAK_LAK'
    : isCoffeeSymbol(inferredSymbol)
      ? 'SJC_1L'
      : inferredSymbol;

  // Khối lượng & đơn vị
  let quantity = isCoffee ? 500 : 1;
  let inputUnit: GoldWeightInputUnit | CoffeeWeightInputUnit = isCoffee ? 'KG' : 'TAEL';

  const qtyRegex = isCoffee
    ? /(\d+(?:[.,]\d+)?)\s*(tan|ta|bao(?:\s*60\s*kg)?|kg|kilogram|lb)/
    : /(\d+(?:[.,]\d+)?)\s*(luong|cay|chi|gram|\bg\b|oz|ounce)/;

  const qtyMatch = normalized.match(qtyRegex);
  if (qtyMatch) {
    const parsedQty = parseVnNumber(qtyMatch[1]);
    if (parsedQty && parsedQty > 0) quantity = parsedQty;
    const u = qtyMatch[2];
    if (isCoffee) {
      if (u === 'tan') inputUnit = 'TON';
      else if (u === 'ta') inputUnit = 'QUINTAL';
      else if (u.startsWith('bao')) inputUnit = 'BAG_60KG';
      else if (u === 'lb') inputUnit = 'LB';
      else inputUnit = 'KG';
    } else {
      if (u === 'chi') inputUnit = 'CHI';
      else if (u === 'gram' || u === 'g') inputUnit = 'GRAM';
      else if (u === 'oz' || u === 'ounce') inputUnit = 'OZ';
      else inputUnit = 'TAEL';
    }
  }

  // Đơn giá
  let avgBuyPrice = isCoffee ? DEFAULT_FALLBACK_COFFEE_VN_AVG : DEFAULT_FALLBACK_SJC_SELL;
  const priceMatch = normalized.match(
    /(?:don gia|gia mua|gia|muc gia|thanh toan)[^0-9]{0,20}(\d+(?:[.,]\d+)*)\s*(trieu|tr|k|nghin|ngan|d\/chi|\/chi|d\/luong|\/luong|d\/kg|\/kg|vnd|dong|d)?/
  );
  if (priceMatch) {
    const parsedVal = parseVnNumber(priceMatch[1]);
    const unitHint = priceMatch[2] || '';
    if (parsedVal && parsedVal > 0) {
      if (isCoffee) {
        if (unitHint === 'k' || unitHint === 'nghin' || unitHint === 'ngan' || parsedVal < 1000) {
          avgBuyPrice = Math.round(parsedVal * 1000);
        } else {
          avgBuyPrice = Math.round(parsedVal);
        }
      } else {
        if (unitHint.includes('chi')) {
          // Giá theo 1 chỉ -> quy về triệu/lượng (x10)
          const perTael = parsedVal > 1_000_000 ? (parsedVal * 10) / 1_000_000 : parsedVal * 10;
          avgBuyPrice = round2(perTael);
        } else if (parsedVal > 1_000_000) {
          avgBuyPrice = round2(parsedVal / 1_000_000);
        } else {
          avgBuyPrice = round2(parsedVal);
        }
      }
    }
  }

  // Ngày giao dịch
  const dateMatch = trimmed.match(/(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{4}|\d{4}-\d{2}-\d{2})/);
  const boughtAt = normalizeDateIso(dateMatch?.[1]);

  let merchantOrSource: string | undefined;
  if (normalized.includes('sjc')) merchantOrSource = 'SJC';
  else if (normalized.includes('pnj')) merchantOrSource = 'PNJ';
  else if (normalized.includes('doji')) merchantOrSource = 'DOJI';
  else if (normalized.includes('btmc') || normalized.includes('bao tin minh chau'))
    merchantOrSource = 'BTMC';
  else if (isCoffee) merchantOrSource = 'Phiếu cân Tây Nguyên';

  return {
    assetType,
    symbol,
    quantity,
    inputUnit,
    avgBuyPrice,
    boughtAt,
    note: `Quét từ chứng từ${merchantOrSource ? ` (${merchantOrSource})` : ''}`,
    merchantOrSource,
    confidence: 82,
    provider: 'local-parser',
    rawSummary: trimmed.slice(0, 220),
  };
}

function sanitizeExtractedJson(
  parsed: Record<string, unknown>,
  fallbackText?: string
): ScannedReceiptDraft {
  const fallback = fallbackText ? parseReceiptTextFallback(fallbackText) : null;

  const rawSymbol = typeof parsed.symbol === 'string' ? parsed.symbol.trim().toUpperCase() : '';
  const inferredType: AssetType =
    parsed.assetType === 'COFFEE' || isCoffeeSymbol(rawSymbol) ? 'COFFEE' : 'GOLD';
  const symbol = rawSymbol || fallback?.symbol || (inferredType === 'COFFEE' ? 'COFFEE_DAK_LAK' : 'SJC_1L');

  let inputUnit: GoldWeightInputUnit | CoffeeWeightInputUnit =
    inferredType === 'COFFEE' ? 'KG' : 'TAEL';
  if (typeof parsed.inputUnit === 'string') {
    const u = parsed.inputUnit.trim().toUpperCase();
    if (inferredType === 'GOLD' && VALID_GOLD_UNITS.has(u as GoldWeightInputUnit)) {
      inputUnit = u as GoldWeightInputUnit;
    } else if (inferredType === 'COFFEE' && VALID_COFFEE_UNITS.has(u as CoffeeWeightInputUnit)) {
      inputUnit = u as CoffeeWeightInputUnit;
    }
  }

  const rawQty = Number(parsed.quantity);
  const quantity =
    Number.isFinite(rawQty) && rawQty > 0
      ? Math.round(rawQty * 10000) / 10000
      : fallback?.quantity ?? 1;

  const rawPrice = Number(parsed.avgBuyPrice);
  let avgBuyPrice =
    Number.isFinite(rawPrice) && rawPrice > 0
      ? rawPrice
      : fallback?.avgBuyPrice ??
        (inferredType === 'COFFEE' ? DEFAULT_FALLBACK_COFFEE_VN_AVG : DEFAULT_FALLBACK_SJC_SELL);

  if (inferredType === 'GOLD' && avgBuyPrice > 1_000_000) {
    avgBuyPrice = round2(avgBuyPrice / 1_000_000);
  } else if (inferredType === 'COFFEE') {
    avgBuyPrice = Math.round(avgBuyPrice);
  } else {
    avgBuyPrice = round2(avgBuyPrice);
  }

  const boughtAt = normalizeDateIso(
    typeof parsed.boughtAt === 'string' ? parsed.boughtAt : fallback?.boughtAt
  );
  const merchantOrSource =
    typeof parsed.merchantOrSource === 'string' && parsed.merchantOrSource.trim()
      ? parsed.merchantOrSource.trim().slice(0, 80)
      : fallback?.merchantOrSource;
  const note =
    typeof parsed.note === 'string' && parsed.note.trim()
      ? parsed.note.trim().slice(0, 140)
      : `Quét AI Vision${merchantOrSource ? ` (${merchantOrSource})` : ''}`;

  const rawConfidence = Number(parsed.confidence);
  const confidence =
    Number.isFinite(rawConfidence) && rawConfidence >= 0 && rawConfidence <= 100
      ? Math.round(rawConfidence)
      : 90;

  const rawSummary =
    typeof parsed.rawSummary === 'string' && parsed.rawSummary.trim()
      ? parsed.rawSummary.trim().slice(0, 220)
      : `${symbol} · ${quantity} ${inputUnit} · ${avgBuyPrice}`;

  return {
    assetType: inferredType,
    symbol,
    quantity,
    inputUnit,
    avgBuyPrice,
    boughtAt,
    note,
    merchantOrSource,
    confidence,
    provider: 'gemini-vision',
    rawSummary,
  };
}

/**
 * Trích xuất thông tin lô Vàng / Cà phê từ ảnh hóa đơn hoặc phiếu cân bằng Gemini Vision,
 * kèm parser văn bản fallback khi chạy offline hoặc có hintText.
 */
export async function scanReceiptWithAi(input: {
  imageBase64?: string;
  mimeType?: string;
  hintText?: string;
  apiKey?: string;
  fetcher?: ReceiptGeminiFetcher;
}): Promise<ScannedReceiptDraft> {
  const cleanHint = input.hintText?.trim() || '';
  const cleanBase64 = input.imageBase64
    ? input.imageBase64.replace(/^data:[^;]+;base64,/, '').trim()
    : '';
  const cleanMime = input.mimeType?.trim().toLowerCase() || 'image/jpeg';

  if (cleanBase64) {
    if (!ALLOWED_RECEIPT_MIME_TYPES.has(cleanMime)) {
      throw new Error('Định dạng ảnh chưa hỗ trợ. Vui lòng chọn ảnh JPG, PNG hoặc WebP.');
    }
    const approxBytes = Math.floor((cleanBase64.length * 3) / 4);
    if (approxBytes > MAX_RECEIPT_IMAGE_BYTES) {
      throw new Error('Ảnh chứng từ vượt quá giới hạn tối đa 5MB.');
    }
  } else if (!cleanHint) {
    throw new Error('Vui lòng tải lên ảnh hóa đơn/phiếu cân hoặc nhập nội dung chứng từ.');
  }

  const apiKey = (input.apiKey !== undefined ? input.apiKey : process.env.GEMINI_API_KEY)?.trim();

  if (!apiKey || !cleanBase64) {
    if (cleanHint) {
      const fallback = parseReceiptTextFallback(cleanHint);
      if (fallback) return fallback;
    }
    throw new Error(
      'Chưa cấu hình GEMINI_API_KEY để đọc ảnh hóa đơn trực tiếp. Bạn có thể cấu hình GEMINI_API_KEY hoặc dùng mẫu thử chứng từ.'
    );
  }

  const models = [
    process.env.GEMINI_BALANCED_MODEL?.trim() || 'gemini-2.5-flash',
    'gemini-2.0-flash',
  ];

  const prompt = [
    'Bạn là hệ thống OCR chứng từ tài chính & nông sản Việt Nam (Vàng & Cà phê).',
    'Hãy đọc ảnh hóa đơn mua vàng (SJC, DOJI, PNJ, BTMC...) hoặc phiếu cân/thu mua cà phê (Đắk Lắk, Đắk Nông, Gia Lai, Lâm Đồng) và trả về DUY NHẤT JSON hợp lệ theo schema:',
    '{"assetType":"GOLD|COFFEE","symbol":"SJC_1L|SJC_NHAN|DOJI_HN|PNJ_24K|BTMC_SJC|COFFEE_DAK_LAK|COFFEE_DAK_NONG|COFFEE_GIA_LAI|COFFEE_LAM_DONG|COFFEE_VN_AVG","quantity":number,"inputUnit":"TAEL|CHI|GRAM|OZ|KG|QUINTAL|TON|BAG_60KG|LB","avgBuyPrice":number,"boughtAt":"YYYY-MM-DD","merchantOrSource":"string","note":"string","confidence":0-100,"rawSummary":"string"}',
    'QUY TẮC QUY ĐỔI ĐƠN VỊ BẮT BUỘC:',
    '- Nếu là VÀNG: `avgBuyPrice` luôn tính theo **triệu VNĐ / 1 lượng** (VD: 88.500.000 đ/lượng => 88.5; 8.650.000 đ/chỉ => 86.5). `inputUnit` giữ đúng đơn vị ghi trên hóa đơn (TAEL=lượng, CHI=chỉ, GRAM=gram).',
    '- Nếu là CÀ PHÊ nội địa: `avgBuyPrice` tính theo **VNĐ / 1 kg** (VD: 124500). `inputUnit` giữ đúng đơn vị trên phiếu cân (KG, QUINTAL=tạ, TON=tấn, BAG_60KG=bao 60kg).',
    cleanHint ? `Gợi ý bổ sung từ người dùng: ${cleanHint}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const fetchFn: ReceiptGeminiFetcher =
    input.fetcher ??
    (async (url, init) => {
      const res = await fetch(url, init);
      return {
        ok: res.ok,
        status: res.status,
        json: () => res.json(),
      };
    });

  for (const model of Array.from(new Set(models))) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);

    try {
      const res = await fetchFn(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                { text: prompt },
                { inlineData: { mimeType: cleanMime, data: cleanBase64 } },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.1,
            maxOutputTokens: 500,
            responseMimeType: 'application/json',
          },
        }),
        signal: controller.signal,
      });

      if (!res.ok) continue;

      const json = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const rawText = json?.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || '')
        .join('')
        .trim();
      if (!rawText) continue;

      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      return sanitizeExtractedJson(parsed, cleanHint || undefined);
    } catch {
      // Thử model fallback tiếp theo
    } finally {
      clearTimeout(timer);
    }
  }

  if (cleanHint) {
    const fallback = parseReceiptTextFallback(cleanHint);
    if (fallback) return fallback;
  }

  throw new Error('Không thể nhận diện thông tin từ ảnh hóa đơn lúc này. Vui lòng thử lại với ảnh rõ nét hơn.');
}
