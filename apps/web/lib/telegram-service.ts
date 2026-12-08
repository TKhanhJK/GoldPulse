import { AlertCondition, AssetType, PriceUnit } from '@goldpulse/types';
import { getShortUnitLabel } from './formatters';

const TELEGRAM_CHAT_ID_REGEX = /^-?\d{5,20}$/;
const TELEGRAM_USERNAME_REGEX = /^[A-Za-z0-9_]{3,64}$/;

export interface TelegramDispatchResult {
  success: boolean;
  messageId?: string;
  chatId: string;
  simulated: boolean;
  error?: string;
}

export interface TelegramPriceAlertParams {
  chatId: string;
  symbol: string;
  symbolName?: string;
  assetType?: AssetType;
  unit?: PriceUnit;
  condition: AlertCondition;
  targetPrice: number;
  percentThreshold?: number | null;
  baselinePrice?: number | null;
  currentPrice: number;
  triggeredAt?: Date;
}

export interface DailyDigestMarketRow {
  label: string;
  valueText: string;
  deltaText?: string;
}

export interface DailyDigestPayload {
  sessionLabel: 'MORNING' | 'EVENING';
  generatedAt: Date;
  goldRows: DailyDigestMarketRow[];
  coffeeRows: DailyDigestMarketRow[];
  worldSummary?: string;
  aiBriefing?: string;
}

export function isTelegramBotConfigured(): boolean {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim());
}

export function getTelegramBotUsername(): string | null {
  const raw = process.env.TELEGRAM_BOT_USERNAME?.trim();
  if (!raw) return null;
  const cleaned = raw.replace(/^@/, '').trim();
  return TELEGRAM_USERNAME_REGEX.test(cleaned) ? cleaned : null;
}

/**
 * Kiểm tra định dạng Telegram Chat ID hợp lệ (số nguyên dương cho cá nhân hoặc âm cho nhóm/kênh)
 */
export function isValidTelegramChatId(value: unknown): value is string {
  return typeof value === 'string' && TELEGRAM_CHAT_ID_REGEX.test(value.trim());
}

export function escapeTelegramHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function formatTelegramNumber(value: number, unit: PriceUnit): string {
  if (unit === 'VND_PER_KG') {
    return Math.round(value).toLocaleString('vi-VN');
  }
  return value.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
}

/**
 * Tạo nội dung tin nhắn Telegram HTML cho cảnh báo giá Vàng / Cà phê
 */
export function formatPriceAlertTelegramMessage(params: TelegramPriceAlertParams): string {
  const unit: PriceUnit = params.unit ?? 'MILLION_VND_PER_TAEL';
  const unitLabel = getShortUnitLabel(unit, 'vi');
  const isUpward = params.condition === 'ABOVE' || params.condition === 'PERCENT_UP';
  const isPercent = params.condition === 'PERCENT_UP' || params.condition === 'PERCENT_DOWN';
  const isCoffee =
    params.assetType === 'COFFEE' ||
    unit === 'VND_PER_KG' ||
    unit === 'USD_PER_TON' ||
    unit === 'USC_PER_LB';

  const icon = isCoffee ? '☕' : '🥇';
  const directionIcon = isUpward ? '📈' : '📉';
  const productLabel = escapeTelegramHtml(params.symbolName || params.symbol);
  const currentDisplay = `${formatTelegramNumber(params.currentPrice, unit)} ${unitLabel}`;
  const targetDisplay = isPercent
    ? `${params.condition === 'PERCENT_UP' ? '+' : '-'}${params.percentThreshold ?? 0}% (mốc ${formatTelegramNumber(
        params.baselinePrice ?? params.targetPrice,
        unit
      )} ${unitLabel})`
    : `${params.condition === 'ABOVE' ? '≥' : '≤'} ${formatTelegramNumber(
        params.targetPrice,
        unit
      )} ${unitLabel}`;

  const timeStr = (params.triggeredAt || new Date()).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').replace(/\/+$/, '');
  const targetLink = isCoffee ? `${appUrl}/coffee` : appUrl;

  return [
    `${icon} <b>GOLDPULSE — CẢNH BÁO GIÁ</b> ${directionIcon}`,
    ``,
    `• <b>Sản phẩm:</b> ${productLabel} (<code>${escapeTelegramHtml(params.symbol)}</code>)`,
    `• <b>Giá hiện tại:</b> <b>${escapeTelegramHtml(currentDisplay)}</b>`,
    `• <b>Ngưỡng đặt:</b> ${escapeTelegramHtml(targetDisplay)}`,
    `• <b>Thời điểm:</b> ${escapeTelegramHtml(timeStr)}`,
    ``,
    `🔗 <a href="${escapeTelegramHtml(targetLink)}">Mở bảng giá GoldPulse</a>`,
  ].join('\n');
}

/**
 * Tạo nội dung Bản tin thị trường hàng ngày (08:30 & 17:00) cho Telegram
 */
export function formatDailyDigestTelegramMessage(digest: DailyDigestPayload): string {
  const title =
    digest.sessionLabel === 'MORNING'
      ? '🌅 <b>GOLDPULSE — BẢN TIN GIÁ ĐẦU NGÀY (08:30)</b>'
      : '🌆 <b>GOLDPULSE — TỔNG KẾT GIÁ CUỐI NGÀY (17:00)</b>';

  const timeStr = digest.generatedAt.toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  const lines: string[] = [title, `<i>Cập nhật: ${escapeTelegramHtml(timeStr)}</i>`, ''];

  if (digest.goldRows.length > 0) {
    lines.push('🥇 <b>THỊ TRƯỜNG VÀNG</b>');
    for (const row of digest.goldRows) {
      const deltaPart = row.deltaText ? ` (${escapeTelegramHtml(row.deltaText)})` : '';
      lines.push(`• ${escapeTelegramHtml(row.label)}: <b>${escapeTelegramHtml(row.valueText)}</b>${deltaPart}`);
    }
    lines.push('');
  }

  if (digest.coffeeRows.length > 0) {
    lines.push('☕ <b>THỊ TRƯỜNG CÀ PHÊ</b>');
    for (const row of digest.coffeeRows) {
      const deltaPart = row.deltaText ? ` (${escapeTelegramHtml(row.deltaText)})` : '';
      lines.push(`• ${escapeTelegramHtml(row.label)}: <b>${escapeTelegramHtml(row.valueText)}</b>${deltaPart}`);
    }
    lines.push('');
  }

  if (digest.worldSummary) {
    lines.push(`🌍 ${escapeTelegramHtml(digest.worldSummary)}`);
    lines.push('');
  }

  if (digest.aiBriefing) {
    lines.push(`🤖 <b>Nhận định AI:</b> ${escapeTelegramHtml(digest.aiBriefing)}`);
    lines.push('');
  }

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').replace(/\/+$/, '');
  lines.push(`🔗 <a href="${escapeTelegramHtml(appUrl)}">Xem phân tích & dự báo AI trên GoldPulse</a>`);

  return lines.join('\n');
}

/**
 * Gửi tin nhắn Telegram qua Bot API chính thức (hoặc chế độ Simulator nếu chưa đặt TELEGRAM_BOT_TOKEN)
 */
export async function sendTelegramMessage(params: {
  chatId: string;
  text: string;
  parseMode?: 'HTML';
}): Promise<TelegramDispatchResult> {
  const cleanChatId = params.chatId.trim();
  if (!isValidTelegramChatId(cleanChatId)) {
    return {
      success: false,
      chatId: cleanChatId,
      simulated: false,
      error: 'Telegram Chat ID không hợp lệ (phải là dãy số 5–20 chữ số)',
    };
  }

  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) {
    const simulatedId = `tg_sim_${Date.now()}`;
    console.log(`[TELEGRAM SIMULATOR] Gửi tin nhắn tới chat_id=${cleanChatId}:\n${params.text}`);
    return {
      success: true,
      messageId: simulatedId,
      chatId: cleanChatId,
      simulated: true,
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        chat_id: cleanChatId,
        text: params.text,
        parse_mode: params.parseMode || 'HTML',
        disable_web_page_preview: true,
      }),
      cache: 'no-store',
      signal: controller.signal,
    });

    const json = (await res.json().catch(() => null)) as {
      ok?: boolean;
      result?: { message_id?: number };
      description?: string;
    } | null;

    if (!res.ok || !json?.ok) {
      const rawDesc = json?.description || '';
      const botName = getTelegramBotUsername();
      const botHint = botName ? `@${botName}` : 'bot GoldPulse';
      let friendlyError = rawDesc || `Telegram API lỗi HTTP ${res.status}`;

      if (/bot can't initiate conversation|chat not found|user is deactivated/i.test(rawDesc)) {
        friendlyError = `Không thể nhắn tin tới Chat ID này (${rawDesc}). Hãy mở ${botHint} trên Telegram và nhấn /start trước, rồi kiểm tra lại Chat ID.`;
      } else if (/bot was blocked by the user/i.test(rawDesc)) {
        friendlyError = `Bạn đã chặn ${botHint} trên Telegram. Vui lòng bỏ chặn (Unblock) và nhấn /start lại.`;
      }

      return {
        success: false,
        chatId: cleanChatId,
        simulated: false,
        error: friendlyError,
      };
    }

    return {
      success: true,
      messageId: json.result?.message_id ? String(json.result.message_id) : undefined,
      chatId: cleanChatId,
      simulated: false,
    };
  } catch (err) {
    return {
      success: false,
      chatId: cleanChatId,
      simulated: false,
      error: err instanceof Error ? err.message : 'Không thể kết nối Telegram Bot API',
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function sendPriceAlertTelegram(
  params: TelegramPriceAlertParams
): Promise<TelegramDispatchResult> {
  return sendTelegramMessage({
    chatId: params.chatId,
    text: formatPriceAlertTelegramMessage(params),
  });
}
