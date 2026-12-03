import { NextResponse } from 'next/server';
import { verifySameOriginRequest } from '@/lib/csrf';
import { buildRateLimitHeaders, checkRateLimitAsync, getClientIp } from '@/lib/rate-limit';
import {
  consumePasswordResetToken,
  validatePasswordResetToken,
} from '@/lib/password-reset';

export const dynamic = 'force-dynamic';

const RESET_RATE_LIMIT = { limit: 10, windowMs: 15 * 60 * 1000 }; // 10 lượt / 15 phút / IP

function mapResetError(reason: 'invalid' | 'expired' | 'used' | 'weak_password'): string {
  switch (reason) {
    case 'expired':
      return 'Liên kết đặt lại mật khẩu đã hết hạn (quá 15 phút). Vui lòng yêu cầu liên kết mới.';
    case 'used':
      return 'Liên kết đặt lại mật khẩu này đã được sử dụng. Vui lòng yêu cầu liên kết mới nếu cần.';
    case 'weak_password':
      return 'Mật khẩu mới phải có độ dài tối thiểu 6 ký tự.';
    default:
      return 'Liên kết đặt lại mật khẩu không hợp lệ.';
  }
}

/**
 * GET /api/auth/reset-password?token=...
 * Kiểm tra trạng thái token trước khi người dùng nhập mật khẩu mới
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const token = searchParams.get('token');
    const result = await validatePasswordResetToken(token);

    if (!result.ok) {
      return NextResponse.json(
        {
          success: false,
          valid: false,
          reason: result.reason,
          error: mapResetError(result.reason),
        },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    return NextResponse.json(
      {
        success: true,
        valid: true,
        emailMasked: result.emailMasked,
        expiresAt: result.expiresAt.toISOString(),
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error('[RESET PASSWORD VALIDATE ERROR]', error);
    return NextResponse.json(
      { success: false, valid: false, error: 'Không thể kiểm tra liên kết đặt lại mật khẩu' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/auth/reset-password
 * Xác thực token 1 lần và cập nhật mật khẩu mới an toàn (bcrypt)
 */
export async function POST(request: Request) {
  const csrfError = verifySameOriginRequest(request);
  if (csrfError) return csrfError;

  try {
    const clientIp = getClientIp(request);
    const ipRateCheck = await checkRateLimitAsync(
      `auth:reset:ip:${clientIp}`,
      RESET_RATE_LIMIT
    );
    if (!ipRateCheck.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: `Quá nhiều yêu cầu đặt lại mật khẩu. Vui lòng thử lại sau ${ipRateCheck.retryAfterSeconds} giây.`,
        },
        { status: 429, headers: buildRateLimitHeaders(ipRateCheck) }
      );
    }

    const body = (await request.json().catch(() => null)) as {
      token?: unknown;
      newPassword?: unknown;
    } | null;

    if (!body || typeof body.token !== 'string' || typeof body.newPassword !== 'string') {
      return NextResponse.json(
        { success: false, error: 'Thiếu mã xác thực hoặc mật khẩu mới' },
        { status: 400 }
      );
    }

    const result = await consumePasswordResetToken(body.token, body.newPassword);
    if (!result.ok) {
      return NextResponse.json(
        {
          success: false,
          reason: result.reason,
          error: mapResetError(result.reason),
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Đặt lại mật khẩu thành công! Bạn có thể đăng nhập bằng mật khẩu mới ngay bây giờ.',
    });
  } catch (error) {
    console.error('[AUTH RESET PASSWORD ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Đã xảy ra lỗi khi đặt lại mật khẩu' },
      { status: 500 }
    );
  }
}
