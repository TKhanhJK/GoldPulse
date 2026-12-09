import { NextResponse } from 'next/server';
import { getUserFromRequest } from '@/lib/auth';
import { verifySameOriginRequest } from '@/lib/csrf';
import { sendWebPushToUser } from '@/lib/web-push-service';

export const dynamic = 'force-dynamic';

/**
 * POST /api/notifications/push/test - Gửi thông báo đẩy thử nghiệm tới thiết bị đã đăng ký của user
 */
export async function POST(request: Request) {
  const csrfError = verifySameOriginRequest(request);
  if (csrfError) return csrfError;

  try {
    const user = await getUserFromRequest(request);
    if (!user) {
      return NextResponse.json(
        { success: false, error: 'Yêu cầu đăng nhập để gửi thử thông báo đẩy' },
        { status: 401 }
      );
    }

    const result = await sendWebPushToUser(user.id, {
      title: 'GoldPulse — Thông báo đẩy đã sẵn sàng',
      body: `Xin chào ${user.name || user.email}! Bạn sẽ nhận cảnh báo biến động giá Vàng & Cà phê tức thời trên thiết bị này.`,
      url: '/alerts',
      tag: 'goldpulse-push-test',
    });

    if (result.attempted === 0) {
      return NextResponse.json(
        {
          success: false,
          error: 'Tài khoản chưa có thiết bị nào đăng ký nhận thông báo đẩy',
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: result.sent > 0,
      ...result,
      message: result.simulated
        ? 'Đã kiểm tra thành công ở chế độ mô phỏng (chưa cấu hình VAPID keys trên server).'
        : `Đã gửi thông báo đẩy thử nghiệm tới ${result.sent}/${result.attempted} thiết bị.`,
    });
  } catch (error) {
    console.error('[WEB PUSH TEST ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Lỗi máy chủ khi gửi thông báo đẩy thử nghiệm' },
      { status: 500 }
    );
  }
}
