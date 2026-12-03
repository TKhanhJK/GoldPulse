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
import { isValidTelegramChatId } from '@/lib/telegram-service';

export const dynamic = 'force-dynamic';

interface ProfileUpdatePayload {
  name?: string;
  currentPassword?: string;
  newPassword?: string;
  unlinkGoogle?: boolean;
  telegramChatId?: string | null;
  telegramEnabled?: boolean;
  dailyDigestEnabled?: boolean;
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
    const wantsUnlinkGoogle = body.unlinkGoogle === true;
    const wantsTelegramChatChange = body.telegramChatId !== undefined;
    const wantsTelegramToggle = typeof body.telegramEnabled === 'boolean';
    const wantsDailyDigestToggle = typeof body.dailyDigestEnabled === 'boolean';

    if (
      !wantsNameChange &&
      !wantsPasswordChange &&
      !wantsUnlinkGoogle &&
      !wantsTelegramChatChange &&
      !wantsTelegramToggle &&
      !wantsDailyDigestToggle
    ) {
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

    const updateData: {
      name?: string | null;
      passwordHash?: string;
      googleId?: string | null;
      authProvider?: string;
      telegramChatId?: string | null;
      telegramEnabled?: boolean;
      dailyDigestEnabled?: boolean;
    } = {};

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
      updateData.authProvider = dbUser.googleId && !wantsUnlinkGoogle ? 'BOTH' : 'LOCAL';
    }

    if (wantsUnlinkGoogle) {
      const willHavePassword = Boolean(updateData.passwordHash || dbUser.passwordHash);
      if (!willHavePassword) {
        return NextResponse.json<AuthResponse>(
          {
            success: false,
            error:
              'Vui lòng thiết lập mật khẩu đăng nhập trước khi gỡ liên kết Google để tránh mất quyền truy cập tài khoản',
          },
          { status: 400 }
        );
      }
      updateData.googleId = null;
      updateData.authProvider = 'LOCAL';
    }

    let effectiveChatId = dbUser.telegramChatId;
    if (wantsTelegramChatChange) {
      const rawChat = body.telegramChatId;
      if (rawChat === null || (typeof rawChat === 'string' && rawChat.trim() === '')) {
        effectiveChatId = null;
        updateData.telegramChatId = null;
        updateData.telegramEnabled = false;
      } else if (isValidTelegramChatId(rawChat)) {
        effectiveChatId = rawChat.trim();
        updateData.telegramChatId = effectiveChatId;
      } else {
        return NextResponse.json<AuthResponse>(
          {
            success: false,
            error: 'Telegram Chat ID không hợp lệ (chỉ gồm dãy số 5–20 chữ số, ví dụ lấy từ @userinfobot)',
          },
          { status: 400 }
        );
      }
    }

    if (wantsTelegramToggle) {
      if (body.telegramEnabled && !effectiveChatId) {
        return NextResponse.json<AuthResponse>(
          {
            success: false,
            error: 'Vui lòng nhập Telegram Chat ID hợp lệ trước khi bật cảnh báo qua Telegram',
          },
          { status: 400 }
        );
      }
      updateData.telegramEnabled = body.telegramEnabled;
    }

    if (wantsDailyDigestToggle) {
      updateData.dailyDigestEnabled = body.dailyDigestEnabled;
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
        telegramChatId: true,
        telegramEnabled: true,
        dailyDigestEnabled: true,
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
