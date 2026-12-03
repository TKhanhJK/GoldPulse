import { NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/admin-auth';
import { isValidCronAuthHeader } from '@/lib/api-services';
import { verifySameOriginRequest } from '@/lib/csrf';
import { dispatchDailyMarketDigest } from '@/lib/daily-digest-service';

export const dynamic = 'force-dynamic';

async function handleDailyDigest(request: Request) {
  const csrfError = verifySameOriginRequest(request);
  if (csrfError) return csrfError;

  const isCronAuthorized = isValidCronAuthHeader(request.headers.get('authorization'));
  if (!isCronAuthorized) {
    const adminAuth = await verifyAdminRequest(request);
    if (adminAuth.errorResponse) {
      return adminAuth.errorResponse;
    }
  }

  try {
    const { searchParams } = new URL(request.url);
    const rawSession = searchParams.get('session')?.trim().toUpperCase();
    const sessionLabel =
      rawSession === 'MORNING' || rawSession === 'EVENING' ? rawSession : undefined;

    const result = await dispatchDailyMarketDigest({ sessionLabel });

    return NextResponse.json({
      success: true,
      result,
    });
  } catch (error) {
    console.error('[CRON DAILY DIGEST ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Lỗi hệ thống khi gửi Bản tin thị trường hàng ngày' },
      { status: 500 }
    );
  }
}

export async function GET(request: Request) {
  return handleDailyDigest(request);
}

export async function POST(request: Request) {
  return handleDailyDigest(request);
}
