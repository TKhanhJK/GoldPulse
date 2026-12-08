import { describe, expect, it, vi } from 'vitest';
import type { ChatStreamEvent } from '@goldpulse/types';
import {
  analyzeNewsArticleWithAi,
  analyzeNewsWithGeminiDecisions,
  GEMINI_DECISION_MODEL,
} from '@goldpulse/crawler';
import type { ChatMarketContext } from '../lib/chat-context';
import { generateChatReply } from '../lib/chat-service';
import { validateChatRequest } from '../lib/validators';

function createTestMarketContext(): ChatMarketContext {
  return {
    targetSymbol: 'SJC_1L',
    scope: 'GOLD',
    updatedAt: new Date().toISOString(),
    prices: [
      {
        id: 'p1',
        symbol: 'SJC_1L',
        name: 'Vàng miếng SJC 1L - 10L',
        source: 'SJC',
        buyPrice: 132.5,
        sellPrice: 136.5,
        deltaBuy: 0.5,
        deltaSell: 0.5,
        spread: 4.0,
        updatedAt: new Date().toISOString(),
      },
    ],
    worldGold: null,
    forecast: null,
    prediction: null,
    trend7d: null,
    trend30d: null,
    history30dPoints: [],
    news: [],
    portfolio: null,
    userAlerts: [],
    user: null,
  };
}

describe('Gemini 4 Interactions API & Decisions API Integration', () => {
  it('1. Interactions API hỗ trợ Streaming (step.delta) và Stateful previous_interaction_id', async () => {
    const capturedPayloads: Array<Record<string, unknown>> = [];
    const mockClient = {
      interactions: {
        create: vi.fn(async (params: Record<string, unknown>) => {
          capturedPayloads.push(params);
          async function* streamEvents() {
            yield {
              event_type: 'interaction.created',
              interaction: { id: 'v1_inter_turn2_xyz' },
            };
            yield {
              event_type: 'step.delta',
              delta: { type: 'thought_summary', text: 'Suy luận nội bộ...' },
            };
            yield {
              event_type: 'step.delta',
              delta: { type: 'text', text: 'Giá 1 chỉ vàng SJC hôm nay ' },
            };
            yield {
              event_type: 'step.delta',
              delta: { type: 'text', text: 'là **13.65 triệu VNĐ/chỉ**.' },
            };
            yield {
              event_type: 'interaction.completed',
              interaction: { id: 'v1_inter_turn2_xyz', status: 'completed' },
            };
          }
          return streamEvents();
        }),
      },
    };

    const deltas: string[] = [];
    const res = await generateChatReply(
      {
        message: 'Phân tích giá vàng SJC hôm nay',
        context: createTestMarketContext(),
        modelTier: 'deep',
        previousInteractionId: 'v1_inter_turn1_abc',
      },
      {
        apiKey: 'test-key',
        model: 'gemini-4-hydrogen',
        fallbackModels: ['gemini-3.5-flash-lite'],
        interactionsClient: mockClient,
        onEvent: (evt: ChatStreamEvent) => {
          if (evt.type === 'delta') deltas.push(evt.text);
        },
      }
    );

    expect(res.mode).toBe('gemini');
    expect(res.model).toBe('gemini-4-hydrogen');
    expect(res.interactionId).toBe('v1_inter_turn2_xyz');
    expect(res.reply).toBe('Giá 1 chỉ vàng SJC hôm nay là **13.65 triệu VNĐ/chỉ**.');
    expect(deltas).toEqual(['Giá 1 chỉ vàng SJC hôm nay ', 'là **13.65 triệu VNĐ/chỉ**.']);
    expect(capturedPayloads[0].previous_interaction_id).toBe('v1_inter_turn1_abc');
    expect(capturedPayloads[0].stream).toBe(true);
  });

  it('2. Interactions API thực thi Function Calling đa lượt với function_result và trả về actionDraft', async () => {
    const capturedPayloads: Array<Record<string, unknown>> = [];
    let callIdx = 0;

    const mockClient = {
      interactions: {
        create: vi.fn(async (params: Record<string, unknown>) => {
          capturedPayloads.push(params);
          callIdx += 1;
          if (callIdx === 1) {
            return {
              id: 'v1_tool_round1',
              status: 'requires_action',
              steps: [
                {
                  type: 'function_call',
                  id: 'fc_alert_1',
                  name: 'draft_price_alert',
                  arguments: { symbol: 'SJC_1L', condition: 'BELOW', targetPrice: 130 },
                },
              ],
            };
          }
          return {
            id: 'v1_tool_round2',
            status: 'completed',
            output_text: 'Tôi đã dựng thẻ xác nhận cảnh báo vàng SJC dưới **130.00 triệu VNĐ/lượng**.',
            steps: [],
          };
        }),
      },
    };

    const res = await generateChatReply(
      {
        message: 'Đặt cảnh báo giá vàng SJC dưới 130 triệu',
        context: createTestMarketContext(),
        modelTier: 'deep',
      },
      {
        apiKey: 'test-key',
        model: 'gemini-4-hydrogen',
        fallbackModels: ['gemini-3.5-flash-lite'],
        interactionsClient: mockClient,
      }
    );

    expect(res.mode).toBe('gemini');
    expect(res.interactionId).toBe('v1_tool_round2');
    expect(res.toolCalls?.[0]?.name).toBe('draft_price_alert');
    expect(res.actionDraft?.targetPrice).toBe(130);
    expect(capturedPayloads).toHaveLength(2);
    expect(capturedPayloads[1].previous_interaction_id).toBe('v1_tool_round1');
    const secondInput = capturedPayloads[1].input as Array<{ type: string; call_id: string }>;
    expect(secondInput[0].type).toBe('function_result');
    expect(secondInput[0].call_id).toBe('fc_alert_1');
  });

  it('3. validateChatRequest chấp nhận previousInteractionId hợp lệ và bỏ qua chuỗi không hợp lệ', () => {
    const valid = validateChatRequest({
      message: 'Giá vàng hôm nay?',
      previousInteractionId: 'v1_ChYzc01YYTlQSEhwajFnOFVQaUtyM0lB',
    });
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.value.previousInteractionId).toBe('v1_ChYzc01YYTlQSEhwajFnOFVQaUtyM0lB');
    }

    const sanitized = validateChatRequest({
      message: 'Giá vàng hôm nay?',
      previousInteractionId: 'invalid id with spaces <script>',
    });
    expect(sanitized.ok).toBe(true);
    if (sanitized.ok) {
      expect(sanitized.value.previousInteractionId).toBeUndefined();
    }
  });

  it('4. Decisions API (gemini-decision-1) phân loại chính xác BULLISH/BEARISH/NEUTRAL và điểm tác động 1-5 kèm confidence', async () => {
    const capturedReq: Array<Record<string, unknown>> = [];
    const mockDecisionsClient = {
      decisions: {
        create: vi.fn(async (params: Record<string, unknown>) => {
          capturedReq.push(params);
          return {
            answers: {
              sentiment: {
                type: 'choice',
                choice: 'BULLISH',
                confidence: 0.9746,
              },
              impact: {
                type: 'score',
                score: 3.6, // 0-based (0..4) -> +1 => 5
                confidence: 0.68,
              },
            },
          };
        }),
      },
    };

    const direct = await analyzeNewsWithGeminiDecisions(
      {
        title: 'Giá vàng miếng SJC tăng vọt lên kỷ lục mới',
        summary: 'Vàng thế giới XAU/USD vượt đỉnh đẩy giá vàng trong nước lập mốc mới.',
        source: 'VnExpress',
        category: 'GOLD',
      },
      { client: mockDecisionsClient }
    );

    expect(direct).not.toBeNull();
    expect(direct?.provider).toBe('gemini-decision');
    expect(direct?.sentiment).toBe('BULLISH');
    expect(direct?.impactScore).toBe(5);
    expect(direct?.confidence).toBe(0.975);
    expect(direct?.aiSummary).toContain('98%');
    expect(capturedReq[0].model).toBe(GEMINI_DECISION_MODEL);

    // Kiểm tra analyzeNewsArticleWithAi ưu tiên Decisions API trước tiên
    const viaOrchestrator = await analyzeNewsArticleWithAi(
      {
        title: 'Giá vàng miếng SJC tăng vọt lên kỷ lục mới',
        summary: 'Vàng thế giới vượt đỉnh.',
        source: 'VnExpress',
        category: 'GOLD',
      },
      { decisionsClient: mockDecisionsClient }
    );
    expect(viaOrchestrator.provider).toBe('gemini-decision');
    expect(viaOrchestrator.sentiment).toBe('BULLISH');
    expect(viaOrchestrator.impactScore).toBe(5);
  });
});
