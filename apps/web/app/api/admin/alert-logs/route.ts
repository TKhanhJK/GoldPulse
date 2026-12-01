import { NextResponse } from 'next/server';
import { prisma } from '@goldpulse/database';
import { verifyAdminRequest } from '@/lib/admin-auth';
import { parsePositiveIntParam } from '@/lib/validators';
import { AdminAlertLogItem } from '@goldpulse/types';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await verifyAdminRequest(request);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { searchParams } = new URL(request.url);
    const pageParsed = parsePositiveIntParam(searchParams.get('page'), 1, {
      min: 1,
      fieldName: 'page',
    });
    if (!pageParsed.ok) {
      return NextResponse.json({ success: false, error: pageParsed.error }, { status: 400 });
    }

    const limitParsed = parsePositiveIntParam(searchParams.get('limit'), 20, {
      min: 1,
      max: 100,
      fieldName: 'limit',
    });
    if (!limitParsed.ok) {
      return NextResponse.json({ success: false, error: limitParsed.error }, { status: 400 });
    }

    const statusFilter = searchParams.get('status')?.trim().toUpperCase();
    const where: Record<string, unknown> = {};
    if (statusFilter && ['SUCCESS', 'FAILED'].includes(statusFilter)) {
      where.status = statusFilter;
    }

    const page = pageParsed.value;
    const limit = limitParsed.value;
    const skip = (page - 1) * limit;

    const [totalItems, logs] = await Promise.all([
      prisma.alertLog.count({ where }),
      prisma.alertLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: {
          alert: {
            select: { symbol: true, condition: true, targetPrice: true },
          },
        },
      }),
    ]);

    const data: AdminAlertLogItem[] = logs.map((log) => ({
      id: log.id,
      alertId: log.alertId,
      symbol: log.alert.symbol,
      condition: log.alert.condition,
      targetPrice: log.alert.targetPrice,
      sentPrice: log.sentPrice,
      sentToEmail: log.sentToEmail,
      status: log.status,
      message: log.message,
      createdAt: log.createdAt.toISOString(),
    }));

    return NextResponse.json({
      success: true,
      pagination: {
        page,
        limit,
        totalItems,
        totalPages: Math.ceil(totalItems / limit) || 1,
      },
      data,
    });
  } catch (error) {
    console.error('[ADMIN ALERT LOGS ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Không thể tải nhật ký gửi email cảnh báo' },
      { status: 500 }
    );
  }
}
