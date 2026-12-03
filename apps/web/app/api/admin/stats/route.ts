import { prisma } from '@goldpulse/database';
import { adminJsonResponse, verifyAdminRequest } from '@/lib/admin-auth';
import { AdminSystemStats } from '@goldpulse/types';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await verifyAdminRequest(request);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const [
      totalUsers,
      totalAlerts,
      activeAlerts,
      totalCrawls,
      successfulCrawls,
      totalNews,
      totalPriceRecords,
      totalCoffeePriceRecords,
      totalAlertLogs,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.priceAlert.count(),
      prisma.priceAlert.count({ where: { isActive: true } }),
      prisma.crawlLog.count(),
      prisma.crawlLog.count({ where: { status: 'SUCCESS' } }),
      prisma.news.count(),
      prisma.goldPrice.count(),
      prisma.coffeePrice.count(),
      prisma.alertLog.count(),
    ]);

    const stats: AdminSystemStats = {
      totalUsers,
      totalAlerts,
      activeAlerts,
      totalCrawls,
      successfulCrawls,
      totalNews,
      totalPriceRecords,
      totalCoffeePriceRecords,
      totalAlertLogs,
    };

    return adminJsonResponse({
      success: true,
      stats,
    });
  } catch (error) {
    console.error('[ADMIN STATS ERROR]', error);
    return adminJsonResponse(
      { success: false, error: 'Không thể tải số liệu thống kê hệ thống' },
      { status: 500 }
    );
  }
}
