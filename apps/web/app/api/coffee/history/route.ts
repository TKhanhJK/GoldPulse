import { NextRequest, NextResponse } from 'next/server';
import { getCoffeePriceHistoryData } from '@/lib/coffee-service';
import { parseHistoryRange } from '@/lib/api-services';
import { isValidGoldSymbol } from '@/lib/validators';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const symbol = (searchParams.get('symbol') || 'COFFEE_VN_AVG').trim().toUpperCase();
    const range = parseHistoryRange(searchParams.get('range'), '30d');

    if (!isValidGoldSymbol(symbol)) {
      return NextResponse.json(
        { success: false, error: 'Tham số "symbol" không hợp lệ' },
        { status: 400 }
      );
    }

    const data = await getCoffeePriceHistoryData(symbol, range);
    return NextResponse.json(data, {
      headers: {
        'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
      },
    });
  } catch (error) {
    console.error('[GET COFFEE HISTORY ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Không thể tải lịch sử giá cà phê' },
      { status: 500 }
    );
  }
}
