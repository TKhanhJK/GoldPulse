import { NextRequest, NextResponse } from 'next/server';
import { getBrandComparisonData } from '@/lib/analytics-service';
import { parseHistoryRange } from '@/lib/api-services';
import { isValidGoldSymbol } from '@/lib/validators';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const rawSymbols = searchParams.get('symbols');
    const range = parseHistoryRange(searchParams.get('range'), '30d');

    const symbols = rawSymbols
      ? rawSymbols
          .split(',')
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean)
      : ['SJC_1L', 'DOJI_HN', 'PNJ_24K', 'BTMC_SJC'];

    if (symbols.some((s) => !isValidGoldSymbol(s))) {
      return NextResponse.json(
        { success: false, error: 'Danh sách mã sản phẩm (symbols) chứa ký tự không hợp lệ' },
        { status: 400 }
      );
    }

    const result = await getBrandComparisonData(symbols, range);
    return NextResponse.json(result, {
      headers: {
        'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
      },
    });
  } catch (error) {
    console.error('[ANALYTICS COMPARE ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Không thể so sánh giá giữa các thương hiệu vàng' },
      { status: 500 }
    );
  }
}
