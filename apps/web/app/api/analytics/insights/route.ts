import { NextRequest, NextResponse } from 'next/server';
import { getMarketInsights } from '@/lib/analytics-service';
import { isValidGoldSymbol } from '@/lib/validators';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const symbol = (searchParams.get('symbol') || 'SJC_1L').trim().toUpperCase();

    if (!isValidGoldSymbol(symbol)) {
      return NextResponse.json(
        { success: false, error: 'Tham số "symbol" không hợp lệ' },
        { status: 400 }
      );
    }

    const result = await getMarketInsights(symbol);
    return NextResponse.json(result, {
      headers: {
        'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
      },
    });
  } catch (error) {
    console.error('[ANALYTICS INSIGHTS ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Không thể tổng hợp phân tích thị trường vàng' },
      { status: 500 }
    );
  }
}
