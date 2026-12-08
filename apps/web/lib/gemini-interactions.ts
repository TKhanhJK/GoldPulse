import { GoogleGenAI } from '@google/genai';
import type {
  ChatAlertDraftAction,
  ChatChartData,
  ChatHighlightMetric,
  ChatHistoryTurn,
  ChatStreamEvent,
  ChatToolCallTrace,
  ChatToolName,
} from '@goldpulse/types';
import type { ChatMarketContext } from './chat-context';
import {
  ChatToolDependencies,
  executeChatTool,
  GEMINI_TOOL_DECLARATIONS,
  getToolDisplayLabel,
} from './chat-tools';

const ALLOWED_TOOL_NAMES = new Set<ChatToolName>([
  'get_price_history',
  'run_prediction',
  'compare_assets',
  'simulate_portfolio',
  'draft_price_alert',
  'analyze_market_sentiment',
]);

const MAX_INTERACTION_TOOL_ROUNDS = 3;
const MAX_HISTORY_TURNS = 6;

export interface InteractionFunctionCall {
  id: string;
  name: ChatToolName;
  arguments: Record<string, unknown>;
}

export interface InteractionsClientLike {
  interactions: {
    create: (params: Record<string, unknown>) => Promise<unknown>;
  };
}

export interface GeminiInteractionsResult {
  replyText: string;
  interactionId?: string;
  toolCalls: ChatToolCallTrace[];
  chart?: ChatChartData;
  metrics: ChatHighlightMetric[];
  actionDraft?: ChatAlertDraftAction;
  dataSources: string[];
  streamedLive: boolean;
}

/**
 * Chuẩn hóa JSON Schema của tool declarations sang chữ thường (chuẩn OpenAPI / Interactions API).
 */
function normalizeSchemaTypes(schema: unknown): unknown {
  if (Array.isArray(schema)) {
    return schema.map(normalizeSchemaTypes);
  }
  if (!schema || typeof schema !== 'object') {
    return schema;
  }
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(schema as Record<string, unknown>)) {
    if (key === 'type' && typeof value === 'string') {
      out[key] = value.toLowerCase();
    } else {
      out[key] = normalizeSchemaTypes(value);
    }
  }
  return out;
}

export function buildInteractionsTools() {
  return GEMINI_TOOL_DECLARATIONS.map((decl) => ({
    type: 'function' as const,
    name: decl.name,
    description: decl.description,
    parameters: normalizeSchemaTypes(decl.parameters) as Record<string, unknown>,
  }));
}

function extractFunctionCallsFromSteps(steps: unknown): InteractionFunctionCall[] {
  if (!Array.isArray(steps)) return [];
  const calls: InteractionFunctionCall[] = [];
  for (const raw of steps) {
    if (!raw || typeof raw !== 'object') continue;
    const step = raw as Record<string, unknown>;
    if (step.type !== 'function_call') continue;
    const name = typeof step.name === 'string' ? step.name : '';
    if (!ALLOWED_TOOL_NAMES.has(name as ChatToolName)) continue;
    calls.push({
      id: typeof step.id === 'string' && step.id ? step.id : `call_${calls.length}_${name}`,
      name: name as ChatToolName,
      arguments:
        step.arguments && typeof step.arguments === 'object'
          ? (step.arguments as Record<string, unknown>)
          : {},
    });
  }
  return calls;
}

function extractTextFromSteps(steps: unknown): string {
  if (!Array.isArray(steps)) return '';
  const texts: string[] = [];
  for (const raw of steps) {
    if (!raw || typeof raw !== 'object') continue;
    const step = raw as Record<string, unknown>;
    if (step.type !== 'model_output' || !Array.isArray(step.content)) continue;
    for (const part of step.content) {
      if (part && typeof part === 'object') {
        const p = part as Record<string, unknown>;
        if (p.type === 'text' && typeof p.text === 'string') {
          texts.push(p.text);
        }
      }
    }
  }
  return texts.join('').trim();
}

function isAsyncIterable(value: unknown): value is AsyncIterable<Record<string, unknown>> {
  return Boolean(
    value &&
      typeof value === 'object' &&
      Symbol.asyncIterator in (value as Record<symbol, unknown>)
  );
}

/**
 * Gọi Google Gemini Interactions API (`@google/genai` >= 3.5.0) cho Agentic Copilot:
 * - Hỗ trợ hội thoại stateful qua `previous_interaction_id` (giảm Input Tokens lặp lại)
 * - Hỗ trợ Streaming thật (`stream: true` -> `step.delta` text)
 * - Hỗ trợ vòng lặp Function Calling đa bước với `function_result`
 */
export async function callGeminiInteractionsAgent(params: {
  apiKey: string;
  model: string;
  systemInstruction: string;
  message: string;
  history: ChatHistoryTurn[];
  marketContextText: string;
  context: ChatMarketContext;
  previousInteractionId?: string;
  maxOutputTokens?: number;
  toolDeps?: ChatToolDependencies;
  onEvent?: (event: ChatStreamEvent) => void;
  client?: InteractionsClientLike;
}): Promise<GeminiInteractionsResult> {
  const ai: InteractionsClientLike =
    params.client ??
    (new GoogleGenAI({
      apiKey: params.apiKey,
    }) as unknown as InteractionsClientLike);

  const tools = buildInteractionsTools();
  const useStream = Boolean(params.onEvent);
  const currentUserText = `[DỮ LIỆU THỊ TRƯỜNG GOLDPULSE HIỆN TẠI]\n${params.marketContextText}\n\n[CÂU HỎI CỦA NGƯỜI DÙNG]\n${params.message}`;

  let currentInteractionId = params.previousInteractionId;
  let nextInput: unknown;

  if (currentInteractionId) {
    // Stateful turn: server đã giữ lịch sử, chỉ gửi ngữ cảnh mới + câu hỏi mới
    nextInput = currentUserText;
  } else {
    const recentHistory = params.history.slice(-MAX_HISTORY_TURNS);
    if (recentHistory.length === 0) {
      nextInput = currentUserText;
    } else {
      const steps: Array<Record<string, unknown>> = [];
      for (const turn of recentHistory) {
        if (turn.role === 'user') {
          steps.push({
            type: 'user_input',
            content: [{ type: 'text', text: turn.content }],
          });
        } else {
          steps.push({
            type: 'model_output',
            content: [{ type: 'text', text: turn.content }],
          });
        }
      }
      steps.push({
        type: 'user_input',
        content: [{ type: 'text', text: currentUserText }],
      });
      nextInput = steps;
    }
  }

  const toolCalls: ChatToolCallTrace[] = [];
  let toolChart: ChatChartData | undefined;
  const toolMetrics: ChatHighlightMetric[] = [];
  let toolActionDraft: ChatAlertDraftAction | undefined;
  const toolDataSources: string[] = [];

  for (let round = 0; round <= MAX_INTERACTION_TOOL_ROUNDS; round++) {
    const requestPayload: Record<string, unknown> = {
      model: params.model,
      system_instruction: params.systemInstruction,
      input: nextInput,
      generation_config: {
        temperature: 0.25,
        top_p: 0.9,
        max_output_tokens: params.maxOutputTokens ?? 2000,
      },
      stream: useStream,
    };

    if (round < MAX_INTERACTION_TOOL_ROUNDS) {
      requestPayload.tools = tools;
    }
    if (currentInteractionId) {
      requestPayload.previous_interaction_id = currentInteractionId;
    }

    const rawResponse = await ai.interactions.create(requestPayload);

    let roundText = '';
    let streamedLive = false;
    let functionCalls: InteractionFunctionCall[] = [];

    if (useStream && isAsyncIterable(rawResponse)) {
      const streamedSteps: Array<Record<string, unknown>> = [];
      for await (const event of rawResponse) {
        const eventType = typeof event.event_type === 'string' ? event.event_type : '';
        if (eventType === 'interaction.created' || eventType === 'interaction.completed') {
          const interactionObj = event.interaction as Record<string, unknown> | undefined;
          if (typeof interactionObj?.id === 'string' && interactionObj.id) {
            currentInteractionId = interactionObj.id;
          }
          if (Array.isArray(interactionObj?.steps)) {
            streamedSteps.push(...(interactionObj.steps as Array<Record<string, unknown>>));
          }
        } else if (eventType === 'step.delta') {
          const delta = event.delta as Record<string, unknown> | undefined;
          if (delta?.type === 'text' && typeof delta.text === 'string' && delta.text.length > 0) {
            roundText += delta.text;
            streamedLive = true;
            params.onEvent?.({ type: 'delta', text: delta.text });
          }
        } else if (eventType === 'step.start' || eventType === 'step.stop') {
          const step = event.step as Record<string, unknown> | undefined;
          if (step && step.type === 'function_call') {
            streamedSteps.push(step);
          }
        }
      }
      functionCalls = extractFunctionCallsFromSteps(streamedSteps);
      if (!roundText) {
        roundText = extractTextFromSteps(streamedSteps);
      }
    } else if (rawResponse && typeof rawResponse === 'object') {
      const interaction = rawResponse as Record<string, unknown>;
      if (typeof interaction.id === 'string' && interaction.id) {
        currentInteractionId = interaction.id;
      }
      functionCalls = extractFunctionCallsFromSteps(interaction.steps);
      const outputText = typeof interaction.output_text === 'string' ? interaction.output_text.trim() : '';
      roundText = outputText || extractTextFromSteps(interaction.steps);
    }

    // Deduplicate function calls by id
    const uniqueCalls = Array.from(
      new Map(functionCalls.map((fc) => [fc.id, fc])).values()
    );

    if (uniqueCalls.length > 0 && round < MAX_INTERACTION_TOOL_ROUNDS) {
      const resultSteps: Array<Record<string, unknown>> = [];

      for (const fc of uniqueCalls) {
        const runningTrace: ChatToolCallTrace = {
          id: `running_${round}_${fc.name}_${Date.now()}`,
          name: fc.name,
          label: getToolDisplayLabel(fc.name),
          args: fc.arguments,
          status: 'running',
        };
        params.onEvent?.({ type: 'tool_start', tool: runningTrace });

        const execResult = await executeChatTool(fc.name, fc.arguments, params.context, params.toolDeps);
        toolCalls.push(execResult.trace);
        params.onEvent?.({ type: 'tool_result', tool: execResult.trace });

        if (execResult.chart) toolChart = execResult.chart;
        if (execResult.metrics?.length) toolMetrics.push(...execResult.metrics);
        if (execResult.actionDraft) toolActionDraft = execResult.actionDraft;
        if (execResult.dataSources?.length) toolDataSources.push(...execResult.dataSources);

        resultSteps.push({
          type: 'function_result',
          call_id: fc.id,
          name: fc.name,
          result: JSON.stringify(execResult.result),
        });
      }

      nextInput = resultSteps;
      continue;
    }

    const finalReply = roundText.trim();
    if (!finalReply) {
      throw new Error('Gemini Interactions API không trả về nội dung văn bản hợp lệ');
    }

    return {
      replyText: finalReply,
      interactionId: currentInteractionId,
      toolCalls,
      chart: toolChart,
      metrics: toolMetrics,
      actionDraft: toolActionDraft,
      dataSources: toolDataSources,
      streamedLive,
    };
  }

  throw new Error('Gemini Interactions Agent vượt quá số lượt gọi công cụ tối đa');
}
