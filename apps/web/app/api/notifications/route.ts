import { NextResponse } from 'next/server';
import { prisma } from '@goldpulse/database';
import { getUserFromRequest } from '@/lib/auth';
import { verifySameOriginRequest } from '@/lib/csrf';
import { InAppNotificationItem } from '@goldpulse/types';

export const dynamic = 'force-dynamic';

/**
 * GET /api/notifications - Lấy danh sách thông báo In-App và số lượng chưa đọc của người dùng hiện tại
 */
export async function GET(request: Request) {
  try {
    const user = await getUserFromRequest(request);
    if (!user) {
      return NextResponse.json(
        { success: false, error: 'Yêu cầu đăng nhập để xem thông báo' },
        { status: 401 }
      );
    }

    const [unreadCount, notifications] = await Promise.all([
      prisma.notification.count({
        where: { userId: user.id, isRead: false },
      }),
      prisma.notification.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: 'desc' },
        take: 25,
      }),
    ]);

    const data: InAppNotificationItem[] = notifications.map((n) => ({
      id: n.id,
      userId: n.userId,
      alertId: n.alertId,
      title: n.title,
      message: n.message,
      type: n.type,
      isRead: n.isRead,
      createdAt: n.createdAt.toISOString(),
    }));

    return NextResponse.json(
      {
        success: true,
        unreadCount,
        data,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error('[GET NOTIFICATIONS ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Không thể tải danh sách thông báo' },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/notifications - Đánh dấu đã đọc 1 thông báo ({ id }) hoặc tất cả ({ markAll: true })
 */
export async function PATCH(request: Request) {
  const csrfError = verifySameOriginRequest(request);
  if (csrfError) return csrfError;

  try {
    const user = await getUserFromRequest(request);
    if (!user) {
      return NextResponse.json(
        { success: false, error: 'Yêu cầu đăng nhập' },
        { status: 401 }
      );
    }

    const body = (await request.json()) as { id?: string; markAll?: boolean };

    if (body.markAll) {
      await prisma.notification.updateMany({
        where: { userId: user.id, isRead: false },
        data: { isRead: true },
      });
      return NextResponse.json({ success: true, unreadCount: 0 });
    }

    if (!body.id) {
      return NextResponse.json(
        { success: false, error: 'Thiếu tham số id hoặc markAll' },
        { status: 400 }
      );
    }

    const existing = await prisma.notification.findUnique({ where: { id: body.id } });
    if (!existing || existing.userId !== user.id) {
      return NextResponse.json(
        { success: false, error: 'Thông báo không tồn tại hoặc không thuộc quyền sở hữu' },
        { status: 404 }
      );
    }

    await prisma.notification.update({
      where: { id: body.id },
      data: { isRead: true },
    });

    const unreadCount = await prisma.notification.count({
      where: { userId: user.id, isRead: false },
    });

    return NextResponse.json({ success: true, unreadCount });
  } catch (error) {
    console.error('[PATCH NOTIFICATIONS ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Không thể cập nhật trạng thái thông báo' },
      { status: 500 }
    );
  }
}
