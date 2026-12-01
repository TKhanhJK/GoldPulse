import { NextRequest, NextResponse } from 'next/server';
import { getForecastData } from '@/lib/forecasting-engine';
import { isValidGoldSymbol, parsePositiveIntParam } from '@/lib/validators';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const symbol = (searchParams.get('symbol') || 'SJC_1L').trim();

    if (!isValidGoldSymbol(symbol)) {
      return NextResponse.json(
        { success: false, error: 'Tham số "symbol" không hợp lệ' },
        { status: 400 }
      );
    }

    const daysParsed = parsePositiveIntParam(searchParams.get('days'), 5, {
      min: 3,
      max: 14,
      fieldName: 'days',
    });

    if (!daysParsed.ok) {
      return NextResponse.json(
        { success: false, error: daysParsed.error },
        { status: 400 }
      );
    }

    const forecastResponse = await getForecastData(symbol, daysParsed.value);
    return NextResponse.json(forecastResponse, {
      headers: {
        'Cache-Control': 'public, s-maxage=120, stale-while-revalidate=300',
      },
    });
  } catch (error) {
    console.error('Lỗi khi tính toán dự báo giá vàng:', error);
    return NextResponse.json(
      { success: false, error: 'Không thể tính toán mô hình dự báo giá vàng' },
      { status: 500 }
    );
  }
}

