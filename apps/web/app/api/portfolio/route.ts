import { NextResponse } from 'next/server';
import { prisma } from '@goldpulse/database';
import type { PortfolioHoldingInput } from '@goldpulse/types';
import { getUserFromRequest } from '@/lib/auth';
import { verifySameOriginRequest } from '@/lib/csrf';
import { DEFAULT_MUTATION_RATE_LIMIT, enforceRateLimit } from '@/lib/rate-limit';
import { isValidGoldSymbol, parseTargetPrice } from '@/lib/validators';
import { getAssetTypeForSymbol, getPriceUnitForSymbol } from '@/lib/market-constants';
import {
  getBaseQuantityUnitForSymbol,
  getUserPortfolioSummary,
  MAX_HOLDINGS_PER_USER,
} from '@/lib/portfolio-service';

export const dynamic = 'force-dynamic';

function parsePositiveQuantity(raw: unknown): number | null {
  const num =
    typeof raw === 'number'
      ? raw
      : typeof raw === 'string' && raw.trim() !== ''
      ? Number(raw)
      : NaN;
  if (!Number.isFinite(num) || num <= 0 || num > 1_000_000) {
    return null;
  }
  return Math.round(num * 10000) / 10000;
}

function parseBoughtDate(raw: unknown): Date {
  if (typeof raw === 'string' && raw.trim()) {
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }
  return new Date();
}

function sanitizeNote(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed ? trimmed.slice(0, 200) : null;
}

/**
 * GET /api/portfolio - Lấy danh mục tài sản & tổng hợp Lãi/Lỗ của người dùng hiện tại
 */
export async function GET(request: Request) {
  try {
    const user = await getUserFromRequest(request);
    if (!user) {
      return NextResponse.json(
        { success: false, error: 'Yêu cầu đăng nhập để xem danh mục tài sản lưu trên tài khoản' },
        { status: 401 }
      );
    }

    const summary = await getUserPortfolioSummary(user.id);
    return NextResponse.json(
      { success: true, summary },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error('[GET PORTFOLIO ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Không thể tải danh mục tài sản' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/portfolio - Thêm 1 lô tài sản mới hoặc đồng bộ hàng loạt (`items: PortfolioHoldingInput[]`)
 */
export async function POST(request: Request) {
  try {
    const csrfError = verifySameOriginRequest(request);
    if (csrfError) return csrfError;

    const user = await getUserFromRequest(request);
    if (!user) {
      return NextResponse.json(
        { success: false, error: 'Yêu cầu đăng nhập để lưu lô tài sản vào tài khoản' },
        { status: 401 }
      );
    }

    const rateLimit = await enforceRateLimit(
      `portfolio:write:${user.id}`,
      DEFAULT_MUTATION_RATE_LIMIT
    );
    if (rateLimit.errorResponse) return rateLimit.errorResponse;

    const rawBody = (await request.json()) as
      | PortfolioHoldingInput
      | { items?: PortfolioHoldingInput[] };

    const inputs: PortfolioHoldingInput[] = Array.isArray(
      (rawBody as { items?: unknown }).items
    )
      ? ((rawBody as { items: PortfolioHoldingInput[] }).items ?? [])
      : [rawBody as PortfolioHoldingInput];

    if (inputs.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Thiếu dữ liệu lô tài sản cần thêm' },
        { status: 400 }
      );
    }

    const existingCount = await prisma.portfolioHolding.count({
      where: { userId: user.id },
    });

    if (existingCount + inputs.length > MAX_HOLDINGS_PER_USER) {
      return NextResponse.json(
        {
          success: false,
          error: `Mỗi tài khoản chỉ lưu tối đa ${MAX_HOLDINGS_PER_USER} lô tài sản`,
        },
        { status: 400 }
      );
    }

    const validatedRows = [];
    for (const item of inputs) {
      if (!item || typeof item !== 'object' || !isValidGoldSymbol(item.symbol)) {
        return NextResponse.json(
          { success: false, error: 'Mã tài sản (symbol) không hợp lệ' },
          { status: 400 }
        );
      }

      const normalizedSymbol = item.symbol.trim().toUpperCase();
      const assetType = getAssetTypeForSymbol(normalizedSymbol);
      const priceUnit = getPriceUnitForSymbol(normalizedSymbol);
      const quantityUnit = getBaseQuantityUnitForSymbol(normalizedSymbol);
      const maxPrice = assetType === 'COFFEE' ? 10_000_000 : 10_000;

      const qty = parsePositiveQuantity(item.quantity);
      if (qty === null) {
        return NextResponse.json(
          { success: false, error: 'Số lượng tài sản phải là số dương hợp lệ' },
          { status: 400 }
        );
      }

      const avgPrice = parseTargetPrice(item.avgBuyPrice, { max: maxPrice });
      if (avgPrice === null) {
        return NextResponse.json(
          { success: false, error: 'Giá mua vào không hợp lệ theo đơn vị của mã sản phẩm' },
          { status: 400 }
        );
      }

      validatedRows.push({
        userId: user.id,
        symbol: normalizedSymbol,
        assetType,
        quantity: qty,
        quantityUnit,
        avgBuyPrice: avgPrice,
        priceUnit,
        boughtAt: parseBoughtDate(item.boughtAt),
        note: sanitizeNote(item.note),
      });
    }

    if (validatedRows.length === 1) {
      const created = await prisma.portfolioHolding.create({
        data: validatedRows[0],
      });
      const summary = await getUserPortfolioSummary(user.id);
      return NextResponse.json(
        {
          success: true,
          createdId: created.id,
          summary,
        },
        { headers: rateLimit.headers }
      );
    }

    await prisma.portfolioHolding.createMany({ data: validatedRows });
    const summary = await getUserPortfolioSummary(user.id);
    return NextResponse.json(
      {
        success: true,
        importedCount: validatedRows.length,
        summary,
      },
      { headers: rateLimit.headers }
    );
  } catch (error) {
    console.error('[POST PORTFOLIO ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Lỗi máy chủ khi thêm lô tài sản' },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/portfolio?id=xxx - Cập nhật số lượng, giá vốn, ngày mua hoặc ghi chú
 */
export async function PATCH(request: Request) {
  try {
    const csrfError = verifySameOriginRequest(request);
    if (csrfError) return csrfError;

    const user = await getUserFromRequest(request);
    if (!user) {
      return NextResponse.json(
        { success: false, error: 'Yêu cầu đăng nhập' },
        { status: 401 }
      );
    }

    const rateLimit = await enforceRateLimit(
      `portfolio:write:${user.id}`,
      DEFAULT_MUTATION_RATE_LIMIT
    );
    if (rateLimit.errorResponse) return rateLimit.errorResponse;

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json(
        { success: false, error: 'Thiếu tham số id lô tài sản' },
        { status: 400 }
      );
    }

    const existing = await prisma.portfolioHolding.findUnique({ where: { id } });
    if (!existing || existing.userId !== user.id) {
      return NextResponse.json(
        { success: false, error: 'Lô tài sản không tồn tại hoặc không thuộc quyền sở hữu' },
        { status: 404 }
      );
    }

    const body = (await request.json()) as Partial<PortfolioHoldingInput>;
    const updateData: Record<string, unknown> = {};

    if (body.quantity !== undefined) {
      const qty = parsePositiveQuantity(body.quantity);
      if (qty === null) {
        return NextResponse.json(
          { success: false, error: 'Số lượng cập nhật không hợp lệ' },
          { status: 400 }
        );
      }
      updateData.quantity = qty;
    }

    if (body.avgBuyPrice !== undefined) {
      const maxPrice = existing.assetType === 'COFFEE' ? 10_000_000 : 10_000;
      const avgPrice = parseTargetPrice(body.avgBuyPrice, { max: maxPrice });
      if (avgPrice === null) {
        return NextResponse.json(
          { success: false, error: 'Giá vốn cập nhật không hợp lệ' },
          { status: 400 }
        );
      }
      updateData.avgBuyPrice = avgPrice;
    }

    if (body.boughtAt !== undefined) {
      updateData.boughtAt = parseBoughtDate(body.boughtAt);
    }

    if (body.note !== undefined) {
      updateData.note = sanitizeNote(body.note);
    }

    if (Object.keys(updateData).length === 0) {
      return NextResponse.json(
        { success: false, error: 'Không có trường hợp lệ nào cần cập nhật' },
        { status: 400 }
      );
    }

    await prisma.portfolioHolding.update({
      where: { id },
      data: updateData,
    });

    const summary = await getUserPortfolioSummary(user.id);
    return NextResponse.json({ success: true, summary }, { headers: rateLimit.headers });
  } catch (error) {
    console.error('[PATCH PORTFOLIO ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Lỗi máy chủ khi cập nhật lô tài sản' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/portfolio?id=xxx - Xóa 1 lô tài sản khỏi danh mục
 */
export async function DELETE(request: Request) {
  try {
    const csrfError = verifySameOriginRequest(request);
    if (csrfError) return csrfError;

    const user = await getUserFromRequest(request);
    if (!user) {
      return NextResponse.json(
        { success: false, error: 'Yêu cầu đăng nhập' },
        { status: 401 }
      );
    }

    const rateLimit = await enforceRateLimit(
      `portfolio:write:${user.id}`,
      DEFAULT_MUTATION_RATE_LIMIT
    );
    if (rateLimit.errorResponse) return rateLimit.errorResponse;

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json(
        { success: false, error: 'Thiếu tham số id lô tài sản' },
        { status: 400 }
      );
    }

    const existing = await prisma.portfolioHolding.findUnique({ where: { id } });
    if (!existing || existing.userId !== user.id) {
      return NextResponse.json(
        { success: false, error: 'Lô tài sản không tồn tại hoặc không thuộc quyền sở hữu' },
        { status: 404 }
      );
    }

    await prisma.portfolioHolding.delete({ where: { id } });
    const summary = await getUserPortfolioSummary(user.id);
    return NextResponse.json({ success: true, summary }, { headers: rateLimit.headers });
  } catch (error) {
    console.error('[DELETE PORTFOLIO ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Lỗi máy chủ khi xóa lô tài sản' },
      { status: 500 }
    );
  }
}
