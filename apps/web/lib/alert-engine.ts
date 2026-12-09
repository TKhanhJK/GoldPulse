import { prisma } from '@goldpulse/database';
import {
  AlertChannel,
  AlertCheckResult,
  AlertCondition,
  AssetType,
  CoffeePriceItem,
  GoldPriceItem,
  PriceUnit,
} from '@goldpulse/types';
import { sendPriceAlertEmail, MailTransporterLike } from './email-service';
import { isValidTelegramChatId, sendPriceAlertTelegram } from './telegram-service';
import { getLatestPricesData } from './api-services';
import { getLatestCoffeePricesData } from './coffee-service';
import { getAssetTypeForSymbol, getPriceUnitForSymbol } from './market-constants';
import { getShortUnitLabel } from './formatters';

// Thời gian tối thiểu giữa các lần gửi cảnh báo lặp lại cho cùng 1 quy tắc (tránh spam email)
export const ALERT_COOLDOWN_MINUTES = 120; // 2 tiếng
export const MAX_ALERTS_PER_USER = 20;

export interface CheckAlertsOptions {
  transporter?: MailTransporterLike;
  coffeePrices?: CoffeePriceItem[];
  assetType?: AssetType;
}

interface UnifiedAlertPrice {
  symbol: string;
  name: string;
  buyPrice: number;
  sellPrice: number;
  assetType: AssetType;
  unit: PriceUnit;
}

function formatAlertVal(value: number, unit: PriceUnit): string {
  if (unit === 'VND_PER_KG') {
    return Math.round(value).toLocaleString('vi-VN');
  }
  return value.toFixed(2);
}

/**
 * Động cơ quét và kiểm tra các quy tắc cảnh báo giá thông minh (Vàng & Cà phê: ABOVE, BELOW, PERCENT_UP, PERCENT_DOWN).
 * Khi thỏa mãn: tạo thông báo In-App trên website, gửi Email và lưu lịch sử kiểm toán AlertLog.
 */
export async function checkAndTriggerPriceAlerts(
  inputPrices?: GoldPriceItem[],
  options?: CheckAlertsOptions
): Promise<AlertCheckResult> {
  const priceMap = new Map<string, UnifiedAlertPrice>();

  const hasExplicitGoldInput = Boolean(inputPrices && inputPrices.length > 0);
  const shouldCheckGold =
    options?.assetType === 'GOLD' || (!options?.assetType && (!options?.coffeePrices || hasExplicitGoldInput));
  const shouldCheckCoffee =
    options?.assetType === 'COFFEE' ||
    Boolean(options?.coffeePrices) ||
    (!options?.assetType && !hasExplicitGoldInput);

  if (shouldCheckGold) {
    let goldPrices = inputPrices;
    if (!goldPrices || goldPrices.length === 0) {
      const latestResponse = await getLatestPricesData();
      goldPrices = latestResponse.data;
    }
    for (const p of goldPrices) {
      priceMap.set(p.symbol, {
        symbol: p.symbol,
        name: p.name,
        buyPrice: p.buyPrice,
        sellPrice: p.sellPrice,
        assetType: 'GOLD',
        unit: 'MILLION_VND_PER_TAEL',
      });
    }
  }

  if (shouldCheckCoffee) {
    let coffeePrices = options?.coffeePrices;
    if (!coffeePrices) {
      const latestCoffee = await getLatestCoffeePricesData().catch(() => ({ data: [] }));
      coffeePrices = latestCoffee.data;
    }
    for (const c of coffeePrices) {
      priceMap.set(c.symbol, {
        symbol: c.symbol,
        name: c.name,
        buyPrice: c.price,
        sellPrice: c.price,
        assetType: 'COFFEE',
        unit: c.unit,
      });
    }
  }

  const effectiveAssetFilter: AssetType | undefined =
    options?.assetType ??
    (shouldCheckGold && !shouldCheckCoffee
      ? 'GOLD'
      : shouldCheckCoffee && !shouldCheckGold
      ? 'COFFEE'
      : undefined);

  const activeAlerts = await prisma.priceAlert.findMany({
    where: {
      isActive: true,
      ...(effectiveAssetFilter ? { assetType: effectiveAssetFilter } : {}),
    },
    include: {
      user: {
        select: {
          id: true,
          email: true,
          name: true,
          telegramChatId: true,
          telegramEnabled: true,
        },
      },
    },
  });

  const now = new Date();
  const triggeredAlertIds: string[] = [];
  const failedAlertIds: string[] = [];

  for (const alert of activeAlerts) {
    const currentPriceItem = priceMap.get(alert.symbol);
    if (!currentPriceItem) continue;

    // Kiểm tra Cooldown chống spam lặp lại liên tục
    if (alert.lastTriggeredAt) {
      const diffMs = now.getTime() - new Date(alert.lastTriggeredAt).getTime();
      const diffMinutes = diffMs / (1000 * 60);
      if (diffMinutes < ALERT_COOLDOWN_MINUTES) {
        continue;
      }
    }

    const condition = alert.condition as AlertCondition;
    const isUpward = condition === 'ABOVE' || condition === 'PERCENT_UP';
    const currentCheckPrice = isUpward ? currentPriceItem.sellPrice : currentPriceItem.buyPrice;
    const resolvedAssetType: AssetType =
      alert.assetType === 'COFFEE' || currentPriceItem.assetType === 'COFFEE'
        ? 'COFFEE'
        : getAssetTypeForSymbol(alert.symbol);
    const resolvedUnit: PriceUnit =
      (alert.unit as PriceUnit | undefined) ??
      currentPriceItem.unit ??
      getPriceUnitForSymbol(alert.symbol);
    const unitLabel = getShortUnitLabel(resolvedUnit, 'vi');
    const shortUnit = resolvedUnit === 'MILLION_VND_PER_TAEL' ? 'tr' : unitLabel;

    let shouldTrigger = false;
    let triggerDescription = '';

    if (condition === 'ABOVE' && currentCheckPrice >= alert.targetPrice) {
      shouldTrigger = true;
      triggerDescription = `${currentPriceItem.name} (${alert.symbol}) đạt ${formatAlertVal(
        currentCheckPrice,
        resolvedUnit
      )} ${unitLabel} (vượt ngưỡng ≥ ${formatAlertVal(alert.targetPrice, resolvedUnit)} ${shortUnit}).`;
    } else if (condition === 'BELOW' && currentCheckPrice <= alert.targetPrice) {
      shouldTrigger = true;
      triggerDescription = `${currentPriceItem.name} (${alert.symbol}) giảm về ${formatAlertVal(
        currentCheckPrice,
        resolvedUnit
      )} ${unitLabel} (chạm ngưỡng ≤ ${formatAlertVal(alert.targetPrice, resolvedUnit)} ${shortUnit}).`;
    } else if (condition === 'PERCENT_UP') {
      const base = alert.baselinePrice ?? alert.targetPrice;
      const pctLimit = alert.percentThreshold ?? 0;
      if (base > 0 && pctLimit > 0) {
        const changePct = ((currentCheckPrice - base) / base) * 100;
        if (changePct >= pctLimit) {
          shouldTrigger = true;
          triggerDescription = `${currentPriceItem.name} (${alert.symbol}) tăng +${changePct.toFixed(
            2
          )}% lên ${formatAlertVal(currentCheckPrice, resolvedUnit)} ${shortUnit} (ngưỡng +${pctLimit}% từ mốc ${formatAlertVal(
            base,
            resolvedUnit
          )} ${shortUnit}).`;
        }
      }
    } else if (condition === 'PERCENT_DOWN') {
      const base = alert.baselinePrice ?? alert.targetPrice;
      const pctLimit = alert.percentThreshold ?? 0;
      if (base > 0 && pctLimit > 0) {
        const dropPct = ((base - currentCheckPrice) / base) * 100;
        if (dropPct >= pctLimit) {
          shouldTrigger = true;
          triggerDescription = `${currentPriceItem.name} (${alert.symbol}) giảm -${dropPct.toFixed(
            2
          )}% về ${formatAlertVal(currentCheckPrice, resolvedUnit)} ${shortUnit} (ngưỡng -${pctLimit}% từ mốc ${formatAlertVal(
            base,
            resolvedUnit
          )} ${shortUnit}).`;
        }
      }
    }

    if (shouldTrigger) {
      try {
        const channel: AlertChannel =
          alert.channel === 'TELEGRAM' || alert.channel === 'BOTH' ? alert.channel : 'EMAIL';
        const wantsEmail = channel === 'EMAIL' || channel === 'BOTH';
        const wantsTelegram = channel === 'TELEGRAM' || channel === 'BOTH';

        const emailDispatch = wantsEmail
          ? await sendPriceAlertEmail(
              {
                email: alert.user.email,
                name: alert.user.name,
                symbol: alert.symbol,
                symbolName: currentPriceItem.name,
                assetType: resolvedAssetType,
                unit: resolvedUnit,
                condition,
                targetPrice: alert.targetPrice,
                percentThreshold: alert.percentThreshold,
                baselinePrice: alert.baselinePrice,
                currentPrice: currentCheckPrice,
                triggeredAt: now,
              },
              options?.transporter
            )
          : null;

        let telegramDispatch = null;
        if (wantsTelegram) {
          if (alert.user.telegramChatId && isValidTelegramChatId(alert.user.telegramChatId)) {
            telegramDispatch = await sendPriceAlertTelegram({
              chatId: alert.user.telegramChatId,
              symbol: alert.symbol,
              symbolName: currentPriceItem.name,
              assetType: resolvedAssetType,
              unit: resolvedUnit,
              condition,
              targetPrice: alert.targetPrice,
              percentThreshold: alert.percentThreshold,
              baselinePrice: alert.baselinePrice,
              currentPrice: currentCheckPrice,
              triggeredAt: now,
            });
          } else {
            telegramDispatch = {
              success: false,
              chatId: '',
              simulated: false,
              error: 'Tài khoản chưa cấu hình Telegram Chat ID hợp lệ',
            };
          }
        }

        const deliveredChannels: string[] = [];
        const failedErrors: string[] = [];
        if (emailDispatch?.success) deliveredChannels.push('Email');
        else if (emailDispatch && !emailDispatch.success) {
          failedErrors.push(emailDispatch.error || 'Email thất bại');
        }

        if (telegramDispatch?.success) deliveredChannels.push('Telegram');
        else if (telegramDispatch && !telegramDispatch.success) {
          failedErrors.push(telegramDispatch.error || 'Telegram thất bại');
        }

        const overallSuccess = deliveredChannels.length > 0;
        const deliverySuffix =
          deliveredChannels.length > 0 && channel !== 'EMAIL'
            ? ` [Kênh: ${deliveredChannels.join(' + ')}]`
            : '';

        const isPercentAlert = condition === 'PERCENT_UP' || condition === 'PERCENT_DOWN';
        const notifTitle = `Cảnh báo giá ${alert.symbol}: ${formatAlertVal(
          currentCheckPrice,
          resolvedUnit
        )} ${unitLabel}`;

        if (overallSuccess) {
          // Cập nhật lastTriggeredAt (+ dịch mốc baselinePrice cho alert % chống kích hoạt lặp),
          // ghi AlertLog và tạo In-App Notification trong cùng 1 transaction.
          await prisma.$transaction([
            prisma.priceAlert.update({
              where: { id: alert.id },
              data: {
                lastTriggeredAt: now,
                ...(isPercentAlert ? { baselinePrice: currentCheckPrice } : {}),
              },
            }),
            prisma.alertLog.create({
              data: {
                alertId: alert.id,
                sentPrice: currentCheckPrice,
                sentToEmail:
                  channel === 'TELEGRAM' && alert.user.telegramChatId
                    ? `telegram:${alert.user.telegramChatId}`
                    : alert.user.email,
                status: 'SUCCESS',
                message: `${triggerDescription}${deliverySuffix}`,
              },
            }),
            prisma.notification.create({
              data: {
                userId: alert.user.id,
                alertId: alert.id,
                title: notifTitle,
                message: `${triggerDescription}${deliverySuffix}`,
                type: 'PRICE_ALERT',
                isRead: false,
              },
            }),
          ]);

          // Best-effort gửi thông báo đẩy Web Push (PWA) tới các thiết bị đã đăng ký của user
          try {
            const { sendWebPushToUser } = await import('./web-push-service');
            await sendWebPushToUser(alert.user.id, {
              title: notifTitle,
              body: `${triggerDescription}${deliverySuffix}`,
              url: '/alerts',
              tag: `goldpulse-alert-${alert.id}`,
            });
          } catch (pushErr) {
            console.error('[ALERT WEB PUSH ERROR]', pushErr);
          }

          triggeredAlertIds.push(alert.id);
        } else {
          // Kênh gửi thất bại: ghi log FAILED và vẫn lưu In-App Notification để user không bỏ lỡ biến động,
          // nhưng KHÔNG khóa cooldown để phiên sau thử gửi lại.
          const errSummary =
            failedErrors.join('; ') ||
            `Gửi cảnh báo thất bại cho ${alert.condition} ${alert.symbol}`;
          await prisma.$transaction([
            prisma.alertLog.create({
              data: {
                alertId: alert.id,
                sentPrice: currentCheckPrice,
                sentToEmail:
                  channel === 'TELEGRAM' ? `telegram:${alert.user.telegramChatId || 'unconfigured'}` : alert.user.email,
                status: 'FAILED',
                message: errSummary,
              },
            }),
            prisma.notification.create({
              data: {
                userId: alert.user.id,
                alertId: alert.id,
                title: notifTitle,
                message: `${triggerDescription} (Lưu ý: gửi thông báo tạm thời thất bại)`,
                type: 'PRICE_ALERT',
                isRead: false,
              },
            }),
          ]);

          failedAlertIds.push(alert.id);
        }
      } catch (err) {
        console.error(`[ALERT ENGINE ERROR] Thất bại khi kích hoạt cảnh báo alertId=${alert.id}:`, err);
        failedAlertIds.push(alert.id);
      }
    }
  }

  return {
    totalChecked: activeAlerts.length,
    totalTriggered: triggeredAlertIds.length,
    triggeredAlertIds,
    totalFailed: failedAlertIds.length,
    failedAlertIds,
  };
}
