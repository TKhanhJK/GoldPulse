import { NextResponse } from 'next/server';
import { prisma } from '@goldpulse/database';
import { verifyAdminRequest } from '@/lib/admin-auth';
import { verifySameOriginRequest } from '@/lib/csrf';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const csrfError = verifySameOriginRequest(request);
  if (csrfError) return csrfError;

  const auth = await verifyAdminRequest(request);
  if (auth.errorResponse) return auth.errorResponse;
  if (!auth.user) {
    return NextResponse.json(
      { success: false, error: 'Yêu cầu đăng nhập tài khoản Quản trị viên' },
      { status: 401 }
    );
  }

  try {
    const { id } = await context.params;
    if (!id) {
      return NextResponse.json({ success: false, error: 'Thiếu ID người dùng' }, { status: 400 });
    }

    const body = (await request.json()) as { role?: string };
    const nextRole = body.role?.trim().toUpperCase();

    if (nextRole !== 'USER' && nextRole !== 'ADMIN') {
      return NextResponse.json(
        { success: false, error: 'Vai trò hợp lệ chỉ có thể là USER hoặc ADMIN' },
        { status: 400 }
      );
    }

    if (id === auth.user.id && nextRole !== 'ADMIN') {
      return NextResponse.json(
        { success: false, error: 'Không thể tự hạ quyền ADMIN của chính mình' },
        { status: 400 }
      );
    }

    const targetUser = await prisma.user.findUnique({ where: { id } });
    if (!targetUser) {
      return NextResponse.json({ success: false, error: 'Người dùng không tồn tại' }, { status: 404 });
    }

    const updated = await prisma.user.update({
      where: { id },
      data: { role: nextRole },
      select: { id: true, email: true, name: true, role: true },
    });

    return NextResponse.json({
      success: true,
      data: updated,
    });
  } catch (error) {
    console.error('[ADMIN UPDATE USER ROLE ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Không thể cập nhật vai trò người dùng' },
      { status: 500 }
    );
  }
}
