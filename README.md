# GoldPulse — Nền tảng Theo dõi Giá vàng Việt Nam, Dự báo Định lượng & Tin tức Chính sách

[![Next.js 15](https://img.shields.io/badge/Next.js-15.5-black?style=flat&logo=next.js)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.6-blue?style=flat&logo=typescript)](https://www.typescriptlang.org/)
[![Prisma ORM](https://img.shields.io/badge/Prisma-5.22-teal?style=flat&logo=prisma)](https://www.prisma.io/)
[![Tailwind CSS](https://img.shields.io/badge/TailwindCSS-3.4-38B2AC?style=flat&logo=tailwind-css)](https://tailwindcss.com/)
[![Vitest](https://img.shields.io/badge/Vitest-2.1-yellow?style=flat&logo=vitest)](https://vitest.dev/)

> **GoldPulse v2.1** là nền tảng tài chính toàn diện giúp theo dõi giá vàng Việt Nam (SJC, DOJI, PNJ) theo thời gian thực (SSE + Polling fallback), quy đổi vàng thế giới XAU/USD, phân tích chuỗi thời gian bằng mô hình định lượng, hỏi đáp cùng Trợ lý AI tài chính, tổng hợp tin tức chính sách từ Ngân hàng Nhà nước & báo chí, gửi cảnh báo giá qua Email và quản trị vận hành tập trung theo mô hình RBAC.

---

## 🌟 Tính năng Cốt lõi (v2.1)

1. **Crawler Engine Giá Vàng & Tin Tức (Adapter Pattern + Retry + Fault Tolerance)**:
   - Thu thập giá vàng tự động từ **SJC** (hỗ trợ đa định dạng XML/JSON/HTML), **DOJI**, **PNJ** qua `IGoldPriceAdapter` và tin tức chính sách từ **Ngân hàng Nhà nước (SBV)**, **CafeF** qua `INewsAdapter` (có bóc tách ngày đăng thật `publishedAt` và HTTP retry/backoff).
   - Cách ly lỗi song song bằng `Promise.allSettled`: khi một nguồn lỗi mạng hoặc đổi cấu trúc, adapter trả lỗi rõ ràng để ghi nhận `FAILED` vào `CrawlLog` mà không làm sập hay nhiễm dữ liệu giả vào DB.
   - Chống trùng lặp tin tức ở cả tầng ứng dụng lẫn ràng buộc `UNIQUE` trên `News.url`.
2. **Dữ Liệu Thời Gian Thực (SSE) & Quy Đổi Vàng Thế Giới (XAU/USD)**:
   - Luồng **Server-Sent Events** (`/api/prices/stream`) kèm Event Bus, tự động fallback sang HTTP polling, tạm dừng khi ẩn tab và highlight trực quan dòng giá biến động.
   - Quy đổi **XAU/USD** theo tỷ giá **USD/VND** (1 lượng = 37,5g = 1,205653 troy oz), tính chênh lệch SJC nội – ngoại và bộ mô phỏng tỷ giá trực tiếp.
3. **Mô Hình Dự Báo Định Lượng & Chỉ Báo Kỹ Thuật**:
   - Triển khai **Holt's Linear Exponential Smoothing** dự báo xu hướng 3–14 ngày kèm **dải vùng tin cậy 95%** trực quan trên biểu đồ Recharts cho đầy đủ 7 mã vàng.
   - Tính toán **Wilder's Smoothed RSI (14 ngày)**, **SMA-7**, **SMA-20**, biên độ dao động và tín hiệu hành động tham khảo (`ACCUMULATE`, `TAKE_PROFIT`, `NEUTRAL`).
4. **Trợ Lý AI Tài Chính (AI Chatbox)**:
   - Hộp thoại nổi tích hợp **Google Gemini API** (chuỗi model `gemini-2.5-pro` → `gemini-2.5-flash` → `gemini-2.0-flash`) kết nối dữ liệu thực từ GoldPulse, có bộ phân tích nội bộ (local fallback) khi thiếu API key và guardrail trả lời trung thực khi câu hỏi ngoài phạm vi.
5. **Xác Thực Người Dùng, Bảo Mật & Động Cơ Cảnh Báo Giá**:
   - Đăng ký / Đăng nhập / Cập nhật hồ sơ & Đổi mật khẩu bảo mật bằng **bcrypt**, **JWT** trong cookie `httpOnly`, bảo vệ **CSP**, **Same-Origin CSRF** và **Rate Limiting** (hỗ trợ Upstash Redis REST phân tán cho Serverless).
   - Thiết lập tối đa 20 quy tắc cảnh báo giá `ABOVE` / `BELOW` mỗi tài khoản, cooldown 120 phút (chỉ khóa cooldown khi gửi email thành công), lưu lịch sử kiểm toán `AlertLog` và gửi qua **Nodemailer (SMTP)** hoặc simulator local.
6. **Trung Tâm Điều Khiển Quản Trị (Admin Control Center — RBAC)**:
   - Truy cập tại `/admin`, bảo vệ bằng phân quyền vai trò `ADMIN` xác thực lại từ cơ sở dữ liệu.
   - Theo dõi KPI toàn hệ thống, quản lý phân trang & tìm kiếm `CrawlLog` (xem full lỗi), `PriceAlert` (bật/tắt/xóa), `AlertLog` (nhật ký gửi email), `User` (phân quyền `USER`/`ADMIN`), và kích hoạt thủ công Crawler / Quét cảnh báo ngay lập tức.
7. **Giao Diện Fintech Minimalist & Tiện Ích**:
   - Bảng điều khiển sáng gọn nhẹ với typography chuẩn tài chính (`Inter` + `JetBrains Mono` + `tabular-nums`), điều hướng nhanh trên mobile, bộ lọc/tìm kiếm tin tức và xuất bảng giá ra CSV (UTF-8 BOM).

---

## 🔌 Danh mục RESTful API

| Nhóm | Endpoint | Xác thực | Mô tả |
|---|---|---|---|
| **Giá vàng** | `GET /api/prices/latest` | Công khai | Giá mới nhất kèm `deltaBuy`, `deltaSell`, `spread` (`no-store`) |
| **Realtime** | `GET /api/prices/stream` | Công khai | Luồng Server-Sent Events (SSE) đẩy biến động giá tức thời |
| **Vàng thế giới** | `GET /api/prices/world` | Công khai | Quy đổi XAU/USD → triệu VNĐ/lượng & chênh lệch SJC nội – ngoại |
| **Lịch sử** | `GET /api/prices/history?symbol=SJC_1L&range=7d\|30d` | Công khai | Chuỗi thời gian theo ngày cho biểu đồ |
| **Dự báo** | `GET /api/forecast?symbol=SJC_1L&days=5` | Công khai | Dự báo Holt's Linear 3–14 ngày & Wilder RSI / SMA |
| **Tin tức** | `GET /api/news?page=1&limit=6&source=&q=` | Công khai | Danh sách tin tức có phân trang, lọc nguồn và tìm kiếm |
| **Trợ lý AI** | `POST /api/chat` | Công khai / User | Hỏi đáp giá vàng, chênh lệch, dự báo & tin tức (Gemini + fallback) |
| **Sức khỏe** | `GET /api/health` | Công khai | Kiểm tra trạng thái DB, độ trễ và số client SSE |
| **Auth** | `POST /api/auth/{register,login,logout}`, `GET /api/auth/me`, `PATCH /api/auth/profile` | Cookie JWT | Quản lý tài khoản, phiên đăng nhập, hồ sơ & đổi mật khẩu |
| **Cảnh báo** | `GET`, `POST`, `PATCH`, `DELETE /api/alerts` | User | Quản lý quy tắc cảnh báo của người dùng (tối đa 20 quy tắc) |
| **Quét cảnh báo** | `POST /api/alerts/check` | `ADMIN` hoặc `CRON_SECRET` | Quét toàn bộ cảnh báo và gửi email |
| **Cron** | `GET\|POST /api/cron/crawl`, `/api/cron/crawl-news` | `Bearer CRON_SECRET` | Kích hoạt thu thập giá & tin tức định kỳ |
| **Admin** | `GET /api/admin/{stats,crawls,alerts,alert-logs,users}`, `POST /api/admin/crawls/trigger`, `PATCH /api/admin/users/[id]`, `PATCH\|DELETE /api/admin/alerts/[id]` | `ADMIN` | Thống kê, giám sát, phân quyền và điều khiển hệ thống |

---

## 🏗️ Kiến trúc Dự án (Monorepo)

```text
GoldPulse/
├── apps/
│   └── web/                     # Next.js 15 App Router, UI Components, REST API Handlers
│       ├── app/
│       │   ├── api/             # prices, forecast, news, chat, health, auth, alerts, cron, admin
│       │   ├── admin/page.tsx   # Admin Control Center (RBAC)
│       │   ├── layout.tsx       # Root layout, SEO metadata, fonts & footer disclaimer
│       │   └── page.tsx         # Dashboard trang chủ (SSR + Client Shell)
│       ├── components/          # DashboardShell, MarketTicker, StatCards, WorldGoldCard, PriceChart, AiForecastPanel, PriceTable, NewsHub, AiChatbox, Modals
│       ├── lib/                 # auth, admin-auth, csrf, security-headers, redis-rest, rate-limit, realtime-service, world-gold-service, chat-service, alert-engine, email-service, forecasting-engine, validators
│       └── tests/               # Unit & Integration tests (Vitest)
├── packages/
│   ├── types/                   # Shared DTOs & Adapter Interfaces
│   ├── database/                # Prisma schema (SQLite & PostgreSQL), Client singleton, Seed script
│   └── crawler/                 # Gold & News Crawler Services, Adapters & HTTP Retry/Date Utilities
├── docs/                        # PRODUCT_DESIGN.md & TECHNICAL_SPECIFICATION.md (v2.1)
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
Xem chi tiết các biến môi trường trong [.env.example](.env.example) (`DATABASE_URL`, `JWT_SECRET`, `CRON_SECRET`, `NEXT_PUBLIC_APP_URL`, `SMTP_*`, `GEMINI_*`, `UPSTASH_REDIS_REST_*`, `SSE_MAX_LIFETIME_MS`).
> **Lưu ý Production:** Trong môi trường `NODE_ENV=production`, hệ thống **bắt buộc** phải cấu hình `JWT_SECRET` và `CRON_SECRET`.

### Bước 2: Khởi tạo Cơ sở Dữ liệu & Seed dữ liệu mẫu
```bash
npm run db:generate
npm run db:push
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
# Kiểm tra ESLint (ESLint CLI)
npm run lint

# Chạy toàn bộ test suites trong toàn bộ Monorepo (113 tests)
npm test

# Build production toàn bộ workspace
npm run build
```

---

## 🐳 Triển Khai Với Docker

```bash
# Build image (mặc định SQLite; thêm --build-arg PRISMA_SCHEMA=schema.postgresql.prisma cho PostgreSQL)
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
   - Bắt buộc: `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`, `CRON_SECRET`, `NEXT_PUBLIC_APP_URL`.
   - Tùy chọn: `SMTP_*`, `GEMINI_API_KEY`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `SSE_MAX_LIFETIME_MS`.
3. Vercel tự động gọi `/api/cron/crawl` và `/api/cron/crawl-news` theo lịch trong `vercel.json`.

---

## ⚠️ Miễn Trừ Trách Nhiệm
Dữ liệu giá vàng, tin tức, kết quả dự báo định lượng và phản hồi từ Trợ lý AI trên GoldPulse chỉ phục vụ mục đích cung cấp thông tin tham khảo, không cấu thành lời khuyên hay khuyến nghị đầu tư tài chính.
