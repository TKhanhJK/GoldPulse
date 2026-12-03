import { NextRequest, NextResponse } from 'next/server';
import { getAnalyticsHistory } from '@/lib/analytics-service';
import { parseHistoryRangeParam } from '@/lib/api-services';
import { isValidGoldSymbol } from '@/lib/validators';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const symbol = (searchParams.get('symbol') || 'SJC_1L').trim().toUpperCase();
    const rangeParsed = parseHistoryRangeParam(searchParams.get('range'), '30d');
    if (!rangeParsed.ok) {
      return NextResponse.json(
        { success: false, error: rangeParsed.error },
        { status: 400 }
      );
    }
    const range = rangeParsed.value;

    if (!isValidGoldSymbol(symbol)) {
      return NextResponse.json(
        { success: false, error: 'Tham số "symbol" không hợp lệ' },
        { status: 400 }
      );
    }

    const result = await getAnalyticsHistory(symbol, range);
    return NextResponse.json(result, {
      headers: {
        'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
      },
    });
  } catch (error) {
    console.error('[ANALYTICS HISTORY ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Không thể tải dữ liệu phân tích lịch sử giá vàng' },
      { status: 500 }
    );
  }
}
