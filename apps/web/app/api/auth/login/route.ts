import { NextResponse } from 'next/server';
import { prisma } from '@goldpulse/database';
import { LoginRequest, AuthResponse } from '@goldpulse/types';
import {
  verifyPassword,
  createToken,
  AUTH_COOKIE_NAME,
  getAuthCookieOptions,
  toUserSession,
} from '@/lib/auth';
import { verifySameOriginRequest } from '@/lib/csrf';
import { checkRateLimitAsync, buildRateLimitHeaders, getClientIp } from '@/lib/rate-limit';

const LOGIN_RATE_LIMIT = { limit: 10, windowMs: 15 * 60 * 1000 }; // 10 lượt / 15 phút

export async function POST(request: Request) {
  try {
    const csrfError = verifySameOriginRequest(request);
    if (csrfError) return csrfError;

    const clientIp = getClientIp(request);
    const ipRateCheck = await checkRateLimitAsync(`auth:login:ip:${clientIp}`, LOGIN_RATE_LIMIT);
    if (!ipRateCheck.allowed) {
      return NextResponse.json<AuthResponse>(
        {
          success: false,
          error: `Quá nhiều yêu cầu đăng nhập. Vui lòng thử lại sau ${ipRateCheck.retryAfterSeconds} giây.`,
        },
        { status: 429, headers: buildRateLimitHeaders(ipRateCheck) }
      );
    }

    const body: LoginRequest = await request.json();
    const { email, password } = body;

    if (!email || !password) {
      return NextResponse.json<AuthResponse>(
        { success: false, error: 'Vui lòng cung cấp email và mật khẩu' },
        { status: 400 }
      );
    }

    const normalizedEmail = email.trim().toLowerCase();

    // 1. Tìm kiếm tài khoản người dùng
    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user) {
      return NextResponse.json<AuthResponse>(
        { success: false, error: 'Email hoặc mật khẩu không chính xác' },
        { status: 401 }
      );
    }

    // 2. Kiểm tra mật khẩu (xử lý riêng tài khoản đăng ký bằng Google chưa đặt mật khẩu cục bộ)
    if (!user.passwordHash) {
      return NextResponse.json<AuthResponse>(
        {
          success: false,
          error:
            'Tài khoản này được tạo bằng Google. Vui lòng bấm "Tiếp tục với Google" để đăng nhập.',
        },
        { status: 401 }
      );
    }

    const isPasswordValid = await verifyPassword(password, user.passwordHash);
    if (!isPasswordValid) {
      return NextResponse.json<AuthResponse>(
        { success: false, error: 'Email hoặc mật khẩu không chính xác' },
        { status: 401 }
      );
    }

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
    console.error('[AUTH LOGIN ERROR]', error);
    return NextResponse.json<AuthResponse>(
      { success: false, error: 'Đã xảy ra lỗi trong quá trình đăng nhập' },
      { status: 500 }
    );
  }
}

