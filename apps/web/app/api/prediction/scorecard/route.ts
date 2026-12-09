import { NextRequest, NextResponse } from 'next/server';
import type { AssetType, PredictionHorizonDays } from '@goldpulse/types';
import { getPredictionScorecard } from '@/lib/prediction';

export const dynamic = 'force-dynamic';

/**
 * GET /api/prediction/scorecard?assetType=ALL|GOLD|COFFEE&horizon=7|14|30&symbol=SJC_1L
 * Trả về Bảng Minh bạch Hiệu suất Dự báo AI Thực chiến (KPI, 7D/14D/30D, Leaderboard, Predicted vs Actual)
 */
export async function GET(request: NextRequest) {
  try {
    const url = new URL(request.url);
    const rawAsset = url.searchParams.get('assetType')?.trim().toUpperCase();
    const assetType: 'ALL' | AssetType =
      rawAsset === 'GOLD' || rawAsset === 'COFFEE' ? rawAsset : 'ALL';

    const rawHorizon = url.searchParams.get('horizon');
    const parsedHorizon = rawHorizon ? Number(rawHorizon) : null;
    const horizonDays: PredictionHorizonDays | null =
      parsedHorizon === 7 || parsedHorizon === 14 || parsedHorizon === 30
        ? parsedHorizon
        : null;

    const symbol = url.searchParams.get('symbol')?.trim().toUpperCase() || null;

    const data = await getPredictionScorecard({
      assetType,
      horizonDays,
      symbol,
    });

    return NextResponse.json(data, {
      status: 200,
      headers: {
        'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120',
      },
    });
  } catch (error) {
    console.error('[PREDICTION SCORECARD API ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Không thể tải bảng minh bạch hiệu suất dự báo AI' },
      { status: 500 }
    );
  }
}
