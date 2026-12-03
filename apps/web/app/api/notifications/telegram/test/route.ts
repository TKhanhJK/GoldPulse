import { NextResponse } from 'next/server';
import { getUserFromRequest } from '@/lib/auth';
import { verifySameOriginRequest } from '@/lib/csrf';
import { buildRateLimitHeaders, checkRateLimitAsync, getClientIp } from '@/lib/rate-limit';
import {
  escapeTelegramHtml,
  getTelegramBotUsername,
  isTelegramBotConfigured,
  isValidTelegramChatId,
  sendTelegramMessage,
} from '@/lib/telegram-service';

export const dynamic = 'force-dynamic';

const TELEGRAM_TEST_RATE_LIMIT = { limit: 5, windowMs: 15 * 60 * 1000 }; // 5 lượt / 15 phút

/**
 * GET /api/notifications/telegram/test - Trả về trạng thái cấu hình Telegram Bot trên server
 */
export async function GET() {
  return NextResponse.json(
    {
      success: true,
      botConfigured: isTelegramBotConfigured(),
      botUsername: getTelegramBotUsername(),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

/**
 * POST /api/notifications/telegram/test - Gửi tin nhắn kiểm tra kết nối Telegram Bot cho người dùng hiện tại
 */
export async function POST(request: Request) {
  const csrfError = verifySameOriginRequest(request);
  if (csrfError) return csrfError;

  try {
    const user = await getUserFromRequest(request);
    if (!user) {
      return NextResponse.json(
        { success: false, error: 'Yêu cầu đăng nhập để kiểm tra kết nối Telegram' },
        { status: 401 }
      );
    }

    const clientIp = getClientIp(request);
    const rateCheck = await checkRateLimitAsync(
      `notify:tg-test:${user.id}:${clientIp}`,
      TELEGRAM_TEST_RATE_LIMIT
    );
    if (!rateCheck.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: `Quá nhiều lượt gửi thử Telegram. Vui lòng thử lại sau ${rateCheck.retryAfterSeconds} giây.`,
        },
        { status: 429, headers: buildRateLimitHeaders(rateCheck) }
      );
    }

    const body = (await request.json().catch(() => ({}))) as { chatId?: unknown };
    const candidateChatId =
      typeof body.chatId === 'string' && body.chatId.trim()
        ? body.chatId.trim()
        : user.telegramChatId || '';

    if (!isValidTelegramChatId(candidateChatId)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Telegram Chat ID không hợp lệ (nhập dãy số từ 5 đến 20 chữ số, ví dụ từ @userinfobot)',
        },
        { status: 400 }
      );
    }

    const timeStr = new Date().toLocaleString('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });

    const text = [
      '✅ <b>GOLDPULSE — KẾT NỐI TELEGRAM THÀNH CÔNG</b>',
      '',
      `Xin chào <b>${escapeTelegramHtml(user.name || user.email)}</b>!`,
      'Tài khoản của bạn đã sẵn sàng nhận cảnh báo biến động giá Vàng &amp; Cà phê tức thời cùng Bản tin thị trường hàng ngày.',
      `<i>Thời điểm kiểm tra: ${escapeTelegramHtml(timeStr)}</i>`,
    ].join('\n');

    const dispatch = await sendTelegramMessage({
      chatId: candidateChatId,
      text,
    });

    if (!dispatch.success) {
      return NextResponse.json(
        {
          success: false,
          error: dispatch.error || 'Không thể gửi tin nhắn tới Telegram',
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      success: true,
      simulated: dispatch.simulated,
      messageId: dispatch.messageId,
      message: dispatch.simulated
        ? 'Đã kiểm tra thành công ở chế độ mô phỏng (chưa đặt TELEGRAM_BOT_TOKEN trên server).'
        : 'Đã gửi tin nhắn kiểm tra tới Telegram của bạn thành công!',
    });
  } catch (error) {
    console.error('[TELEGRAM TEST ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Lỗi máy chủ khi gửi tin nhắn thử Telegram' },
      { status: 500 }
    );
  }
}
