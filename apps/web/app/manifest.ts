import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'GoldPulse — Thị Trường Giá Vàng & Chính Sách',
    short_name: 'GoldPulse',
    description:
      'Theo dõi giá vàng SJC, DOJI, PNJ trực tiếp 24/7, quy đổi XAU/USD và dự báo xu hướng AI.',
    start_url: '/',
    display: 'standalone',
    background_color: '#F8FAFC',
    theme_color: '#F59E0B',
    lang: 'vi',
  };
}
