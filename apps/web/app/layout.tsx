import type { Metadata, Viewport } from 'next';
import { Inter, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { GlobalChatboxMount } from '@/components/global-chatbox-mount';
import { PreferencesProvider } from '@/components/preferences-provider';
import { SiteFooter } from '@/components/site-footer';
import { AppBootPreloader } from '@/components/app-boot-preloader';
import { RouteProgressBar } from '@/components/route-progress-bar';
import { getHydrationSanitizerScript, getInitPreferencesScript } from '@/lib/preferences';

const inter = Inter({
  subsets: ['latin', 'vietnamese'],
  display: 'swap',
  variable: '--font-inter',
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin', 'vietnamese'],
  display: 'swap',
  variable: '--font-numeric',
});

const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F59E0B' },
    { media: '(prefers-color-scheme: dark)', color: '#0B1120' },
  ],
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
    images: [
      {
        url: '/images/goldpulse-logo.png',
        width: 536,
        height: 410,
        alt: 'GoldPulse Fintech Intelligence Vietnam',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'GoldPulse — Theo dõi Giá vàng Thời gian thực',
    description:
      'Cập nhật giá vàng SJC, DOJI, PNJ trực tiếp, quy đổi XAU/USD và dự báo xu hướng định lượng AI.',
    images: ['/images/goldpulse-logo.png'],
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
    <html
      lang="vi"
      suppressHydrationWarning
      className={`${inter.variable} ${plusJakartaSans.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: getInitPreferencesScript() }} />
        <script dangerouslySetInnerHTML={{ __html: getHydrationSanitizerScript() }} />
        <noscript>
          <style>{'#gp-boot-splash{display:none!important}'}</style>
        </noscript>
      </head>
      <body
        suppressHydrationWarning
        className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans antialiased selection:bg-amber-100 selection:text-amber-900 dark:selection:bg-amber-500/30 dark:selection:text-amber-200 transition-colors"
      >
        <PreferencesProvider>
          {/* Màn hình khởi động có thương hiệu + Preload nền toàn hệ thống (1 lần / phiên) */}
          <AppBootPreloader />

          {/* Thanh tiến độ chuyển trang tức thì trên đỉnh màn hình */}
          <RouteProgressBar />

          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-xl focus:bg-slate-900 focus:text-amber-400 focus:text-xs focus:font-bold focus:shadow-lg"
          >
            Skip to main content / Chuyển đến nội dung chính
          </a>
          {/* Main App Content */}
          <div className="flex-1 flex flex-col">
            {children}
          </div>

          {/* Footer */}
          <SiteFooter />

          {/* Trợ lý AI Tài chính nổi toàn cục trên toàn bộ hệ thống */}
          <GlobalChatboxMount />
        </PreferencesProvider>
      </body>
    </html>
  );
}
