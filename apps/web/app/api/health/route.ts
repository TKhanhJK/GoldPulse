import { NextResponse } from 'next/server';
import { prisma } from '@goldpulse/database';
import { getActiveSubscriberCount } from '@/lib/realtime-service';
import { getCrawlerHealthSummary } from '@/lib/crawler-health-alert';

export const dynamic = 'force-dynamic';

export async function GET() {
  const startedAt = Date.now();
  try {
    const [priceCount, newsCount, crawlerHealth] = await Promise.all([
      prisma.goldPrice.count(),
      prisma.news.count(),
      getCrawlerHealthSummary(),
    ]);

    return NextResponse.json(
      {
        status: 'ok',
        database: 'up',
        latencyMs: Date.now() - startedAt,
        uptimeSeconds: Math.round(process.uptime()),
        activeSseSubscribers: getActiveSubscriberCount(),
        records: {
          goldPrices: priceCount,
          news: newsCount,
        },
        crawlerHealth,
        timestamp: new Date().toISOString(),
      },
      {
        status: 200,
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    );
  } catch (error) {
    console.error('[HEALTH CHECK ERROR]', error);
    return NextResponse.json(
      {
        status: 'degraded',
        database: 'down',
        latencyMs: Date.now() - startedAt,
        uptimeSeconds: Math.round(process.uptime()),
        activeSseSubscribers: getActiveSubscriberCount(),
        timestamp: new Date().toISOString(),
      },
      {
        status: 503,
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    );
  }
}
