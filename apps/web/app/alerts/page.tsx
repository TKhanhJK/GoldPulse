import type { Metadata } from 'next';
import { getLatestPricesData } from '@/lib/api-services';
import { SmartAlertsPage } from '@/components/smart-alerts-page';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Cảnh Báo Giá Vàng Thông Minh',
  description:
    'Quản lý quy tắc cảnh báo giá vàng theo mức giá mục tiêu hoặc phần trăm biến động (%), nhận thông báo In-App và Email tự động.',
};

export default async function AlertsPage() {
  const latest = await getLatestPricesData();
  return <SmartAlertsPage initialPrices={latest.data} />;
}
