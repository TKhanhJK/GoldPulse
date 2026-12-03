import { NextResponse } from 'next/server';
import {
  TelegramUpdatePayload,
  handleTelegramUpdate,
  verifyTelegramWebhookSecretHeader,
} from '@/lib/telegram-bot';

export const dynamic = 'force-dynamic';

/**
 * POST /api/notifications/telegram/webhook
 * Điểm nhận Update chính thức từ Telegram Bot API (HTTPS Production hoặc local poller).
 * Bảo vệ bắt buộc bằng header X-Telegram-Bot-Api-Secret-Token.
 */
export async function POST(request: Request) {
  const secretHeader = request.headers.get('x-telegram-bot-api-secret-token');
  if (!verifyTelegramWebhookSecretHeader(secretHeader)) {
    return NextResponse.json(
      { ok: false, error: 'Unauthorized Telegram webhook secret' },
      { status: 401 }
    );
  }

  let update: TelegramUpdatePayload | null = null;
  try {
    update = (await request.json()) as TelegramUpdatePayload;
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Invalid Telegram update JSON payload' },
      { status: 400 }
    );
  }

  if (!update || typeof update !== 'object' || typeof update.update_id !== 'number') {
    return NextResponse.json(
      { ok: false, error: 'Missing update_id in Telegram payload' },
      { status: 400 }
    );
  }

  try {
    const result = await handleTelegramUpdate(update);
    return NextResponse.json({
      ok: true,
      handled: result.handled,
      command: result.command ?? null,
    });
  } catch (error) {
    console.error('[TELEGRAM WEBHOOK ERROR]', error);
    return NextResponse.json(
      { ok: false, error: 'Internal error processing Telegram update' },
      { status: 500 }
    );
  }
}
