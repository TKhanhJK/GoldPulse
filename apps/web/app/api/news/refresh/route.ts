import { NextRequest, NextResponse } from 'next/server';
import { NewsCrawlerService } from '@goldpulse/crawler';
import { getNewsData } from '@/lib/api-services';
import { verifySameOriginRequest } from '@/lib/csrf';
import { tryAcquireNewsRefreshSlot } from '@/lib/news-intelligence';
import {
  buildRateLimitHeaders,
  checkRateLimitAsync,
  getClientIp,
} from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

/**
 * POST /api/news/refresh — Kích hoạt làm mới tin tức mới nhất từ RSS & nguồn báo chí (có cooldown 60s)
 */
export async function POST(request: NextRequest) {
  try {
    const csrfError = verifySameOriginRequest(request);
    if (csrfError) return csrfError;

    const rateKey = `news:refresh:${getClientIp(request)}`;
    const rateCheck = await checkRateLimitAsync(rateKey, {
      limit: 10,
      windowMs: 60 * 1000,
    });
    const rateHeaders = buildRateLimitHeaders(rateCheck);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: `Bạn đang làm mới tin tức quá nhanh. Vui lòng thử lại sau ${rateCheck.retryAfterSeconds} giây.`,
        },
        { status: 429, headers: { ...rateHeaders, 'Cache-Control': 'no-store' } }
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      category?: string;
    };
    const rawCat = body?.category?.trim().toUpperCase();
    const category =
      rawCat === 'GOLD' || rawCat === 'COFFEE' || rawCat === 'ALL' ? rawCat : undefined;

    let totalSaved = 0;
    let totalSkipped = 0;
    let cached = false;

    if (tryAcquireNewsRefreshSlot()) {
      try {
        const crawler = new NewsCrawlerService();
        const crawlResult = await crawler.crawlAllNews();
        totalSaved = crawlResult.totalSaved;
        totalSkipped = crawlResult.totalSkipped;
      } catch (crawlErr) {
        console.warn('[NEWS REFRESH WARN] Một số nguồn tin tạm thời không phản hồi:', crawlErr);
      }
    } else {
      cached = true;
    }

    const news = await getNewsData(1, 6, { category });
    return NextResponse.json(
      {
        success: true,
        totalSaved,
        totalSkipped,
        cached,
        news,
      },
      { status: 200, headers: { ...rateHeaders, 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error('[POST NEWS REFRESH ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Không thể làm mới tin tức lúc này' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
