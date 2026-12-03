import { NextRequest, NextResponse } from 'next/server';
import { getLatestPricesData } from '@/lib/api-services';
import { fetchWorldGoldSnapshot } from '@/lib/world-gold-service';
import { DEFAULT_FALLBACK_SJC_SELL } from '@/lib/market-constants';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const preferFresh = request.nextUrl.searchParams.get('fresh') === '1';
    const latest = await getLatestPricesData();
    const sjc = latest.data.find((item) => item.symbol === 'SJC_1L') || latest.data[0];
    const sjcSellPrice = sjc?.sellPrice ?? DEFAULT_FALLBACK_SJC_SELL;

    const conversion = await fetchWorldGoldSnapshot(sjcSellPrice, { preferFresh });
    return NextResponse.json(
      {
        success: true,
        data: conversion,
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
    console.error('[WORLD GOLD API ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Không thể quy đổi giá vàng thế giới lúc này' },
      { status: 500 }
    );
  }
}
