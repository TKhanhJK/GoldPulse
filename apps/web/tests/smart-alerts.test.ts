import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@goldpulse/database';
import { createToken } from '../lib/auth';
import { checkAndTriggerPriceAlerts } from '../lib/alert-engine';
import { POST as createAlertApi, PATCH as patchAlertApi } from '../app/api/alerts/route';
import {
  GET as getNotificationsApi,
  PATCH as patchNotificationsApi,
} from '../app/api/notifications/route';
import { GoldPriceItem } from '@goldpulse/types';

describe('Phase 3 — Smart Gold Price Alerts (% Change, Edit) & In-App Notifications Tests', () => {
  let userId = '';
  let userToken = '';
  const email = `smart_alert_${Date.now()}@goldpulse.vn`;

  beforeAll(async () => {
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash: 'dummy_hash',
        name: 'Smart Alert Tester',
        role: 'USER',
      },
    });
    userId = user.id;
    userToken = createToken({
      id: user.id,
      email: user.email,
      name: user.name,
      role: 'USER',
    });
  });

  afterAll(async () => {
    if (userId) {
      await prisma.user.delete({ where: { id: userId } });
    }
  });

  it('1. Tạo cảnh báo tăng theo % (PERCENT_UP), chỉnh sửa bằng PATCH và kích hoạt tạo In-App Notification', async () => {
    // 1. Tạo alert PERCENT_UP +2% từ mốc 88.0 tr với symbol riêng tránh xung đột test song song
    const createRes = await createAlertApi(
      new Request('http://localhost:3000/api/alerts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userToken}`,
        },
        body: JSON.stringify({
          symbol: 'TEST_SMART_PCT',
          condition: 'PERCENT_UP',
          percentThreshold: 2.0,
          baselinePrice: 88.0,
        }),
      })
    );
    expect(createRes.status).toBe(200);
    const createdJson = await createRes.json();
    expect(createdJson.success).toBe(true);
    expect(createdJson.data.condition).toBe('PERCENT_UP');
    expect(createdJson.data.percentThreshold).toBe(2.0);
    expect(createdJson.data.baselinePrice).toBe(88.0);
    const alertId = createdJson.data.id as string;

    // 2. Chỉnh sửa ngưỡng xuống +1.5%
    const editRes = await patchAlertApi(
      new Request(`http://localhost:3000/api/alerts?id=${alertId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userToken}`,
        },
        body: JSON.stringify({
          condition: 'PERCENT_UP',
          percentThreshold: 1.5,
        }),
      })
    );
    expect(editRes.status).toBe(200);
    const editedJson = await editRes.json();
    expect(editedJson.data.percentThreshold).toBe(1.5);

    // 3. Quét giá mới: 90.0 tr (+2.27% >= +1.5%) -> phải kích hoạt & tạo Notification
    const mockPrices: GoldPriceItem[] = [
      {
        id: 'p-smart-1',
        symbol: 'TEST_SMART_PCT',
        name: 'Vàng miếng kiểm thử Smart Alert',
        source: 'SJC',
        buyPrice: 88.0,
        sellPrice: 90.0,
        deltaBuy: 0.5,
        deltaSell: 2.0,
        spread: 2.0,
        updatedAt: new Date().toISOString(),
      },
    ];

    const checkResult = await checkAndTriggerPriceAlerts(mockPrices);
    expect(checkResult.triggeredAlertIds).toContain(alertId);

    // Kiểm tra baselinePrice đã dịch lên 90.0 để chống kích hoạt lặp
    const updatedAlert = await prisma.priceAlert.findUnique({ where: { id: alertId } });
    expect(updatedAlert?.baselinePrice).toBe(90.0);

    // 4. Kiểm tra GET /api/notifications thấy thông báo chưa đọc & đánh dấu đã đọc
    const notifRes = await getNotificationsApi(
      new Request('http://localhost:3000/api/notifications', {
        headers: { Authorization: `Bearer ${userToken}` },
      })
    );
    expect(notifRes.status).toBe(200);
    const notifJson = await notifRes.json();
    expect(notifJson.unreadCount).toBeGreaterThanOrEqual(1);
    expect(notifJson.data.some((n: { alertId: string }) => n.alertId === alertId)).toBe(true);

    const markAllRes = await patchNotificationsApi(
      new Request('http://localhost:3000/api/notifications', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userToken}`,
        },
        body: JSON.stringify({ markAll: true }),
      })
    );
    expect(markAllRes.status).toBe(200);
    expect((await markAllRes.json()).unreadCount).toBe(0);
  });
});
