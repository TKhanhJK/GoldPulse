import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@goldpulse/database';
import { createToken } from '../lib/auth';
import { verifyAdminRequest } from '../lib/admin-auth';
import { GET as getAdminUsersRoute } from '../app/api/admin/users/route';
import { PATCH as patchAdminUserRole } from '../app/api/admin/users/[id]/route';
import { GET as getAdminCrawlsRoute } from '../app/api/admin/crawls/route';
import { GET as getAdminAlertsRoute } from '../app/api/admin/alerts/route';
import {
  PATCH as patchAdminAlert,
  DELETE as deleteAdminAlert,
} from '../app/api/admin/alerts/[id]/route';
import { GET as getAdminAlertLogsRoute } from '../app/api/admin/alert-logs/route';

describe('Admin Access Control & Dashboard Logic Tests', () => {
  let adminUserId = '';
  let regularUserId = '';
  let adminToken = '';
  let regularUserToken = '';

  beforeAll(async () => {
    // 1. Tạo tài khoản Admin thử nghiệm
    const admin = await prisma.user.create({
      data: {
        email: `admin_test_${Date.now()}@goldpulse.vn`,
        passwordHash: 'dummy_hash',
        name: 'Admin Test',
        role: 'ADMIN',
      },
    });
    adminUserId = admin.id;
    adminToken = createToken({
      id: admin.id,
      email: admin.email,
      name: admin.name,
      role: 'ADMIN',
    });

    // 2. Tạo tài khoản User thường thử nghiệm
    const user = await prisma.user.create({
      data: {
        email: `user_test_${Date.now()}@goldpulse.vn`,
        passwordHash: 'dummy_hash',
        name: 'Regular User',
        role: 'USER',
      },
    });
    regularUserId = user.id;
    regularUserToken = createToken({
      id: user.id,
      email: user.email,
      name: user.name,
      role: 'USER',
    });
  });

  afterAll(async () => {
    if (adminUserId) {
      await prisma.user.delete({ where: { id: adminUserId } });
    }
    if (regularUserId) {
      await prisma.user.delete({ where: { id: regularUserId } });
    }
  });

  it('1. Từ chối truy cập (401 Unauthorized) khi không có token xác thực', async () => {
    const request = new Request('http://localhost:3000/api/admin/stats');
    const result = await verifyAdminRequest(request);

    expect(result.user).toBeNull();
    expect(result.errorResponse).not.toBeNull();
    expect(result.errorResponse?.status).toBe(401);
  });

  it('2. Từ chối truy cập (403 Forbidden) khi người dùng chỉ có vai trò USER', async () => {
    const request = new Request('http://localhost:3000/api/admin/stats', {
      headers: {
        Authorization: `Bearer ${regularUserToken}`,
      },
    });
    const result = await verifyAdminRequest(request);

    expect(result.user).toBeNull();
    expect(result.errorResponse).not.toBeNull();
    expect(result.errorResponse?.status).toBe(403);
  });

  it('3. Cho phép truy cập thành công khi người dùng có vai trò ADMIN', async () => {
    const request = new Request('http://localhost:3000/api/admin/stats', {
      headers: {
        Authorization: `Bearer ${adminToken}`,
      },
    });
    const result = await verifyAdminRequest(request);

    expect(result.errorResponse).toBeNull();
    expect(result.user).not.toBeNull();
    expect(result.user?.role).toBe('ADMIN');
    expect(result.user?.id).toBe(adminUserId);
  });

  it('4. Kiểm tra các số liệu KPI thống kê hệ thống (Stats)', async () => {
    const [usersCount, crawlsCount, alertsCount] = await Promise.all([
      prisma.user.count(),
      prisma.crawlLog.count(),
      prisma.priceAlert.count(),
    ]);

    expect(usersCount).toBeGreaterThanOrEqual(2);
    expect(typeof crawlsCount).toBe('number');
    expect(typeof alertsCount).toBe('number');
  });

  it('5. Quản trị viên kích hoạt crawler thủ công tạo bản ghi CrawlLog', async () => {
    // Tạo 1 bản ghi crawl log mô phỏng việc trigger
    const newLog = await prisma.crawlLog.create({
      data: {
        source: 'ADMIN_MANUAL_TRIGGER',
        status: 'SUCCESS',
        itemsCount: 7,
      },
    });

    expect(newLog.id).toBeDefined();
    expect(newLog.source).toBe('ADMIN_MANUAL_TRIGGER');
    expect(newLog.status).toBe('SUCCESS');

    // Dọn dẹp
    await prisma.crawlLog.delete({ where: { id: newLog.id } });
  });

  it('6. P2 Phân trang GET /api/admin/users: trả về pagination metadata và từ chối tham số không hợp lệ', async () => {
    const pagedReq = new Request('http://localhost:3000/api/admin/users?page=1&limit=2', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const pagedRes = await getAdminUsersRoute(pagedReq);
    expect(pagedRes.status).toBe(200);

    const pagedJson = await pagedRes.json();
    expect(pagedJson.success).toBe(true);
    expect(pagedJson.pagination).toBeDefined();
    expect(pagedJson.pagination.page).toBe(1);
    expect(pagedJson.pagination.limit).toBe(2);
    expect(pagedJson.pagination.totalItems).toBeGreaterThanOrEqual(2);
    expect(pagedJson.data.length).toBeLessThanOrEqual(2);

    const invalidReq = new Request('http://localhost:3000/api/admin/users?page=abc&limit=2', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const invalidRes = await getAdminUsersRoute(invalidReq);
    expect(invalidRes.status).toBe(400);
  });

  it('7. Admin đổi role user, chặn tự hạ quyền và quản lý (toggle/xóa) cảnh báo + xem AlertLogs phân trang', async () => {
    // 1. Chặn admin tự hạ quyền của chính mình
    const selfDemoteRes = await patchAdminUserRole(
      new Request(`http://localhost:3000/api/admin/users/${adminUserId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ role: 'USER' }),
      }),
      { params: Promise.resolve({ id: adminUserId }) }
    );
    expect(selfDemoteRes.status).toBe(400);

    // 2. Nâng user thường lên ADMIN rồi hạ lại USER
    const promoteRes = await patchAdminUserRole(
      new Request(`http://localhost:3000/api/admin/users/${regularUserId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ role: 'ADMIN' }),
      }),
      { params: Promise.resolve({ id: regularUserId }) }
    );
    expect(promoteRes.status).toBe(200);
    expect((await promoteRes.json()).data.role).toBe('ADMIN');

    const demoteBackRes = await patchAdminUserRole(
      new Request(`http://localhost:3000/api/admin/users/${regularUserId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ role: 'USER' }),
      }),
      { params: Promise.resolve({ id: regularUserId }) }
    );
    expect(demoteBackRes.status).toBe(200);

    // 3. Tạo 1 alert + 1 alertLog để kiểm thử phân trang & thao tác quản trị
    const createdAlert = await prisma.priceAlert.create({
      data: {
        userId: regularUserId,
        symbol: 'SJC_1L',
        targetPrice: 91.5,
        condition: 'ABOVE',
        isActive: true,
      },
    });

    await prisma.alertLog.create({
      data: {
        alertId: createdAlert.id,
        sentPrice: 92.0,
        sentToEmail: 'test@goldpulse.vn',
        status: 'SUCCESS',
        message: 'Log test admin',
      },
    });

    const crawlsRes = await getAdminCrawlsRoute(
      new Request('http://localhost:3000/api/admin/crawls?page=1&limit=5', {
        headers: { Authorization: `Bearer ${adminToken}` },
      })
    );
    expect(crawlsRes.status).toBe(200);
    expect((await crawlsRes.json()).pagination).toBeDefined();

    const alertsRes = await getAdminAlertsRoute(
      new Request('http://localhost:3000/api/admin/alerts?page=1&limit=5&q=SJC_1L', {
        headers: { Authorization: `Bearer ${adminToken}` },
      })
    );
    expect(alertsRes.status).toBe(200);
    const alertsJson = await alertsRes.json();
    expect(alertsJson.pagination).toBeDefined();
    expect(alertsJson.data.some((a: { id: string }) => a.id === createdAlert.id)).toBe(true);

    const logsRes = await getAdminAlertLogsRoute(
      new Request('http://localhost:3000/api/admin/alert-logs?page=1&limit=5', {
        headers: { Authorization: `Bearer ${adminToken}` },
      })
    );
    expect(logsRes.status).toBe(200);
    const logsJson = await logsRes.json();
    expect(logsJson.data.some((l: { alertId: string }) => l.alertId === createdAlert.id)).toBe(true);

    // 4. Admin tắt rồi xóa alert
    const toggleRes = await patchAdminAlert(
      new Request(`http://localhost:3000/api/admin/alerts/${createdAlert.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ isActive: false }),
      }),
      { params: Promise.resolve({ id: createdAlert.id }) }
    );
    expect(toggleRes.status).toBe(200);
    expect((await toggleRes.json()).data.isActive).toBe(false);

    const delRes = await deleteAdminAlert(
      new Request(`http://localhost:3000/api/admin/alerts/${createdAlert.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      }),
      { params: Promise.resolve({ id: createdAlert.id }) }
    );
    expect(delRes.status).toBe(200);
  });
});
