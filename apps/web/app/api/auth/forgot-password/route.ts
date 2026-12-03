import { NextResponse } from 'next/server';
import { prisma } from '@goldpulse/database';
import { verifySameOriginRequest } from '@/lib/csrf';
import { isValidEmail } from '@/lib/validators';
import { buildRateLimitHeaders, checkRateLimitAsync, getClientIp } from '@/lib/rate-limit';
import {
  PASSWORD_RESET_TTL_MINUTES,
  createPasswordResetToken,
} from '@/lib/password-reset';
import { sendPasswordResetEmail } from '@/lib/email-service';
import { resolveRequestOrigin } from '@/lib/google-oauth';

export const dynamic = 'force-dynamic';

const FORGOT_IP_LIMIT = { limit: 5, windowMs: 15 * 60 * 1000 }; // 5 lượt / 15 phút / IP
const FORGOT_EMAIL_LIMIT = { limit: 3, windowMs: 15 * 60 * 1000 }; // 3 lượt / 15 phút / email

const GENERIC_SUCCESS_MESSAGE =
  'Nếu địa chỉ email tồn tại trong hệ thống GoldPulse, liên kết đặt lại mật khẩu (hiệu lực 15 phút) đã được gửi tới hộp thư của bạn.';

/**
 * POST /api/auth/forgot-password
 * Chống dò email (Anti-User-Enumeration): luôn trả HTTP 200 với thông điệp đồng nhất bất kể email có tồn tại hay không.
 */
export async function POST(request: Request) {
  const csrfError = verifySameOriginRequest(request);
  if (csrfError) return csrfError;

  try {
    const clientIp = getClientIp(request);
    const ipRateCheck = await checkRateLimitAsync(
      `auth:forgot:ip:${clientIp}`,
      FORGOT_IP_LIMIT
    );
    if (!ipRateCheck.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: `Quá nhiều yêu cầu khôi phục mật khẩu. Vui lòng thử lại sau ${ipRateCheck.retryAfterSeconds} giây.`,
        },
        { status: 429, headers: buildRateLimitHeaders(ipRateCheck) }
      );
    }

    const body = (await request.json().catch(() => null)) as { email?: unknown } | null;
    if (!body || !isValidEmail(body.email)) {
      return NextResponse.json(
        { success: false, error: 'Vui lòng nhập địa chỉ email hợp lệ' },
        { status: 400 }
      );
    }

    const normalizedEmail = body.email.trim().toLowerCase();
    const emailRateCheck = await checkRateLimitAsync(
      `auth:forgot:email:${normalizedEmail}`,
      FORGOT_EMAIL_LIMIT
    );
    if (!emailRateCheck.allowed) {
      // Trả về thông điệp 200 chung để tránh rò rỉ trạng thái tài khoản qua rate-limit theo email
      return NextResponse.json({
        success: true,
        message: GENERIC_SUCCESS_MESSAGE,
      });
    }

    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true, email: true, name: true },
    });

    if (user) {
      const { rawToken } = await createPasswordResetToken(user.id, PASSWORD_RESET_TTL_MINUTES);
      const origin = resolveRequestOrigin(request);
      const resetUrl = `${origin}/reset-password?token=${encodeURIComponent(rawToken)}`;

      const emailRes = await sendPasswordResetEmail({
        email: user.email,
        name: user.name,
        resetUrl,
        expiresInMinutes: PASSWORD_RESET_TTL_MINUTES,
      });

      if (!emailRes.success) {
        console.error('[FORGOT PASSWORD EMAIL ERROR]', emailRes.error);
      }
    }

    return NextResponse.json({
      success: true,
      message: GENERIC_SUCCESS_MESSAGE,
    });
  } catch (error) {
    console.error('[AUTH FORGOT PASSWORD ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Đã xảy ra lỗi khi xử lý yêu cầu đặt lại mật khẩu' },
      { status: 500 }
    );
  }
}
