import fs from 'fs';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '@goldpulse/database';
import type { ChatStreamEvent } from '@goldpulse/types';
import { createToken, hashPassword } from '../lib/auth';
import type { ChatMarketContext } from '../lib/chat-context';
import { generateChatReply } from '../lib/chat-service';
import {
  detectLocalAgenticTools,
  executeChatTool,
  GEMINI_TOOL_DECLARATIONS,
} from '../lib/chat-tools';
import { clearRateLimitStore } from '../lib/rate-limit';
import { formatAiReplyForTelegramHtml, handleTelegramUpdate } from '../lib/telegram-bot';
import { POST as postChat } from '../app/api/chat/route';
import {
  DELETE as deleteChatHistory,
  GET as getChatHistory,
} from '../app/api/chat/history/route';

function createAgenticTestContext(overrides?: Partial<ChatMarketContext>): ChatMarketContext {
  return {
    targetSymbol: 'SJC_1L',
    scope: 'ALL',
    updatedAt: '2026-12-08T03:00:00.000Z',
    prices: [
      {
        id: 'g1',
        symbol: 'SJC_1L',
        name: 'Vàng miếng SJC 1L - 10L',
        source: 'SJC',
        buyPrice: 87.5,
        sellPrice: 89.5,
        deltaBuy: 0.4,
        deltaSell: 0.5,
        spread: 2.0,
        updatedAt: '2026-12-08T03:00:00.000Z',
      },
      {
        id: 'g2',
        symbol: 'PNJ_24K',
        name: 'Vàng nhẫn PNJ 24K',
        source: 'PNJ',
        buyPrice: 85.8,
        sellPrice: 86.9,
        deltaBuy: 0.1,
        deltaSell: 0.1,
        spread: 1.1,
        updatedAt: '2026-12-08T03:00:00.000Z',
      },
    ],
    coffeePrices: [
      {
        id: 'c1',
        symbol: 'COFFEE_VN_AVG',
        name: 'Cà phê Tây Nguyên (TB)',
        region: 'Tây Nguyên',
        coffeeType: 'DOMESTIC_AVG',
        price: 125_000,
        delta: 1_200,
        deltaPercent: 0.97,
        unit: 'VND_PER_KG',
        currency: 'VND',
        source: 'GIACAPHE',
        updatedAt: '2026-12-08T03:00:00.000Z',
      },
      {
        id: 'c2',
        symbol: 'COFFEE_DAK_LAK',
        name: 'Cà phê Đắk Lắk (nhân xô)',
        region: 'Đắk Lắk',
        coffeeType: 'ROBUSTA',
        price: 125_500,
        delta: 1_300,
        deltaPercent: 1.05,
        unit: 'VND_PER_KG',
        currency: 'VND',
        source: 'GIACAPHE',
        updatedAt: '2026-12-08T03:00:00.000Z',
      },
    ],
    worldGold: {
      xauUsdPrice: 2705,
      usdVndRate: 25400,
      convertedVndPerTael: 82.83,
      sjcSellPrice: 89.5,
      premiumVnd: 6.67,
      premiumPercent: 8.05,
      isLive: true,
      source: 'Gold-API',
      updatedAt: '2026-12-08T03:00:00.000Z',
    },
    worldCoffee: null,
    forecast: null,
    prediction: null,
    news: [],
    coffeeNews: [],
    userAlerts: [],
    user: {
      id: 'user-demo-1',
      email: 'investor@goldpulse.vn',
      name: 'Minh Nhà Đầu Tư',
      role: 'USER',
      telegramChatId: '99887766',
      telegramEnabled: true,
    },
    portfolio: {
      holdingsCount: 2,
      totalCostVnd: 200_000_000,
      totalValueVnd: 225_000_000,
      totalPnlVnd: 25_000_000,
      totalPnlPercent: 12.5,
      goldCostVnd: 150_000_000,
      goldValueVnd: 165_000_000,
      goldPnlVnd: 15_000_000,
      goldAllocationPercent: 73.33,
      coffeeCostVnd: 50_000_000,
      coffeeValueVnd: 60_000_000,
      coffeePnlVnd: 10_000_000,
      coffeeAllocationPercent: 26.67,
      usdVndRate: 25400,
      updatedAt: '2026-12-08T03:00:00.000Z',
      holdings: [],
    },
    ...overrides,
  };
}

describe('Agentic AI Copilot — Tool Calling, SSE Streaming, DB Persistence & Telegram AI', () => {
  const originalEnv = { ...process.env };
  const createdUserIds: string[] = [];

  beforeEach(() => {
    clearRateLimitStore();
    process.env = { ...originalEnv };
    delete process.env.GEMINI_API_KEY;
    delete process.env.TELEGRAM_BOT_TOKEN;
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    process.env = { ...originalEnv };
    while (createdUserIds.length > 0) {
      const id = createdUserIds.pop()!;
      await prisma.user.deleteMany({ where: { id } });
    }
  });

  it('1. Khai báo đủ 6 Gemini Function Declarations và thực thi simulate_portfolio + draft_price_alert chuẩn xác', async () => {
    expect(GEMINI_TOOL_DECLARATIONS.map((d) => d.name)).toEqual([
      'get_price_history',
      'run_prediction',
      'compare_assets',
      'simulate_portfolio',
      'draft_price_alert',
      'analyze_market_sentiment',
    ]);

    const ctx = createAgenticTestContext();

    // What-If: Vàng giảm 10% (165tr -> 148.5tr), Cà phê tăng 20% (60tr -> 72tr) => Tổng 220.5tr (delta -4.5tr = -2%)
    const sim = await executeChatTool(
      'simulate_portfolio',
      { goldShockPercent: -10, coffeeShockPercent: 20, usdVndShockPercent: 0 },
      ctx
    );
    expect(sim.trace.status).toBe('completed');
    expect(sim.result.projectedGoldVnd).toBe(148_500_000);
    expect(sim.result.projectedCoffeeVnd).toBe(72_000_000);
    expect(sim.result.projectedTotalVnd).toBe(220_500_000);
    expect(sim.result.deltaVnd).toBe(-4_500_000);
    expect(sim.chart?.type).toBe('brand_comparison');
    expect(sim.metrics?.length).toBeGreaterThanOrEqual(2);

    // Draft alert: SJC dưới 85 triệu -> chọn kênh BOTH vì user đã bật Telegram
    const alertGold = await executeChatTool(
      'draft_price_alert',
      { symbol: 'SJC_1L', condition: 'BELOW', targetPrice: 85 },
      ctx
    );
    expect(alertGold.trace.status).toBe('completed');
    expect(alertGold.actionDraft).toMatchObject({
      type: 'CREATE_PRICE_ALERT',
      symbol: 'SJC_1L',
      assetType: 'GOLD',
      condition: 'BELOW',
      targetPrice: 85,
      channel: 'BOTH',
      requiresLogin: false,
    });

    // Draft alert cho khách chưa đăng nhập -> requiresLogin = true, channel = EMAIL
    const alertGuest = await executeChatTool(
      'draft_price_alert',
      { symbol: 'COFFEE_DAK_LAK', condition: 'PERCENT_UP', percentThreshold: 3 },
      createAgenticTestContext({ user: null })
    );
    expect(alertGuest.actionDraft?.requiresLogin).toBe(true);
    expect(alertGuest.actionDraft?.channel).toBe('EMAIL');
    expect(alertGuest.actionDraft?.percentThreshold).toBe(3);

    // Draft alert thiếu targetPrice với ABOVE -> status failed
    const invalidAlert = await executeChatTool(
      'draft_price_alert',
      { symbol: 'SJC_1L', condition: 'ABOVE' },
      ctx
    );
    expect(invalidAlert.trace.status).toBe('failed');
  });

  it('2. Vòng lặp Gemini Function Calling gọi tool thực tế rồi tổng hợp câu trả lời kèm toolCalls, chart và actionDraft', async () => {
    const ctx = createAgenticTestContext();
    let callCount = 0;

    const mockFetcher = vi.fn(async (_url: string, init: RequestInit) => {
      callCount += 1;
      const body = JSON.parse(String(init.body));

      // Lượt 1: Kiểm tra payload đã gửi kèm tools.functionDeclarations và trả về functionCall
      if (callCount === 1) {
        expect(body.tools?.[0]?.functionDeclarations?.length).toBe(6);
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [
              {
                content: {
                  role: 'model',
                  parts: [
                    {
                      functionCall: {
                        name: 'simulate_portfolio',
                        args: { goldShockPercent: -5, coffeeShockPercent: 10 },
                      },
                    },
                    {
                      functionCall: {
                        name: 'draft_price_alert',
                        args: { symbol: 'SJC_1L', condition: 'BELOW', targetPrice: 85 },
                      },
                    },
                  ],
                },
              },
            ],
          }),
        };
      }

      // Lượt 2: Kiểm tra functionResponse đã được gửi ngược lại cho Gemini
      const lastTurn = body.contents[body.contents.length - 1];
      expect(lastTurn.role).toBe('user');
      expect(lastTurn.parts).toHaveLength(2);
      expect(lastTurn.parts[0].functionResponse.name).toBe('simulate_portfolio');
      expect(lastTurn.parts[1].functionResponse.name).toBe('draft_price_alert');

      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [
            {
              content: {
                role: 'model',
                parts: [
                  {
                    text: 'Theo kịch bản **Vàng -5% & Cà phê +10%**, tổng danh mục dự phóng khoảng **222.750.000 ₫**. Tôi cũng đã soạn thẻ xác nhận cảnh báo **SJC_1L < 85 triệu** bên dưới.',
                  },
                ],
              },
            },
          ],
        }),
      };
    });

    const events: ChatStreamEvent[] = [];
    const reply = await generateChatReply(
      {
        message: 'Mô phỏng danh mục nếu vàng giảm 5% và cà phê tăng 10%, đồng thời đặt cảnh báo SJC dưới 85 triệu',
        context: ctx,
      },
      {
        apiKey: 'mock-gemini-key',
        model: 'gemini-2.5-pro',
        fallbackModels: [],
        fetcher: mockFetcher,
        onEvent: (evt) => events.push(evt),
      }
    );

    expect(callCount).toBe(2);
    expect(reply.success).toBe(true);
    expect(reply.mode).toBe('gemini');
    expect(reply.toolCalls).toHaveLength(2);
    expect(reply.toolCalls?.map((t) => t.name)).toEqual(['simulate_portfolio', 'draft_price_alert']);
    expect(reply.chart?.type).toBe('brand_comparison');
    expect(reply.actionDraft?.symbol).toBe('SJC_1L');
    expect(reply.actionDraft?.targetPrice).toBe(85);

    const eventTypes = events.map((e) => e.type);
    expect(eventTypes).toContain('status');
    expect(eventTypes).toContain('tool_start');
    expect(eventTypes).toContain('tool_result');
    expect(eventTypes).toContain('delta');
    expect(eventTypes[eventTypes.length - 1]).toBe('done');
  });

  it('3. Chế độ Local Agentic Planner tự kích hoạt công cụ khi đặt cảnh báo, mô phỏng What-If hoặc hỏi khung 90d/14N', async () => {
    const ctx = createAgenticTestContext();

    const plannedAlert = detectLocalAgenticTools('Đặt cảnh báo giá vàng SJC dưới 85 triệu', ctx);
    expect(plannedAlert).toEqual([
      {
        name: 'draft_price_alert',
        args: { symbol: 'SJC_1L', condition: 'BELOW', targetPrice: 85, channel: undefined },
      },
    ]);

    const plannedSim = detectLocalAgenticTools(
      'Mô phỏng danh mục nếu vàng giảm 5% và cà phê tăng 10%',
      ctx
    );
    expect(plannedSim).toEqual([
      {
        name: 'simulate_portfolio',
        args: { goldShockPercent: -5, coffeeShockPercent: 10, usdVndShockPercent: 0 },
      },
    ]);

    const plannedHist = detectLocalAgenticTools('Lịch sử giá vàng SJC 90 ngày qua thế nào?', ctx);
    expect(plannedHist).toEqual([
      { name: 'get_price_history', args: { symbol: 'SJC_1L', range: '90d' } },
    ]);

    const plannedPred = detectLocalAgenticTools('Dự báo giá cà phê Đắk Lắk 14 ngày tới', ctx);
    expect(plannedPred).toEqual([
      { name: 'run_prediction', args: { symbol: 'COFFEE_DAK_LAK', days: 14 } },
    ]);

    // Chạy end-to-end không cần Gemini API Key
    const localSimReply = await generateChatReply(
      { message: 'Mô phỏng danh mục nếu vàng giảm 5% và cà phê tăng 10%', context: ctx },
      { apiKey: '' }
    );
    expect(localSimReply.success).toBe(true);
    expect(localSimReply.model).toBe('goldpulse-agent-local-v2');
    expect(localSimReply.toolCalls?.[0]?.name).toBe('simulate_portfolio');
    expect(localSimReply.chart).toBeDefined();
    expect(localSimReply.reply).toContain('222.750.000');
  });

  it('4. POST /api/chat hỗ trợ SSE Streaming (text/event-stream) và đồng bộ lịch sử DB qua GET/DELETE /api/chat/history', async () => {
    const user = await prisma.user.create({
      data: {
        email: `copilot_sync_${Date.now()}@goldpulse.vn`,
        passwordHash: await hashPassword('SecurePass123!'),
        name: 'Copilot Sync User',
      },
    });
    createdUserIds.push(user.id);

    const token = createToken({
      id: user.id,
      email: user.email,
      name: user.name,
      role: 'USER',
    });

    // Khách vãng lai gọi GET /api/chat/history -> 200 authenticated=false; DELETE -> 401
    const guestHistRes = await getChatHistory(new Request('http://localhost:3000/api/chat/history'));
    expect(guestHistRes.status).toBe(200);
    const guestHistJson = await guestHistRes.json();
    expect(guestHistJson.authenticated).toBe(false);
    expect(guestHistJson.messages).toEqual([]);

    const guestDelRes = await deleteChatHistory(
      new Request('http://localhost:3000/api/chat/history', { method: 'DELETE' })
    );
    expect(guestDelRes.status).toBe(401);

    // Gọi POST /api/chat chế độ Streaming SSE với yêu cầu đặt cảnh báo
    const sseRes = await postChat(
      new Request('http://localhost:3000/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          message: 'Đặt cảnh báo giá vàng SJC dưới 85 triệu',
          stream: true,
        }),
      })
    );

    expect(sseRes.status).toBe(200);
    expect(sseRes.headers.get('content-type')).toContain('text/event-stream');

    const rawStreamText = await sseRes.text();
    expect(rawStreamText).toContain('event: status');
    expect(rawStreamText).toContain('event: tool_start');
    expect(rawStreamText).toContain('event: tool_result');
    expect(rawStreamText).toContain('event: delta');
    expect(rawStreamText).toContain('event: done');
    expect(rawStreamText).toContain('CREATE_PRICE_ALERT');

    // Kiểm tra DB đã lưu cả lượt user + assistant kèm toolCalls & actionDraft
    const histRes = await getChatHistory(
      new Request('http://localhost:3000/api/chat/history', {
        headers: { Authorization: `Bearer ${token}` },
      })
    );
    expect(histRes.status).toBe(200);
    const histJson = await histRes.json();
    expect(histJson.authenticated).toBe(true);
    expect(histJson.messages).toHaveLength(2);
    expect(histJson.messages[0].role).toBe('user');
    expect(histJson.messages[1].role).toBe('assistant');
    expect(histJson.messages[1].toolCalls?.[0]?.name).toBe('draft_price_alert');
    expect(histJson.messages[1].actionDraft?.targetPrice).toBe(85);

    // Xóa lịch sử đồng bộ trên DB
    const delRes = await deleteChatHistory(
      new Request('http://localhost:3000/api/chat/history', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      })
    );
    expect(delRes.status).toBe(200);
    const delJson = await delRes.json();
    expect(delJson.deletedCount).toBe(2);

    const afterClearRes = await getChatHistory(
      new Request('http://localhost:3000/api/chat/history', {
        headers: { Authorization: `Bearer ${token}` },
      })
    );
    const afterClearJson = await afterClearRes.json();
    expect(afterClearJson.messages).toEqual([]);
  });

  it('5. Telegram Bot hỗ trợ /ask <câu hỏi> và hỏi tự nhiên trên private chat, đồng bộ lịch sử DB cho user đã liên kết', async () => {
    const user = await prisma.user.create({
      data: {
        email: `tg_ai_${Date.now()}@goldpulse.vn`,
        passwordHash: await hashPassword('SecurePass123!'),
        name: 'Telegram AI Investor',
        telegramChatId: '554433221',
        telegramEnabled: true,
      },
    });
    createdUserIds.push(user.id);

    process.env.TELEGRAM_BOT_TOKEN = '999:TG_AI_TEST';
    const sentMessages: Array<{ chat_id: string; text: string }> = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.endsWith('/sendMessage')) {
          sentMessages.push(JSON.parse(String(init?.body || '{}')));
          return new Response(JSON.stringify({ ok: true, result: { message_id: sentMessages.length } }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response(JSON.stringify({ ok: false }), { status: 404 });
      })
    );

    // 1. Format Telegram HTML escape & bold conversion
    const htmlFormatted = formatAiReplyForTelegramHtml({
      success: true,
      reply: 'Giá **SJC <1L>** đang ổn định với mã `SJC_1L`.',
      toolCalls: [
        {
          id: 't1',
          name: 'simulate_portfolio',
          label: 'Mô phỏng kịch bản danh mục',
          args: {},
          status: 'completed',
        },
      ],
    });
    expect(htmlFormatted).toContain('<b>SJC &lt;1L&gt;</b>');
    expect(htmlFormatted).toContain('<code>SJC_1L</code>');
    expect(htmlFormatted).toContain('Mô phỏng kịch bản danh mục');

    // 2. /ask trống -> hướng dẫn sử dụng
    const guideRes = await handleTelegramUpdate({
      update_id: 100,
      message: { message_id: 1, chat: { id: 554433221, type: 'private' }, text: '/ask' },
    });
    expect(guideRes.handled).toBe(true);
    expect(guideRes.command).toBe('/ask');
    expect(sentMessages[0].text).toContain('TRỢ LÝ AI GOLDPULSE TRÊN TELEGRAM');

    // 3. /ask với câu hỏi thực tế -> gọi AI Copilot + lưu lịch sử DB cho user đã liên kết
    const askRes = await handleTelegramUpdate({
      update_id: 101,
      message: {
        message_id: 2,
        chat: { id: 554433221, type: 'private' },
        text: '/ask Đặt cảnh báo giá vàng SJC dưới 85 triệu',
      },
    });
    expect(askRes.handled).toBe(true);
    expect(askRes.linkedUserId).toBe(user.id);
    expect(sentMessages[1].text).toContain('TRỢ LÝ AI GOLDPULSE');
    expect(sentMessages[1].text).toContain('Gợi ý cảnh báo');

    // 4. Hỏi tự nhiên trong private chat không cần /ask
    const naturalRes = await handleTelegramUpdate({
      update_id: 102,
      message: {
        message_id: 3,
        chat: { id: 554433221, type: 'private' },
        text: 'Mô phỏng danh mục nếu vàng giảm 5% và cà phê tăng 10%',
      },
    });
    expect(naturalRes.handled).toBe(true);
    expect(naturalRes.command).toBe('/ask');
    expect(sentMessages[2].text).toContain('TRỢ LÝ AI GOLDPULSE');
    expect(sentMessages[2].text).toContain('Mô phỏng kịch bản danh mục');

    // Kiểm tra tin nhắn từ Telegram đã được đồng bộ vào bảng ChatMessage của user
    const syncedRows = await prisma.chatMessage.findMany({ where: { userId: user.id } });
    expect(syncedRows.length).toBeGreaterThanOrEqual(4);
  });

  it('6. AiChatbox tích hợp đầy đủ SSE Streaming, Tool Trace, Action Alert 1 chạm và đồng bộ /api/chat/history', () => {
    const chatboxPath = path.resolve(__dirname, '../components/ai-chatbox.tsx');
    const content = fs.readFileSync(chatboxPath, 'utf8');
    expect(content).toContain('text/event-stream');
    expect(content).toContain('/api/chat/history');
    expect(content).toContain('ChatToolTraceList');
    expect(content).toContain('ChatAlertDraftCard');
    expect(content).toContain('/api/alerts');
  });

  it('7. Tương thích Gemini 4 Thinking Model: lọc bỏ part thought=true và giữ nguyên thoughtSignature khi gọi Function Calling', async () => {
    const ctx = createAgenticTestContext();
    const capturedBodies: Array<Record<string, unknown>> = [];
    let callCount = 0;

    const mockFetcher = async (_url: string, init: RequestInit) => {
      callCount += 1;
      capturedBodies.push(JSON.parse(String(init.body ?? '{}')));

      if (callCount === 1) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [
              {
                content: {
                  role: 'model',
                  parts: [
                    { text: 'Internal reasoning: calling draft_price_alert...', thought: true },
                    {
                      functionCall: {
                        name: 'draft_price_alert',
                        args: { symbol: 'SJC_1L', condition: 'BELOW', targetPrice: 85 },
                      },
                      thoughtSignature: 'sig-hydrogen-abc123',
                    },
                  ],
                },
              },
            ],
          }),
        };
      }

      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [
            {
              content: {
                role: 'model',
                parts: [
                  { text: 'Internal thought that must not leak to user.', thought: true },
                  {
                    text: 'Tôi đã chuẩn bị thẻ xác nhận cảnh báo giá vàng SJC dưới **85.00 triệu VNĐ/lượng**.',
                    thoughtSignature: 'sig-hydrogen-final',
                  },
                ],
              },
            },
          ],
        }),
      };
    };

    const result = await generateChatReply(
      {
        message: 'Đặt cảnh báo giá vàng SJC dưới 85 triệu',
        context: ctx,
        modelTier: 'deep',
      },
      {
        apiKey: 'fake-hydrogen-key',
        model: 'gemini-4-hydrogen',
        fallbackModels: ['gemini-3.5-flash-lite'],
        fetcher: mockFetcher,
      }
    );

    expect(result.mode).toBe('gemini');
    expect(result.model).toBe('gemini-4-hydrogen');
    expect(result.reply).toContain('85.00 triệu VNĐ/lượng');
    expect(result.reply).not.toContain('Internal thought');
    expect(result.reply).not.toContain('Internal reasoning');

    // Xác minh lượt 2 đã truyền lại nguyên vẹn thoughtSignature của functionCall
    expect(capturedBodies).toHaveLength(2);
    const secondTurnContents = capturedBodies[1].contents as Array<{
      role: string;
      parts: Array<{ thoughtSignature?: string; functionCall?: { name: string } }>;
    }>;
    const echoedModelTurn = secondTurnContents.find(
      (c) => c.role === 'model' && c.parts.some((p) => p.functionCall?.name === 'draft_price_alert')
    );
    expect(echoedModelTurn?.parts[0]?.thoughtSignature).toBe('sig-hydrogen-abc123');
  });
});
