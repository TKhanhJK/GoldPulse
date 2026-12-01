# GoldPulse — Nền tảng Theo dõi Giá vàng Việt Nam, Dự báo Định lượng & Tin tức Chính sách

[![Next.js 15](https://img.shields.io/badge/Next.js-15.1.3-black?style=flat&logo=next.js)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.6-blue?style=flat&logo=typescript)](https://www.typescriptlang.org/)
[![Prisma ORM](https://img.shields.io/badge/Prisma-5.22-teal?style=flat&logo=prisma)](https://www.prisma.io/)
[![Tailwind CSS](https://img.shields.io/badge/TailwindCSS-3.4-38B2AC?style=flat&logo=tailwind-css)](https://tailwindcss.com/)
[![Vitest](https://img.shields.io/badge/Vitest-2.1-yellow?style=flat&logo=vitest)](https://vitest.dev/)

> **GoldPulse v2.0** là nền tảng tài chính toàn diện giúp theo dõi giá vàng Việt Nam (SJC, DOJI, PNJ), phân tích chuỗi thời gian bằng mô hình định lượng, tổng hợp tin tức chính sách từ Ngân hàng Nhà nước & báo chí tài chính, gửi cảnh báo giá qua Email và quản trị vận hành tập trung theo mô hình RBAC.

---

## 🌟 Tính năng Cốt lõi (v2.0)

1. **Crawler Engine Giá Vàng & Tin Tức (Adapter Pattern + Fault Tolerance)**:
   - Thu thập giá vàng tự động từ **SJC**, **DOJI**, **PNJ** qua `IGoldPriceAdapter` và tin tức chính sách từ **Ngân hàng Nhà nước (SBV)**, **CafeF** qua `INewsAdapter`.
   - Cách ly lỗi song song bằng `Promise.allSettled`: khi một nguồn lỗi mạng hoặc đổi cấu trúc HTML, adapter trả lỗi rõ ràng để ghi nhận `FAILED` vào `CrawlLog` mà không làm sập hay nhiễm dữ liệu giả vào cơ sở dữ liệu.
   - Chống trùng lặp tin tức ở cả tầng ứng dụng lẫn ràng buộc `UNIQUE` trên `News.url` trong cơ sở dữ liệu.
2. **Mô Hình Dự Báo Định Lượng & Chỉ Báo Kỹ Thuật**:
   - Triển khai **Holt's Linear Exponential Smoothing** dự báo xu hướng 3–14 ngày kèm khoảng tin cậy 95%.
   - Tính toán **RSI (14 ngày)**, **SMA-7**, **SMA-20**, biên độ dao động và tín hiệu hành động tham khảo (`ACCUMULATE`, `TAKE_PROFIT`, `NEUTRAL`).
3. **Xác Thực Người Dùng & Động Cơ Cảnh Báo Giá (Auth + Price Alerts)**:
   - Đăng ký / Đăng nhập bảo mật bằng **bcrypt**, **JWT** và cookie `httpOnly` (`secure` ở production, `sameSite: 'lax'`).
   - Thiết lập quy tắc cảnh báo giá `ABOVE` / `BELOW` với cơ chế giãn cách **cooldown 120 phút** chống spam, lưu lịch sử kiểm toán `AlertLog`.
   - Tích hợp gửi Email thực tế qua **Nodemailer (SMTP)** khi cấu hình `SMTP_*`, tự động chuyển sang chế độ mô phỏng an toàn trong môi trường local/test.
4. **Trung Tâm Điều Khiển Quản Trị (Admin Control Center — RBAC)**:
   - Truy cập tại `/admin`, bảo vệ bằng phân quyền vai trò `ADMIN` xác thực lại từ cơ sở dữ liệu.
   - Theo dõi KPI toàn hệ thống, nhật ký `CrawlLog`, quy tắc cảnh báo, danh sách người dùng (có phân trang) và kích hoạt thủ công Crawler / Quét cảnh báo ngay lập tức.
5. **Giao Diện Fintech Minimalist**:
   - Bảng điều khiển sáng gọn nhẹ với typography chuẩn tài chính (`Inter` + `JetBrains Mono` + `tabular-nums`), Market Ticker, Stat Cards, Biểu đồ Recharts tương tác và Trung tâm Tin tức Chính sách.
6. **Sẵn Sàng Triển Khai Đám Mây (Vercel & Docker Standalone)**:
   - Cấu hình Vercel Cron tự động trong `vercel.json` (`/api/cron/crawl` mỗi giờ, `/api/cron/crawl-news` mỗi 2 giờ).
   - `Dockerfile` đa tầng dùng Next.js `standalone`, hỗ trợ chọn schema SQLite hoặc PostgreSQL qua build arg `PRISMA_SCHEMA`.

---

## 🔌 Danh mục RESTful API

| Nhóm | Endpoint | Xác thực | Mô tả |
|---|---|---|---|
| **Giá vàng** | `GET /api/prices/latest` | Công khai | Giá mới nhất kèm `deltaBuy`, `deltaSell`, `spread` |
| **Vàng thế giới** | `GET /api/prices/world` | Công khai | Quy đổi XAU/USD → triệu VNĐ/lượng & tính chênh lệch SJC nội – ngoại |
| **Lịch sử** | `GET /api/prices/history?symbol=SJC_1L&range=7d\|30d` | Công khai | Chuỗi thời gian theo ngày cho biểu đồ |
| **Dự báo** | `GET /api/forecast?symbol=SJC_1L&days=5` | Công khai | Dự báo Holt's Linear & chỉ báo RSI/SMA |
| **Tin tức** | `GET /api/news?page=1&limit=6` | Công khai | Danh sách tin tức chính sách có phân trang |
| **Trợ lý AI** | `POST /api/chat` | Công khai / User | Hỏi đáp giá vàng, chênh lệch nội-ngoại, dự báo & tin tức (Gemini API + fallback nội bộ) |
| **Auth** | `POST /api/auth/register`, `login`, `logout`, `GET /api/auth/me` | Cookie JWT | Quản lý tài khoản & phiên đăng nhập |
| **Cảnh báo** | `GET`, `POST`, `PATCH`, `DELETE /api/alerts` | User | Quản lý quy tắc cảnh báo của người dùng |
| **Quét cảnh báo** | `POST /api/alerts/check` | `ADMIN` hoặc `CRON_SECRET` | Quét toàn bộ cảnh báo và gửi email |
| **Cron** | `GET\|POST /api/cron/crawl`, `/api/cron/crawl-news` | `Bearer CRON_SECRET` | Kích hoạt thu thập giá & tin tức định kỳ |
| **Admin** | `GET /api/admin/{stats,crawls,alerts,users}`, `POST /api/admin/crawls/trigger` | `ADMIN` | Thống kê, giám sát và điều khiển hệ thống |

---

## 🏗️ Kiến trúc Dự án (Monorepo)

```text
GoldPulse/
├── apps/
│   └── web/                     # Next.js 15 App Router, UI Components, REST API Handlers
│       ├── app/
│       │   ├── api/             # prices, forecast, news, auth, alerts, cron, admin
│       │   ├── admin/page.tsx   # Admin Control Center (RBAC)
│       │   ├── layout.tsx       # Root layout, fonts & footer disclaimer
│       │   └── page.tsx         # Dashboard trang chủ (SSR + Client Shell)
│       ├── components/          # DashboardShell, MarketTicker, StatCards, PriceChart, AiForecastPanel, PriceTable, NewsHub, Modals
│       ├── lib/                 # auth, admin-auth, api-services, alert-engine, email-service, forecasting-engine, validators
│       └── tests/               # Unit & Integration tests (Vitest)
├── packages/
│   ├── types/                   # Shared DTOs & Adapter Interfaces
│   ├── database/                # Prisma schema (SQLite & PostgreSQL), Client singleton, Seed script
│   └── crawler/                 # Gold & News Crawler Services + Adapters (SJC, DOJI, PNJ, SBV, CafeF)
├── docs/                        # PRODUCT_DESIGN.md & TECHNICAL_SPECIFICATION.md (v2.0)
├── vercel.json                  # Cấu hình Cron Job tự động
├── Dockerfile                   # Multi-stage Next.js standalone container
└── package.json                 # Workspaces configuration
```

---

## 🚀 Hướng dẫn Cài đặt & Khởi chạy Cục bộ

### Yêu cầu môi trường
- Node.js >= 20.x
- npm >= 10.x

### Bước 1: Cài đặt dependencies & cấu hình biến môi trường
```bash
npm install
cp .env.example .env
```
Xem chi tiết các biến môi trường trong `.env.example` (`DATABASE_URL`, `JWT_SECRET`, `CRON_SECRET`, `NEXT_PUBLIC_APP_URL`, `SMTP_*`).
> **Lưu ý Production:** Trong môi trường `NODE_ENV=production`, hệ thống **bắt buộc** phải cấu hình `JWT_SECRET` và `CRON_SECRET` (sẽ báo lỗi ngay nếu thiếu để ngăn dùng secret mặc định).

### Bước 2: Khởi tạo Cơ sở Dữ liệu & Seed dữ liệu mẫu
```bash
# Sinh Prisma Client và đẩy schema vào SQLite
npm run db:generate
npm run db:push

# Nạp dữ liệu mẫu 30 ngày giá vàng, tin tức, tài khoản và cảnh báo
npm run db:seed
```

### Bước 3: Khởi chạy môi trường Phát triển
```bash
npm run dev
```
Mở trình duyệt tại: [http://localhost:3000](http://localhost:3000) (Trang quản trị: [http://localhost:3000/admin](http://localhost:3000/admin)).

---

## 🧪 Kiểm Thử, Lint & Build

```bash
# Kiểm tra ESLint
npm run lint

# Chạy toàn bộ test suites trong toàn bộ Monorepo
npm test

# Build production toàn bộ workspace
npm run build
```

---

## 🐳 Triển Khai Với Docker

```bash
# Build image (mặc định dùng SQLite schema; thêm --build-arg PRISMA_SCHEMA=schema.postgresql.prisma cho PostgreSQL)
docker build -t goldpulse:latest .

# Khởi chạy container
docker run -p 3000:3000 \
  -e JWT_SECRET="your_strong_jwt_secret" \
  -e CRON_SECRET="your_strong_cron_secret" \
  -e NEXT_PUBLIC_APP_URL="https://goldpulse.vn" \
  goldpulse:latest
```

---

## ☁️ Triển Khai Lên Vercel & Supabase

1. **Cơ sở dữ liệu Supabase (PostgreSQL)**:
   - Tạo project PostgreSQL trên Supabase, lấy Connection Pooler URL (port 6543) và Direct URL (port 5432).
   - Sử dụng `packages/database/prisma/schema.postgresql.prisma` khi generate/migrate.
2. **Biến môi trường trên Vercel**:
   - `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`, `CRON_SECRET`, `NEXT_PUBLIC_APP_URL`, và (tùy chọn) `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`.
3. Vercel tự động gọi `/api/cron/crawl` và `/api/cron/crawl-news` theo lịch trong `vercel.json`.

---

## ⚠️ Miễn Trừ Trách Nhiệm
Dữ liệu giá vàng, tin tức và kết quả dự báo định lượng trên GoldPulse chỉ phục vụ mục đích cung cấp thông tin tham khảo, không cấu thành lời khuyên hay khuyến nghị đầu tư tài chính.
