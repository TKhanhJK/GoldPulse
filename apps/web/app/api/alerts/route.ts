import { NextResponse } from 'next/server';
import { prisma } from '@goldpulse/database';
import {
  AlertChannel,
  AlertCondition,
  AssetType,
  CreateAlertRequest,
  PriceUnit,
  UpdateAlertRequest,
} from '@goldpulse/types';
import { getUserFromRequest } from '@/lib/auth';
import { verifySameOriginRequest } from '@/lib/csrf';
import { DEFAULT_MUTATION_RATE_LIMIT, enforceRateLimit } from '@/lib/rate-limit';
import { MAX_ALERTS_PER_USER } from '@/lib/alert-engine';
import { isValidGoldSymbol, parseTargetPrice } from '@/lib/validators';
import { getAssetTypeForSymbol, getPriceUnitForSymbol, isCoffeeSymbol } from '@/lib/market-constants';

function getMaxTargetPriceForAsset(assetType: AssetType): number {
  return assetType === 'COFFEE' ? 10_000_000 : 10_000;
}

export const dynamic = 'force-dynamic';

const VALID_CONDITIONS = new Set<AlertCondition>(['ABOVE', 'BELOW', 'PERCENT_UP', 'PERCENT_DOWN']);
const VALID_CHANNELS = new Set<AlertChannel>(['EMAIL', 'TELEGRAM', 'BOTH']);

function parsePercentThreshold(raw: unknown): number | null {
  const num =
    typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN;
  if (!Number.isFinite(num) || num <= 0 || num > 100) {
    return null;
  }
  return Math.round(num * 100) / 100;
}

/**
 * GET /api/alerts - Lấy danh sách quy tắc cảnh báo & lịch sử kích hoạt gần nhất của người dùng hiện tại
 */
export async function GET(request: Request) {
  try {
    const user = await getUserFromRequest(request);
    if (!user) {
      return NextResponse.json(
        { success: false, error: 'Yêu cầu đăng nhập để xem danh sách cảnh báo giá' },
        { status: 401 }
      );
    }

    const alerts = await prisma.priceAlert.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      include: {
        logs: {
          take: 5,
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    return NextResponse.json({
      success: true,
      data: alerts.map((a) => ({
        id: a.id,
        userId: a.userId,
        symbol: a.symbol,
        assetType: (a.assetType === 'COFFEE' ? 'COFFEE' : 'GOLD') as AssetType,
        unit: a.unit as PriceUnit,
        targetPrice: a.targetPrice,
        condition: a.condition,
        percentThreshold: a.percentThreshold,
        baselinePrice: a.baselinePrice,
        channel: a.channel,
        isActive: a.isActive,
        lastTriggeredAt: a.lastTriggeredAt ? a.lastTriggeredAt.toISOString() : null,
        createdAt: a.createdAt.toISOString(),
        logs: a.logs.map((l) => ({
          id: l.id,
          sentPrice: l.sentPrice,
          status: l.status,
          message: l.message,
          createdAt: l.createdAt.toISOString(),
        })),
      })),
    });
  } catch (error) {
    console.error('[GET ALERTS ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Lỗi máy chủ khi lấy danh sách cảnh báo' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/alerts - Tạo quy tắc cảnh báo giá mới (hỗ trợ ABOVE, BELOW, PERCENT_UP, PERCENT_DOWN)
 */
export async function POST(request: Request) {
  try {
    const csrfError = verifySameOriginRequest(request);
    if (csrfError) return csrfError;

    const user = await getUserFromRequest(request);
    if (!user) {
      return NextResponse.json(
        { success: false, error: 'Yêu cầu đăng nhập để thiết lập cảnh báo giá' },
        { status: 401 }
      );
    }

    const rateLimit = await enforceRateLimit(
      `alerts:write:${user.id}`,
      DEFAULT_MUTATION_RATE_LIMIT
    );
    if (rateLimit.errorResponse) return rateLimit.errorResponse;

    const existingCount = await prisma.priceAlert.count({
      where: { userId: user.id },
    });
    if (existingCount >= MAX_ALERTS_PER_USER) {
      return NextResponse.json(
        {
          success: false,
          error: `Mỗi tài khoản chỉ được tạo tối đa ${MAX_ALERTS_PER_USER} quy tắc cảnh báo giá`,
        },
        { status: 400 }
      );
    }

    const body = (await request.json()) as CreateAlertRequest;
    const { symbol, targetPrice, condition, percentThreshold, baselinePrice, channel } = body;

    if (!symbol || !condition) {
      return NextResponse.json(
        { success: false, error: 'Vui lòng cung cấp đầy đủ: symbol và condition' },
        { status: 400 }
      );
    }

    let resolvedChannel: AlertChannel = 'EMAIL';
    if (channel !== undefined) {
      if (!VALID_CHANNELS.has(channel)) {
        return NextResponse.json(
          { success: false, error: 'Kênh nhận cảnh báo chỉ có thể là EMAIL, TELEGRAM hoặc BOTH' },
          { status: 400 }
        );
      }
      if ((channel === 'TELEGRAM' || channel === 'BOTH') && !user.telegramChatId) {
        return NextResponse.json(
          {
            success: false,
            error:
              'Vui lòng nhập Telegram Chat ID trong Cài đặt tài khoản trước khi chọn nhận cảnh báo qua Telegram',
          },
          { status: 400 }
        );
      }
      resolvedChannel = channel;
    }

    if (!isValidGoldSymbol(symbol)) {
      return NextResponse.json(
        { success: false, error: 'Mã sản phẩm vàng (symbol) không hợp lệ' },
        { status: 400 }
      );
    }

    if (!VALID_CONDITIONS.has(condition)) {
      return NextResponse.json(
        { success: false, error: 'Điều kiện chỉ có thể là ABOVE, BELOW, PERCENT_UP hoặc PERCENT_DOWN' },
        { status: 400 }
      );
    }

    const normalizedSymbol = symbol.trim().toUpperCase();
    const resolvedAssetType: AssetType =
      body.assetType === 'COFFEE' || isCoffeeSymbol(normalizedSymbol)
        ? 'COFFEE'
        : getAssetTypeForSymbol(normalizedSymbol);
    const resolvedUnit: PriceUnit = body.unit ?? getPriceUnitForSymbol(normalizedSymbol);
    const maxAllowedPrice = getMaxTargetPriceForAsset(resolvedAssetType);

    const isPercentCondition = condition === 'PERCENT_UP' || condition === 'PERCENT_DOWN';
    let finalTargetPrice = 0;
    let finalPercentThreshold: number | null = null;
    let finalBaselinePrice: number | null = null;

    if (isPercentCondition) {
      const parsedPct = parsePercentThreshold(percentThreshold);
      if (parsedPct === null) {
        return NextResponse.json(
          { success: false, error: 'Ngưỡng biến động phần trăm phải nằm trong khoảng (0, 100]' },
          { status: 400 }
        );
      }
      finalPercentThreshold = parsedPct;

      // Tự động lấy giá hiện tại làm giá mốc tham chiếu nếu client không truyền baselinePrice
      let base = parseTargetPrice(baselinePrice, { max: maxAllowedPrice });
      if (base === null) {
        if (resolvedAssetType === 'COFFEE') {
          const latestCoffee = await prisma.coffeePrice.findFirst({
            where: { symbol: normalizedSymbol },
            orderBy: { createdAt: 'desc' },
          });
          if (latestCoffee) {
            base = latestCoffee.price;
          } else {
            base = parseTargetPrice(targetPrice, { max: maxAllowedPrice });
          }
        } else {
          const latestRec = await prisma.goldPrice.findFirst({
            where: { symbol: normalizedSymbol },
            orderBy: { createdAt: 'desc' },
          });
          if (latestRec) {
            base = condition === 'PERCENT_UP' ? latestRec.sellPrice : latestRec.buyPrice;
          } else {
            base = parseTargetPrice(targetPrice, { max: maxAllowedPrice });
          }
        }
      }

      if (base === null) {
        return NextResponse.json(
          { success: false, error: 'Không xác định được giá mốc tham chiếu cho cảnh báo theo phần trăm' },
          { status: 400 }
        );
      }

      finalBaselinePrice = base;
      finalTargetPrice =
        condition === 'PERCENT_UP'
          ? Math.round(base * (1 + parsedPct / 100) * 100) / 100
          : Math.round(base * (1 - parsedPct / 100) * 100) / 100;
    } else {
      const validatedPrice = parseTargetPrice(targetPrice, { max: maxAllowedPrice });
      if (validatedPrice === null) {
        return NextResponse.json(
          { success: false, error: 'Mức giá mục tiêu phải là số hợp lệ lớn hơn 0' },
          { status: 400 }
        );
      }
      finalTargetPrice = validatedPrice;
    }

    const alert = await prisma.priceAlert.create({
      data: {
        userId: user.id,
        symbol: normalizedSymbol,
        assetType: resolvedAssetType,
        unit: resolvedUnit,
        targetPrice: finalTargetPrice,
        condition,
        percentThreshold: finalPercentThreshold,
        baselinePrice: finalBaselinePrice,
        channel: resolvedChannel,
        isActive: true,
      },
    });

    return NextResponse.json(
      {
        success: true,
        data: {
          id: alert.id,
          symbol: alert.symbol,
          assetType: alert.assetType,
          unit: alert.unit,
          targetPrice: alert.targetPrice,
          condition: alert.condition,
          percentThreshold: alert.percentThreshold,
          baselinePrice: alert.baselinePrice,
          channel: alert.channel,
          isActive: alert.isActive,
          createdAt: alert.createdAt.toISOString(),
        },
      },
      { headers: rateLimit.headers }
    );
  } catch (error) {
    console.error('[POST ALERTS ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Lỗi máy chủ khi tạo cảnh báo giá' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/alerts?id=xxx - Xóa quy tắc cảnh báo giá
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
      `alerts:write:${user.id}`,
      DEFAULT_MUTATION_RATE_LIMIT
    );
    if (rateLimit.errorResponse) return rateLimit.errorResponse;

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json(
        { success: false, error: 'Thiếu tham số alert id' },
        { status: 400 }
      );
    }

    const alert = await prisma.priceAlert.findUnique({ where: { id } });
    if (!alert || alert.userId !== user.id) {
      return NextResponse.json(
        { success: false, error: 'Cảnh báo không tồn tại hoặc không thuộc quyền quản lý của bạn' },
        { status: 404 }
      );
    }

    await prisma.priceAlert.delete({ where: { id } });

    return NextResponse.json(
      {
        success: true,
        message: 'Đã xóa cảnh báo giá thành công',
      },
      { headers: rateLimit.headers }
    );
  } catch (error) {
    console.error('[DELETE ALERTS ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Lỗi máy chủ khi xóa cảnh báo giá' },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/alerts?id=xxx - Bật/tắt hoặc chỉnh sửa nội dung quy tắc cảnh báo giá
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
      `alerts:write:${user.id}`,
      DEFAULT_MUTATION_RATE_LIMIT
    );
    if (rateLimit.errorResponse) return rateLimit.errorResponse;

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json(
        { success: false, error: 'Thiếu tham số alert id' },
        { status: 400 }
      );
    }

    const existing = await prisma.priceAlert.findUnique({ where: { id } });
    if (!existing || existing.userId !== user.id) {
      return NextResponse.json(
        { success: false, error: 'Cảnh báo không tồn tại hoặc không thuộc quyền sở hữu' },
        { status: 404 }
      );
    }

    const body = (await request.json()) as UpdateAlertRequest;
    const updateData: Record<string, unknown> = {};

    if (body.isActive !== undefined) {
      if (typeof body.isActive !== 'boolean') {
        return NextResponse.json(
          { success: false, error: 'Trường isActive phải là giá trị boolean (true/false)' },
          { status: 400 }
        );
      }
      updateData.isActive = body.isActive;
    }

    if (body.symbol !== undefined) {
      if (!isValidGoldSymbol(body.symbol)) {
        return NextResponse.json(
          { success: false, error: 'Mã sản phẩm (symbol) không hợp lệ' },
          { status: 400 }
        );
      }
      const nextSym = body.symbol.trim().toUpperCase();
      updateData.symbol = nextSym;
      updateData.assetType = getAssetTypeForSymbol(nextSym);
      updateData.unit = getPriceUnitForSymbol(nextSym);
    }

    const effectiveAssetType: AssetType =
      (updateData.assetType as AssetType | undefined) ??
      (existing.assetType === 'COFFEE' ? 'COFFEE' : 'GOLD');
    const maxAllowedPrice = getMaxTargetPriceForAsset(effectiveAssetType);

    const nextCondition = (body.condition ?? existing.condition) as AlertCondition;
    if (body.condition !== undefined) {
      if (!VALID_CONDITIONS.has(body.condition)) {
        return NextResponse.json(
          { success: false, error: 'Điều kiện chỉ có thể là ABOVE, BELOW, PERCENT_UP hoặc PERCENT_DOWN' },
          { status: 400 }
        );
      }
      updateData.condition = body.condition;
    }

    const isPercent = nextCondition === 'PERCENT_UP' || nextCondition === 'PERCENT_DOWN';
    if (isPercent) {
      if (body.percentThreshold !== undefined) {
        const pct = parsePercentThreshold(body.percentThreshold);
        if (pct === null) {
          return NextResponse.json(
            { success: false, error: 'Ngưỡng biến động phần trăm phải nằm trong khoảng (0, 100]' },
            { status: 400 }
          );
        }
        updateData.percentThreshold = pct;
      }
      if (body.baselinePrice !== undefined) {
        const base = parseTargetPrice(body.baselinePrice, { max: maxAllowedPrice });
        if (base === null) {
          return NextResponse.json(
            { success: false, error: 'Giá mốc tham chiếu (baselinePrice) không hợp lệ' },
            { status: 400 }
          );
        }
        updateData.baselinePrice = base;
      }
      const effectiveBase = (updateData.baselinePrice as number | undefined) ?? existing.baselinePrice ?? existing.targetPrice;
      const effectivePct = (updateData.percentThreshold as number | undefined) ?? existing.percentThreshold ?? 1;
      if (body.percentThreshold !== undefined || body.baselinePrice !== undefined || body.condition !== undefined) {
        updateData.baselinePrice = effectiveBase;
        updateData.targetPrice =
          nextCondition === 'PERCENT_UP'
            ? Math.round(effectiveBase * (1 + effectivePct / 100) * 100) / 100
            : Math.round(effectiveBase * (1 - effectivePct / 100) * 100) / 100;
      }
    } else if (body.targetPrice !== undefined) {
      const validatedPrice = parseTargetPrice(body.targetPrice, { max: maxAllowedPrice });
      if (validatedPrice === null) {
        return NextResponse.json(
          { success: false, error: 'Mức giá mục tiêu phải là số hợp lệ lớn hơn 0' },
          { status: 400 }
        );
      }
      updateData.targetPrice = validatedPrice;
      updateData.percentThreshold = null;
      updateData.baselinePrice = null;
    }

    if (body.channel !== undefined) {
      if (!VALID_CHANNELS.has(body.channel)) {
        return NextResponse.json(
          { success: false, error: 'Kênh nhận cảnh báo chỉ có thể là EMAIL, TELEGRAM hoặc BOTH' },
          { status: 400 }
        );
      }
      if ((body.channel === 'TELEGRAM' || body.channel === 'BOTH') && !user.telegramChatId) {
        return NextResponse.json(
          {
            success: false,
            error:
              'Vui lòng nhập Telegram Chat ID trong Cài đặt tài khoản trước khi chọn nhận cảnh báo qua Telegram',
          },
          { status: 400 }
        );
      }
      updateData.channel = body.channel;
    }

    if (Object.keys(updateData).length === 0) {
      return NextResponse.json(
        { success: false, error: 'Không có trường hợp lệ nào cần cập nhật' },
        { status: 400 }
      );
    }

    const updated = await prisma.priceAlert.update({
      where: { id },
      data: updateData,
    });

    return NextResponse.json(
      {
        success: true,
        data: {
          id: updated.id,
          symbol: updated.symbol,
          condition: updated.condition,
          targetPrice: updated.targetPrice,
          percentThreshold: updated.percentThreshold,
          baselinePrice: updated.baselinePrice,
          channel: updated.channel,
          isActive: updated.isActive,
        },
      },
      { headers: rateLimit.headers }
    );
  } catch (error) {
    console.error('[PATCH ALERTS ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Lỗi máy chủ khi cập nhật cảnh báo' },
      { status: 500 }
    );
  }
}
