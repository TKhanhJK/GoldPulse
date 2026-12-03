import type { Metadata } from 'next';
import { getLatestCoffeePricesData } from '@/lib/coffee-service';
import { fetchWorldCoffeeSnapshot } from '@/lib/world-coffee-service';
import { getLatestPricesData, getNewsData } from '@/lib/api-services';
import {
  DEFAULT_FALLBACK_COFFEE_VN_AVG,
  DEFAULT_REFERENCE_ARABICA_USC_LB,
  DEFAULT_REFERENCE_ROBUSTA_USD_TON,
} from '@/lib/market-constants';
import { CoffeeDashboardShell } from '@/components/coffee-dashboard-shell';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Giá Cà Phê Hôm Nay (Tây Nguyên & Sàn London / New York)',
  description:
    'Cập nhật giá cà phê Đắk Lắk, Đắk Nông, Gia Lai, Lâm Đồng (VNĐ/kg), kỳ hạn Robusta London, Arabica New York quy đổi VNĐ/kg, phân tích xu hướng và tin tức ngành cà phê.',
};

export default async function CoffeePage() {
  const [latestCoffee, latestGold, coffeeNews] = await Promise.all([
    getLatestCoffeePricesData(),
    getLatestPricesData().catch(() => ({ data: [], updatedAt: new Date().toISOString(), success: true })),
    getNewsData(1, 6, { category: 'COFFEE' }),
  ]);

  const vnAvg =
    latestCoffee.data.find((p) => p.symbol === 'COFFEE_VN_AVG')?.price ??
    latestCoffee.data.find((p) => p.unit === 'VND_PER_KG')?.price ??
    DEFAULT_FALLBACK_COFFEE_VN_AVG;
  const dbRobusta =
    latestCoffee.data.find((p) => p.symbol === 'COFFEE_ROBUSTA_LONDON')?.price ??
    DEFAULT_REFERENCE_ROBUSTA_USD_TON;
  const dbArabica =
    latestCoffee.data.find((p) => p.symbol === 'COFFEE_ARABICA_NY')?.price ??
    DEFAULT_REFERENCE_ARABICA_USC_LB;

  let worldCoffee = null;
  try {
    worldCoffee = await fetchWorldCoffeeSnapshot(vnAvg, {
      fallbackRobusta: dbRobusta,
      fallbackArabica: dbArabica,
    });
  } catch {
    worldCoffee = null;
  }

  return (
    <CoffeeDashboardShell
      initialPrices={latestCoffee.data}
      initialWorldCoffee={worldCoffee}
      initialNews={coffeeNews}
      updatedAt={latestCoffee.updatedAt}
      goldPrices={latestGold.data}
    />
  );
}
