import { NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/admin-auth';
import { isValidCronAuthHeader } from '@/lib/api-services';
import { verifySameOriginRequest } from '@/lib/csrf';
import { resolveRequestOrigin } from '@/lib/google-oauth';
import {
  getTelegramBotUsername,
  isTelegramBotConfigured,
} from '@/lib/telegram-service';
import {
  getTelegramWebhookInfo,
  getTelegramWebhookSecret,
} from '@/lib/telegram-bot';

export const dynamic = 'force-dynamic';

async function authorizeSetupRequest(request: Request): Promise<NextResponse | null> {
  const isCron = isValidCronAuthHeader(request.headers.get('authorization'));
  if (isCron) return null;
  const admin = await verifyAdminRequest(request);
  return admin.errorResponse;
}

/**
 * GET /api/notifications/telegram/webhook/setup
 * Kiểm tra trạng thái Webhook hiện tại trên Telegram Bot API (chỉ ADMIN hoặc CRON_SECRET).
 */
export async function GET(request: Request) {
  const authError = await authorizeSetupRequest(request);
  if (authError) return authError;

  const origin = resolveRequestOrigin(request);
  const info = await getTelegramWebhookInfo();

  return NextResponse.json(
    {
      success: true,
      botConfigured: isTelegramBotConfigured(),
      botUsername: getTelegramBotUsername(),
      recommendedWebhookUrl: `${origin}/api/notifications/telegram/webhook`,
      webhook: info,
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

/**
 * POST /api/notifications/telegram/webhook/setup
 * Đăng ký hoặc gỡ Webhook trên Telegram Bot API cho môi trường Production HTTPS.
 */
export async function POST(request: Request) {
  const csrfError = verifySameOriginRequest(request);
  if (csrfError) return csrfError;

  const authError = await authorizeSetupRequest(request);
  if (authError) return authError;

  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) {
    return NextResponse.json(
      { success: false, error: 'Chưa cấu hình TELEGRAM_BOT_TOKEN trên máy chủ' },
      { status: 400 }
    );
  }

  const body = (await request.json().catch(() => ({}))) as {
    action?: 'set' | 'delete';
    url?: string;
  };

  if (body.action === 'delete') {
    const res = await fetch(`https://api.telegram.org/bot${token}/deleteWebhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ drop_pending_updates: false }),
      cache: 'no-store',
    });
    const json = (await res.json().catch(() => null)) as { ok?: boolean; description?: string } | null;
    if (!res.ok || !json?.ok) {
      return NextResponse.json(
        { success: false, error: json?.description || 'Không thể xóa Telegram Webhook' },
        { status: 502 }
      );
    }
    return NextResponse.json({
      success: true,
      action: 'delete',
      message: 'Đã gỡ Webhook Telegram (có thể chạy polling trên localhost).',
    });
  }

  const origin = resolveRequestOrigin(request);
  const candidateUrl =
    typeof body.url === 'string' && body.url.trim()
      ? body.url.trim()
      : `${origin}/api/notifications/telegram/webhook`;

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(candidateUrl);
  } catch {
    return NextResponse.json(
      { success: false, error: 'URL Webhook không hợp lệ' },
      { status: 400 }
    );
  }

  if (parsedUrl.protocol !== 'https:') {
    return NextResponse.json(
      {
        success: false,
        error:
          'Telegram bắt buộc Webhook sử dụng HTTPS công khai (trên localhost hãy dùng nút đồng bộ hoặc npm run telegram:bot).',
      },
      { status: 400 }
    );
  }

  const secretToken = getTelegramWebhookSecret();
  const res = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      url: parsedUrl.toString(),
      secret_token: secretToken,
      allowed_updates: ['message', 'edited_message'],
    }),
    cache: 'no-store',
  });

  const json = (await res.json().catch(() => null)) as { ok?: boolean; description?: string } | null;
  if (!res.ok || !json?.ok) {
    return NextResponse.json(
      { success: false, error: json?.description || 'Không thể đăng ký Telegram Webhook' },
      { status: 502 }
    );
  }

  return NextResponse.json({
    success: true,
    action: 'set',
    webhookUrl: parsedUrl.toString(),
    message: 'Đã đăng ký Telegram Webhook thành công!',
  });
}
