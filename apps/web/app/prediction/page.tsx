import type { Metadata } from 'next';
import { getAiPredictionData } from '@/lib/prediction';
import { AiPredictionDashboard } from '@/components/ai-prediction-dashboard';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Dự Báo Giá Vàng AI (7 / 14 / 30 Ngày)',
  description:
    'Mô hình dự báo giá vàng SJC, DOJI, PNJ, BTMC và XAU/USD bằng Damped Holt Linear kèm kiểm định Walk-Forward (MAE, RMSE, MAPE) và phân tích yếu tố rủi ro.',
};

export default async function PredictionPage() {
  const initialPrediction = await getAiPredictionData('SJC_1L', 7);
  return <AiPredictionDashboard initialPrediction={initialPrediction} />;
}
