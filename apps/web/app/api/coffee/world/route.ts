import { NextRequest, NextResponse } from 'next/server';
import { getLatestCoffeePricesData } from '@/lib/coffee-service';
import { fetchWorldCoffeeSnapshot } from '@/lib/world-coffee-service';
import {
  DEFAULT_FALLBACK_COFFEE_VN_AVG,
  DEFAULT_REFERENCE_ARABICA_USC_LB,
  DEFAULT_REFERENCE_ROBUSTA_USD_TON,
} from '@/lib/market-constants';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const preferFresh = searchParams.get('fresh') === '1';

    const latest = await getLatestCoffeePricesData();
    const vnAvg =
      latest.data.find((item) => item.symbol === 'COFFEE_VN_AVG')?.price ??
      latest.data.find((item) => item.unit === 'VND_PER_KG')?.price ??
      DEFAULT_FALLBACK_COFFEE_VN_AVG;
    const dbRobusta =
      latest.data.find((item) => item.symbol === 'COFFEE_ROBUSTA_LONDON')?.price ??
      DEFAULT_REFERENCE_ROBUSTA_USD_TON;
    const dbArabica =
      latest.data.find((item) => item.symbol === 'COFFEE_ARABICA_NY')?.price ??
      DEFAULT_REFERENCE_ARABICA_USC_LB;

    const snapshot = await fetchWorldCoffeeSnapshot(vnAvg, {
      preferFresh,
      fallbackRobusta: dbRobusta,
      fallbackArabica: dbArabica,
    });

    return NextResponse.json(
      {
        success: true,
        data: snapshot,
      },
      {
        headers: {
          'Cache-Control': preferFresh
            ? 'no-store'
            : 'public, s-maxage=60, stale-while-revalidate=300',
        },
      }
    );
  } catch (error) {
    console.error('[GET COFFEE WORLD ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Không thể tải dữ liệu giá cà phê thế giới' },
      { status: 500 }
    );
  }
}
