import { NextResponse } from 'next/server';
import { checkAndTriggerPriceAlerts } from '@/lib/alert-engine';
import { verifyAdminRequest } from '@/lib/admin-auth';
import { isValidCronAuthHeader } from '@/lib/api-services';
import { verifySameOriginRequest } from '@/lib/csrf';

export const dynamic = 'force-dynamic';

/**
 * POST /api/alerts/check - Kích hoạt quét và kiểm tra các cảnh báo giá
 * Yêu cầu xác thực quyền ADMIN hoặc Bearer CRON_SECRET hợp lệ.
 */
export async function POST(request: Request) {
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
    const result = await checkAndTriggerPriceAlerts();
    return NextResponse.json({
      success: true,
      result,
    });
  } catch (error) {
    console.error('[MANUAL ALERT CHECK ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Lỗi khi kích hoạt kiểm tra cảnh báo giá' },
      { status: 500 }
    );
  }
}

