import { NextResponse } from 'next/server';
import { prisma } from '@goldpulse/database';
import {
  AUTH_COOKIE_NAME,
  createToken,
  getAuthCookieOptions,
  getUserFromRequest,
  toUserSession,
} from '@/lib/auth';
import { verifySameOriginRequest } from '@/lib/csrf';
import { buildRateLimitHeaders, checkRateLimitAsync, getClientIp } from '@/lib/rate-limit';
import {
  getTelegramBotUsername,
  isTelegramBotConfigured,
} from '@/lib/telegram-service';
import {
  buildTelegramDeepLinkUrl,
  createTelegramLinkToken,
  syncPendingTelegramUpdates,
} from '@/lib/telegram-bot';

export const dynamic = 'force-dynamic';

const CONNECT_SYNC_RATE_LIMIT = { limit: 20, windowMs: 15 * 60 * 1000 }; // 20 lượt / 15 phút

/**
 * GET /api/notifications/telegram/connect
 * Tạo liên kết Deep Link 1 chạm (`https://t.me/<bot>?start=<signedToken>`) cho người dùng hiện tại.
 */
export async function GET(request: Request) {
  try {
    const user = await getUserFromRequest(request);
    if (!user) {
      return NextResponse.json(
        { success: false, error: 'Yêu cầu đăng nhập để tạo liên kết kết nối Telegram' },
        { status: 401 }
      );
    }

    const linkToken = createTelegramLinkToken(user.id);
    const deepLinkUrl = buildTelegramDeepLinkUrl(linkToken);

    return NextResponse.json(
      {
        success: true,
        botConfigured: isTelegramBotConfigured(),
        botUsername: getTelegramBotUsername(),
        deepLinkUrl,
        expiresInMinutes: 15,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error('[TELEGRAM CONNECT GET ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Không thể tạo liên kết kết nối Telegram' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/notifications/telegram/connect
 * Kiểm tra trạng thái liên kết (hoặc đồng bộ lệnh /start đang chờ trên localhost qua getUpdates)
 * để tự động gắn telegramChatId vào tài khoản GoldPulse ngay lập tức.
 */
export async function POST(request: Request) {
  const csrfError = verifySameOriginRequest(request);
  if (csrfError) return csrfError;

  try {
    const user = await getUserFromRequest(request);
    if (!user) {
      return NextResponse.json(
        { success: false, error: 'Yêu cầu đăng nhập để đồng bộ kết nối Telegram' },
        { status: 401 }
      );
    }

    const clientIp = getClientIp(request);
    const rateCheck = await checkRateLimitAsync(
      `notify:tg-connect:${user.id}:${clientIp}`,
      CONNECT_SYNC_RATE_LIMIT
    );
    if (!rateCheck.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: `Quá nhiều lượt đồng bộ Telegram. Vui lòng thử lại sau ${rateCheck.retryAfterSeconds} giây.`,
        },
        { status: 429, headers: buildRateLimitHeaders(rateCheck) }
      );
    }

    let syncResult = {
      skippedBecauseWebhookActive: false,
      processedCount: 0,
      linkedUserIds: [] as string[],
    };

    if (isTelegramBotConfigured()) {
      syncResult = await syncPendingTelegramUpdates();
    }

    const freshUser = await prisma.user.findUnique({
      where: { id: user.id },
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

    if (!freshUser) {
      return NextResponse.json(
        { success: false, error: 'Tài khoản không tồn tại' },
        { status: 404 }
      );
    }

    const nextSession = toUserSession(freshUser);
    const connected = Boolean(freshUser.telegramChatId);

    const response = NextResponse.json({
      success: true,
      connected,
      processedUpdates: syncResult.processedCount,
      webhookActive: syncResult.skippedBecauseWebhookActive,
      user: nextSession,
      message: connected
        ? `Đã liên kết Telegram thành công (Chat ID: ${freshUser.telegramChatId})!`
        : syncResult.processedCount > 0
        ? 'Bot đã phản hồi Chat ID trong tin nhắn Telegram của bạn. Hãy copy dán vào ô Chat ID hoặc bấm "Kết nối nhanh 1 chạm" rồi bấm Start!'
        : 'Chưa thấy tin nhắn /start mới từ bot. Hãy bấm "Kết nối nhanh 1 chạm", nhấn Start trong Telegram rồi thử lại.',
    });

    if (connected) {
      const nextToken = createToken(nextSession);
      response.cookies.set(AUTH_COOKIE_NAME, nextToken, getAuthCookieOptions());
    }

    return response;
  } catch (error) {
    console.error('[TELEGRAM CONNECT POST ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Lỗi máy chủ khi đồng bộ kết nối Telegram' },
      { status: 500 }
    );
  }
}
