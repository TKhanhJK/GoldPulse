import { NextResponse } from 'next/server';
import { prisma } from '@goldpulse/database';
import { verifyAdminRequest } from '@/lib/admin-auth';
import { parsePositiveIntParam } from '@/lib/validators';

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
    const query = searchParams.get('q')?.trim();

    const where: Record<string, unknown> = {};
    if (statusFilter && ['SUCCESS', 'PARTIAL', 'FAILED'].includes(statusFilter)) {
      where.status = statusFilter;
    }
    if (query) {
      where.OR = [
        { source: { contains: query } },
        { error: { contains: query } },
      ];
    }

    const page = pageParsed.value;
    const limit = limitParsed.value;
    const skip = (page - 1) * limit;

    const [totalItems, logs] = await Promise.all([
      prisma.crawlLog.count({ where }),
      prisma.crawlLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
    ]);

    return NextResponse.json({
      success: true,
      pagination: {
        page,
        limit,
        totalItems,
        totalPages: Math.ceil(totalItems / limit) || 1,
      },
      data: logs.map((l) => ({
        id: l.id,
        source: l.source,
        status: l.status,
        itemsCount: l.itemsCount,
        error: l.error,
        createdAt: l.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error('[ADMIN CRAWLS ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Không thể tải nhật ký crawl' },
      { status: 500 }
    );
  }
}
