import crypto from 'crypto';
import { prisma } from '@goldpulse/database';
import { getJwtSecret } from './auth';
import { getLatestPricesData } from './api-services';
import { getLatestCoffeePricesData } from './coffee-service';
import {
  escapeTelegramHtml,
  getTelegramBotUsername,
  isTelegramBotConfigured,
  sendTelegramMessage,
} from './telegram-service';
import { safeStringEqual } from './google-oauth';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TELEGRAM_LINK_TTL_SECONDS = 15 * 60; // 15 phút

export interface TelegramChatUser {
  id: number;
  is_bot?: boolean;
  first_name?: string;
  last_name?: string;
  username?: string;
}

export interface TelegramIncomingMessage {
  message_id: number;
  from?: TelegramChatUser;
  chat: {
    id: number | string;
    type?: string;
    title?: string;
    username?: string;
    first_name?: string;
  };
  date?: number;
  text?: string;
}

export interface TelegramUpdatePayload {
  update_id: number;
  message?: TelegramIncomingMessage;
  edited_message?: TelegramIncomingMessage;
}

export interface TelegramCommandHandleResult {
  handled: boolean;
  command?: string;
  chatId?: string;
  linkedUserId?: string;
  replySent?: boolean;
}

/**
 * Khóa bí mật xác thực header X-Telegram-Bot-Api-Secret-Token cho Webhook.
 * Ưu tiên TELEGRAM_WEBHOOK_SECRET; nếu chưa đặt sẽ tự dẫn xuất HMAC an toàn từ JWT_SECRET + BOT_TOKEN.
 */
export function getTelegramWebhookSecret(): string {
  const explicit = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
  if (explicit) {
    return explicit;
  }
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim() || 'no-bot-token';
  return crypto
    .createHmac('sha256', getJwtSecret())
    .update(`tg-webhook:${token}`)
    .digest('hex')
    .slice(0, 48);
}

export function verifyTelegramWebhookSecretHeader(headerValue: string | null): boolean {
  if (!headerValue) return false;
  const expected = getTelegramWebhookSecret();
  return safeStringEqual(headerValue.trim(), expected);
}

/**
 * Tạo token deep-link Telegram chuẩn `?start=<token>` (<= 64 ký tự, chỉ gồm [A-Za-z0-9_-], ký HMAC-SHA256)
 */
export function createTelegramLinkToken(
  userId: string,
  ttlSeconds = TELEGRAM_LINK_TTL_SECONDS
): string {
  const expSec = Math.floor(Date.now() / 1000) + ttlSeconds;
  const expHex = Math.max(0, expSec).toString(16).padStart(8, '0');

  let encodedIdPart: string;
  if (UUID_REGEX.test(userId)) {
    const uuidB64 = Buffer.from(userId.replace(/-/g, ''), 'hex').toString('base64url');
    encodedIdPart = `g1${uuidB64}`;
  } else {
    const rawB64 = Buffer.from(userId, 'utf8').toString('base64url');
    if (rawB64.length > 30) {
      throw new Error('User ID vượt quá độ dài cho phép của Telegram Deep Link');
    }
    const lenHex = rawB64.length.toString(16).padStart(2, '0');
    encodedIdPart = `g0${lenHex}${rawB64}`;
  }

  const body = `${encodedIdPart}${expHex}`;
  const sig = crypto
    .createHmac('sha256', getJwtSecret())
    .update(`tg-link:${body}`)
    .digest()
    .subarray(0, 16)
    .toString('base64url');

  return `${body}${sig}`;
}

/**
 * Xác thực token deep-link Telegram và trích xuất userId gốc
 */
export function verifyTelegramLinkToken(
  token: string | null | undefined
): { valid: true; userId: string } | { valid: false } {
  if (!token || typeof token !== 'string') return { valid: false };
  const trimmed = token.trim();
  if (trimmed.length < 34 || trimmed.length > 64 || !/^[A-Za-z0-9_-]+$/.test(trimmed)) {
    return { valid: false };
  }

  const sig = trimmed.slice(-22);
  const body = trimmed.slice(0, -22);
  if (body.length < 12) return { valid: false };

  const expectedSig = crypto
    .createHmac('sha256', getJwtSecret())
    .update(`tg-link:${body}`)
    .digest()
    .subarray(0, 16)
    .toString('base64url');

  if (!safeStringEqual(sig, expectedSig)) {
    return { valid: false };
  }

  const expHex = body.slice(-8);
  if (!/^[0-9a-f]{8}$/i.test(expHex)) {
    return { valid: false };
  }

  const expSec = Number.parseInt(expHex, 16);
  const nowSec = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(expSec) || expSec <= nowSec) {
    return { valid: false };
  }

  const idPart = body.slice(0, -8);
  if (idPart.startsWith('g1') && idPart.length === 24) {
    const uuidB64 = idPart.slice(2);
    const hex = Buffer.from(uuidB64, 'base64url').toString('hex');
    if (hex.length !== 32) return { valid: false };
    const uuid = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(
      16,
      20
    )}-${hex.slice(20)}`;
    return { valid: true, userId: uuid };
  }

  if (idPart.startsWith('g0') && idPart.length >= 4) {
    const lenHex = idPart.slice(2, 4);
    const expectedLen = Number.parseInt(lenHex, 16);
    const rawB64 = idPart.slice(4);
    if (!Number.isFinite(expectedLen) || rawB64.length !== expectedLen) {
      return { valid: false };
    }
    const userId = Buffer.from(rawB64, 'base64url').toString('utf8');
    return userId ? { valid: true, userId } : { valid: false };
  }

  return { valid: false };
}

export function buildTelegramDeepLinkUrl(linkToken: string): string | null {
  const botUsername = getTelegramBotUsername();
  if (!botUsername) return null;
  return `https://t.me/${encodeURIComponent(botUsername)}?start=${encodeURIComponent(linkToken)}`;
}

async function buildLivePriceReplyText(): Promise<string> {
  const [goldRes, coffeeRes] = await Promise.all([
    getLatestPricesData().catch(() => ({ data: [], updatedAt: '', success: false })),
    getLatestCoffeePricesData().catch(() => ({ data: [], updatedAt: '', success: false })),
  ]);

  const lines: string[] = ['📊 <b>BẢNG GIÁ NHANH GOLDPULSE</b>', ''];

  const featuredGold = ['SJC_1L', 'SJC_NHAN', 'DOJI_HN', 'PNJ_24K'];
  const goldRows = featuredGold
    .map((sym) => goldRes.data.find((p) => p.symbol === sym))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  if (goldRows.length > 0) {
    lines.push('🥇 <b>Vàng (triệu VNĐ/lượng)</b>');
    for (const item of goldRows) {
      lines.push(
        `• ${escapeTelegramHtml(item.name)}: Mua <b>${item.buyPrice.toFixed(
          2
        )}</b> — Bán <b>${item.sellPrice.toFixed(2)}</b>`
      );
    }
    lines.push('');
  }

  const featuredCoffee = ['COFFEE_VN_AVG', 'COFFEE_DAK_LAK', 'COFFEE_ROBUSTA_LONDON'];
  const coffeeRows = featuredCoffee
    .map((sym) => coffeeRes.data.find((c) => c.symbol === sym))
    .filter((c): c is NonNullable<typeof c> => Boolean(c));

  if (coffeeRows.length > 0) {
    lines.push('☕ <b>Cà phê</b>');
    for (const item of coffeeRows) {
      const priceText =
        item.unit === 'VND_PER_KG'
          ? `${Math.round(item.price).toLocaleString('vi-VN')} đ/kg`
          : item.unit === 'USD_PER_TON'
          ? `$${Math.round(item.price).toLocaleString('en-US')}/tấn`
          : `${item.price.toFixed(2)} USc/lb`;
      lines.push(`• ${escapeTelegramHtml(item.name)}: <b>${escapeTelegramHtml(priceText)}</b>`);
    }
    lines.push('');
  }

  if (goldRows.length === 0 && coffeeRows.length === 0) {
    lines.push('Hiện chưa có bản ghi giá mới trong cơ sở dữ liệu.');
    lines.push('');
  }

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').replace(/\/+$/, '');
  lines.push(`🔗 <a href="${escapeTelegramHtml(appUrl)}">Mở Dashboard GoldPulse</a>`);
  return lines.join('\n');
}

function buildCommandsFooter(): string {
  return [
    '📌 <b>Các lệnh hỗ trợ:</b>',
    '• /price — Xem nhanh giá Vàng &amp; Cà phê mới nhất',
    '• /chatid — Xem lại Telegram Chat ID của bạn',
    '• /help — Hướng dẫn kết nối và nhận cảnh báo',
  ].join('\n');
}

/**
 * Xử lý một Telegram Update đến từ Webhook hoặc getUpdates polling.
 */
export async function handleTelegramUpdate(
  update: TelegramUpdatePayload
): Promise<TelegramCommandHandleResult> {
  const msg = update.message ?? update.edited_message;
  if (!msg || !msg.chat || msg.chat.id === undefined || msg.chat.id === null) {
    return { handled: false };
  }

  if (msg.from?.is_bot) {
    return { handled: false };
  }

  const chatId = String(msg.chat.id).trim();
  const rawText = (msg.text || '').trim();
  if (!rawText) {
    return { handled: false, chatId };
  }

  const parts = rawText.split(/\s+/);
  const rawCommand = parts[0].toLowerCase().split('@')[0];
  const arg = parts[1]?.trim() || '';
  const senderName =
    [msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(' ').trim() ||
    msg.chat.first_name ||
    'bạn';

  if (rawCommand === '/start') {
    if (arg) {
      const verified = verifyTelegramLinkToken(arg);
      if (verified.valid) {
        const targetUser = await prisma.user.findUnique({
          where: { id: verified.userId },
          select: { id: true, email: true, name: true },
        });

        if (targetUser) {
          await prisma.user.update({
            where: { id: targetUser.id },
            data: {
              telegramChatId: chatId,
              telegramEnabled: true,
            },
          });

          const text = [
            '✅ <b>LIÊN KẾT GOLDPULSE THÀNH CÔNG!</b>',
            '',
            `Xin chào <b>${escapeTelegramHtml(targetUser.name || senderName)}</b>!`,
            `• Tài khoản: <code>${escapeTelegramHtml(targetUser.email)}</code>`,
            `• Chat ID của bạn: <code>${escapeTelegramHtml(chatId)}</code>`,
            '• Trạng thái: <b>Đã bật nhận cảnh báo giá tức thời</b>',
            '',
            buildCommandsFooter(),
          ].join('\n');

          const sent = await sendTelegramMessage({ chatId, text });
          return {
            handled: true,
            command: '/start',
            chatId,
            linkedUserId: targetUser.id,
            replySent: sent.success,
          };
        }
      }

      const expiredText = [
        '⚠️ <b>Liên kết kích hoạt nhanh đã hết hạn hoặc không hợp lệ</b>',
        '',
        `🆔 Chat ID của bạn là: <code>${escapeTelegramHtml(chatId)}</code> <i>(chạm để sao chép)</i>`,
        '',
        'Bạn có thể dán mã Chat ID trên vào mục <b>Cài đặt tài khoản</b> trên website GoldPulse hoặc bấm lại nút kết nối mới.',
        '',
        buildCommandsFooter(),
      ].join('\n');

      const sent = await sendTelegramMessage({ chatId, text: expiredText });
      return { handled: true, command: '/start', chatId, replySent: sent.success };
    }

    const linkedUser = await prisma.user.findFirst({
      where: { telegramChatId: chatId },
      select: { email: true },
    });

    const welcomeLines = [
      `👋 <b>Chào mừng ${escapeTelegramHtml(senderName)} đến với GoldPulse Bot!</b>`,
      '',
      `🆔 Chat ID của bạn: <code>${escapeTelegramHtml(chatId)}</code> <i>(chạm để sao chép)</i>`,
    ];

    if (linkedUser) {
      welcomeLines.push(
        `✅ Đã liên kết với tài khoản: <code>${escapeTelegramHtml(linkedUser.email)}</code>`
      );
    } else {
      welcomeLines.push(
        '👉 <b>Cách kết nối:</b> Dán Chat ID ở trên vào <i>Cài đặt tài khoản → Telegram Chat ID</i> trên website GoldPulse và bấm <b>Lưu thay đổi</b>.'
      );
    }

    welcomeLines.push('', buildCommandsFooter());

    const sent = await sendTelegramMessage({ chatId, text: welcomeLines.join('\n') });
    return { handled: true, command: '/start', chatId, replySent: sent.success };
  }

  if (rawCommand === '/chatid' || rawCommand === '/id') {
    const linkedUser = await prisma.user.findFirst({
      where: { telegramChatId: chatId },
      select: { email: true },
    });

    const text = [
      `🆔 <b>Telegram Chat ID của bạn:</b> <code>${escapeTelegramHtml(chatId)}</code>`,
      linkedUser
        ? `✅ Đang liên kết với tài khoản: <code>${escapeTelegramHtml(linkedUser.email)}</code>`
        : 'ℹ️ Chưa liên kết với tài khoản GoldPulse nào. Hãy dán mã này vào Cài đặt tài khoản trên web.',
    ].join('\n');

    const sent = await sendTelegramMessage({ chatId, text });
    return { handled: true, command: rawCommand, chatId, replySent: sent.success };
  }

  if (rawCommand === '/price' || rawCommand === '/gia') {
    const text = await buildLivePriceReplyText();
    const sent = await sendTelegramMessage({ chatId, text });
    return { handled: true, command: '/price', chatId, replySent: sent.success };
  }

  if (rawCommand === '/help') {
    const text = [
      '⚡ <b>TRỢ GIÚP GOLDPULSE BOT</b>',
      '',
      'Bot hỗ trợ gửi cảnh báo biến động giá Vàng (SJC, DOJI, PNJ, XAU/USD), Cà phê (Tây Nguyên, London/NY) và Bản tin thị trường 08:30 &amp; 17:00.',
      '',
      buildCommandsFooter(),
    ].join('\n');
    const sent = await sendTelegramMessage({ chatId, text });
    return { handled: true, command: '/help', chatId, replySent: sent.success };
  }

  // Với tin nhắn bất kỳ khác trong chat riêng, trả lời ngắn gọn kèm Chat ID & menu lệnh
  if (msg.chat.type === 'private') {
    const text = [
      `🆔 Chat ID của bạn: <code>${escapeTelegramHtml(chatId)}</code>`,
      '',
      buildCommandsFooter(),
    ].join('\n');
    const sent = await sendTelegramMessage({ chatId, text });
    return { handled: true, command: 'fallback', chatId, replySent: sent.success };
  }

  return { handled: false, chatId };
}

export interface TelegramWebhookInfoResult {
  configured: boolean;
  url: string;
  pendingUpdateCount: number;
  lastErrorMessage?: string | null;
}

export async function getTelegramWebhookInfo(): Promise<TelegramWebhookInfoResult | null> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/getWebhookInfo`, {
      cache: 'no-store',
      signal: controller.signal,
    });
    const json = (await res.json().catch(() => null)) as {
      ok?: boolean;
      result?: {
        url?: string;
        pending_update_count?: number;
        last_error_message?: string;
      };
    } | null;

    if (!res.ok || !json?.ok || !json.result) return null;

    return {
      configured: Boolean(json.result.url),
      url: json.result.url || '',
      pendingUpdateCount: json.result.pending_update_count || 0,
      lastErrorMessage: json.result.last_error_message || null,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Đồng bộ các tin nhắn /start đang chờ trên Telegram bằng getUpdates (chỉ dùng khi chưa gắn Webhook — ví dụ localhost)
 */
export async function syncPendingTelegramUpdates(): Promise<{
  skippedBecauseWebhookActive: boolean;
  processedCount: number;
  linkedUserIds: string[];
}> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token || !isTelegramBotConfigured()) {
    return { skippedBecauseWebhookActive: false, processedCount: 0, linkedUserIds: [] };
  }

  const webhookInfo = await getTelegramWebhookInfo();
  if (webhookInfo?.configured) {
    return { skippedBecauseWebhookActive: true, processedCount: 0, linkedUserIds: [] };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(
      `https://api.telegram.org/bot${token}/getUpdates?timeout=0&limit=50&allowed_updates=${encodeURIComponent(
        JSON.stringify(['message'])
      )}`,
      {
        cache: 'no-store',
        signal: controller.signal,
      }
    );

    const json = (await res.json().catch(() => null)) as {
      ok?: boolean;
      result?: TelegramUpdatePayload[];
    } | null;

    if (!res.ok || !json?.ok || !Array.isArray(json.result) || json.result.length === 0) {
      return { skippedBecauseWebhookActive: false, processedCount: 0, linkedUserIds: [] };
    }

    let maxUpdateId = 0;
    let processedCount = 0;
    const linkedUserIds: string[] = [];

    for (const update of json.result) {
      if (typeof update.update_id === 'number' && update.update_id > maxUpdateId) {
        maxUpdateId = update.update_id;
      }
      const result = await handleTelegramUpdate(update);
      if (result.handled) {
        processedCount += 1;
      }
      if (result.linkedUserId) {
        linkedUserIds.push(result.linkedUserId);
      }
    }

    // Xác nhận offset với Telegram để các update vừa xử lý không lặp lại nữa
    if (maxUpdateId > 0) {
      await fetch(`https://api.telegram.org/bot${token}/getUpdates?offset=${maxUpdateId + 1}&timeout=0`, {
        cache: 'no-store',
      }).catch(() => {});
    }

    return {
      skippedBecauseWebhookActive: false,
      processedCount,
      linkedUserIds,
    };
  } finally {
    clearTimeout(timeout);
  }
}
