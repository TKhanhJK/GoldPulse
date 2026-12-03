import { NextResponse } from 'next/server';
import { getLatestCoffeePricesData } from '@/lib/coffee-service';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const data = await getLatestCoffeePricesData();
    return NextResponse.json(data, {
      headers: {
        'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60',
      },
    });
  } catch (error) {
    console.error('[GET COFFEE LATEST ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Không thể tải dữ liệu giá cà phê mới nhất' },
      { status: 500 }
    );
  }
}
