import { prisma } from '@goldpulse/database';
import { GoldPriceItem, AlertCheckResult, AlertCondition } from '@goldpulse/types';
import { sendPriceAlertEmail, MailTransporterLike } from './email-service';
import { getLatestPricesData } from './api-services';

// Thời gian tối thiểu giữa các lần gửi cảnh báo lặp lại cho cùng 1 quy tắc (tránh spam email)
export const ALERT_COOLDOWN_MINUTES = 120; // 2 tiếng
export const MAX_ALERTS_PER_USER = 20;

export interface CheckAlertsOptions {
  transporter?: MailTransporterLike;
}

/**
 * Động cơ quét và kiểm tra các quy tắc cảnh báo giá vàng thông minh (ABOVE, BELOW, PERCENT_UP, PERCENT_DOWN).
 * Khi thỏa mãn: tạo thông báo In-App trên website, gửi Email và lưu lịch sử kiểm toán AlertLog.
 */
export async function checkAndTriggerPriceAlerts(
  inputPrices?: GoldPriceItem[],
  options?: CheckAlertsOptions
): Promise<AlertCheckResult> {
  let prices = inputPrices;
  if (!prices || prices.length === 0) {
    const latestResponse = await getLatestPricesData();
    prices = latestResponse.data;
  }

  const priceMap = new Map<string, GoldPriceItem>();
  for (const p of prices) {
    priceMap.set(p.symbol, p);
  }

  const activeAlerts = await prisma.priceAlert.findMany({
    where: { isActive: true },
    include: {
      user: {
        select: { id: true, email: true, name: true },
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

    let shouldTrigger = false;
    let triggerDescription = '';

    if (condition === 'ABOVE' && currentCheckPrice >= alert.targetPrice) {
      shouldTrigger = true;
      triggerDescription = `${currentPriceItem.name} (${alert.symbol}) đạt ${currentCheckPrice.toFixed(
        2
      )} tr/lượng (vượt ngưỡng ≥ ${alert.targetPrice.toFixed(2)} tr).`;
    } else if (condition === 'BELOW' && currentCheckPrice <= alert.targetPrice) {
      shouldTrigger = true;
      triggerDescription = `${currentPriceItem.name} (${alert.symbol}) giảm về ${currentCheckPrice.toFixed(
        2
      )} tr/lượng (chạm ngưỡng ≤ ${alert.targetPrice.toFixed(2)} tr).`;
    } else if (condition === 'PERCENT_UP') {
      const base = alert.baselinePrice ?? alert.targetPrice;
      const pctLimit = alert.percentThreshold ?? 0;
      if (base > 0 && pctLimit > 0) {
        const changePct = ((currentCheckPrice - base) / base) * 100;
        if (changePct >= pctLimit) {
          shouldTrigger = true;
          triggerDescription = `${currentPriceItem.name} (${alert.symbol}) tăng +${changePct.toFixed(
            2
          )}% lên ${currentCheckPrice.toFixed(2)} tr (ngưỡng +${pctLimit}% từ mốc ${base.toFixed(2)} tr).`;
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
          )}% về ${currentCheckPrice.toFixed(2)} tr (ngưỡng -${pctLimit}% từ mốc ${base.toFixed(2)} tr).`;
        }
      }
    }

    if (shouldTrigger) {
      try {
        const dispatchResult = await sendPriceAlertEmail(
          {
            email: alert.user.email,
            name: alert.user.name,
            symbol: alert.symbol,
            symbolName: currentPriceItem.name,
            condition,
            targetPrice: alert.targetPrice,
            percentThreshold: alert.percentThreshold,
            baselinePrice: alert.baselinePrice,
            currentPrice: currentCheckPrice,
            triggeredAt: now,
          },
          options?.transporter
        );

        const isPercentAlert = condition === 'PERCENT_UP' || condition === 'PERCENT_DOWN';
        const notifTitle = `Cảnh báo giá ${alert.symbol}: ${currentCheckPrice.toFixed(2)} tr/lượng`;

        if (dispatchResult.success) {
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
                sentToEmail: alert.user.email,
                status: 'SUCCESS',
                message: triggerDescription,
              },
            }),
            prisma.notification.create({
              data: {
                userId: alert.user.id,
                alertId: alert.id,
                title: notifTitle,
                message: triggerDescription,
                type: 'PRICE_ALERT',
                isRead: false,
              },
            }),
          ]);

          triggeredAlertIds.push(alert.id);
        } else {
          // Email thất bại: ghi log FAILED và vẫn lưu In-App Notification để user không bỏ lỡ biến động,
          // nhưng KHÔNG khóa cooldown email để phiên sau thử gửi lại.
          await prisma.$transaction([
            prisma.alertLog.create({
              data: {
                alertId: alert.id,
                sentPrice: currentCheckPrice,
                sentToEmail: alert.user.email,
                status: 'FAILED',
                message:
                  dispatchResult.error ||
                  `Gửi email thất bại cho cảnh báo ${alert.condition} ${alert.symbol}`,
              },
            }),
            prisma.notification.create({
              data: {
                userId: alert.user.id,
                alertId: alert.id,
                title: notifTitle,
                message: `${triggerDescription} (Lưu ý: gửi Email tạm thời thất bại)`,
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
