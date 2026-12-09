import fs from 'fs';
import path from 'path';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { prisma } from '@goldpulse/database';
import { createToken } from '../lib/auth';
import {
  isValidPushSubscriptionPayload,
  sendWebPushToUser,
} from '../lib/web-push-service';
import {
  GET as getPushConfig,
  POST as subscribePush,
  DELETE as unsubscribePush,
} from '../app/api/notifications/push/route';
import { POST as testPush } from '../app/api/notifications/push/test/route';
import { buildContentSecurityPolicy } from '../lib/security-headers';

describe('PWA Web Push Notifications & Service Worker Tests', () => {
  const createdUserIds: string[] = [];

  afterEach(async () => {
    vi.restoreAllMocks();
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds.splice(0) } } });
    }
  });

  it('kiểm tra tính hợp lệ của payload PushSubscription', () => {
    expect(
      isValidPushSubscriptionPayload({
        endpoint: 'https://fcm.googleapis.com/fcm/send/sample-token',
        keys: {
          p256dh: 'BOr7jG9e_example_public_key_value_123456',
          auth: 'sample_auth_secret',
        },
      })
    ).toBe(true);

    expect(
      isValidPushSubscriptionPayload({
        endpoint: 'http://insecure.example.com/push',
        keys: { p256dh: 'BOr7jG9e_example_public_key_value', auth: 'sample_auth' },
      })
    ).toBe(false);

    expect(isValidPushSubscriptionPayload({ endpoint: 'https://ok.test', keys: {} })).toBe(false);
  });

  it('CRUD /api/notifications/push và POST /api/notifications/push/test hoạt động đầy đủ ở chế độ Simulator', async () => {
    const user = await prisma.user.create({
      data: {
        email: `push_user_${Date.now()}@goldpulse.vn`,
        passwordHash: 'hash',
        name: 'Push Tester',
        role: 'USER',
      },
    });
    createdUserIds.push(user.id);
    const token = createToken({ id: user.id, email: user.email, name: user.name, role: 'USER' });

    const endpoint = `https://push.example.com/sub/${Date.now()}`;

    // 1. Chưa đăng nhập -> 401
    const unauthPost = await subscribePush(
      new Request('http://localhost:3000/api/notifications/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          endpoint,
          keys: { p256dh: 'BOr7jG9e_example_public_key_value_123456', auth: 'sample_auth_1234' },
        }),
      })
    );
    expect(unauthPost.status).toBe(401);

    // 2. Đăng ký hợp lệ -> 201
    const subRes = await subscribePush(
      new Request('http://localhost:3000/api/notifications/push', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          endpoint,
          keys: { p256dh: 'BOr7jG9e_example_public_key_value_123456', auth: 'sample_auth_1234' },
        }),
      })
    );
    expect(subRes.status).toBe(201);
    const subJson = await subRes.json();
    expect(subJson.success).toBe(true);
    expect(subJson.subscriptionCount).toBe(1);

    // 3. GET trả về subscriptionCount = 1
    const getRes = await getPushConfig(
      new Request('http://localhost:3000/api/notifications/push', {
        headers: { Authorization: `Bearer ${token}` },
      })
    );
    expect(getRes.status).toBe(200);
    const getJson = await getRes.json();
    expect(getJson.authenticated).toBe(true);
    expect(getJson.subscriptionCount).toBe(1);

    // 4. POST /test gửi thành công ở chế độ Simulator
    const testRes = await testPush(
      new Request('http://localhost:3000/api/notifications/push/test', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      })
    );
    expect(testRes.status).toBe(200);
    const testJson = await testRes.json();
    expect(testJson.success).toBe(true);
    expect(testJson.sent).toBe(1);

    // 5. DELETE hủy đăng ký -> subscriptionCount = 0
    const delRes = await unsubscribePush(
      new Request('http://localhost:3000/api/notifications/push', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ endpoint }),
      })
    );
    expect(delRes.status).toBe(200);
    const delJson = await delRes.json();
    expect(delJson.deletedCount).toBe(1);
    expect(delJson.subscriptionCount).toBe(0);
  });

  it('sendWebPushToUser tự động xóa subscription hết hạn khi push service trả về 410 Gone', async () => {
    const user = await prisma.user.create({
      data: {
        email: `push_expired_${Date.now()}@goldpulse.vn`,
        passwordHash: 'hash',
        name: 'Expired Sub User',
        role: 'USER',
      },
    });
    createdUserIds.push(user.id);

    await prisma.pushSubscription.createMany({
      data: [
        {
          userId: user.id,
          endpoint: `https://push.example.com/active/${Date.now()}`,
          p256dh: 'BOr7jG9e_example_public_key_value_active',
          auth: 'auth_active_1234',
        },
        {
          userId: user.id,
          endpoint: `https://push.example.com/gone/${Date.now()}`,
          p256dh: 'BOr7jG9e_example_public_key_value_gone',
          auth: 'auth_gone_1234',
        },
      ],
    });

    const mockSender = {
      sendNotification: vi.fn(async (sub: { endpoint: string }) => {
        if (sub.endpoint.includes('/gone/')) {
          const err = new Error('Subscription has unsubscribed or expired') as Error & {
            statusCode: number;
          };
          err.statusCode = 410;
          throw err;
        }
        return { statusCode: 201 };
      }),
    };

    const result = await sendWebPushToUser(
      user.id,
      { title: 'Cảnh báo SJC', body: 'SJC chạm 92.00 triệu/lượng' },
      { sender: mockSender }
    );

    expect(result.attempted).toBe(2);
    expect(result.sent).toBe(1);
    expect(result.removedExpired).toBe(1);
    expect(result.simulated).toBe(false);

    const remaining = await prisma.pushSubscription.count({ where: { userId: user.id } });
    expect(remaining).toBe(1);
  });

  it('tồn tại Service Worker public/sw.js và CSP cho phép worker-src self', () => {
    const swPath = path.resolve(__dirname, '..', 'public', 'sw.js');
    expect(fs.existsSync(swPath)).toBe(true);
    const swContent = fs.readFileSync(swPath, 'utf8');
    expect(swContent).toContain("addEventListener('push'");
    expect(swContent).toContain("addEventListener('notificationclick'");

    const csp = buildContentSecurityPolicy(true);
    expect(csp).toContain("worker-src 'self'");
  });
});
