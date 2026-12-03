import type { Metadata } from 'next';
import { getAiPredictionData, normalizePredictionHorizon } from '@/lib/prediction';
import { isValidGoldSymbol } from '@/lib/validators';
import { AiPredictionDashboard } from '@/components/ai-prediction-dashboard';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Dự Báo Giá Vàng & Cà Phê AI (7 / 14 / 30 Ngày)',
  description:
    'Mô hình dự báo giá vàng (SJC, DOJI, PNJ, BTMC, XAU/USD) và giá cà phê (Tây Nguyên, Robusta London, Arabica New York) bằng Damped Holt Linear kèm kiểm định Walk-Forward.',
};

interface PredictionPageProps {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}

export default async function PredictionPage({ searchParams }: PredictionPageProps) {
  const params = searchParams ? await searchParams : {};
  const rawSymbol = Array.isArray(params.symbol) ? params.symbol[0] : params.symbol;
  const rawDays = Array.isArray(params.days) ? params.days[0] : params.days;

  const symbol =
    rawSymbol && isValidGoldSymbol(rawSymbol.trim().toUpperCase())
      ? rawSymbol.trim().toUpperCase()
      : 'SJC_1L';
  const days = normalizePredictionHorizon(rawDays);

  const initialPrediction = await getAiPredictionData(symbol, days);
  return <AiPredictionDashboard initialPrediction={initialPrediction} />;
}
