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

  try {
    const { id } = await context.params;
    const body = (await request.json()) as { isActive?: unknown };

    if (typeof body.isActive !== 'boolean') {
      return NextResponse.json(
        { success: false, error: 'Trường isActive phải là giá trị boolean (true/false)' },
        { status: 400 }
      );
    }

    const existing = await prisma.priceAlert.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Quy tắc cảnh báo không tồn tại' }, { status: 404 });
    }

    const updated = await prisma.priceAlert.update({
      where: { id },
      data: { isActive: body.isActive },
    });

    return NextResponse.json({
      success: true,
      data: {
        id: updated.id,
        isActive: updated.isActive,
      },
    });
  } catch (error) {
    console.error('[ADMIN PATCH ALERT ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Không thể cập nhật trạng thái cảnh báo' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const csrfError = verifySameOriginRequest(request);
  if (csrfError) return csrfError;

  const auth = await verifyAdminRequest(request);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { id } = await context.params;
    const existing = await prisma.priceAlert.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Quy tắc cảnh báo không tồn tại' }, { status: 404 });
    }

    await prisma.priceAlert.delete({ where: { id } });

    return NextResponse.json({
      success: true,
      message: 'Đã xóa quy tắc cảnh báo thành công',
    });
  } catch (error) {
    console.error('[ADMIN DELETE ALERT ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Không thể xóa quy tắc cảnh báo' },
      { status: 500 }
    );
  }
}
