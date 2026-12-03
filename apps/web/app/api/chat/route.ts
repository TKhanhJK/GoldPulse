import { NextResponse } from 'next/server';
import { ChatResponsePayload } from '@goldpulse/types';
import { getUserFromRequest } from '@/lib/auth';
import { buildChatMarketContext } from '@/lib/chat-context';
import { generateChatReply } from '@/lib/chat-service';
import { buildRateLimitHeaders, checkRateLimitAsync, getClientIp } from '@/lib/rate-limit';
import { validateChatRequest } from '@/lib/validators';

export const dynamic = 'force-dynamic';

const GUEST_CHAT_RATE_LIMIT = { limit: 15, windowMs: 60 * 1000 }; // 15 lượt / phút theo IP
const USER_CHAT_RATE_LIMIT = { limit: 30, windowMs: 60 * 1000 };  // 30 lượt / phút theo tài khoản

export async function POST(request: Request) {
  try {
    // 1. Đọc phiên đăng nhập tùy chọn (khách vãng lai vẫn dùng được chatbox)
    let user = null;
    try {
      user = await getUserFromRequest(request);
    } catch {
      user = null;
    }

    // 2. Giới hạn tần suất gọi API (Rate Limiting) chống spam & kiểm soát chi phí Gemini
    const clientIp = getClientIp(request);
    const rateKey = user ? `chat:user:${user.id}` : `chat:ip:${clientIp}`;
    const rateConfig = user ? USER_CHAT_RATE_LIMIT : GUEST_CHAT_RATE_LIMIT;
    const rateCheck = await checkRateLimitAsync(rateKey, rateConfig);
    const rateHeaders = buildRateLimitHeaders(rateCheck);

    if (!rateCheck.allowed) {
      return NextResponse.json<ChatResponsePayload>(
        {
          success: false,
          error: `Bạn đang gửi câu hỏi quá nhanh. Vui lòng thử lại sau ${rateCheck.retryAfterSeconds} giây.`,
        },
        {
          status: 429,
          headers: {
            ...rateHeaders,
            'Cache-Control': 'no-store',
          },
        }
      );
    }

    // 3. Phân tích & kiểm tra hợp lệ JSON payload
    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json<ChatResponsePayload>(
        { success: false, error: 'Định dạng JSON đầu vào không hợp lệ' },
        { status: 400, headers: { ...rateHeaders, 'Cache-Control': 'no-store' } }
      );
    }

    const validation = validateChatRequest(rawBody);
    if (!validation.ok) {
      return NextResponse.json<ChatResponsePayload>(
        { success: false, error: validation.error },
        { status: 400, headers: { ...rateHeaders, 'Cache-Control': 'no-store' } }
      );
    }

    // 4. Thu thập dữ liệu thị trường thực tế từ GoldPulse DB & các service nội bộ
    const marketContext = await buildChatMarketContext({
      message: validation.value.message,
      selectedSymbol: validation.value.selectedSymbol,
      scope: validation.value.scope,
      user,
    });

    // 5. Gọi Gemini API theo phân tầng model mạnh (tự động fallback khi thiếu key hoặc model lỗi)
    const chatResponse = await generateChatReply({
      message: validation.value.message,
      history: validation.value.history,
      context: marketContext,
      modelTier: validation.value.modelTier,
    });

    return NextResponse.json<ChatResponsePayload>(chatResponse, {
      status: 200,
      headers: {
        ...rateHeaders,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    console.error('[API CHAT ERROR]', error);
    return NextResponse.json<ChatResponsePayload>(
      {
        success: false,
        error: 'Trợ lý AI đang gặp sự cố tạm thời. Vui lòng thử lại sau ít phút.',
      },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
