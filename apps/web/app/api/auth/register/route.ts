import { NextResponse } from 'next/server';
import { prisma } from '@goldpulse/database';
import { RegisterRequest, AuthResponse } from '@goldpulse/types';
import {
  hashPassword,
  createToken,
  AUTH_COOKIE_NAME,
  getAuthCookieOptions,
  toUserSession,
} from '@/lib/auth';
import { verifySameOriginRequest } from '@/lib/csrf';
import { isValidEmail } from '@/lib/validators';
import { checkRateLimitAsync, buildRateLimitHeaders, getClientIp } from '@/lib/rate-limit';

const REGISTER_RATE_LIMIT = { limit: 5, windowMs: 15 * 60 * 1000 }; // 5 lượt / 15 phút

export async function POST(request: Request) {
  try {
    const csrfError = verifySameOriginRequest(request);
    if (csrfError) return csrfError;

    const clientIp = getClientIp(request);
    const ipRateCheck = await checkRateLimitAsync(`auth:register:ip:${clientIp}`, REGISTER_RATE_LIMIT);
    if (!ipRateCheck.allowed) {
      return NextResponse.json<AuthResponse>(
        {
          success: false,
          error: `Quá nhiều yêu cầu đăng ký. Vui lòng thử lại sau ${ipRateCheck.retryAfterSeconds} giây.`,
        },
        { status: 429, headers: buildRateLimitHeaders(ipRateCheck) }
      );
    }

    const body: RegisterRequest = await request.json();
    const { email, password, name } = body;

    // 1. Kiểm tra validation chặt chẽ
    if (!isValidEmail(email)) {
      return NextResponse.json<AuthResponse>(
        { success: false, error: 'Địa chỉ email không hợp lệ' },
        { status: 400 }
      );
    }

    if (!password || password.length < 6) {
      return NextResponse.json<AuthResponse>(
        { success: false, error: 'Mật khẩu phải có độ dài tối thiểu 6 ký tự' },
        { status: 400 }
      );
    }

    const normalizedEmail = email.trim().toLowerCase();

    // 2. Kiểm tra tài khoản đã tồn tại chưa
    const existing = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existing) {
      const errorMsg =
        existing.googleId && !existing.passwordHash
          ? 'Email này đã được liên kết với tài khoản Google. Vui lòng đăng nhập bằng Google.'
          : 'Email này đã được đăng ký trong hệ thống';
      return NextResponse.json<AuthResponse>(
        { success: false, error: errorMsg },
        { status: 409 }
      );
    }

    // 3. Hash mật khẩu và tạo người dùng mới
    const passwordHash = await hashPassword(password);
    const user = await prisma.user.create({
      data: {
        email: normalizedEmail,
        passwordHash,
        name: name?.trim() || null,
        authProvider: 'LOCAL',
        role: 'USER',
      },
    });

    const session = toUserSession(user);

    const token = createToken(session);

    const response = NextResponse.json<AuthResponse>({
      success: true,
      user: session,
    });

    // Thiết lập cookie bảo mật (không trả JWT token ra JSON body)
    response.cookies.set(AUTH_COOKIE_NAME, token, getAuthCookieOptions());

    return response;
  } catch (error) {
    console.error('[AUTH REGISTER ERROR]', error);
    return NextResponse.json<AuthResponse>(
      { success: false, error: 'Đã xảy ra lỗi trong quá trình đăng ký' },
      { status: 500 }
    );
  }
}

