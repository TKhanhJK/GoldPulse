import type { Metadata } from 'next';
import { getLatestPricesData } from '@/lib/api-services';
import { getLatestCoffeePricesData } from '@/lib/coffee-service';
import { SmartAlertsPage } from '@/components/smart-alerts-page';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Cảnh Báo Giá Vàng & Cà Phê Thông Minh',
  description:
    'Quản lý quy tắc cảnh báo giá vàng (triệu VNĐ/lượng) và giá cà phê (VNĐ/kg, USD/tấn, USc/lb) theo mức giá mục tiêu hoặc phần trăm biến động (%), nhận thông báo In-App và Email tự động.',
};

export default async function AlertsPage() {
  const [latestGold, latestCoffee] = await Promise.all([
    getLatestPricesData(),
    getLatestCoffeePricesData().catch(() => ({
      success: true,
      updatedAt: new Date().toISOString(),
      data: [],
    })),
  ]);

  return (
    <SmartAlertsPage
      initialPrices={latestGold.data}
      initialCoffeePrices={latestCoffee.data}
    />
  );
}
