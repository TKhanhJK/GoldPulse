import { NextResponse } from 'next/server';
import { ChatResponsePayload, ChatStreamEvent } from '@goldpulse/types';
import { getUserFromRequest } from '@/lib/auth';
import { buildChatMarketContext } from '@/lib/chat-context';
import { persistChatTurn } from '@/lib/chat-history-service';
import { generateChatReply } from '@/lib/chat-service';
import { buildRateLimitHeaders, checkRateLimitAsync, getClientIp } from '@/lib/rate-limit';
import { validateChatRequest } from '@/lib/validators';

export const dynamic = 'force-dynamic';

const GUEST_CHAT_RATE_LIMIT = { limit: 15, windowMs: 60 * 1000 }; // 15 lượt / phút theo IP
const USER_CHAT_RATE_LIMIT = { limit: 30, windowMs: 60 * 1000 }; // 30 lượt / phút theo tài khoản

function formatSseFrame(event: ChatStreamEvent): string {
  return `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
}

export async function POST(request: Request) {
  try {
    // 1. Đọc phiên đăng nhập & phân tích JSON song song để giảm độ trễ khởi tạo request
    const [user, parsedBodyResult] = await Promise.all([
      getUserFromRequest(request).catch(() => null),
      request
        .json()
        .then((value) => ({ ok: true as const, value }))
        .catch(() => ({ ok: false as const, value: null })),
    ]);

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

    // 3. Kiểm tra hợp lệ JSON payload
    if (!parsedBodyResult.ok) {
      return NextResponse.json<ChatResponsePayload>(
        { success: false, error: 'Định dạng JSON đầu vào không hợp lệ' },
        { status: 400, headers: { ...rateHeaders, 'Cache-Control': 'no-store' } }
      );
    }
    const rawBody: unknown = parsedBodyResult.value;

    const validation = validateChatRequest(rawBody);
    if (!validation.ok) {
      return NextResponse.json<ChatResponsePayload>(
        { success: false, error: validation.error },
        { status: 400, headers: { ...rateHeaders, 'Cache-Control': 'no-store' } }
      );
    }

    const wantsStream =
      validation.value.stream ||
      Boolean(request.headers.get('accept')?.toLowerCase().includes('text/event-stream'));

    // 4. Chế độ Streaming SSE (truyền trực tiếp trạng thái suy luận, tool_start/tool_result và delta text)
    if (wantsStream) {
      const encoder = new TextEncoder();
      const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
          const pushEvent = (event: ChatStreamEvent) => {
            try {
              controller.enqueue(encoder.encode(formatSseFrame(event)));
            } catch {
              // Bỏ qua nếu client đã đóng kết nối
            }
          };

          try {
            pushEvent({
              type: 'status',
              message: 'Đang nạp dữ liệu giá Vàng, Cà phê & Danh mục từ GoldPulse...',
            });

            const marketContext = await buildChatMarketContext({
              message: validation.value.message,
              selectedSymbol: validation.value.selectedSymbol,
              scope: validation.value.scope,
              user,
            });

            let persistPromise: Promise<unknown> | null = null;
            const chatResponse = await generateChatReply(
              {
                message: validation.value.message,
                history: validation.value.history,
                context: marketContext,
                modelTier: validation.value.modelTier,
                previousInteractionId: validation.value.previousInteractionId,
              },
              {
                onEvent: (evt) => {
                  pushEvent(evt);
                  if (
                    evt.type === 'done' &&
                    user &&
                    evt.payload.success &&
                    evt.payload.reply &&
                    !persistPromise
                  ) {
                    // Bắt đầu ghi DB ngay khi frame `done` đã đẩy xuống client
                    persistPromise = persistChatTurn(
                      user.id,
                      validation.value.message,
                      evt.payload
                    ).catch((err) => {
                      console.warn('[CHAT PERSIST WARN]', err);
                    });
                  }
                },
              }
            );

            if (persistPromise) {
              await persistPromise;
            } else if (user && chatResponse.success && chatResponse.reply) {
              await persistChatTurn(user.id, validation.value.message, chatResponse).catch((err) => {
                console.warn('[CHAT PERSIST WARN]', err);
              });
            }
          } catch (err) {
            console.error('[API CHAT STREAM ERROR]', err);
            pushEvent({
              type: 'error',
              error: 'Trợ lý AI đang gặp sự cố tạm thời. Vui lòng thử lại sau ít phút.',
            });
          } finally {
            try {
              controller.close();
            } catch {
              // Đã đóng
            }
          }
        },
      });

      return new Response(stream, {
        status: 200,
        headers: {
          ...rateHeaders,
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no',
        },
      });
    }

    // 5. Chế độ JSON chuẩn (tương thích ngược hoàn toàn)
    const marketContext = await buildChatMarketContext({
      message: validation.value.message,
      selectedSymbol: validation.value.selectedSymbol,
      scope: validation.value.scope,
      user,
    });

    const chatResponse = await generateChatReply({
      message: validation.value.message,
      history: validation.value.history,
      context: marketContext,
      modelTier: validation.value.modelTier,
      previousInteractionId: validation.value.previousInteractionId,
    });

    if (user && chatResponse.success && chatResponse.reply) {
      await persistChatTurn(user.id, validation.value.message, chatResponse).catch((err) => {
        console.warn('[CHAT PERSIST WARN]', err);
      });
    }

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
