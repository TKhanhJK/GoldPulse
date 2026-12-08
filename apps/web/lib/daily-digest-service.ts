import { prisma } from '@goldpulse/database';
import { getLatestPricesData } from './api-services';
import { getLatestCoffeePricesData } from './coffee-service';
import { fetchWorldGoldSnapshot } from './world-gold-service';
import { DEFAULT_FALLBACK_SJC_SELL } from './market-constants';
import { MailTransporterLike, sendDailyDigestEmail } from './email-service';
import { generateDailyAiBriefing } from './news-intelligence';
import {
  DailyDigestMarketRow,
  DailyDigestPayload,
  formatDailyDigestTelegramMessage,
  isValidTelegramChatId,
  sendTelegramMessage,
} from './telegram-service';

export interface DailyDigestDispatchResult {
  sessionLabel: 'MORNING' | 'EVENING';
  totalSubscribers: number;
  emailsSent: number;
  telegramsSent: number;
  failedCount: number;
  generatedAt: string;
}

export function resolveDigestSessionLabel(date = new Date()): 'MORNING' | 'EVENING' {
  // Giờ Việt Nam (UTC+7): trước 13:00 coi là bản tin đầu ngày, từ 13:00 trở đi là tổng kết cuối ngày
  const vnHour = (date.getUTCHours() + 7) % 24;
  return vnHour < 13 ? 'MORNING' : 'EVENING';
}

/**
 * Tổng hợp nhanh bảng giá Vàng & Cà phê mới nhất để gửi Bản tin hàng ngày (08:30 / 17:00)
 */
export async function buildDailyMarketDigestSnapshot(
  sessionLabel?: 'MORNING' | 'EVENING'
): Promise<DailyDigestPayload> {
  const now = new Date();
  const resolvedSession = sessionLabel || resolveDigestSessionLabel(now);

  const [goldRes, coffeeRes] = await Promise.all([
    getLatestPricesData().catch(() => ({ data: [], updatedAt: now.toISOString(), success: true })),
    getLatestCoffeePricesData().catch(() => ({
      data: [],
      updatedAt: now.toISOString(),
      success: true,
    })),
  ]);

  const goldRows: DailyDigestMarketRow[] = [];
  const featuredGoldSymbols = ['SJC_1L', 'SJC_NHAN', 'DOJI_HN', 'PNJ_24K'];
  for (const sym of featuredGoldSymbols) {
    const item = goldRes.data.find((p) => p.symbol === sym);
    if (!item) continue;
    const deltaSign = item.deltaSell > 0 ? '+' : '';
    goldRows.push({
      label: item.name,
      valueText: `${item.buyPrice.toFixed(2)} – ${item.sellPrice.toFixed(2)} tr/lượng`,
      deltaText:
        item.deltaSell !== 0 ? `${deltaSign}${item.deltaSell.toFixed(2)} tr` : undefined,
    });
  }

  const coffeeRows: DailyDigestMarketRow[] = [];
  const featuredCoffeeSymbols = [
    'COFFEE_VN_AVG',
    'COFFEE_DAK_LAK',
    'COFFEE_ROBUSTA_LONDON',
    'COFFEE_ARABICA_NY',
  ];
  for (const sym of featuredCoffeeSymbols) {
    const item = coffeeRes.data.find((c) => c.symbol === sym);
    if (!item) continue;
    const valueText =
      item.unit === 'VND_PER_KG'
        ? `${Math.round(item.price).toLocaleString('vi-VN')} đ/kg`
        : item.unit === 'USD_PER_TON'
        ? `$${Math.round(item.price).toLocaleString('en-US')}/tấn`
        : `${item.price.toFixed(2)} USc/lb`;
    const deltaSign = item.delta > 0 ? '+' : '';
    const deltaText =
      item.delta !== 0
        ? item.unit === 'VND_PER_KG'
          ? `${deltaSign}${Math.round(item.delta).toLocaleString('vi-VN')} đ`
          : `${deltaSign}${item.delta.toFixed(1)}`
        : undefined;
    coffeeRows.push({
      label: item.name,
      valueText,
      deltaText,
    });
  }

  const sjcSell =
    goldRes.data.find((p) => p.symbol === 'SJC_1L')?.sellPrice ?? DEFAULT_FALLBACK_SJC_SELL;
  let worldSummary: string | undefined;
  try {
    const world = await fetchWorldGoldSnapshot(sjcSell);
    if (world) {
      worldSummary = `Vàng thế giới XAU/USD: $${world.xauUsdPrice.toFixed(1)}/oz (~${world.convertedVndPerTael.toFixed(
        2
      )} tr/lượng, chênh lệch SJC ${world.premiumVnd >= 0 ? '+' : ''}${world.premiumVnd.toFixed(
        2
      )} tr/lượng).`;
    }
  } catch {
    worldSummary = undefined;
  }

  const basePayload: Omit<DailyDigestPayload, 'aiBriefing'> = {
    sessionLabel: resolvedSession,
    generatedAt: now,
    goldRows,
    coffeeRows,
    worldSummary,
  };

  let aiBriefing: string | undefined;
  try {
    aiBriefing = await generateDailyAiBriefing(basePayload);
  } catch {
    aiBriefing = undefined;
  }

  return {
    ...basePayload,
    aiBriefing,
  };
}

/**
 * Gửi Bản tin thị trường hàng ngày qua Email, Telegram (nếu user bật) và In-App Notification
 */
export async function dispatchDailyMarketDigest(options?: {
  transporter?: MailTransporterLike;
  sessionLabel?: 'MORNING' | 'EVENING';
}): Promise<DailyDigestDispatchResult> {
  const snapshot = await buildDailyMarketDigestSnapshot(options?.sessionLabel);
  const subscribers = await prisma.user.findMany({
    where: { dailyDigestEnabled: true },
    select: {
      id: true,
      email: true,
      name: true,
      telegramChatId: true,
      telegramEnabled: true,
    },
  });

  let emailsSent = 0;
  let telegramsSent = 0;
  let failedCount = 0;

  const tgText = formatDailyDigestTelegramMessage(snapshot);
  const notifTitle =
    snapshot.sessionLabel === 'MORNING'
      ? 'Bản tin thị trường đầu ngày (08:30)'
      : 'Tổng kết thị trường cuối ngày (17:00)';
  const notifSummary = [
    snapshot.goldRows[0] ? `${snapshot.goldRows[0].label}: ${snapshot.goldRows[0].valueText}` : null,
    snapshot.coffeeRows[0]
      ? `${snapshot.coffeeRows[0].label}: ${snapshot.coffeeRows[0].valueText}`
      : null,
  ]
    .filter(Boolean)
    .join(' | ');

  for (const user of subscribers) {
    let anySuccess = false;

    const emailRes = await sendDailyDigestEmail(
      {
        email: user.email,
        name: user.name,
        digest: snapshot,
      },
      options?.transporter
    );
    if (emailRes.success) {
      emailsSent += 1;
      anySuccess = true;
    }

    if (user.telegramEnabled && user.telegramChatId && isValidTelegramChatId(user.telegramChatId)) {
      const tgRes = await sendTelegramMessage({
        chatId: user.telegramChatId,
        text: tgText,
      });
      if (tgRes.success) {
        telegramsSent += 1;
        anySuccess = true;
      }
    }

    if (anySuccess) {
      await prisma.notification
        .create({
          data: {
            userId: user.id,
            title: notifTitle,
            message: notifSummary || snapshot.worldSummary || 'Cập nhật bản tin thị trường mới nhất.',
            type: 'SYSTEM',
            isRead: false,
          },
        })
        .catch(() => {
          // Không chặn lô gửi nếu lỗi ghi notification đơn lẻ
        });
    } else {
      failedCount += 1;
    }
  }

  return {
    sessionLabel: snapshot.sessionLabel,
    totalSubscribers: subscribers.length,
    emailsSent,
    telegramsSent,
    failedCount,
    generatedAt: snapshot.generatedAt.toISOString(),
  };
}
