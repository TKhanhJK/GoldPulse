import fs from 'fs';
import path from 'path';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { prisma } from '@goldpulse/database';
import { createToken, hashPassword } from '../lib/auth';
import {
  escapeTelegramHtml,
  formatPriceAlertTelegramMessage,
  getTelegramBotUsername,
  isValidTelegramChatId,
  sendTelegramMessage,
} from '../lib/telegram-service';
import { checkAndTriggerPriceAlerts } from '../lib/alert-engine';
import { PATCH as patchProfile } from '../app/api/auth/profile/route';
import { POST as createAlertPost } from '../app/api/alerts/route';
import {
  GET as getTelegramStatus,
  POST as postTelegramTest,
} from '../app/api/notifications/telegram/test/route';
import { GET as triggerDailyDigest } from '../app/api/cron/daily-digest/route';

describe('Telegram Bot Alerts, Multi-Channel Dispatch & Daily Market Digest Tests', () => {
  const originalEnv = { ...process.env };
  const createdUserIds: string[] = [];

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.TELEGRAM_BOT_TOKEN;
    delete process.env.TELEGRAM_BOT_USERNAME;
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    process.env = { ...originalEnv };

    while (createdUserIds.length > 0) {
      const id = createdUserIds.pop()!;
      await prisma.user.deleteMany({ where: { id } });
    }
  });

  it('1. Kiểm tra định dạng Telegram Chat ID, escape HTML và gửi tin nhắn chế độ Simulator / Live Bot API', async () => {
    expect(isValidTelegramChatId('123456789')).toBe(true);
    expect(isValidTelegramChatId('-1001234567890')).toBe(true);
    expect(isValidTelegramChatId('123')).toBe(false);
    expect(isValidTelegramChatId('@username')).toBe(false);
    expect(isValidTelegramChatId('<script>alert(1)</script>')).toBe(false);

    expect(escapeTelegramHtml('SJC <1L> & "Nhẫn"')).toBe('SJC &lt;1L&gt; &amp; "Nhẫn"');

    const alertText = formatPriceAlertTelegramMessage({
      chatId: '987654321',
      symbol: 'COFFEE_DAK_LAK',
      symbolName: 'Cà phê Đắk Lắk <Robusta>',
      assetType: 'COFFEE',
      unit: 'VND_PER_KG',
      condition: 'ABOVE',
      targetPrice: 125000,
      currentPrice: 126500,
    });
    expect(alertText).toContain('GOLDPULSE — CẢNH BÁO GIÁ');
    expect(alertText).toContain('Cà phê Đắk Lắk &lt;Robusta&gt;');
    expect(alertText).toContain('126.500');

    // Chế độ Simulator khi chưa đặt TELEGRAM_BOT_TOKEN
    const simRes = await sendTelegramMessage({ chatId: '987654321', text: 'Test simulator' });
    expect(simRes.success).toBe(true);
    expect(simRes.simulated).toBe(true);

    // Chế độ Live Bot API khi có TELEGRAM_BOT_TOKEN
    process.env.TELEGRAM_BOT_TOKEN = '123456:MOCK_TELEGRAM_TOKEN';
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ ok: true, result: { message_id: 7788 } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    const liveRes = await sendTelegramMessage({ chatId: '987654321', text: 'Hello live' });
    expect(liveRes.success).toBe(true);
    expect(liveRes.simulated).toBe(false);
    expect(liveRes.messageId).toBe('7788');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String((fetchMock.mock.calls[0] as unknown[])[0])).toContain(
      'https://api.telegram.org/bot123456:MOCK_TELEGRAM_TOKEN/sendMessage'
    );

    // Chuẩn hóa và kiểm tra hợp lệ TELEGRAM_BOT_USERNAME
    process.env.TELEGRAM_BOT_USERNAME = '@GoldTGKbot';
    expect(getTelegramBotUsername()).toBe('GoldTGKbot');
    process.env.TELEGRAM_BOT_USERNAME = 'bad username!!';
    expect(getTelegramBotUsername()).toBeNull();

    // Thông báo hướng dẫn rõ ràng nếu người dùng chưa bấm /start với bot
    process.env.TELEGRAM_BOT_USERNAME = 'GoldTGKbot';
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            ok: false,
            description: "Forbidden: bot can't initiate conversation with a user",
          }),
          { status: 403, headers: { 'Content-Type': 'application/json' } }
        )
      )
    );
    const blockedRes = await sendTelegramMessage({ chatId: '987654321', text: 'Need start' });
    expect(blockedRes.success).toBe(false);
    expect(blockedRes.error).toContain('@GoldTGKbot');
    expect(blockedRes.error).toContain('/start');
  });

  it('2. Cập nhật Telegram Chat ID + Daily Digest qua PATCH /api/auth/profile và kiểm tra POST /api/notifications/telegram/test', async () => {
    const user = await prisma.user.create({
      data: {
        email: `tg_profile_${Date.now()}@goldpulse.vn`,
        passwordHash: await hashPassword('SecurePass123!'),
        name: 'Telegram Investor',
      },
    });
    createdUserIds.push(user.id);

    const token = createToken({
      id: user.id,
      email: user.email,
      name: user.name,
      role: 'USER',
    });

    // Bật Telegram khi chưa có Chat ID -> 400
    const missingChatRes = await patchProfile(
      new Request('http://localhost:3000/api/auth/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ telegramEnabled: true }),
      })
    );
    expect(missingChatRes.status).toBe(400);

    // Lưu Chat ID hợp lệ + bật Telegram + bật Daily Digest -> 200
    const saveRes = await patchProfile(
      new Request('http://localhost:3000/api/auth/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          telegramChatId: '556677889',
          telegramEnabled: true,
          dailyDigestEnabled: true,
        }),
      })
    );
    expect(saveRes.status).toBe(200);
    const savedJson = await saveRes.json();
    expect(savedJson.user.telegramChatId).toBe('556677889');
    expect(savedJson.user.telegramEnabled).toBe(true);
    expect(savedJson.user.dailyDigestEnabled).toBe(true);

    // GET trạng thái Telegram Bot (Simulator vs Live + botUsername)
    const statusRes = await getTelegramStatus();
    expect(statusRes.status).toBe(200);
    expect(await statusRes.json()).toEqual({
      success: true,
      botConfigured: false,
      botUsername: null,
    });

    process.env.TELEGRAM_BOT_TOKEN = '999:MOCK_TOKEN';
    process.env.TELEGRAM_BOT_USERNAME = 'GoldTGKbot';
    const liveStatusRes = await getTelegramStatus();
    expect(liveStatusRes.status).toBe(200);
    expect(await liveStatusRes.json()).toEqual({
      success: true,
      botConfigured: true,
      botUsername: 'GoldTGKbot',
    });
    delete process.env.TELEGRAM_BOT_TOKEN;
    delete process.env.TELEGRAM_BOT_USERNAME;

    // POST test kết nối Telegram (401 nếu chưa đăng nhập, 200 khi đã đăng nhập)
    const unauthTest = await postTelegramTest(
      new Request('http://localhost:3000/api/notifications/telegram/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chatId: '556677889' }),
      })
    );
    expect(unauthTest.status).toBe(401);

    const okTest = await postTelegramTest(
      new Request('http://localhost:3000/api/notifications/telegram/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ chatId: '556677889' }),
      })
    );
    expect(okTest.status).toBe(200);
    const testJson = await okTest.json();
    expect(testJson.success).toBe(true);
    expect(testJson.simulated).toBe(true);
  });

  it('3. Tạo cảnh báo kênh BOTH (Email + Telegram) và kích hoạt gửi đồng thời qua checkAndTriggerPriceAlerts', async () => {
    const user = await prisma.user.create({
      data: {
        email: `tg_alert_${Date.now()}@goldpulse.vn`,
        passwordHash: await hashPassword('SecurePass123!'),
        name: 'Multi Channel User',
        telegramChatId: '8899001122',
        telegramEnabled: true,
      },
    });
    createdUserIds.push(user.id);

    const token = createToken({
      id: user.id,
      email: user.email,
      name: user.name,
      role: 'USER',
    });

    const createRes = await createAlertPost(
      new Request('http://localhost:3000/api/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          symbol: 'TEST_TG_GOLD',
          condition: 'ABOVE',
          targetPrice: 90.0,
          channel: 'BOTH',
        }),
      })
    );
    expect(createRes.status).toBe(200);
    const created = await createRes.json();
    expect(created.data.channel).toBe('BOTH');

    // Mock Telegram Bot API sống + Email transporter
    process.env.TELEGRAM_BOT_TOKEN = '999:TG_LIVE_TEST';
    const tgFetch = vi.fn(async () =>
      new Response(JSON.stringify({ ok: true, result: { message_id: 42 } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    vi.stubGlobal('fetch', tgFetch);

    let emailSentCount = 0;
    const result = await checkAndTriggerPriceAlerts(
      [
        {
          symbol: 'TEST_TG_GOLD',
          name: 'Vàng SJC Test Telegram',
          source: 'SJC',
          buyPrice: 90.5,
          sellPrice: 91.2,
          deltaBuy: 0.5,
          deltaSell: 0.5,
          spread: 0.7,
          updatedAt: new Date().toISOString(),
        },
      ],
      {
        assetType: 'GOLD',
        transporter: {
          async sendMail() {
            emailSentCount += 1;
            return { messageId: 'email-ok-1' };
          },
        },
      }
    );

    expect(result.triggeredAlertIds).toContain(created.data.id);
    expect(emailSentCount).toBe(1);
    expect(tgFetch).toHaveBeenCalledTimes(1);

    const logs = await prisma.alertLog.findMany({ where: { alertId: created.data.id } });
    expect(logs.length).toBe(1);
    expect(logs[0].status).toBe('SUCCESS');
    expect(logs[0].message).toContain('Email + Telegram');
  });

  it('4. Endpoint /api/cron/daily-digest bảo vệ 401 và gửi Bản tin thị trường tới các tài khoản đăng ký', async () => {
    const user = await prisma.user.create({
      data: {
        email: `digest_sub_${Date.now()}@goldpulse.vn`,
        passwordHash: await hashPassword('SecurePass123!'),
        name: 'Digest Subscriber',
        telegramChatId: '4455667788',
        telegramEnabled: true,
        dailyDigestEnabled: true,
      },
    });
    createdUserIds.push(user.id);

    process.env.CRON_SECRET = 'cron_digest_secret_2026';

    // Không có Bearer secret hoặc Admin -> 401
    const unauthRes = await triggerDailyDigest(
      new Request('http://localhost:3000/api/cron/daily-digest?session=MORNING')
    );
    expect(unauthRes.status).toBe(401);

    // Có Bearer CRON_SECRET hợp lệ -> 200 và tạo In-App Notification SYSTEM
    const okRes = await triggerDailyDigest(
      new Request('http://localhost:3000/api/cron/daily-digest?session=MORNING', {
        headers: {
          Authorization: 'Bearer cron_digest_secret_2026',
        },
      })
    );
    expect(okRes.status).toBe(200);
    const json = await okRes.json();
    expect(json.success).toBe(true);
    expect(json.result.sessionLabel).toBe('MORNING');
    expect(json.result.totalSubscribers).toBeGreaterThanOrEqual(1);
    expect(json.result.emailsSent).toBeGreaterThanOrEqual(1);
    expect(json.result.telegramsSent).toBeGreaterThanOrEqual(1);

    const notifs = await prisma.notification.findMany({
      where: { userId: user.id, type: 'SYSTEM' },
    });
    expect(notifs.length).toBeGreaterThanOrEqual(1);
    expect(notifs[0].title).toContain('08:30');
  });

  it('5. AccountSettingsModal hiển thị liên kết mở trực tiếp Telegram Bot từ /api/notifications/telegram/test', () => {
    const modalPath = path.resolve(__dirname, '../components/account-settings-modal.tsx');
    const content = fs.readFileSync(modalPath, 'utf8');
    expect(content).toContain('/api/notifications/telegram/test');
    expect(content).toContain('https://t.me/');
    expect(content).toContain('telegramBotInfo');
  });
});
