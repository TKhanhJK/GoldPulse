import { GoogleGenAI } from '@google/genai';
import type { NewsCategory, NewsSentiment, ScrapedNewsItem } from '@goldpulse/types';

export const GEMINI_DECISION_MODEL = 'gemini-decision-1';

export interface NewsAiAnalysisResult {
  sentiment: NewsSentiment;
  impactScore: number; // 1..5
  confidence?: number; // 0..1 calibrated confidence từ Decisions API
  tags: string[];
  aiSummary: string;
  provider: 'gemini-decision' | 'gemini' | 'rule-engine';
}

export interface DecisionsClientLike {
  decisions: {
    create: (params: Record<string, unknown>) => Promise<{
      answers?: Record<
        string,
        {
          type?: string;
          choice?: string;
          score?: number;
          confidence?: number;
        }
      >;
    }>;
  };
}

function normalizeText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

const BULLISH_PATTERNS: Array<{ pattern: RegExp; weight: number }> = [
  { pattern: /(tang manh|tang vot|lap dinh|ky luc|vuot nguong|bung no|leo thang|but pha|tang gia)/, weight: 2 },
  { pattern: /(han han|suong gia|mat mua|suy giam nguon cung|ton kho[^.]{0,20}giam|thieu hut)/, weight: 2.5 },
  { pattern: /(cat giam lai suat|noi long|bat tang|nhu cau cao|tich tru|cang thang dia chinh tri)/, weight: 1.5 },
  { pattern: /(phuc hoi|khoi sac|tang nhe|nhich tang|neo cao)/, weight: 1 },
];

const BEARISH_PATTERNS: Array<{ pattern: RegExp; weight: number }> = [
  { pattern: /(gia[^.]{0,20}(?:giam manh|lao doc|giam sau|rot gia)|lao doc|rot gia|ban thao|ha nhiet)/, weight: 2 },
  { pattern: /(ban vang binh on|dau thau vang|tang cung|on dinh thi truong|kiem soat chenh lech)/, weight: 1.5 },
  { pattern: /(thu hoach ro|nguon cung doi dao|ton kho[^.]{0,20}tang|ap luc chot loi|dxy tang|fed giu lai suat cao)/, weight: 1.5 },
  { pattern: /(giam nhe|dieu chinh|chung lai|suy yeu)/, weight: 1 },
];

const TAG_RULES: Array<{ pattern: RegExp; tag: string; category?: NewsCategory | 'BOTH' }> = [
  { pattern: /(nhnn|ngan hang nha nuoc)/, tag: 'NHNN', category: 'GOLD' },
  { pattern: /(nghi dinh 24|nd 24)/, tag: 'Nghị định 24', category: 'GOLD' },
  { pattern: /(dau thau|binh on|big 4)/, tag: 'Bình ổn giá', category: 'GOLD' },
  { pattern: /\b(sjc|doji|pnj|btmc)\b/, tag: 'Vàng nội địa', category: 'GOLD' },
  { pattern: /(fed|lai suat|lam phat|cpi|dxy|xau)/, tag: 'Vĩ mô Fed/USD', category: 'BOTH' },
  { pattern: /(brazil|thoi tiet|han han|suong gia|el nino|la nina)/, tag: 'Thời tiết Brazil', category: 'COFFEE' },
  { pattern: /(ton kho|\bice\b|london|new york|robusta|arabica)/, tag: 'Sàn ICE', category: 'COFFEE' },
  { pattern: /(tay nguyen|dak lak|dak nong|gia lai|lam dong|mua vu|thu hoach)/, tag: 'Vụ mùa Tây Nguyên', category: 'COFFEE' },
  { pattern: /(xuat khau|vicofa|eudr|kim ngach)/, tag: 'Xuất khẩu', category: 'COFFEE' },
];

/**
 * Bộ phân tích tâm lý & tác động tin tức tài chính tiếng Việt (Deterministic Fallback, 0ms)
 */
export function analyzeNewsSentimentDeterministic(
  item: Pick<ScrapedNewsItem, 'title' | 'summary' | 'source' | 'category'>
): NewsAiAnalysisResult {
  const fullText = `${item.title} ${item.summary}`;
  const normalized = normalizeText(fullText);
  const category: NewsCategory = item.category === 'COFFEE' ? 'COFFEE' : 'GOLD';

  let bullScore = 0;
  let bearScore = 0;

  for (const rule of BULLISH_PATTERNS) {
    if (rule.pattern.test(normalized)) {
      bullScore += rule.weight;
    }
  }
  for (const rule of BEARISH_PATTERNS) {
    if (rule.pattern.test(normalized)) {
      bearScore += rule.weight;
    }
  }

  const net = bullScore - bearScore;
  const sentiment: NewsSentiment =
    net >= 1 ? 'BULLISH' : net <= -1 ? 'BEARISH' : 'NEUTRAL';

  const tags: string[] = [];
  for (const rule of TAG_RULES) {
    if (
      (rule.category === 'BOTH' || rule.category === category) &&
      rule.pattern.test(normalized) &&
      !tags.includes(rule.tag)
    ) {
      tags.push(rule.tag);
    }
  }
  if (tags.length === 0) {
    tags.push(category === 'COFFEE' ? 'Thị trường Cà phê' : 'Thị trường Vàng');
  }

  const isPolicySource = /(sbv|nhnn|ngan hang nha nuoc|chinh phu|bo tai chinh)/i.test(item.source);
  const rawMagnitude = Math.max(bullScore, bearScore) + (isPolicySource ? 1.5 : 0) + (tags.length >= 2 ? 0.5 : 0);
  const impactScore = Math.max(1, Math.min(5, Math.round(1.5 + rawMagnitude)));

  const assetLabel = category === 'COFFEE' ? 'giá cà phê' : 'giá vàng';
  const impactLabel =
    sentiment === 'BULLISH'
      ? `Tín hiệu hỗ trợ xu hướng tăng ${assetLabel}`
      : sentiment === 'BEARISH'
        ? `Tín hiệu gây áp lực điều chỉnh lên ${assetLabel}`
        : `Tác động trung tính, theo dõi thêm diễn biến ${assetLabel}`;

  const shortSummary = item.summary.trim().slice(0, 140);
  const aiSummary = `${impactLabel} (${tags.slice(0, 2).join(', ')}). ${shortSummary}${
    item.summary.trim().length > 140 ? '...' : ''
  }`;

  return {
    sentiment,
    impactScore,
    tags: tags.slice(0, 4),
    aiSummary,
    provider: 'rule-engine',
  };
}

/**
 * Phân loại cảm xúc (choice) & điểm tác động 1-5 (score) bằng Gemini Decisions API (`gemini-decision-1`, v1beta):
 * - Trả về xác suất hiệu chuẩn (calibrated) với 0 output tokens (~350-500ms)
 * - Trả về `null` nếu thiếu key hoặc API lỗi để caller tự fallback
 */
export async function analyzeNewsWithGeminiDecisions(
  item: Pick<ScrapedNewsItem, 'title' | 'summary' | 'source' | 'category'>,
  options?: { apiKey?: string; client?: DecisionsClientLike }
): Promise<NewsAiAnalysisResult | null> {
  const apiKey = (options?.apiKey ?? process.env.GEMINI_API_KEY)?.trim();
  if (!apiKey && !options?.client) {
    return null;
  }

  const fallback = analyzeNewsSentimentDeterministic(item);
  const assetLabel = item.category === 'COFFEE' ? 'giá cà phê' : 'giá vàng';
  const inputText = [
    `Nhóm tài sản: ${item.category === 'COFFEE' ? 'Cà phê' : 'Vàng'}`,
    `Nguồn: ${item.source}`,
    `Tiêu đề: ${item.title}`,
    `Tóm tắt: ${item.summary}`,
  ].join('\n');

  try {
    const ai: DecisionsClientLike =
      options?.client ??
      (new GoogleGenAI({
        apiKey,
        apiVersion: 'v1beta',
      }) as unknown as DecisionsClientLike);

    const result = await ai.decisions.create({
      model: GEMINI_DECISION_MODEL,
      input: inputText,
      questions: {
        sentiment: {
          type: 'choice',
          instructions: `Phân loại tác động của bài báo tài chính này tới xu hướng ${assetLabel}.`,
          criteria: {
            BULLISH: `Hỗ trợ xu hướng tăng ${assetLabel}`,
            BEARISH: `Gây áp lực giảm hoặc điều chỉnh ${assetLabel}`,
            NEUTRAL: `Tác động trung tính, thông tin chung hoặc không rõ xu hướng`,
          },
        },
        impact: {
          type: 'score',
          instructions: `Đánh giá mức độ tác động của tin tức tới thị trường ${assetLabel} theo thang 5 mức.`,
          criteria: [
            'Mức 1: Tác động rất thấp, tin phụ hoặc tham khảo',
            'Mức 2: Tác động nhẹ trong ngắn hạn',
            'Mức 3: Tác động trung bình, đáng chú ý trong phiên',
            'Mức 4: Tác động mạnh tới biến động giá trong ngày',
            'Mức 5: Tác động rất mạnh, chính sách lớn hoặc biến động kỷ lục',
          ],
        },
      },
    });

    const sentimentAns = result?.answers?.sentiment;
    const impactAns = result?.answers?.impact;
    if (!sentimentAns || sentimentAns.type !== 'choice') {
      return null;
    }

    const sentiment: NewsSentiment =
      sentimentAns.choice === 'BULLISH' ||
      sentimentAns.choice === 'BEARISH' ||
      sentimentAns.choice === 'NEUTRAL'
        ? sentimentAns.choice
        : fallback.sentiment;

    const impactScore =
      impactAns?.type === 'score' && typeof impactAns.score === 'number' && Number.isFinite(impactAns.score)
        ? Math.max(1, Math.min(5, Math.round(impactAns.score) + 1))
        : fallback.impactScore;

    const confidence =
      typeof sentimentAns.confidence === 'number' && Number.isFinite(sentimentAns.confidence)
        ? Math.round(sentimentAns.confidence * 1000) / 1000
        : undefined;

    const confText = confidence !== undefined ? ` · tin cậy ${Math.round(confidence * 100)}%` : '';
    const impactLabel =
      sentiment === 'BULLISH'
        ? `Tín hiệu hỗ trợ tăng ${assetLabel}`
        : sentiment === 'BEARISH'
          ? `Tín hiệu gây áp lực giảm ${assetLabel}`
          : `Tác động trung tính với ${assetLabel}`;
    const shortSummary = item.summary.trim().slice(0, 140);
    const aiSummary = `${impactLabel} (${fallback.tags.slice(0, 2).join(', ')}${confText}). ${shortSummary}${
      item.summary.trim().length > 140 ? '...' : ''
    }`;

    return {
      sentiment,
      impactScore,
      confidence,
      tags: fallback.tags,
      aiSummary,
      provider: 'gemini-decision',
    };
  } catch {
    return null;
  }
}

/**
 * Phân tích bài báo bằng Gemini Decisions API (`gemini-decision-1`) làm ưu tiên số 1,
 * tự động fallback sang Gemini Flash JSON Output (`gemini-3.5-flash-lite`) và rule-engine nội bộ.
 */
export async function analyzeNewsArticleWithAi(
  item: Pick<ScrapedNewsItem, 'title' | 'summary' | 'source' | 'category'>,
  options?: { apiKey?: string; timeoutMs?: number; decisionsClient?: DecisionsClientLike }
): Promise<NewsAiAnalysisResult> {
  const apiKey = (options?.apiKey ?? process.env.GEMINI_API_KEY)?.trim();
  const fallback = analyzeNewsSentimentDeterministic(item);
  if (!apiKey && !options?.decisionsClient) {
    return fallback;
  }

  // Ưu tiên 1: Gemini Decisions API (0 output tokens, xác suất hiệu chuẩn ~400ms)
  const decisionResult = await analyzeNewsWithGeminiDecisions(item, {
    apiKey,
    client: options?.decisionsClient,
  });
  if (decisionResult) {
    return decisionResult;
  }

  if (!apiKey) {
    return fallback;
  }

  const model = process.env.GEMINI_BALANCED_MODEL?.trim() || 'gemini-3.5-flash-lite';
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const prompt = [
    'Phân tích ngắn gọn bài báo tài chính/hàng hóa Việt Nam sau và trả về DUY NHẤT JSON hợp lệ theo schema:',
    '{"sentiment":"BULLISH|BEARISH|NEUTRAL","impactScore":1-5,"tags":["tag1","tag2"],"aiSummary":"1 câu tiếng Việt tóm tắt tác động cốt lõi tới giá"}',
    `Nhóm: ${item.category === 'COFFEE' ? 'Cà phê' : 'Vàng'} | Nguồn: ${item.source}`,
    `Tiêu đề: ${item.title}`,
    `Tóm tắt: ${item.summary}`,
  ].join('\n');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options?.timeoutMs ?? 6000);

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.1,
          maxOutputTokens: 240,
          responseMimeType: 'application/json',
        },
      }),
      signal: controller.signal,
    });

    if (!res.ok) return fallback;

    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = json?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim();
    if (!rawText) return fallback;

    const parsed = JSON.parse(rawText) as {
      sentiment?: string;
      impactScore?: number;
      tags?: unknown;
      aiSummary?: string;
    };

    const sentiment: NewsSentiment =
      parsed.sentiment === 'BULLISH' || parsed.sentiment === 'BEARISH' || parsed.sentiment === 'NEUTRAL'
        ? parsed.sentiment
        : fallback.sentiment;
    const impactScore =
      typeof parsed.impactScore === 'number' && Number.isFinite(parsed.impactScore)
        ? Math.max(1, Math.min(5, Math.round(parsed.impactScore)))
        : fallback.impactScore;
    const tags = Array.isArray(parsed.tags)
      ? parsed.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0).slice(0, 4)
      : fallback.tags;
    const aiSummary =
      typeof parsed.aiSummary === 'string' && parsed.aiSummary.trim().length >= 10
        ? parsed.aiSummary.trim().slice(0, 260)
        : fallback.aiSummary;

    return {
      sentiment,
      impactScore,
      tags: tags.length > 0 ? tags : fallback.tags,
      aiSummary,
      provider: 'gemini',
    };
  } catch {
    return fallback;
  } finally {
    clearTimeout(timer);
  }
}
