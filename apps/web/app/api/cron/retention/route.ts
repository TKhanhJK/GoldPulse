import { NextRequest, NextResponse } from 'next/server';
import { DEFAULT_RETENTION_DAYS, executeRetentionCron } from '@/lib/retention-service';

export const dynamic = 'force-dynamic';

async function handleRetention(request: NextRequest) {
  try {
    const authHeader = request.headers.get('Authorization');
    const url = new URL(request.url);
    const daysParam = url.searchParams.get('days');
    const dryRunParam = url.searchParams.get('dryRun');

    const parsedDays = daysParam ? Number(daysParam) : DEFAULT_RETENTION_DAYS;
    const retentionDays =
      Number.isFinite(parsedDays) && parsedDays >= 1 ? parsedDays : DEFAULT_RETENTION_DAYS;
    const dryRun = dryRunParam === '1' || dryRunParam === 'true';

    const result = await executeRetentionCron(authHeader, {
      retentionDays,
      dryRun,
    });

    return NextResponse.json({
      success: true,
      message: dryRun
        ? `Dry-run hoàn tất: dự kiến tổng hợp ${result.gold.rollupsUpserted + result.coffee.rollupsUpserted} ngày OHLC và nén ${result.gold.prunedRows + result.coffee.prunedRows} bản ghi dư thừa`
        : `Đã tổng hợp ${result.gold.rollupsUpserted + result.coffee.rollupsUpserted} ngày OHLC và nén ${result.gold.prunedRows + result.coffee.prunedRows} bản ghi dư thừa`,
      data: result,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Lỗi hệ thống';
    const status = message.includes('UNAUTHORIZED') ? 401 : 500;
    return NextResponse.json({ success: false, error: message }, { status });
  }
}

export async function GET(request: NextRequest) {
  return handleRetention(request);
}

export async function POST(request: NextRequest) {
  return handleRetention(request);
}
