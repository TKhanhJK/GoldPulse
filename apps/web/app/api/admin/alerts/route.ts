import { NextResponse } from 'next/server';
import { prisma } from '@goldpulse/database';
import { verifyAdminRequest } from '@/lib/admin-auth';
import { parsePositiveIntParam } from '@/lib/validators';
import { AdminAlertItem } from '@goldpulse/types';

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

    const query = searchParams.get('q')?.trim();
    const where: Record<string, unknown> = {};
    if (query) {
      where.OR = [
        { symbol: { contains: query } },
        { user: { email: { contains: query } } },
        { user: { name: { contains: query } } },
      ];
    }

    const page = pageParsed.value;
    const limit = limitParsed.value;
    const skip = (page - 1) * limit;

    const [totalItems, alerts] = await Promise.all([
      prisma.priceAlert.count({ where }),
      prisma.priceAlert.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: { email: true, name: true },
          },
        },
        skip,
        take: limit,
      }),
    ]);

    const data: AdminAlertItem[] = alerts.map((a) => ({
      id: a.id,
      userId: a.userId,
      userEmail: a.user.email,
      userName: a.user.name,
      symbol: a.symbol,
      targetPrice: a.targetPrice,
      condition: a.condition,
      isActive: a.isActive,
      lastTriggeredAt: a.lastTriggeredAt ? a.lastTriggeredAt.toISOString() : null,
      createdAt: a.createdAt.toISOString(),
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
    console.error('[ADMIN ALERTS ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Không thể tải danh sách quy tắc cảnh báo' },
      { status: 500 }
    );
  }
}
