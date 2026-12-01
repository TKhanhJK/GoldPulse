import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'GoldPulse — Thị Trường Giá Vàng & Chính Sách',
    short_name: 'GoldPulse',
    description:
      'Theo dõi giá vàng SJC, DOJI, PNJ trực tiếp 24/7, quy đổi XAU/USD và dự báo xu hướng AI.',
    start_url: '/',
    display: 'standalone',
    background_color: '#0B1628',
    theme_color: '#F59E0B',
    lang: 'vi',
    icons: [
      {
        src: '/images/goldpulse-mark.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
    ],
  };
}
