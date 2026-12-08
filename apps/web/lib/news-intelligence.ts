import { prisma } from '@goldpulse/database';
import { analyzeNewsSentimentDeterministic } from '@goldpulse/crawler';
import type {
  AssetType,
  MarketAnomalyItem,
  MarketSentimentSummary,
  NewsCategory,
  NewsSentiment,
} from '@goldpulse/types';
import type { DailyDigestPayload } from './telegram-service';

export function parseNewsTags(rawTags: string | null | undefined): string[] {
  if (!rawTags) return [];
  try {
    const parsed = JSON.parse(rawTags);
    if (Array.isArray(parsed)) {
      return parsed.filter((t): t is string => typeof t === 'string' && t.trim().length > 0);
    }
    return [];
  } catch {
    return [];
  }
}

export function normalizeSentimentValue(raw: string | null | undefined): NewsSentiment | null {
  if (raw === 'BULLISH' || raw === 'BEARISH' || raw === 'NEUTRAL') {
    return raw;
  }
  return null;
}

/**
 * Đảm bảo mọi bài viết trả về API đều có metadata Sentiment/Impact (tự suy luận nếu DB cũ chưa có)
 */
export function resolveNewsAiFields(row: {
  title: string;
  summary: string;
  source: string;
  category?: string;
  sentiment?: string | null;
  impactScore?: number | null;
  aiSummary?: string | null;
  tags?: string | null;
  analyzedAt?: Date | null;
}) {
  const existingSentiment = normalizeSentimentValue(row.sentiment);
  if (existingSentiment && row.impactScore) {
    return {
      sentiment: existingSentiment,
      impactScore: row.impactScore,
      aiSummary: row.aiSummary ?? null,
      tags: parseNewsTags(row.tags),
      analyzedAt: row.analyzedAt ? row.analyzedAt.toISOString() : null,
    };
  }

  const computed = analyzeNewsSentimentDeterministic({
    title: row.title,
    summary: row.summary,
    source: row.source,
    category: row.category === 'COFFEE' ? 'COFFEE' : 'GOLD',
  });

  return {
    sentiment: computed.sentiment,
    impactScore: computed.impactScore,
    aiSummary: row.aiSummary ?? computed.aiSummary,
    tags: parseNewsTags(row.tags).length > 0 ? parseNewsTags(row.tags) : computed.tags,
    analyzedAt: row.analyzedAt ? row.analyzedAt.toISOString() : null,
  };
}

/**
 * Tổng hợp Chỉ số Tâm lý Thị trường (0-100) từ kho tin tức 30 ngày gần nhất
 */
export async function computeMarketSentimentSummary(
  category: 'ALL' | NewsCategory = 'ALL'
): Promise<MarketSentimentSummary> {
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - 30);

  const where: Record<string, unknown> = {
    publishedAt: { gte: startDate },
  };
  if (category === 'GOLD' || category === 'COFFEE') {
    where.category = category;
  }

  let rows = await prisma.news.findMany({
    where,
    orderBy: { publishedAt: 'desc' },
    take: 40,
    select: {
      title: true,
      summary: true,
      source: true,
      category: true,
      sentiment: true,
      impactScore: true,
      aiSummary: true,
      tags: true,
      analyzedAt: true,
    },
  });

  // Fallback nếu DB chỉ có tin cũ hơn 30 ngày
  if (rows.length === 0) {
    const fallbackWhere: Record<string, unknown> = {};
    if (category === 'GOLD' || category === 'COFFEE') {
      fallbackWhere.category = category;
    }
    rows = await prisma.news.findMany({
      where: fallbackWhere,
      orderBy: { publishedAt: 'desc' },
      take: 25,
      select: {
        title: true,
        summary: true,
        source: true,
        category: true,
        sentiment: true,
        impactScore: true,
        aiSummary: true,
        tags: true,
        analyzedAt: true,
      },
    });
  }

  if (rows.length === 0) {
    return {
      category,
      score: 50,
      label: 'NEUTRAL',
      totalAnalyzed: 0,
      bullishCount: 0,
      bearishCount: 0,
      neutralCount: 0,
      topTags: [],
      headlineInsight: 'Chưa có đủ dữ liệu tin tức để đo lường tâm lý thị trường.',
    };
  }

  let bullishCount = 0;
  let bearishCount = 0;
  let neutralCount = 0;
  let weightedSum = 0;
  let totalWeight = 0;
  const tagCounts = new Map<string, number>();

  for (const r of rows) {
    const ai = resolveNewsAiFields(r);
    const weight = Math.max(1, ai.impactScore);
    totalWeight += weight;

    if (ai.sentiment === 'BULLISH') {
      bullishCount += 1;
      weightedSum += weight * 1;
    } else if (ai.sentiment === 'BEARISH') {
      bearishCount += 1;
      weightedSum -= weight * 1;
    } else {
      neutralCount += 1;
    }

    for (const tag of ai.tags) {
      tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
    }
  }

  const normalizedNet = totalWeight > 0 ? weightedSum / totalWeight : 0; // [-1, 1]
  const score = Math.max(0, Math.min(100, Math.round((normalizedNet + 1) * 50)));
  const label: NewsSentiment = score >= 58 ? 'BULLISH' : score <= 42 ? 'BEARISH' : 'NEUTRAL';

  const topTags = Array.from(tagCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([tag]) => tag);

  const marketName =
    category === 'COFFEE' ? 'Cà phê' : category === 'GOLD' ? 'Vàng' : 'Vàng & Cà phê';
  const moodDesc =
    label === 'BULLISH'
      ? 'nghiêng về tích cực / hỗ trợ giá tăng'
      : label === 'BEARISH'
        ? 'thận trọng / có áp lực điều chỉnh'
        : 'cân bằng trung tính';

  const headlineInsight =
    `Chỉ số tâm lý tin tức ${marketName} đạt ${score}/100 (${moodDesc}) dựa trên ${rows.length} bài báo gần nhất ` +
    `(${bullishCount} tích cực · ${neutralCount} trung tính · ${bearishCount} áp lực giảm).` +
    (topTags.length > 0 ? ` Chủ đề nổi bật: ${topTags.slice(0, 3).join(', ')}.` : '');

  return {
    category,
    score,
    label,
    totalAnalyzed: rows.length,
    bullishCount,
    bearishCount,
    neutralCount,
    topTags,
    headlineInsight,
  };
}

/**
 * AI Anomaly Attribution: ghép tin tức xung quanh các phiên biến động Z-Score bất thường
 * để lý giải nguyên nhân đột biến trên /analytics.
 */
export async function attributeAnomaliesWithNews(
  symbol: string,
  anomalies: MarketAnomalyItem[],
  assetType: AssetType
): Promise<MarketAnomalyItem[]> {
  if (anomalies.length === 0) return [];

  const category: NewsCategory = assetType === 'COFFEE' ? 'COFFEE' : 'GOLD';
  const newsRows = await prisma.news.findMany({
    where: { category },
    orderBy: { publishedAt: 'desc' },
    take: 40,
    select: {
      title: true,
      summary: true,
      source: true,
      url: true,
      category: true,
      sentiment: true,
      impactScore: true,
      aiSummary: true,
      tags: true,
      analyzedAt: true,
      publishedAt: true,
    },
  });

  const enrichedNews = newsRows.map((n) => ({
    ...n,
    ai: resolveNewsAiFields(n),
    timeMs: n.publishedAt.getTime(),
  }));

  return anomalies.map((anomaly) => {
    const anomalyMs = new Date(`${anomaly.date}T12:00:00Z`).getTime();
    const threeDaysMs = 3 * 24 * 60 * 60 * 1000;

    // Ưu tiên tin trong cửa sổ +-3 ngày quanh phiên bất thường và cùng chiều sentiment nếu có
    const nearby = enrichedNews
      .filter((n) => Math.abs(n.timeMs - anomalyMs) <= threeDaysMs)
      .sort((a, b) => Math.abs(a.timeMs - anomalyMs) - Math.abs(b.timeMs - anomalyMs));

    const matched = (nearby.length > 0 ? nearby : enrichedNews).slice(0, 2);
    const relatedNews = matched.map((m) => ({
      title: m.title,
      source: m.source,
      url: m.url,
      sentiment: m.ai.sentiment,
    }));

    let aiAttribution: string;
    if (matched.length > 0) {
      const lead = matched[0];
      const windowLabel =
        Math.abs(lead.timeMs - anomalyMs) <= threeDaysMs
          ? 'cùng giai đoạn'
          : 'gần nhất trong hệ thống';
      const directionDesc =
        anomaly.direction === 'SPIKE_UP'
          ? `đà tăng đột biến (+${anomaly.dailyChangePercent.toFixed(2)}%, Z=${anomaly.zScore})`
          : `nhịp giảm mạnh (${anomaly.dailyChangePercent.toFixed(2)}%, Z=${anomaly.zScore})`;
      aiAttribution =
        `Phiên ${anomaly.date} (${symbol}) ghi nhận ${directionDesc}; ` +
        `tin tức ${windowLabel} từ [${lead.source}] ("${lead.title}") mang sắc thái ${lead.ai.sentiment} ` +
        `(tác động ${lead.ai.impactScore}/5) là chất xúc tác đáng chú ý.`;
    } else {
      aiAttribution =
        anomaly.direction === 'SPIKE_UP'
          ? `Biến động tăng vượt ngưỡng thống kê (Z=${anomaly.zScore}), thường phản ánh lực cầu tăng đột ngột hoặc biến động giá sàn quốc tế.`
          : `Biến động giảm vượt ngưỡng thống kê (Z=${anomaly.zScore}), thường gắn với áp lực chốt lời hoặc điều chỉnh theo giá thế giới.`;
    }

    return {
      ...anomaly,
      aiAttribution,
      relatedNews,
    };
  });
}

const BRIEFING_CACHE = new Map<string, { text: string; createdAt: number }>();
const BRIEFING_CACHE_TTL_MS = 3 * 60 * 60 * 1000; // 3 giờ

const NEWS_REFRESH_COOLDOWN_MS = 60_000;
let lastLiveNewsRefreshMs = 0;

export function resetNewsRefreshCooldown(): void {
  lastLiveNewsRefreshMs = 0;
}

export function tryAcquireNewsRefreshSlot(now = Date.now()): boolean {
  if (now - lastLiveNewsRefreshMs >= NEWS_REFRESH_COOLDOWN_MS) {
    lastLiveNewsRefreshMs = now;
    return true;
  }
  return false;
}

export function clearDailyAiBriefingCache(): void {
  BRIEFING_CACHE.clear();
}

/**
 * Sinh nhận định thị trường hàng ngày (3-4 câu) cho Bản tin 08:30 & 17:00.
 * Chỉ gọi Gemini Flash 1 lần mỗi phiên (cache theo ngày + ca), fallback tức thời khi không có API key.
 */
export async function generateDailyAiBriefing(
  digest: Omit<DailyDigestPayload, 'aiBriefing'>,
  options?: { apiKey?: string; bypassCache?: boolean }
): Promise<string> {
  const dateKey = digest.generatedAt.toISOString().slice(0, 10);
  const cacheKey = `${dateKey}:${digest.sessionLabel}`;

  if (!options?.bypassCache) {
    const cached = BRIEFING_CACHE.get(cacheKey);
    if (cached && Date.now() - cached.createdAt < BRIEFING_CACHE_TTL_MS) {
      return cached.text;
    }
  }

  const [goldSentiment, coffeeSentiment] = await Promise.all([
    computeMarketSentimentSummary('GOLD').catch(() => null),
    computeMarketSentimentSummary('COFFEE').catch(() => null),
  ]);

  const goldLead = digest.goldRows[0];
  const coffeeLead = digest.coffeeRows[0];
  const sessionText =
    digest.sessionLabel === 'MORNING' ? 'đầu ngày (08:30)' : 'cuối ngày (17:00)';

  const deterministicBriefing = [
    `Nhận định AI phiên ${sessionText}:`,
    goldLead
      ? `${goldLead.label} đang ở mức ${goldLead.valueText}${goldLead.deltaText ? ` (${goldLead.deltaText})` : ''}.`
      : null,
    coffeeLead
      ? `${coffeeLead.label} ghi nhận ${coffeeLead.valueText}${coffeeLead.deltaText ? ` (${coffeeLead.deltaText})` : ''}.`
      : null,
    digest.worldSummary || null,
    goldSentiment && goldSentiment.totalAnalyzed > 0
      ? `Tâm lý tin tức Vàng đạt ${goldSentiment.score}/100 (${goldSentiment.label})` +
        (coffeeSentiment && coffeeSentiment.totalAnalyzed > 0
          ? `, Cà phê đạt ${coffeeSentiment.score}/100 (${coffeeSentiment.label}).`
          : '.')
      : null,
  ]
    .filter(Boolean)
    .join(' ');

  const apiKey = (options?.apiKey ?? process.env.GEMINI_API_KEY)?.trim();
  if (!apiKey) {
    BRIEFING_CACHE.set(cacheKey, { text: deterministicBriefing, createdAt: Date.now() });
    return deterministicBriefing;
  }

  const model = process.env.GEMINI_BALANCED_MODEL?.trim() || 'gemini-2.5-flash';
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const prompt = [
    `Hãy viết đúng 3 câu ngắn gọn, súc tích bằng tiếng Việt (không dùng markdown, không cam kết lợi nhuận) nhận định bản tin thị trường ${sessionText} của GoldPulse dựa hoàn toàn trên số liệu sau:`,
    `Vàng: ${digest.goldRows.map((r) => `${r.label}: ${r.valueText} (${r.deltaText ?? '0'})`).join('; ') || 'Chưa có'}`,
    `Cà phê: ${digest.coffeeRows.map((r) => `${r.label}: ${r.valueText} (${r.deltaText ?? '0'})`).join('; ') || 'Chưa có'}`,
    `Thế giới: ${digest.worldSummary ?? 'Không có'}`,
    `Tâm lý tin tức Vàng: ${goldSentiment?.score ?? 50}/100 (${goldSentiment?.label ?? 'NEUTRAL'}) | Cà phê: ${coffeeSentiment?.score ?? 50}/100 (${coffeeSentiment?.label ?? 'NEUTRAL'})`,
  ].join('\n');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.2, maxOutputTokens: 280 },
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      BRIEFING_CACHE.set(cacheKey, { text: deterministicBriefing, createdAt: Date.now() });
      return deterministicBriefing;
    }

    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const aiText = json?.candidates?.[0]?.content?.parts
      ?.map((p) => p.text || '')
      .join('')
      .trim();

    const finalText = aiText && aiText.length >= 25 ? aiText : deterministicBriefing;
    BRIEFING_CACHE.set(cacheKey, { text: finalText, createdAt: Date.now() });
    return finalText;
  } catch {
    BRIEFING_CACHE.set(cacheKey, { text: deterministicBriefing, createdAt: Date.now() });
    return deterministicBriefing;
  } finally {
    clearTimeout(timer);
  }
}
