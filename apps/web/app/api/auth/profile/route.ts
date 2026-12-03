import { NextResponse } from 'next/server';
import { prisma } from '@goldpulse/database';
import { AuthResponse } from '@goldpulse/types';
import {
  AUTH_COOKIE_NAME,
  createToken,
  getAuthCookieOptions,
  getUserFromRequest,
  hashPassword,
  toUserSession,
  verifyPassword,
} from '@/lib/auth';
import { verifySameOriginRequest } from '@/lib/csrf';

export const dynamic = 'force-dynamic';

interface ProfileUpdatePayload {
  name?: string;
  currentPassword?: string;
  newPassword?: string;
}

export async function PATCH(request: Request) {
  const csrfError = verifySameOriginRequest(request);
  if (csrfError) return csrfError;

  try {
    const sessionUser = await getUserFromRequest(request);
    if (!sessionUser) {
      return NextResponse.json<AuthResponse>(
        { success: false, error: 'Yêu cầu đăng nhập để cập nhật hồ sơ' },
        { status: 401 }
      );
    }

    const body = (await request.json()) as ProfileUpdatePayload;
    const wantsNameChange = typeof body.name === 'string';
    const wantsPasswordChange = Boolean(body.newPassword || body.currentPassword);

    if (!wantsNameChange && !wantsPasswordChange) {
      return NextResponse.json<AuthResponse>(
        { success: false, error: 'Không có thông tin nào cần cập nhật' },
        { status: 400 }
      );
    }

    const dbUser = await prisma.user.findUnique({ where: { id: sessionUser.id } });
    if (!dbUser) {
      return NextResponse.json<AuthResponse>(
        { success: false, error: 'Tài khoản không tồn tại' },
        { status: 404 }
      );
    }

    const updateData: { name?: string | null; passwordHash?: string; authProvider?: string } = {};

    if (wantsNameChange) {
      const trimmedName = body.name!.trim();
      if (trimmedName.length > 80) {
        return NextResponse.json<AuthResponse>(
          { success: false, error: 'Họ và tên không được vượt quá 80 ký tự' },
          { status: 400 }
        );
      }
      updateData.name = trimmedName || null;
    }

    if (wantsPasswordChange) {
      const hasExistingPassword = Boolean(dbUser.passwordHash);

      if (hasExistingPassword) {
        if (!body.currentPassword || !body.newPassword) {
          return NextResponse.json<AuthResponse>(
            { success: false, error: 'Vui lòng cung cấp đầy đủ mật khẩu hiện tại và mật khẩu mới' },
            { status: 400 }
          );
        }
        if (body.newPassword.length < 6) {
          return NextResponse.json<AuthResponse>(
            { success: false, error: 'Mật khẩu mới phải có độ dài tối thiểu 6 ký tự' },
            { status: 400 }
          );
        }
        const isCurrentValid = await verifyPassword(body.currentPassword, dbUser.passwordHash!);
        if (!isCurrentValid) {
          return NextResponse.json<AuthResponse>(
            { success: false, error: 'Mật khẩu hiện tại không chính xác' },
            { status: 400 }
          );
        }
      } else {
        // Tài khoản tạo qua Google chưa có mật khẩu cục bộ -> cho phép thiết lập mật khẩu lần đầu
        if (!body.newPassword) {
          return NextResponse.json<AuthResponse>(
            { success: false, error: 'Vui lòng nhập mật khẩu mới muốn thiết lập' },
            { status: 400 }
          );
        }
        if (body.newPassword.length < 6) {
          return NextResponse.json<AuthResponse>(
            { success: false, error: 'Mật khẩu mới phải có độ dài tối thiểu 6 ký tự' },
            { status: 400 }
          );
        }
      }

      updateData.passwordHash = await hashPassword(body.newPassword);
      updateData.authProvider = dbUser.googleId ? 'BOTH' : 'LOCAL';
    }

    const updated = await prisma.user.update({
      where: { id: dbUser.id },
      data: updateData,
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        avatarUrl: true,
        googleId: true,
        passwordHash: true,
        authProvider: true,
      },
    });

    const nextSession = toUserSession(updated);

    const response = NextResponse.json<AuthResponse>({
      success: true,
      user: nextSession,
    });

    // Làm mới JWT cookie với thông tin phiên cập nhật
    const nextToken = createToken(nextSession);
    response.cookies.set(AUTH_COOKIE_NAME, nextToken, getAuthCookieOptions());

    return response;
  } catch (error) {
    console.error('[AUTH PROFILE UPDATE ERROR]', error);
    return NextResponse.json<AuthResponse>(
      { success: false, error: 'Đã xảy ra lỗi khi cập nhật hồ sơ' },
      { status: 500 }
    );
  }
}
