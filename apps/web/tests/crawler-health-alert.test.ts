import { describe, it, expect, afterEach } from 'vitest';
import { prisma } from '@goldpulse/database';
import {
  evaluateCrawlerHealthAndAlert,
  getCrawlerHealthSummary,
} from '../lib/crawler-health-alert';
import { GET as getHealth } from '../app/api/health/route';

describe('Crawler Failure Alerting & Health Summary Tests', () => {
  const createdLogIds: string[] = [];
  const createdUserIds: string[] = [];
  const testSource = `TEST_SRC_${Date.now()}`;
  const recoveredSource = `TEST_OK_${Date.now()}`;

  afterEach(async () => {
    if (createdLogIds.length > 0) {
      await prisma.crawlLog.deleteMany({ where: { id: { in: createdLogIds.splice(0) } } });
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds.splice(0) } } });
    }
  });

  it('phát hiện đúng nguồn lỗi liên tiếp >= ngưỡng và bỏ qua nguồn vừa phục hồi SUCCESS', async () => {
    const now = Date.now();
    // 3 lần FAILED liên tiếp cho testSource
    for (let i = 0; i < 3; i++) {
      const log = await prisma.crawlLog.create({
        data: {
          source: testSource,
          status: 'FAILED',
          itemsCount: 0,
          error: `Upstream timeout #${i + 1}`,
          createdAt: new Date(now - (3 - i) * 60_000),
        },
      });
      createdLogIds.push(log.id);
    }

    // 2 FAILED cũ + 1 SUCCESS mới nhất cho recoveredSource -> phải coi là healthy
    const oldFail1 = await prisma.crawlLog.create({
      data: {
        source: recoveredSource,
        status: 'FAILED',
        itemsCount: 0,
        error: 'Old error 1',
        createdAt: new Date(now - 300_000),
      },
    });
    const oldFail2 = await prisma.crawlLog.create({
      data: {
        source: recoveredSource,
        status: 'FAILED',
        itemsCount: 0,
        error: 'Old error 2',
        createdAt: new Date(now - 200_000),
      },
    });
    const latestOk = await prisma.crawlLog.create({
      data: {
        source: recoveredSource,
        status: 'SUCCESS',
        itemsCount: 5,
        createdAt: new Date(now - 10_000),
      },
    });
    createdLogIds.push(oldFail1.id, oldFail2.id, latestOk.id);

    const summary = await getCrawlerHealthSummary({
      threshold: 3,
      sources: [testSource, recoveredSource],
    });

    expect(summary.totalSources).toBe(2);
    expect(summary.healthySources).toBe(1);
    expect(summary.failingSources).toHaveLength(1);
    expect(summary.failingSources[0].source).toBe(testSource);
    expect(summary.failingSources[0].consecutiveFailures).toBe(3);
    expect(summary.failingSources[0].lastError).toBe('Upstream timeout #3');
  });

  it('tạo Notification SYSTEM + gửi Telegram Simulator cho Admin và áp dụng cooldown chống spam', async () => {
    const admin = await prisma.user.create({
      data: {
        email: `crawler_admin_${Date.now()}@goldpulse.vn`,
        passwordHash: 'hash',
        name: 'Ops Admin',
        role: 'ADMIN',
        telegramChatId: '998877665',
        telegramEnabled: true,
      },
    });
    createdUserIds.push(admin.id);

    const now = Date.now();
    for (let i = 0; i < 3; i++) {
      const log = await prisma.crawlLog.create({
        data: {
          source: testSource,
          status: 'FAILED',
          itemsCount: 0,
          error: `HTTP 503 #${i + 1}`,
          createdAt: new Date(now - (3 - i) * 60_000),
        },
      });
      createdLogIds.push(log.id);
    }

    const firstEval = await evaluateCrawlerHealthAndAlert({
      threshold: 3,
      cooldownHours: 6,
      sources: [testSource],
    });

    expect(firstEval.failingSources).toHaveLength(1);
    expect(firstEval.alertsSent).toBeGreaterThanOrEqual(1);
    expect(firstEval.telegramSent).toBeGreaterThanOrEqual(1);
    expect(firstEval.skippedByCooldown).toEqual([]);

    const adminNotif = await prisma.notification.findFirst({
      where: {
        userId: admin.id,
        type: 'SYSTEM',
        title: { contains: testSource },
      },
    });
    expect(adminNotif).not.toBeNull();
    expect(adminNotif?.message).toContain('HTTP 503 #3');

    // Lần gọi thứ 2 ngay sau đó phải bị chặn bởi cooldown
    const secondEval = await evaluateCrawlerHealthAndAlert({
      threshold: 3,
      cooldownHours: 6,
      sources: [testSource],
    });
    expect(secondEval.alertsSent).toBe(0);
    expect(secondEval.skippedByCooldown).toContain(testSource);
  });

  it('endpoint GET /api/health trả về trường crawlerHealth hợp lệ', async () => {
    const res = await getHealth();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.status).toBe('ok');
    expect(json.crawlerHealth).toBeDefined();
    expect(typeof json.crawlerHealth.totalSources).toBe('number');
    expect(Array.isArray(json.crawlerHealth.failingSources)).toBe(true);
  });
});
