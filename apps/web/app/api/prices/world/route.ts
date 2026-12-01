import { NextRequest, NextResponse } from 'next/server';
import { getLatestPricesData } from '@/lib/api-services';
import { fetchWorldGoldSnapshot } from '@/lib/world-gold-service';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const preferFresh = request.nextUrl.searchParams.get('fresh') === '1';
    const latest = await getLatestPricesData();
    const sjc = latest.data.find((item) => item.symbol === 'SJC_1L') || latest.data[0];
    const sjcSellPrice = sjc?.sellPrice ?? 89.5;

    const conversion = await fetchWorldGoldSnapshot(sjcSellPrice, { preferFresh });
    return NextResponse.json({
      success: true,
      data: conversion,
    });
  } catch (error) {
    console.error('[WORLD GOLD API ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Không thể quy đổi giá vàng thế giới lúc này' },
      { status: 500 }
    );
  }
}
