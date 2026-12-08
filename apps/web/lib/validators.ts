import type { ChatHistoryTurn, ChatMarketScope, ChatModelTier } from '@goldpulse/types';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SYMBOL_REGEX = /^[A-Z0-9_]{2,32}$/;

export const CHAT_MAX_MESSAGE_LENGTH = 500;
export const CHAT_MAX_HISTORY_TURNS = 8;
export const CHAT_MAX_HISTORY_CONTENT_LENGTH = 1000;

export type IntParamResult =
  | { ok: true; value: number }
  | { ok: false; error: string };

export type ChatValidationResult =
  | {
      ok: true;
      value: {
        message: string;
        history: ChatHistoryTurn[];
        selectedSymbol?: string;
        modelTier: ChatModelTier;
        scope?: ChatMarketScope;
        stream: boolean;
        previousInteractionId?: string;
      };
    }
  | { ok: false; error: string };

/**
 * Kiểm tra định dạng địa chỉ email hợp lệ
 */
export function isValidEmail(email: unknown): email is string {
  return typeof email === 'string' && EMAIL_REGEX.test(email.trim());
}

/**
 * Kiểm tra mã sản phẩm vàng hợp lệ (chữ hoa, số, gạch dưới; 2-32 ký tự)
 */
export function isValidGoldSymbol(symbol: unknown): symbol is string {
  return typeof symbol === 'string' && SYMBOL_REGEX.test(symbol.trim());
}

/**
 * Chuẩn hóa và kiểm tra mức giá mục tiêu (> 0 và hữu hạn).
 * Mặc định max = 10.000 (triệu VNĐ/lượng cho vàng); có thể truyền max lớn hơn cho cà phê (VNĐ/kg).
 */
export function parseTargetPrice(
  raw: unknown,
  options?: { max?: number }
): number | null {
  const maxLimit = options?.max ?? 10000;
  const num =
    typeof raw === 'number'
      ? raw
      : typeof raw === 'string' && raw.trim() !== ''
      ? Number(raw)
      : NaN;
  if (!Number.isFinite(num) || num <= 0 || num > maxLimit) {
    return null;
  }
  return Math.round(num * 100) / 100;
}

/**
 * Parse tham số số nguyên dương từ query string, tránh lỗi NaN
 */
export function parsePositiveIntParam(
  raw: string | null,
  defaultValue: number,
  options?: { min?: number; max?: number; fieldName?: string }
): IntParamResult {
  const fieldName = options?.fieldName || 'tham số';

  if (raw === null || raw.trim() === '') {
    return { ok: true, value: defaultValue };
  }

  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    return { ok: false, error: `Tham số "${fieldName}" phải là số nguyên dương hợp lệ` };
  }

  let parsed = Number.parseInt(trimmed, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return { ok: false, error: `Tham số "${fieldName}" phải lớn hơn 0` };
  }

  if (options?.min !== undefined) {
    parsed = Math.max(options.min, parsed);
  }
  if (options?.max !== undefined) {
    parsed = Math.min(options.max, parsed);
  }

  return { ok: true, value: parsed };
}

/**
 * Kiểm tra và chuẩn hóa payload đầu vào cho API Trợ lý AI Chatbox (/api/chat)
 */
export function validateChatRequest(body: unknown): ChatValidationResult {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Dữ liệu yêu cầu không hợp lệ' };
  }

  const record = body as Record<string, unknown>;
  const rawMessage = record.message;

  if (typeof rawMessage !== 'string' || rawMessage.trim().length === 0) {
    return { ok: false, error: 'Vui lòng nhập câu hỏi cho trợ lý GoldPulse' };
  }

  const message = rawMessage.trim();
  if (message.length > CHAT_MAX_MESSAGE_LENGTH) {
    return {
      ok: false,
      error: `Câu hỏi không được vượt quá ${CHAT_MAX_MESSAGE_LENGTH} ký tự`,
    };
  }

  let selectedSymbol: string | undefined;
  if (record.selectedSymbol !== undefined && record.selectedSymbol !== null && record.selectedSymbol !== '') {
    if (!isValidGoldSymbol(record.selectedSymbol)) {
      return { ok: false, error: 'Mã sản phẩm vàng (selectedSymbol) không hợp lệ' };
    }
    selectedSymbol = record.selectedSymbol.trim();
  }

  let modelTier: ChatModelTier = 'deep';
  if (record.modelTier !== undefined && record.modelTier !== null && record.modelTier !== '') {
    if (record.modelTier !== 'deep' && record.modelTier !== 'balanced') {
      return { ok: false, error: 'Chế độ model (modelTier) phải là "deep" hoặc "balanced"' };
    }
    modelTier = record.modelTier;
  }

  let scope: ChatMarketScope | undefined;
  if (record.scope !== undefined && record.scope !== null && record.scope !== '') {
    if (record.scope !== 'ALL' && record.scope !== 'GOLD' && record.scope !== 'COFFEE') {
      return {
        ok: false,
        error: 'Phạm vi thị trường (scope) phải là "ALL", "GOLD" hoặc "COFFEE"',
      };
    }
    scope = record.scope;
  }

  const history: ChatHistoryTurn[] = [];
  if (Array.isArray(record.history)) {
    const recentTurns = record.history.slice(-CHAT_MAX_HISTORY_TURNS);
    for (const item of recentTurns) {
      if (!item || typeof item !== 'object') continue;
      const entry = item as Record<string, unknown>;
      if (entry.role !== 'user' && entry.role !== 'assistant') continue;
      if (typeof entry.content !== 'string') continue;

      const trimmedContent = entry.content.trim();
      if (!trimmedContent) continue;

      history.push({
        role: entry.role,
        content: trimmedContent.slice(0, CHAT_MAX_HISTORY_CONTENT_LENGTH),
      });
    }
  }

  const stream = record.stream === true;
  let previousInteractionId: string | undefined;
  if (typeof record.previousInteractionId === 'string') {
    const trimmedId = record.previousInteractionId.trim();
    if (trimmedId.length > 0 && trimmedId.length <= 200 && /^[A-Za-z0-9_.-]+$/.test(trimmedId)) {
      previousInteractionId = trimmedId;
    }
  }

  return {
    ok: true,
    value: {
      message,
      history,
      selectedSymbol,
      modelTier,
      scope,
      stream,
      previousInteractionId,
    },
  };
}

