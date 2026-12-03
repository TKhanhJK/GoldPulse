# GoldPulse — Nền tảng Theo dõi Giá vàng Việt Nam, Dự báo Định lượng & Tin tức Chính sách

[![Next.js 15](https://img.shields.io/badge/Next.js-15.5-black?style=flat&logo=next.js)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.6-blue?style=flat&logo=typescript)](https://www.typescriptlang.org/)
[![Prisma ORM](https://img.shields.io/badge/Prisma-5.22-teal?style=flat&logo=prisma)](https://www.prisma.io/)
[![Tailwind CSS](https://img.shields.io/badge/TailwindCSS-3.4-38B2AC?style=flat&logo=tailwind-css)](https://tailwindcss.com/)
[![Vitest](https://img.shields.io/badge/Vitest-2.1-yellow?style=flat&logo=vitest)](https://vitest.dev/)

> **GoldPulse v3.0 – Fintech Intelligence** là nền tảng phân tích, dự báo và cảnh báo giá vàng Việt Nam (SJC, DOJI, PNJ, Bảo Tín Minh Châu) tích hợp AI toàn diện: dữ liệu thời gian thực (SSE + Polling fallback), phân tích chuyên sâu (`/analytics`), dự báo AI độc lập 7/14/30 ngày kèm kiểm định Walk-Forward MAE/RMSE/MAPE (`/prediction`), cảnh báo thông minh theo giá & % tăng/giảm kèm thông báo In-App & Email (`/alerts`), Trợ lý AI toàn cục hỗ trợ biểu đồ nội tuyến và bảng điều khiển quản trị RBAC (`/admin`).

---

## 🌟 Tính năng Cốt lõi (v3.0 — Fintech Intelligence)

1. **Crawler Engine Giá Vàng & Tin Tức (Adapter Pattern + Retry + Fault Tolerance)**:
   - Thu thập giá vàng tự động từ **SJC** (hỗ trợ đa định dạng XML/JSON/HTML), **DOJI**, **PNJ** và **Bảo Tín Minh Châu (BTMC)** qua `IGoldPriceAdapter`, cùng tin tức chính sách từ **Ngân hàng Nhà nước (SBV)**, **CafeF** qua `INewsAdapter` (có bóc tách ngày đăng thật `publishedAt` và HTTP retry/backoff).
   - Cách ly lỗi song song bằng `Promise.allSettled`: khi một nguồn lỗi mạng hoặc đổi cấu trúc, adapter trả lỗi rõ ràng để ghi nhận `FAILED` vào `CrawlLog` mà không làm sập hay nhiễm dữ liệu giả vào DB.
   - Chống trùng lặp tin tức ở cả tầng ứng dụng lẫn ràng buộc `UNIQUE` trên `News.url`.
2. **Phân tích Thị trường Chuyên sâu (`/analytics` — Advanced Gold Market Analytics)**:
   - **Historical Gold Price**: Theo dõi lịch sử `7d / 30d / 90d / 6m / 1y` kèm Mua vào, Bán ra, Cao nhất, Thấp nhất, Trung bình, % thay đổi và cảnh báo minh bạch khi lịch sử DB thực tế chưa phủ đủ khung thời gian.
   - **Gold Brand Comparison**: So sánh giá Mua – Bán, Spread giữa SJC, DOJI, PNJ, BTMC và biểu đồ đa tuyến (multi-line chart).
   - **Global vs Vietnam Gold Price**: Quy đổi **XAU/USD** theo tỷ giá **USD/VND** (1 lượng = 37,5g = 1,205653 troy oz), ghi rõ giả định chưa bao gồm thuế/phí gia công và đo chênh lệch nội – ngoại.
   - **Market Insights**: Biến động ngày/tuần/tháng, phát hiện phiên biến động bất thường theo **Z-Score**, thống kê Spread và tóm tắt thị trường.
3. **Dự báo Giá Vàng AI Độc lập (`/prediction` — AI Gold Price Prediction)**:
   - Module độc lập `apps/web/lib/prediction/` hỗ trợ dự báo **7 / 14 / 30 ngày** cho **SJC, DOJI, PNJ, BTMC và XAU/USD**.
   - Thuật toán **Damped Holt's Linear Trend** (`phi = 0.88`) kèm **khoảng dự báo 95%** mở rộng theo chân trời dự báo; hỗ trợ tùy chọn nối sang Python ML Microservice (Prophet/XGBoost) qua `AI_PREDICTION_SERVICE_URL`.
   - Kiểm định sai số trung thực bằng **Walk-Forward Expanding-Window Backtest** (`MAE`, `RMSE`, `MAPE`), tự động đánh dấu `DEMO MODE` khi DB chưa có chuỗi lịch sử thực cho `XAU/USD`.
   - **AI Giải thích kết quả**: Trình bày nguyên nhân xu hướng, các yếu tố tác động và rủi ro cần lưu ý.
4. **Cảnh báo Giá Vàng Thông minh (`/alerts` — Smart Gold Price Alert & In-App Notifications)**:
   - Hỗ trợ 4 điều kiện cảnh báo: `ABOVE` (≥ mức giá), `BELOW` (≤ mức giá), `PERCENT_UP` (tăng ≥ %) và `PERCENT_DOWN` (giảm ≥ %).
   - Giao diện quản lý toàn diện (tạo mới, chỉnh sửa trực tiếp, bật/tắt, xóa, xem lịch sử `AlertLog`), chống spam bằng cooldown 120 phút (chỉ khóa khi gửi thành công) và tự cập nhật mốc cơ sở `baselinePrice` sau khi kích hoạt cảnh báo %.
   - Gửi đồng thời **Thông báo In-App** (bảng `Notification` + chuông thông báo `NotificationBell` tích hợp **Thông báo đẩy trình duyệt Browser Notification**), **Email SMTP / Simulator**, **Telegram Bot API** (`EMAIL | TELEGRAM | BOTH`) và **Bản tin thị trường hàng ngày (08:30 & 17:00)**.
5. **Trợ Lý Tài Chính AI Toàn Cục (AI Financial Assistant)**:
   - Gắn toàn cục trên mọi trang (`GlobalChatboxMount` trong `layout.tsx`), lưu lịch sử bền vững trên `localStorage`.
   - Kết nối **Google Gemini API** (`gemini-2.5-pro` → `gemini-2.5-flash` → `gemini-2.0-flash`) kèm Local Fallback không cần key; truy xuất trực tiếp giá hiện tại, lịch sử 7–30 ngày, kết quả **AI Prediction**, vàng thế giới, tin tức NHNN và cảnh báo người dùng.
   - Hiển thị **biểu đồ mini Recharts nội tuyến** (lịch sử 30 ngày, so sánh thương hiệu, dự báo AI), ghi rõ **nguồn dữ liệu** và **thời điểm cập nhật**, không bao giờ bịa giá hay số liệu.
6. **Xác Thực, Bảo Mật & Trung Tâm Quản Trị (`/admin` — RBAC)**:
   - Đăng ký / Đăng nhập bằng Email & Mật khẩu (**bcrypt** + **JWT HttpOnly Cookie**) hoặc **Đăng nhập bằng Google (OAuth 2.0 / OpenID Connect + PKCE S256 + xác thực chữ ký RS256 JWKS)**, hỗ trợ liên kết tài khoản Google và cập nhật hồ sơ / mật khẩu trong Cài đặt tài khoản; bảo vệ **CSP**, **Same-Origin CSRF**, **Rate Limiting** (hỗ trợ Upstash Redis REST).
   - Bảng điều khiển `/admin` phân quyền `ADMIN`: KPI toàn hệ thống, phân trang & tìm kiếm `CrawlLog`, `PriceAlert`, `AlertLog`, quản lý vai trò `User`, kích hoạt Crawler & Quét cảnh báo tức thì.

---

## 🔌 Danh mục RESTful API

| Nhóm | Endpoint | Xác thực | Mô tả |
|---|---|---|---|
| **Giá vàng** | `GET /api/prices/latest` | Công khai | Giá mới nhất kèm `deltaBuy`, `deltaSell`, `spread` (`no-store`) |
| **Realtime** | `GET /api/prices/stream` | Công khai | Luồng Server-Sent Events (SSE) đẩy biến động giá tức thời |
| **Vàng thế giới** | `GET /api/prices/world` | Công khai | Quy đổi XAU/USD → triệu VNĐ/lượng & chênh lệch SJC nội – ngoại |
| **Lịch sử** | `GET /api/prices/history?symbol=SJC_1L&range=7d\|30d\|90d\|6m\|1y` | Công khai | Chuỗi thời gian theo ngày cho biểu đồ |
| **Analytics** | `GET /api/analytics/{history,compare,insights}` | Công khai | Lịch sử thống kê, so sánh đa thương hiệu & phân tích bất thường Z-Score |
| **AI Prediction** | `GET /api/prediction?symbol=SJC_1L&days=7\|14\|30` | Công khai | Dự báo Damped Holt 7/14/30 ngày, khoảng tin cậy 95%, MAE/RMSE/MAPE & AI giải thích |
| **Dự báo nhanh** | `GET /api/forecast?symbol=SJC_1L&days=5` | Công khai | Dự báo ngắn hạn & Wilder RSI / SMA trên Dashboard |
| **Tin tức** | `GET /api/news?page=1&limit=6&source=&q=` | Công khai | Danh sách tin tức có phân trang, lọc nguồn và tìm kiếm |
| **Trợ lý AI** | `POST /api/chat` | Công khai / User | Hỏi đáp dữ liệu thực, trả kèm biểu đồ JSON có cấu trúc, nguồn & timestamp |
| **Sức khỏe** | `GET /api/health` | Công khai | Kiểm tra trạng thái DB, độ trễ và số client SSE |
| **Auth** | `POST /api/auth/{register,login,logout,forgot-password,reset-password}`, `GET /api/auth/{me,providers,google,google/callback,reset-password}`, `PATCH /api/auth/profile` | Cookie JWT / OIDC | Quản lý tài khoản, Đăng nhập bằng Google (OAuth 2.0 / OIDC + PKCE), Quên/Đặt lại mật khẩu qua Email, cài đặt Telegram & Bản tin hàng ngày |
| **Smart Alerts** | `GET`, `POST`, `PATCH`, `DELETE /api/alerts` | User | Tạo, chỉnh sửa, bật/tắt, xóa cảnh báo (`ABOVE/BELOW/PERCENT_UP/PERCENT_DOWN`, kênh `EMAIL/TELEGRAM/BOTH`, tối đa 20) |
| **In-App & Telegram** | `GET`, `PATCH /api/notifications`, `GET\|POST /api/notifications/telegram/test` | User | Lấy thông báo chưa đọc, bật Browser Notification và kiểm tra kết nối Telegram Bot |
| **Quét cảnh báo** | `POST /api/alerts/check` | `ADMIN` hoặc `CRON_SECRET` | Quét toàn bộ cảnh báo, tạo In-App Notification, gửi Email và Telegram |
| **Cron** | `GET\|POST /api/cron/{crawl,crawl-coffee,crawl-news,daily-digest}` | `Bearer CRON_SECRET` | Kích hoạt thu thập giá/tin tức định kỳ & gửi Bản tin thị trường 08:30 / 17:00 |
| **Admin** | `GET /api/admin/{stats,crawls,alerts,alert-logs,users}`, `POST /api/admin/crawls/trigger`, `PATCH /api/admin/users/[id]`, `PATCH\|DELETE /api/admin/alerts/[id]` | `ADMIN` | Thống kê, giám sát, phân quyền và điều khiển hệ thống |

---

## 🏗️ Kiến trúc Dự án (Monorepo)

```text
GoldPulse/
├── apps/
│   └── web/                      # Next.js 15 App Router, UI Components, REST API Handlers
│       ├── app/
│       │   ├── api/              # prices, analytics, prediction, forecast, news, chat, notifications, alerts, auth, cron, admin, health
│       │   ├── analytics/page.tsx   # Advanced Gold Market Analytics
│       │   ├── prediction/page.tsx  # AI Gold Price Prediction (7/14/30d)
│       │   ├── alerts/page.tsx      # Smart Gold Price Alert Management
│       │   ├── admin/page.tsx       # Admin Control Center (RBAC)
│       │   ├── layout.tsx           # Root layout, SEO metadata, fonts, GlobalChatboxMount
│       │   └── page.tsx             # Dashboard trang chủ (SSR + Client Shell)
│       ├── components/           # DashboardShell, SiteNavbar, NotificationBell, AnalyticsDashboard, AiPredictionDashboard, SmartAlertsPage, AiChatbox, GlobalChatboxMount, ...
│       ├── lib/
│       │   ├── prediction/       # Module AI Prediction độc lập (model.ts, explainer.ts, service.ts, index.ts)
│       │   ├── analytics-service.ts
│       │   └── ...               # auth, admin-auth, csrf, security-headers, redis-rest, rate-limit, realtime-service, world-gold-service, chat-context, chat-service, alert-engine, email-service, forecasting-engine, validators
│       └── tests/                # 16 test suites (109 tests, Vitest)
├── packages/
│   ├── types/                    # Shared DTOs & Adapter Interfaces
│   ├── database/                 # Prisma schema (7 models — SQLite & PostgreSQL), Client singleton, Seed script (4 tests)
│   └── crawler/                  # Gold (SJC, DOJI, PNJ, BTMC) & News (SBV, CafeF) Crawler Services & Adapters (16 tests)
├── docs/                         # PRODUCT_DESIGN.md & TECHNICAL_SPECIFICATION.md (v3.0)
├── vercel.json                   # Cấu hình Cron Job tự động
├── Dockerfile                    # Multi-stage Next.js standalone container
└── package.json                  # Workspaces configuration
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
Xem chi tiết các biến môi trường trong [.env.example](.env.example) (`DATABASE_URL`, `JWT_SECRET`, `CRON_SECRET`, `NEXT_PUBLIC_APP_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `SMTP_*`, `GEMINI_*`, `UPSTASH_REDIS_REST_*`, `SSE_MAX_LIFETIME_MS`, `AI_PREDICTION_SERVICE_URL`).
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
Mở trình duyệt tại:
- Dashboard tổng quan: [http://localhost:3000](http://localhost:3000)
- Phân tích chuyên sâu: [http://localhost:3000/analytics](http://localhost:3000/analytics)
- Dự báo giá vàng AI: [http://localhost:3000/prediction](http://localhost:3000/prediction)
- Cảnh báo giá thông minh: [http://localhost:3000/alerts](http://localhost:3000/alerts)
- Trung tâm Quản trị (RBAC): [http://localhost:3000/admin](http://localhost:3000/admin)

---

## 🧪 Kiểm Thử, Lint & Build

```bash
# Kiểm tra ESLint (ESLint CLI)
npm run lint

# Chạy toàn bộ test suites trong toàn bộ Monorepo (129 tests)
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
   - Tùy chọn: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `SMTP_*`, `GEMINI_API_KEY`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `SSE_MAX_LIFETIME_MS`.
3. Vercel tự động gọi `/api/cron/crawl` và `/api/cron/crawl-news` theo lịch trong `vercel.json`.

---

## ⚠️ Miễn Trừ Trách Nhiệm
Dữ liệu giá vàng, tin tức, kết quả dự báo định lượng và phản hồi từ Trợ lý AI trên GoldPulse chỉ phục vụ mục đích cung cấp thông tin tham khảo, không cấu thành lời khuyên hay khuyến nghị đầu tư tài chính.
