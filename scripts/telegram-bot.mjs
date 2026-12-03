import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

function loadEnvFile(filePath) {
  const map = {};
  if (!fs.existsSync(filePath)) return map;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let val = line.slice(eqIndex + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    map[key] = val;
  }
  return map;
}

const env = {
  ...loadEnvFile(path.join(rootDir, '.env')),
  ...loadEnvFile(path.join(rootDir, 'apps', 'web', '.env')),
  ...process.env,
};

const BOT_TOKEN = (env.TELEGRAM_BOT_TOKEN || '').trim();
const APP_URL = (env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').replace(/\/+$/, '');
const JWT_SECRET =
  (env.JWT_SECRET || '').trim() || 'goldpulse_dev_only_jwt_secret_not_for_production';
const WEBHOOK_SECRET =
  (env.TELEGRAM_WEBHOOK_SECRET || '').trim() ||
  crypto
    .createHmac('sha256', JWT_SECRET)
    .update(`tg-webhook:${BOT_TOKEN}`)
    .digest('hex')
    .slice(0, 48);

if (!BOT_TOKEN) {
  console.error('Thiếu TELEGRAM_BOT_TOKEN trong apps/web/.env hoặc biến môi trường.');
  process.exit(1);
}

const shouldClearWebhook = process.argv.includes('--clear-webhook');

async function telegramApi(method, payload) {
  const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, {
    method: payload ? 'POST' : 'GET',
    headers: payload ? { 'Content-Type': 'application/json' } : undefined,
    body: payload ? JSON.stringify(payload) : undefined,
  });
  return res.json();
}

async function main() {
  const me = await telegramApi('getMe');
  if (!me?.ok) {
    console.error('Không thể xác thực TELEGRAM_BOT_TOKEN:', me);
    process.exit(1);
  }

  console.log(
    `[GoldPulse Telegram Bot] Đang chạy long-polling cho @${me.result.username} -> chuyển tiếp tới ${APP_URL}/api/notifications/telegram/webhook`
  );

  const info = await telegramApi('getWebhookInfo');
  if (info?.ok && info.result?.url) {
    if (shouldClearWebhook) {
      await telegramApi('deleteWebhook', { drop_pending_updates: false });
      console.log('[GoldPulse Telegram Bot] Đã xóa Webhook cũ để chuyển sang chế độ local polling.');
    } else {
      console.error(
        `[Cảnh báo] Bot đang gắn Webhook (${info.result.url}). Telegram không cho polling khi có Webhook. Chạy với cờ --clear-webhook nếu muốn gỡ Webhook.`
      );
      process.exit(1);
    }
  }

  let offset = 0;

  while (true) {
    try {
      const updatesRes = await telegramApi('getUpdates', {
        offset,
        timeout: 25,
        allowed_updates: ['message', 'edited_message'],
      });

      if (updatesRes?.ok && Array.isArray(updatesRes.result)) {
        for (const update of updatesRes.result) {
          offset = Math.max(offset, update.update_id + 1);
          const forwardRes = await fetch(`${APP_URL}/api/notifications/telegram/webhook`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Telegram-Bot-Api-Secret-Token': WEBHOOK_SECRET,
            },
            body: JSON.stringify(update),
          }).catch((err) => {
            console.error('[Telegram Bot Forward Error]', err.message);
            return null;
          });

          if (forwardRes && !forwardRes.ok) {
            const text = await forwardRes.text().catch(() => '');
            console.error(`[Webhook trả về HTTP ${forwardRes.status}]`, text);
          } else if (forwardRes) {
            const msgText = update.message?.text || '';
            console.log(
              `[Update #${update.update_id}] chat=${update.message?.chat?.id} text=${JSON.stringify(
                msgText
              )}`
            );
          }
        }
      }
    } catch (err) {
      console.error('[Telegram Polling Error]', err instanceof Error ? err.message : err);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

void main();
