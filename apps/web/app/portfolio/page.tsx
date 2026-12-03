import type { Metadata } from 'next';
import { getLatestPricesData } from '@/lib/api-services';
import { getLatestCoffeePricesData } from '@/lib/coffee-service';
import { fetchUsdVndRate } from '@/lib/world-gold-service';
import { PortfolioDashboard } from '@/components/portfolio-dashboard';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Danh Mục Tài Sản (Vàng & Cà Phê) & Công Cụ Quy Đổi Nhanh',
  description:
    'Theo dõi danh mục nắm giữ Vàng và Cà phê, tính lãi/lỗ tạm tính theo giá thị trường thực tế và quy đổi nhanh lượng, chỉ, gram, oz, kg, tạ, tấn, bao 60kg.',
};

interface PortfolioPageProps {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}

export default async function PortfolioPage({ searchParams }: PortfolioPageProps) {
  const params = searchParams ? await searchParams : {};
  const rawTab = Array.isArray(params.tab) ? params.tab[0] : params.tab;
  const initialTab = rawTab === 'converter' ? 'converter' : 'holdings';

  const [latestGold, latestCoffee, fx] = await Promise.all([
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

  return (
    <PortfolioDashboard
      goldPrices={latestGold.data}
      coffeePrices={latestCoffee.data}
      usdVndRate={fx.rate}
      initialTab={initialTab}
    />
  );
}
