import { NextRequest, NextResponse } from 'next/server';
import { getAiPredictionData } from '@/lib/prediction';
import { isValidGoldSymbol } from '@/lib/validators';

export const dynamic = 'force-dynamic';

const ALLOWED_HORIZONS = new Set([7, 14, 30]);

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const symbol = (searchParams.get('symbol') || 'SJC_1L').trim().toUpperCase();
    const rawDays = searchParams.get('days');

    if (!isValidGoldSymbol(symbol)) {
      return NextResponse.json(
        { success: false, error: 'Tham số "symbol" không hợp lệ' },
        { status: 400 }
      );
    }

    let days = 7;
    if (rawDays !== null && rawDays.trim() !== '') {
      const parsed = Number.parseInt(rawDays.trim(), 10);
      if (!ALLOWED_HORIZONS.has(parsed)) {
        return NextResponse.json(
          { success: false, error: 'Tham số "days" chỉ hỗ trợ 7, 14 hoặc 30 ngày' },
          { status: 400 }
        );
      }
      days = parsed;
    }

    const result = await getAiPredictionData(symbol, days);
    return NextResponse.json(result, {
      headers: {
        'Cache-Control': 'public, s-maxage=120, stale-while-revalidate=300',
      },
    });
  } catch (error) {
    console.error('[AI PREDICTION API ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Không thể tính toán dự báo AI lúc này' },
      { status: 500 }
    );
  }
}
