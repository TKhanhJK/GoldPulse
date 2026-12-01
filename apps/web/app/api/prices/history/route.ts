import { NextRequest, NextResponse } from 'next/server';
import { getPriceHistoryData, HISTORY_RANGE_DAYS } from '@/lib/api-services';
import { isValidGoldSymbol } from '@/lib/validators';
import { HistoryRange } from '@goldpulse/types';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const symbol = searchParams.get('symbol')?.trim();
    const rawRange = (searchParams.get('range') || '7d').trim().toLowerCase();

    if (!symbol) {
      return NextResponse.json(
        { success: false, error: 'Thiếu tham số bắt buộc "symbol"' },
        { status: 400 }
      );
    }

    if (!isValidGoldSymbol(symbol)) {
      return NextResponse.json(
        { success: false, error: 'Tham số "symbol" không hợp lệ' },
        { status: 400 }
      );
    }

    if (!(rawRange in HISTORY_RANGE_DAYS)) {
      return NextResponse.json(
        { success: false, error: 'Tham số "range" chỉ chấp nhận giá trị 7d, 30d, 90d, 6m hoặc 1y' },
        { status: 400 }
      );
    }

    const data = await getPriceHistoryData(symbol, rawRange as HistoryRange);
    return NextResponse.json(data, {
      headers: {
        'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
      },
    });
  } catch (error) {
    console.error('Lỗi khi truy vấn lịch sử giá vàng:', error);
    return NextResponse.json(
      { success: false, error: 'Không thể truy vấn lịch sử giá vàng' },
      { status: 500 }
    );
  }
}

