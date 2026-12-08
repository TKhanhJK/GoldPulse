import { NextRequest, NextResponse } from 'next/server';
import { getNewsData } from '@/lib/api-services';
import { parsePositiveIntParam } from '@/lib/validators';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const pageParsed = parsePositiveIntParam(searchParams.get('page'), 1, {
      min: 1,
      fieldName: 'page',
    });
    if (!pageParsed.ok) {
      return NextResponse.json(
        { success: false, error: pageParsed.error },
        { status: 400 }
      );
    }

    const limitParsed = parsePositiveIntParam(searchParams.get('limit'), 6, {
      min: 1,
      max: 50,
      fieldName: 'limit',
    });
    if (!limitParsed.ok) {
      return NextResponse.json(
        { success: false, error: limitParsed.error },
        { status: 400 }
      );
    }

    const source = searchParams.get('source')?.trim() || undefined;
    const query = searchParams.get('q')?.trim() || undefined;
    const rawCategory = searchParams.get('category')?.trim().toUpperCase();
    const category =
      rawCategory === 'GOLD' || rawCategory === 'COFFEE' || rawCategory === 'ALL'
        ? rawCategory
        : undefined;
    const rawSentiment = searchParams.get('sentiment')?.trim().toUpperCase();
    const sentiment =
      rawSentiment === 'BULLISH' ||
      rawSentiment === 'BEARISH' ||
      rawSentiment === 'NEUTRAL' ||
      rawSentiment === 'ALL'
        ? rawSentiment
        : undefined;

    const data = await getNewsData(pageParsed.value, limitParsed.value, {
      source,
      query,
      category,
      sentiment,
    });
    return NextResponse.json(data, {
      headers: {
        'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
      },
    });
  } catch (error) {
    console.error('Lỗi khi truy vấn tin tức chính sách:', error);
    return NextResponse.json(
      { success: false, error: 'Không thể truy vấn danh sách tin tức' },
      { status: 500 }
    );
  }
}

