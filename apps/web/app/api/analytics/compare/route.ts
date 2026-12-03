import { NextRequest, NextResponse } from 'next/server';
import { getBrandComparisonData } from '@/lib/analytics-service';
import { parseHistoryRangeParam } from '@/lib/api-services';
import { isValidGoldSymbol } from '@/lib/validators';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const rawSymbols = searchParams.get('symbols');
    const rangeParsed = parseHistoryRangeParam(searchParams.get('range'), '30d');
    if (!rangeParsed.ok) {
      return NextResponse.json(
        { success: false, error: rangeParsed.error },
        { status: 400 }
      );
    }
    const range = rangeParsed.value;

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
