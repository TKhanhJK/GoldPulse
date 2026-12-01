import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { Coins } from 'lucide-react';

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

export const metadata: Metadata = {
  title: 'GoldPulse — Nền tảng Theo dõi Giá vàng & Tin tức Chính sách Việt Nam',
  description: 'Cập nhật trực tiếp giá vàng SJC, DOJI, PNJ, biểu đồ biến động chuỗi thời gian và trung tâm tin tức chính sách điều hành từ Ngân hàng Nhà nước.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <body className="min-h-screen flex flex-col bg-slate-50 text-slate-900 font-sans antialiased selection:bg-amber-100 selection:text-amber-900">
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
      </body>
    </html>
  );
}
