import type { Metadata } from 'next';
import {
  getAnalyticsHistory,
  getBrandComparisonData,
  getMarketInsights,
} from '@/lib/analytics-service';
import { fetchWorldGoldSnapshot } from '@/lib/world-gold-service';
import { fetchWorldCoffeeSnapshot } from '@/lib/world-coffee-service';
import {
  DEFAULT_FALLBACK_COFFEE_VN_AVG,
  DEFAULT_FALLBACK_SJC_SELL,
  isCoffeeSymbol,
} from '@/lib/market-constants';
import { isValidGoldSymbol } from '@/lib/validators';
import { AnalyticsDashboard } from '@/components/analytics-dashboard';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Phân Tích Thị Trường Vàng & Cà Phê Chuyên Sâu',
  description:
    'Phân tích lịch sử giá vàng (SJC, DOJI, PNJ, BTMC) và giá cà phê (Tây Nguyên, Robusta London, Arabica New York) từ 7 ngày đến 1 năm, so sánh đa nguồn và phát hiện biến động bất thường.',
};

interface AnalyticsPageProps {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}

export default async function AnalyticsPage({ searchParams }: AnalyticsPageProps) {
  const params = searchParams ? await searchParams : {};
  const rawAsset = Array.isArray(params.asset) ? params.asset[0] : params.asset;
  const rawSymbol = Array.isArray(params.symbol) ? params.symbol[0] : params.symbol;

  const requestedSymbol =
    rawSymbol && isValidGoldSymbol(rawSymbol.trim().toUpperCase())
      ? rawSymbol.trim().toUpperCase()
      : null;

  const isCoffeeMode =
    rawAsset?.toLowerCase() === 'coffee' ||
    (requestedSymbol !== null && isCoffeeSymbol(requestedSymbol));

  const defaultSymbol = requestedSymbol ?? (isCoffeeMode ? 'COFFEE_VN_AVG' : 'SJC_1L');
  const defaultCompareSymbols = isCoffeeMode
    ? ['COFFEE_DAK_LAK', 'COFFEE_DAK_NONG', 'COFFEE_GIA_LAI', 'COFFEE_LAM_DONG']
    : ['SJC_1L', 'DOJI_HN', 'PNJ_24K', 'BTMC_SJC'];

  const [initialHistory, initialComparison, initialInsights] = await Promise.all([
    getAnalyticsHistory(defaultSymbol, '30d'),
    getBrandComparisonData(defaultCompareSymbols, '30d'),
    getMarketInsights(defaultSymbol),
  ]);

  const sjcPrice = !isCoffeeMode
    ? initialComparison.brands.find((b) => b.symbol === 'SJC_1L')?.sellPrice ??
      initialHistory.summary.latestSell ??
      DEFAULT_FALLBACK_SJC_SELL
    : DEFAULT_FALLBACK_SJC_SELL;

  const coffeeAvg = isCoffeeMode
    ? initialHistory.summary.latestSell || DEFAULT_FALLBACK_COFFEE_VN_AVG
    : DEFAULT_FALLBACK_COFFEE_VN_AVG;

  const [initialWorldGold, initialWorldCoffee] = await Promise.all([
    fetchWorldGoldSnapshot(sjcPrice).catch(() => null),
    fetchWorldCoffeeSnapshot(coffeeAvg).catch(() => null),
  ]);

  return (
    <AnalyticsDashboard
      initialAsset={isCoffeeMode ? 'COFFEE' : 'GOLD'}
      initialHistory={initialHistory}
      initialComparison={initialComparison}
      initialInsights={initialInsights}
      initialWorldGold={initialWorldGold}
      initialWorldCoffee={initialWorldCoffee}
    />
  );
}
