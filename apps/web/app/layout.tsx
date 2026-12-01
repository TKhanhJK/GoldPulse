import type { Metadata, Viewport } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { Coins } from 'lucide-react';
import { GlobalChatboxMount } from '@/components/global-chatbox-mount';

const inter = Inter({
  subsets: ['latin', 'vietnamese'],
  display: 'swap',
  variable: '--font-inter',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin', 'vietnamese'],
  display: 'swap',
  variable: '--font-jetbrains',
});

const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

export const viewport: Viewport = {
  themeColor: '#F59E0B',
  width: 'device-width',
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: {
    default: 'GoldPulse — Nền tảng Theo dõi Giá vàng & Tin tức Chính sách Việt Nam',
    template: '%s | GoldPulse',
  },
  description:
    'Cập nhật trực tiếp giá vàng SJC, DOJI, PNJ, vàng thế giới XAU/USD quy đổi, dự báo xu hướng AI, cảnh báo giá qua Email và trung tâm tin tức chính sách từ Ngân hàng Nhà nước.',
  keywords: [
    'giá vàng hôm nay',
    'giá vàng SJC',
    'giá vàng DOJI',
    'giá vàng PNJ',
    'vàng thế giới XAU/USD',
    'dự báo giá vàng AI',
    'cảnh báo giá vàng',
    'GoldPulse',
  ],
  authors: [{ name: 'GoldPulse Fintech Intelligence' }],
  alternates: {
    canonical: '/',
  },
  openGraph: {
    type: 'website',
    locale: 'vi_VN',
    url: '/',
    siteName: 'GoldPulse',
    title: 'GoldPulse — Theo dõi Giá vàng Thời gian thực & Dự báo AI',
    description:
      'Bảng giá vàng SJC, DOJI, PNJ trực tiếp 24/7, so sánh chênh lệch vàng thế giới XAU/USD, biểu đồ biến động và cảnh báo giá tức thời.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'GoldPulse — Theo dõi Giá vàng Thời gian thực',
    description:
      'Cập nhật giá vàng SJC, DOJI, PNJ trực tiếp, quy đổi XAU/USD và dự báo xu hướng định lượng AI.',
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <body className="min-h-screen flex flex-col bg-slate-50 text-slate-900 font-sans antialiased selection:bg-amber-100 selection:text-amber-900">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-xl focus:bg-slate-900 focus:text-amber-400 focus:text-xs focus:font-bold focus:shadow-lg"
        >
          Chuyển đến nội dung chính
        </a>
        {/* Main App Content (mỗi route tự quản lý Header chuyên biệt tránh trùng lặp) */}
        <div className="flex-1 flex flex-col">
          {children}
        </div>

        {/* Footer */}
        <footer className="bg-white border-t border-slate-200 py-8 text-xs text-slate-500">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center space-x-2">
              <Coins className="w-4 h-4 text-amber-500" />
              <span className="font-semibold text-slate-700">GoldPulse</span>
              <span>— Nền tảng Theo dõi Giá vàng & Tin tức Chính sách Việt Nam</span>
            </div>
            <div className="text-slate-400 text-center sm:text-right">
              Dữ liệu chỉ mang tính tham khảo, không phải khuyến nghị đầu tư tài chính.
            </div>
          </div>
        </footer>

        {/* Trợ lý AI Tài chính nổi toàn cục trên toàn bộ hệ thống */}
        <GlobalChatboxMount />
      </body>
    </html>
  );
}
