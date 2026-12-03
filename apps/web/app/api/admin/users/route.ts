import { prisma } from '@goldpulse/database';
import { adminJsonResponse, verifyAdminRequest } from '@/lib/admin-auth';
import { buildContainsFilter } from '@/lib/db-helpers';
import { parsePositiveIntParam } from '@/lib/validators';
import { AdminUserItem } from '@goldpulse/types';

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
      return adminJsonResponse(
        { success: false, error: pageParsed.error },
        { status: 400 }
      );
    }

    const limitParsed = parsePositiveIntParam(searchParams.get('limit'), 20, {
      min: 1,
      max: 100,
      fieldName: 'limit',
    });
    if (!limitParsed.ok) {
      return adminJsonResponse(
        { success: false, error: limitParsed.error },
        { status: 400 }
      );
    }

    const page = pageParsed.value;
    const limit = limitParsed.value;
    const skip = (page - 1) * limit;
    const query = searchParams.get('q')?.trim();

    const where = query
      ? (() => {
          const filter = buildContainsFilter(query);
          return {
            OR: [
              { email: filter },
              { name: filter },
            ],
          };
        })()
      : undefined;

    const [totalItems, users] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          _count: {
            select: { alerts: true },
          },
        },
      }),
    ]);

    const data: AdminUserItem[] = users.map(u => ({
      id: u.id,
      email: u.email,
      name: u.name,
      role: u.role,
      authProvider:
        u.authProvider === 'GOOGLE' || u.authProvider === 'BOTH' ? u.authProvider : 'LOCAL',
      alertsCount: u._count.alerts,
      createdAt: u.createdAt.toISOString(),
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
    console.error('[ADMIN USERS ERROR]', error);
    return adminJsonResponse(
      { success: false, error: 'Không thể tải danh sách người dùng' },
      { status: 500 }
    );
  }
}
