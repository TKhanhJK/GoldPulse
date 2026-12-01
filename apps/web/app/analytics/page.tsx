import type { Metadata } from 'next';
import {
  getAnalyticsHistory,
  getBrandComparisonData,
  getMarketInsights,
} from '@/lib/analytics-service';
import { fetchWorldGoldSnapshot } from '@/lib/world-gold-service';
import { DEFAULT_FALLBACK_SJC_SELL } from '@/lib/market-constants';
import { AnalyticsDashboard } from '@/components/analytics-dashboard';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Phân Tích Thị Trường Vàng Chuyên Sâu',
  description:
    'Phân tích lịch sử giá vàng 7 ngày đến 1 năm, so sánh đa thương hiệu SJC, DOJI, PNJ, Bảo Tín Minh Châu, quy đổi vàng thế giới XAU/USD và phát hiện biến động bất thường.',
};

export default async function AnalyticsPage() {
  const [initialHistory, initialComparison, initialInsights] = await Promise.all([
    getAnalyticsHistory('SJC_1L', '30d'),
    getBrandComparisonData(['SJC_1L', 'DOJI_HN', 'PNJ_24K', 'BTMC_SJC'], '30d'),
    getMarketInsights('SJC_1L'),
  ]);

  const sjcPrice =
    initialComparison.brands.find((b) => b.symbol === 'SJC_1L')?.sellPrice ??
    initialHistory.summary.latestSell ??
    DEFAULT_FALLBACK_SJC_SELL;

  let initialWorldGold = null;
  try {
    initialWorldGold = await fetchWorldGoldSnapshot(sjcPrice);
  } catch {
    initialWorldGold = null;
  }

  return (
    <AnalyticsDashboard
      initialHistory={initialHistory}
      initialComparison={initialComparison}
      initialInsights={initialInsights}
      initialWorldGold={initialWorldGold}
    />
  );
}
