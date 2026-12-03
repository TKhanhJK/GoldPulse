import { prisma } from '@goldpulse/database';
import type { PortfolioSummary } from '@goldpulse/types';
import { getLatestPricesData } from './api-services';
import { getLatestCoffeePricesData } from './coffee-service';
import { fetchUsdVndRate } from './world-gold-service';
import { evaluatePortfolioHoldings } from './portfolio-math';

export * from './portfolio-math';

export const MAX_HOLDINGS_PER_USER = 50;

/**
 * Truy vấn danh mục tài sản của người dùng từ Database và định giá trực tiếp
 * theo giá thị trường Vàng (giá mua vào) + Cà phê (Tây Nguyên & ICE) + tỷ giá USD/VND.
 */
export async function getUserPortfolioSummary(userId: string): Promise<PortfolioSummary> {
  const [rows, latestGold, latestCoffee, fx] = await Promise.all([
    prisma.portfolioHolding.findMany({
      where: { userId },
      orderBy: [{ boughtAt: 'desc' }, { createdAt: 'desc' }],
    }),
    getLatestPricesData().catch(() => ({
      success: true,
      updatedAt: new Date().toISOString(),
      data: [],
    })),
    getLatestCoffeePricesData().catch(() => ({
      success: true,
      updatedAt: new Date().toISOString(),
      data: [],
    })),
    fetchUsdVndRate().catch(() => ({ rate: 25400, isLive: false })),
  ]);

  return evaluatePortfolioHoldings(rows, {
    goldPrices: latestGold.data,
    coffeePrices: latestCoffee.data,
    usdVndRate: fx.rate,
    updatedAt: new Date().toISOString(),
  });
}
