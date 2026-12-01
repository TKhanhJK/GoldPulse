import Link from 'next/link';
import { Compass, Home } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="flex-1 flex items-center justify-center px-4 py-20">
      <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8 text-center shadow-xs">
        <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto mb-4">
          <Compass className="w-6 h-6" />
        </div>
        <p className="text-xs font-mono font-bold uppercase tracking-widest text-amber-600">
          Lỗi 404
        </p>
        <h1 className="text-2xl font-extrabold text-slate-900 mt-1">
          Không tìm thấy trang yêu cầu
        </h1>
        <p className="text-sm text-slate-600 mt-2 leading-relaxed">
          Đường dẫn bạn truy cập không tồn tại hoặc đã được di chuyển. Quay lại bảng giá vàng trực tiếp của GoldPulse.
        </p>
        <div className="mt-6">
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white transition-colors"
          >
            <Home className="w-4 h-4 text-amber-400" />
            <span>Quay về Trang chủ</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
