import { NextResponse } from 'next/server';
import { prisma } from '@goldpulse/database';
import { getUserFromRequest } from '@/lib/auth';
import { verifySameOriginRequest } from '@/lib/csrf';
import {
  getVapidPublicKey,
  isValidPushSubscriptionPayload,
  isWebPushConfigured,
} from '@/lib/web-push-service';

export const dynamic = 'force-dynamic';

/**
 * GET /api/notifications/push - Lấy trạng thái cấu hình Web Push & số thiết bị đã đăng ký của user
 */
export async function GET(request: Request) {
  try {
    const user = await getUserFromRequest(request);
    if (!user) {
      return NextResponse.json(
        {
          success: true,
          configured: isWebPushConfigured(),
          vapidPublicKey: getVapidPublicKey(),
          subscriptionCount: 0,
          authenticated: false,
        },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const subscriptionCount = await prisma.pushSubscription.count({
      where: { userId: user.id },
    });

    return NextResponse.json(
      {
        success: true,
        configured: isWebPushConfigured(),
        vapidPublicKey: getVapidPublicKey(),
        subscriptionCount,
        authenticated: true,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error('[WEB PUSH GET ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Không thể tải cấu hình thông báo đẩy' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/notifications/push - Đăng ký hoặc cập nhật thiết bị nhận Web Push cho user hiện tại
 */
export async function POST(request: Request) {
  const csrfError = verifySameOriginRequest(request);
  if (csrfError) return csrfError;

  try {
    const user = await getUserFromRequest(request);
    if (!user) {
      return NextResponse.json(
        { success: false, error: 'Yêu cầu đăng nhập để bật thông báo đẩy' },
        { status: 401 }
      );
    }

    const body = await request.json().catch(() => null);
    if (!isValidPushSubscriptionPayload(body)) {
      return NextResponse.json(
        { success: false, error: 'Dữ liệu PushSubscription không hợp lệ' },
        { status: 400 }
      );
    }

    const userAgent = request.headers.get('user-agent')?.slice(0, 250) ?? null;

    const saved = await prisma.pushSubscription.upsert({
      where: { endpoint: body.endpoint.trim() },
      update: {
        userId: user.id,
        p256dh: body.keys.p256dh.trim(),
        auth: body.keys.auth.trim(),
        userAgent,
      },
      create: {
        userId: user.id,
        endpoint: body.endpoint.trim(),
        p256dh: body.keys.p256dh.trim(),
        auth: body.keys.auth.trim(),
        userAgent,
      },
      select: {
        id: true,
        endpoint: true,
        createdAt: true,
      },
    });

    const subscriptionCount = await prisma.pushSubscription.count({
      where: { userId: user.id },
    });

    return NextResponse.json(
      {
        success: true,
        subscription: saved,
        subscriptionCount,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('[WEB PUSH POST ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Không thể lưu đăng ký thông báo đẩy' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/notifications/push - Hủy đăng ký Web Push theo endpoint (hoặc hủy toàn bộ thiết bị của user)
 */
export async function DELETE(request: Request) {
  const csrfError = verifySameOriginRequest(request);
  if (csrfError) return csrfError;

  try {
    const user = await getUserFromRequest(request);
    if (!user) {
      return NextResponse.json(
        { success: false, error: 'Yêu cầu đăng nhập để hủy thông báo đẩy' },
        { status: 401 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as { endpoint?: unknown };
    const endpoint = typeof body.endpoint === 'string' ? body.endpoint.trim() : '';

    const deleted = await prisma.pushSubscription.deleteMany({
      where: endpoint ? { userId: user.id, endpoint } : { userId: user.id },
    });

    const subscriptionCount = await prisma.pushSubscription.count({
      where: { userId: user.id },
    });

    return NextResponse.json({
      success: true,
      deletedCount: deleted.count,
      subscriptionCount,
    });
  } catch (error) {
    console.error('[WEB PUSH DELETE ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Không thể hủy đăng ký thông báo đẩy' },
      { status: 500 }
    );
  }
}
