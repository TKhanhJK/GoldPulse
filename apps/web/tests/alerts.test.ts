import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { generateAlertEmailHtml, sendPriceAlertEmail } from '../lib/email-service';
import { checkAndTriggerPriceAlerts, MAX_ALERTS_PER_USER } from '../lib/alert-engine';
import { createToken } from '../lib/auth';
import { getCronSecret } from '../lib/api-services';
import { POST as postAlertCheck } from '../app/api/alerts/check/route';
import { POST as postCreateAlert } from '../app/api/alerts/route';
import { prisma } from '@goldpulse/database';
import { GoldPriceItem } from '@goldpulse/types';

describe('Price Alert Engine & Notification Service Tests', () => {
  const testEmail = `test_alert_${Date.now()}@example.com`;
  let testUserId = '';
  let testAlertIdAbove = '';
  let testAlertIdBelow = '';

  beforeAll(async () => {
    // Tạo user giả lập cho bài kiểm thử
    const user = await prisma.user.create({
      data: {
        email: testEmail,
        passwordHash: 'dummy_hash',
        name: 'Người dùng thử nghiệm',
      },
    });
    testUserId = user.id;

    // Tạo 2 quy tắc cảnh báo
    // Quy tắc 1: ABOVE khi SJC_1L >= 85.0
    const alertAbove = await prisma.priceAlert.create({
      data: {
        userId: testUserId,
        symbol: 'SJC_1L',
        targetPrice: 85.0,
        condition: 'ABOVE',
        isActive: true,
      },
    });
    testAlertIdAbove = alertAbove.id;

    // Quy tắc 2: BELOW khi DOJI_HN <= 80.0
    const alertBelow = await prisma.priceAlert.create({
      data: {
        userId: testUserId,
        symbol: 'DOJI_HN',
        targetPrice: 80.0,
        condition: 'BELOW',
        isActive: true,
      },
    });
    testAlertIdBelow = alertBelow.id;
  });

  afterAll(async () => {
    // Dọn dẹp dữ liệu kiểm thử
    if (testUserId) {
      await prisma.user.delete({
        where: { id: testUserId },
      });
    }
  });

  it('1. Tạo template HTML email cảnh báo giá đạt chuẩn Fintech Minimalist', () => {
    const html = generateAlertEmailHtml({
      email: 'investor@goldpulse.vn',
      name: 'Nguyễn Văn A',
      symbol: 'SJC_1L',
      symbolName: 'Vàng miếng SJC 1 Lượng',
      condition: 'ABOVE',
      targetPrice: 86.5,
      currentPrice: 87.2,
    });

    expect(html).toContain('GOLDPULSE INTELLIGENCE');
    expect(html).toContain('Vàng miếng SJC 1 Lượng');
    expect(html).toContain('86,5');
    expect(html).toContain('87,2');
    expect(html).toContain('VƯỢT TRÊN NGƯỠNG');
  });

  it('2. Gửi email thông báo mô phỏng thành công với mã định danh messageId', async () => {
    const res = await sendPriceAlertEmail({
      email: 'test@goldpulse.vn',
      symbol: 'DOJI_HN',
      condition: 'BELOW',
      targetPrice: 82.0,
      currentPrice: 81.5,
    });

    expect(res.success).toBe(true);
    expect(res.simulated).toBe(true);
    expect(res.messageId).toBeDefined();
    expect(res.recipient).toBe('test@goldpulse.vn');
  });

  it('3. Động cơ cảnh báo kích hoạt chính xác khi giá chạm hoặc vượt ngưỡng ABOVE', async () => {
    const mockPrices: GoldPriceItem[] = [
      {
        id: 'p-1',
        symbol: 'SJC_1L',
        name: 'Vàng SJC 1L',
        source: 'SJC',
        buyPrice: 84.0,
        sellPrice: 86.0, // 86.0 >= 85.0 -> TRIGGER
        deltaBuy: 0,
        deltaSell: 0,
        spread: 2.0,
        updatedAt: new Date().toISOString(),
      },
      {
        id: 'p-2',
        symbol: 'DOJI_HN',
        name: 'DOJI Hà Nội',
        source: 'DOJI',
        buyPrice: 82.0, // 82.0 > 80.0 -> KHÔNG TRIGGER
        sellPrice: 83.5,
        deltaBuy: 0,
        deltaSell: 0,
        spread: 1.5,
        updatedAt: new Date().toISOString(),
      },
    ];

    const result = await checkAndTriggerPriceAlerts(mockPrices);
    expect(result.triggeredAlertIds).toContain(testAlertIdAbove);
    expect(result.triggeredAlertIds).not.toContain(testAlertIdBelow);

    // Kiểm tra bản ghi log kiểm toán đã được tạo
    const logs = await prisma.alertLog.findMany({
      where: { alertId: testAlertIdAbove },
    });
    expect(logs.length).toBeGreaterThan(0);
    expect(logs[0].status).toBe('SUCCESS');
    expect(logs[0].sentPrice).toBe(86.0);
  });

  it('4. Chống spam email: không kích hoạt lại cùng 1 alert nếu thời gian giãn cách < 120 phút', async () => {
    const mockPrices: GoldPriceItem[] = [
      {
        id: 'p-1',
        symbol: 'SJC_1L',
        name: 'Vàng SJC 1L',
        source: 'SJC',
        buyPrice: 84.0,
        sellPrice: 87.0, // Vẫn >= 85.0 nhưng vừa kích hoạt ở test trước!
        deltaBuy: 0,
        deltaSell: 0,
        spread: 3.0,
        updatedAt: new Date().toISOString(),
      },
    ];

    const result = await checkAndTriggerPriceAlerts(mockPrices);
    // testAlertIdAbove không được gửi lại do còn trong cooldown
    expect(result.triggeredAlertIds).not.toContain(testAlertIdAbove);
  });

  it('5. Động cơ cảnh báo kích hoạt chính xác cho điều kiện BELOW', async () => {
    const mockPrices: GoldPriceItem[] = [
      {
        id: 'p-2',
        symbol: 'DOJI_HN',
        name: 'DOJI Hà Nội',
        source: 'DOJI',
        buyPrice: 79.5, // 79.5 <= 80.0 -> TRIGGER
        sellPrice: 81.0,
        deltaBuy: 0,
        deltaSell: 0,
        spread: 1.5,
        updatedAt: new Date().toISOString(),
      },
    ];

    const result = await checkAndTriggerPriceAlerts(mockPrices);
    expect(result.triggeredAlertIds).toContain(testAlertIdBelow);
  });

  it('6. P0 Email HTML: Escape ký tự HTML đặc biệt và dùng NEXT_PUBLIC_APP_URL', () => {
    const prevAppUrl = process.env.NEXT_PUBLIC_APP_URL;
    process.env.NEXT_PUBLIC_APP_URL = 'https://goldpulse.vn';
    try {
      const html = generateAlertEmailHtml({
        email: 'xss@goldpulse.vn',
        name: '<script>alert("xss")</script>',
        symbol: 'SJC_1L',
        symbolName: '<b>SJC</b>',
        condition: 'ABOVE',
        targetPrice: 88.0,
        currentPrice: 89.0,
      });

      expect(html).not.toContain('<script>alert("xss")</script>');
      expect(html).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
      expect(html).toContain('&lt;b&gt;SJC&lt;/b&gt;');
      expect(html).toContain('href="https://goldpulse.vn"');
    } finally {
      if (prevAppUrl === undefined) {
        delete process.env.NEXT_PUBLIC_APP_URL;
      } else {
        process.env.NEXT_PUBLIC_APP_URL = prevAppUrl;
      }
    }
  });

  it('7. P0 Bảo mật POST /api/alerts/check: chặn 401/403 và cho phép ADMIN hoặc CRON_SECRET', async () => {
    // 1. Không có xác thực -> 401
    const unauthRes = await postAlertCheck(new Request('http://localhost:3000/api/alerts/check', { method: 'POST' }));
    expect(unauthRes.status).toBe(401);

    // 2. User thường -> 403
    const userToken = createToken({
      id: testUserId,
      email: testEmail,
      name: 'Regular User',
      role: 'USER',
    });
    const userRes = await postAlertCheck(
      new Request('http://localhost:3000/api/alerts/check', {
        method: 'POST',
        headers: { Authorization: `Bearer ${userToken}` },
      })
    );
    expect(userRes.status).toBe(403);

    // 3. Có CRON_SECRET hợp lệ -> 200
    const cronRes = await postAlertCheck(
      new Request('http://localhost:3000/api/alerts/check', {
        method: 'POST',
        headers: { Authorization: `Bearer ${getCronSecret()}` },
      })
    );
    expect(cronRes.status).toBe(200);
    const cronJson = await cronRes.json();
    expect(cronJson.success).toBe(true);
    expect(cronJson.result).toBeDefined();

    // 4. Tài khoản ADMIN hợp lệ -> 200
    const adminUser = await prisma.user.create({
      data: {
        email: `admin_alert_check_${Date.now()}@goldpulse.vn`,
        passwordHash: 'dummy_hash',
        name: 'Admin Check',
        role: 'ADMIN',
      },
    });
    try {
      const adminToken = createToken({
        id: adminUser.id,
        email: adminUser.email,
        name: adminUser.name,
        role: 'ADMIN',
      });
      const adminRes = await postAlertCheck(
        new Request('http://localhost:3000/api/alerts/check', {
          method: 'POST',
          headers: { Authorization: `Bearer ${adminToken}` },
        })
      );
      expect(adminRes.status).toBe(200);
    } finally {
      await prisma.user.delete({ where: { id: adminUser.id } });
    }
  });

  it('8. P1 SMTP Dispatch: Gửi email qua Nodemailer transporter thật (injected mock) và xử lý lỗi SMTP', async () => {
    let sentPayload: { from: string; to: string; subject: string; html: string } | null = null;

    const okResult = await sendPriceAlertEmail(
      {
        email: 'smtp-user@goldpulse.vn',
        name: 'Nhà đầu tư SMTP',
        symbol: 'SJC_1L',
        symbolName: 'Vàng miếng SJC 1L',
        condition: 'ABOVE',
        targetPrice: 90.0,
        currentPrice: 90.5,
      },
      {
        sendMail: async (opts) => {
          sentPayload = opts;
          return { messageId: '<smtp-msg-001@goldpulse.vn>' };
        },
      }
    );

    expect(okResult.success).toBe(true);
    expect(okResult.simulated).toBe(false);
    expect(okResult.messageId).toBe('<smtp-msg-001@goldpulse.vn>');
    expect(sentPayload).not.toBeNull();
    expect(sentPayload!.to).toBe('smtp-user@goldpulse.vn');
    expect(sentPayload!.subject).toContain('Vàng miếng SJC 1L');

    const failResult = await sendPriceAlertEmail(
      {
        email: 'smtp-fail@goldpulse.vn',
        symbol: 'DOJI_HN',
        condition: 'BELOW',
        targetPrice: 85.0,
        currentPrice: 84.5,
      },
      {
        sendMail: async () => {
          throw new Error('SMTP 535 Authentication failed');
        },
      }
    );

    expect(failResult.success).toBe(false);
    expect(failResult.simulated).toBe(false);
    expect(failResult.error).toContain('SMTP 535');
  });

  it('9. Khi gửi email thất bại -> ghi AlertLog FAILED, không khóa cooldown và trả vào failedAlertIds', async () => {
    const failAlert = await prisma.priceAlert.create({
      data: {
        userId: testUserId,
        symbol: 'PNJ_24K',
        targetPrice: 80.0,
        condition: 'ABOVE',
        isActive: true,
      },
    });

    try {
      const result = await checkAndTriggerPriceAlerts(
        [
          {
            id: 'p-pnj',
            symbol: 'PNJ_24K',
            name: 'Vàng PNJ 24K',
            source: 'PNJ',
            buyPrice: 81.0,
            sellPrice: 82.0,
            deltaBuy: 0,
            deltaSell: 0,
            spread: 1.0,
            updatedAt: new Date().toISOString(),
          },
        ],
        {
          transporter: {
            sendMail: async () => {
              throw new Error('SMTP connection timeout');
            },
          },
        }
      );

      expect(result.triggeredAlertIds).not.toContain(failAlert.id);
      expect(result.failedAlertIds).toContain(failAlert.id);
      expect(result.totalFailed).toBeGreaterThanOrEqual(1);

      const refreshed = await prisma.priceAlert.findUnique({ where: { id: failAlert.id } });
      expect(refreshed?.lastTriggeredAt).toBeNull();

      const failedLogs = await prisma.alertLog.findMany({
        where: { alertId: failAlert.id, status: 'FAILED' },
      });
      expect(failedLogs.length).toBe(1);
      expect(failedLogs[0].message).toContain('SMTP connection timeout');
    } finally {
      await prisma.priceAlert.delete({ where: { id: failAlert.id } });
    }
  });

  it('10. POST /api/alerts giới hạn số lượng quy tắc tối đa trên mỗi tài khoản', async () => {
    const quotaUser = await prisma.user.create({
      data: {
        email: `quota_alert_${Date.now()}@goldpulse.vn`,
        passwordHash: 'dummy_hash',
        name: 'Quota User',
      },
    });

    try {
      await prisma.priceAlert.createMany({
        data: Array.from({ length: MAX_ALERTS_PER_USER }, (_, idx) => ({
          userId: quotaUser.id,
          symbol: 'SJC_1L',
          targetPrice: 90 + idx * 0.1,
          condition: 'ABOVE',
          isActive: false,
        })),
      });

      const token = createToken({
        id: quotaUser.id,
        email: quotaUser.email,
        name: quotaUser.name,
        role: 'USER',
      });

      const res = await postCreateAlert(
        new Request('http://localhost:3000/api/alerts', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            symbol: 'SJC_1L',
            targetPrice: 99,
            condition: 'ABOVE',
          }),
        })
      );

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.success).toBe(false);
      expect(body.error).toContain(String(MAX_ALERTS_PER_USER));
    } finally {
      await prisma.user.delete({ where: { id: quotaUser.id } });
    }
  });
});

