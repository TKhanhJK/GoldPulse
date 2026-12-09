import { prisma } from '@goldpulse/database';
import {
  escapeTelegramHtml,
  isValidTelegramChatId,
  sendTelegramMessage,
} from './telegram-service';

export const CONSECUTIVE_FAILURE_THRESHOLD = 3;
export const CRAWLER_ALERT_COOLDOWN_HOURS = 6;

export interface FailingCrawlerSource {
  source: string;
  consecutiveFailures: number;
  lastError: string | null;
  lastAttemptAt: string;
}

export interface CrawlerHealthSummary {
  threshold: number;
  totalSources: number;
  healthySources: number;
  failingSources: FailingCrawlerSource[];
}

export interface CrawlerAlertEvaluationResult {
  failingSources: FailingCrawlerSource[];
  alertsSent: number;
  telegramSent: number;
  skippedByCooldown: string[];
}

/**
 * Thống kê tình trạng sức khỏe từng nguồn crawler dựa trên lịch sử CrawlLog gần nhất.
 * Đếm số lần FAILED liên tiếp tính từ phiên chạy mới nhất của từng nguồn.
 */
export async function getCrawlerHealthSummary(options?: {
  threshold?: number;
  sources?: string[];
}): Promise<CrawlerHealthSummary> {
  const threshold = Math.max(1, options?.threshold ?? CONSECUTIVE_FAILURE_THRESHOLD);
  const sourceFilter =
    options?.sources && options.sources.length > 0
      ? new Set(options.sources.map((s) => s.toUpperCase()))
      : null;

  const recentLogs = await prisma.crawlLog.findMany({
    orderBy: { createdAt: 'desc' },
    take: 200,
    select: {
      source: true,
      status: true,
      error: true,
      createdAt: true,
    },
  });

  const grouped = new Map<
    string,
    Array<{ status: string; error: string | null; createdAt: Date }>
  >();

  for (const log of recentLogs) {
    const key = log.source.toUpperCase();
    if (sourceFilter && !sourceFilter.has(key)) continue;
    const list = grouped.get(key) ?? [];
    list.push({ status: log.status, error: log.error, createdAt: log.createdAt });
    grouped.set(key, list);
  }

  const failingSources: FailingCrawlerSource[] = [];

  for (const [source, logs] of grouped.entries()) {
    let consecutiveFailures = 0;
    for (const entry of logs) {
      if (entry.status === 'FAILED') {
        consecutiveFailures += 1;
      } else {
        break;
      }
    }

    if (consecutiveFailures >= threshold) {
      failingSources.push({
        source,
        consecutiveFailures,
        lastError: logs[0]?.error ?? null,
        lastAttemptAt: logs[0]?.createdAt.toISOString() ?? new Date().toISOString(),
      });
    }
  }

  failingSources.sort((a, b) => b.consecutiveFailures - a.consecutiveFailures);

  const totalSources = grouped.size;
  return {
    threshold,
    totalSources,
    healthySources: Math.max(0, totalSources - failingSources.length),
    failingSources,
  };
}

/**
 * Đánh giá các nguồn crawler lỗi liên tiếp >= ngưỡng và gửi cảnh báo cho Admin
 * qua In-App Notification + Telegram (có cơ chế cooldown chống spam).
 */
export async function evaluateCrawlerHealthAndAlert(options?: {
  threshold?: number;
  cooldownHours?: number;
  sources?: string[];
}): Promise<CrawlerAlertEvaluationResult> {
  const threshold = Math.max(1, options?.threshold ?? CONSECUTIVE_FAILURE_THRESHOLD);
  const cooldownHours = Math.max(0, options?.cooldownHours ?? CRAWLER_ALERT_COOLDOWN_HOURS);
  const summary = await getCrawlerHealthSummary({
    threshold,
    sources: options?.sources,
  });

  if (summary.failingSources.length === 0) {
    return {
      failingSources: [],
      alertsSent: 0,
      telegramSent: 0,
      skippedByCooldown: [],
    };
  }

  const admins = await prisma.user.findMany({
    where: { role: 'ADMIN' },
    select: {
      id: true,
      email: true,
      name: true,
      telegramChatId: true,
      telegramEnabled: true,
    },
  });

  if (admins.length === 0) {
    return {
      failingSources: summary.failingSources,
      alertsSent: 0,
      telegramSent: 0,
      skippedByCooldown: [],
    };
  }

  const cooldownCutoff = new Date(Date.now() - cooldownHours * 60 * 60 * 1000);
  let alertsSent = 0;
  let telegramSent = 0;
  const skippedByCooldown: string[] = [];

  for (const failing of summary.failingSources) {
    const alertTitle = `[Crawler Alert] Nguồn ${failing.source} lỗi ${failing.consecutiveFailures} phiên liên tiếp`;
    const titlePrefix = `[Crawler Alert] Nguồn ${failing.source} `;

    if (cooldownHours > 0) {
      const recentNotif = await prisma.notification.findFirst({
        where: {
          type: 'SYSTEM',
          title: { startsWith: titlePrefix },
          createdAt: { gte: cooldownCutoff },
        },
        select: { id: true },
      });

      if (recentNotif) {
        skippedByCooldown.push(failing.source);
        continue;
      }
    }

    const errorDetail = failing.lastError ? failing.lastError.slice(0, 280) : 'Không rõ chi tiết lỗi';
    const message = `Nguồn dữ liệu ${failing.source} đã thất bại ${failing.consecutiveFailures} lần liên tiếp (lần cuối: ${failing.lastAttemptAt}). Chi tiết: ${errorDetail}`;

    for (const admin of admins) {
      await prisma.notification.create({
        data: {
          userId: admin.id,
          type: 'SYSTEM',
          title: alertTitle,
          message,
        },
      });
      alertsSent += 1;

      if (admin.telegramEnabled && isValidTelegramChatId(admin.telegramChatId)) {
        const tgText = [
          `🚨 <b>GOLDPULSE — CẢNH BÁO VẬN HÀNH CRAWLER</b>`,
          '',
          `Nguồn: <b>${escapeTelegramHtml(failing.source)}</b>`,
          `Số phiên lỗi liên tiếp: <b>${failing.consecutiveFailures}</b>`,
          `Lỗi gần nhất: <code>${escapeTelegramHtml(errorDetail)}</code>`,
          `Thời điểm: <i>${escapeTelegramHtml(failing.lastAttemptAt)}</i>`,
        ].join('\n');

        const tgResult = await sendTelegramMessage({
          chatId: admin.telegramChatId,
          text: tgText,
        });
        if (tgResult.success) {
          telegramSent += 1;
        }
      }
    }
  }

  return {
    failingSources: summary.failingSources,
    alertsSent,
    telegramSent,
    skippedByCooldown,
  };
}
