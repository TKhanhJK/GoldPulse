import { prisma } from '@goldpulse/database';
import { adminJsonResponse, verifyAdminRequest } from '@/lib/admin-auth';
import { buildContainsFilter } from '@/lib/db-helpers';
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
      return adminJsonResponse({ success: false, error: pageParsed.error }, { status: 400 });
    }

    const limitParsed = parsePositiveIntParam(searchParams.get('limit'), 20, {
      min: 1,
      max: 100,
      fieldName: 'limit',
    });
    if (!limitParsed.ok) {
      return adminJsonResponse({ success: false, error: limitParsed.error }, { status: 400 });
    }

    const query = searchParams.get('q')?.trim();
    const where: Record<string, unknown> = {};
    if (query) {
      const filter = buildContainsFilter(query);
      where.OR = [
        { symbol: filter },
        { user: { email: filter } },
        { user: { name: filter } },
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

    return adminJsonResponse({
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
    return adminJsonResponse(
      { success: false, error: 'Không thể tải danh sách quy tắc cảnh báo' },
      { status: 500 }
    );
  }
}
