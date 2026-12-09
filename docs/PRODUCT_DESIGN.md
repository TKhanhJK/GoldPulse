# TÀI LIỆU THIẾT KẾ SẢN PHẨM: GOLDPULSE (ENTERPRISE FINTECH PLATFORM)

> **Dự án**: GoldPulse – Fintech Intelligence (Nền tảng Phân tích, Dự báo AI & Cảnh báo Giá Vàng & Cà phê Việt Nam)  
> **Phiên bản**: 4.0 (Dual-Asset Fintech Intelligence + PWA Web Push & Production Observability)  
> **Mục tiêu**: Nền tảng Fintech đa tài sản (Vàng & Cà phê) tích hợp AI hoàn chỉnh phục vụ nhà đầu tư cá nhân (Advanced Analytics, AI Prediction 7/14/30 ngày kèm kiểm định MAE/RMSE/MAPE & Audit Log, Smart Price Alerts đa kênh In-App/Email/Telegram/PWA Web Push, Agentic AI Copilot SSE, Quản lý Danh mục + Quét hóa đơn, Crawler Failure Alerting, Daily OHLC Retention, Bảo mật CSP/CSRF/RBAC/Google OAuth, kiểm thử tự động Vitest + Playwright E2E).

---

## 1. Tổng quan & Tầm nhìn Sản phẩm

### 1.1. Bối cảnh Thị trường
Thị trường vàng tại Việt Nam mang tính biến động nhanh, chịu chi phối mạnh mẽ bởi cung - cầu trong nước, chênh lệch so với giá vàng thế giới và đặc biệt là các can thiệp chính sách từ Ngân hàng Nhà nước (Nghị định 24, đấu thầu vàng SJC, bán vàng bình ổn qua nhóm Big 4 ngân hàng quốc doanh).

Nhà đầu tư và người mua tích sản thường đối mặt với 4 vấn đề lớn:
1. **Dữ liệu phân mảnh**: Giá giữa các thương hiệu (SJC, DOJI, PNJ) không được tập trung tại một nơi.
2. **Thiếu công cụ phân tích kỹ thuật**: Không có biểu đồ trực quan biến động song song giá Mua - Bán và chênh lệch (Spread).
3. **Bị động trước biến động giá**: Không có hệ thống cảnh báo tức thời khi giá chạm ngưỡng kỳ vọng.
4. **Thiếu góc nhìn dự báo định lượng**: Phụ thuộc vào cảm tính thay vì các mô hình toán học và chỉ báo xu hướng.

### 1.2. Tầm nhìn & Định vị Sản phẩm
**GoldPulse** là một nền tảng Fintech hiện đại, toàn diện và tự động hóa:
- **Tập trung hóa dữ liệu thời gian thực**: Tự động thu thập giá vàng từ SJC, DOJI, PNJ (kèm HTTP retry & đa định dạng XML/JSON/HTML), đẩy cập nhật tức thời qua **SSE / Polling fallback** và quy đổi so sánh vàng thế giới **XAU/USD**.
- **Trí tuệ nhân tạo & Phân tích định lượng**: Ứng dụng mô hình **Holt's Linear Exponential Smoothing** (3–14 ngày, dải vùng tin cậy 95%), **Wilder's Smoothed RSI (14)** và đường trung bình **SMA-7 / SMA-20** tạo tín hiệu tham khảo (`ACCUMULATE` / `TAKE_PROFIT` / `NEUTRAL`), kết hợp **Trợ lý AI Tài chính** (Gemini API + Local Fallback).
- **Hệ sinh thái Người dùng**: Tài khoản cá nhân (đăng ký, đăng nhập, cập nhật hồ sơ, đổi mật khẩu) và động cơ cảnh báo giá tự động qua email SMTP.
- **Bảng điều khiển Quản trị (Admin Operations Center)**: Cho phép quản trị viên giám sát KPI, phân trang/tìm kiếm nhật ký crawl & email, quản lý phân quyền người dùng, quản lý cảnh báo và kích hoạt crawler thủ công.
- **Tôn chỉ kỹ thuật**: Kiến trúc Monorepo phân tầng, Adapter Pattern chịu lỗi cao, bảo mật CSP/CSRF/Rate Limiting (hỗ trợ Upstash Redis REST), TypeScript Strict Mode (`npm run typecheck`), đồng bộ tự động 2 Prisma Schema (SQLite & PostgreSQL, 13 Models), kiểm thử bao phủ toàn diện (Vitest Unit/Integration + Playwright Browser E2E).

---

## 2. Đối tượng Người dùng Mục tiêu & User Personas

| Đối tượng | Nhu cầu chính | Tính năng sử dụng |
| :--- | :--- | :--- |
| **1. Người mua vàng tích sản / Cá nhân** | Xem giá vàng nhanh trong 5 giây, so sánh chênh lệch Mua - Bán, xem xu hướng tuần/tháng. | Market Ticker, Stat Cards, Price Table, Interactive Recharts. |
| **2. Nhà giao dịch / Nhà đầu tư ngắn hạn** | Cần tín hiệu kỹ thuật, dự báo giá ngắn hạn và cảnh báo khi giá chạm đáy/đỉnh để hành động ngay. | AI Forecast Panel (Holt-Winters, RSI), Price Alert Engine (Email Notification). |
| **3. Nhà nghiên cứu / Theo dõi vĩ mô** | Nắm bắt kịp thời các văn bản quy phạm pháp luật, chỉ thị điều hành của NHNN tác động tới giá vàng. | Automated News & Policy Hub (Phân trang, bộ lọc nguồn báo chí). |
| **4. Quản trị viên Hệ thống (Admin)** | Giám sát vận hành crawler, quản lý tài khoản người dùng, kích hoạt cập nhật dữ liệu tức thì. | Admin Dashboard, Crawler Operations Center, System Realtime Metrics. |
| **5. Tech Reviewer / Nhà tuyển dụng** | Đánh giá tư duy thiết kế hệ thống, Clean Architecture, xử lý bất đồng bộ, bảo mật RBAC/CSP/CSRF, CI/CD và chất lượng kiểm thử. | Monorepo structure, Adapter Pattern, Unit/Integration Test suite (113 tests). |

---

## 3. Kiến trúc Tổng thể Hệ thống 8 Phân hệ Tính năng

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                                GOLDPULSE PLATFORM v2.0                                 │
├───────────────────────────────────────────┬────────────────────────────────────────────┤
│         BACKEND & CORE ENGINES            │         FRONTEND & PRESENTATION            │
├───────────────────────────────────────────┼────────────────────────────────────────────┤
│ 1. Gold Crawler Engine (Adapter Pattern)  │ 4. Fintech Dashboard, Ticker & Table       │
│    (SJC, DOJI, PNJ - Fault Tolerance)     │    (Minimalist Light, JetBrains Mono tnum) │
│                                           │                                            │
│ 2. News Crawler & Deduplication Engine    │ 5. Interactive Recharts (7d/30d TimeSeries)│
│    (SBV, CafeF - Real publishedAt + Retry)│    (Dual Line Buy/Sell + CSV Export)       │
│                                           │                                            │
│ 3. AI Forecast, Quant & Chatbox Engine    │ 6. AI Forecasting & World Gold XAU/USD     │
│    (Holt Linear 3-14d, Wilder RSI, Gemini)│    (95% Confidence Band, Rate Simulator)   │
│                                           │                                            │
│ 7. Auth, RBAC, CSP/CSRF & Redis Scale     │ 8. User Auth, Profile & Price Alert Modals │
│    (JWT HttpOnly, Bcrypt, Upstash REST)   │    (Register/Login, Password, Alerts)      │
├───────────────────────────────────────────┴────────────────────────────────────────────┤
│ 9. Admin Operations Center (/admin) — KPI, Paginated Logs/Users/Alerts, Role Control   │
│ 10. Realtime SSE Stream, Vercel Cron, Multi-stage Docker, SQLite / Supabase PostgreSQL │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 4. Chi tiết Các Tính năng Cốt lõi

### 4.1. Phân hệ 1: Crawler Giá vàng Tự động (Adapter Pattern)
- **Nguồn dữ liệu**: SJC (Vàng miếng 1L-10L, Vàng nhẫn 99.99), DOJI (Hà Nội, TP.HCM, Hưng Thịnh Vượng), PNJ (Vàng miếng PNJ, Nữ trang 24K).
- **Thiết kế kỹ thuật**:
  - Giao diện chuẩn `IGoldPriceAdapter`. Mỗi đơn vị là một Adapter độc lập thực thi phương thức `fetchPrices()`.
  - **Khả năng chịu lỗi (Fault Tolerance)**: Sử dụng `Promise.allSettled` kết hợp bọc `try/catch` độc lập cho từng nguồn; khi một nguồn bị lỗi mạng hoặc thay đổi cấu trúc dữ liệu, các nguồn còn lại vẫn hoạt động bình thường.
  - Lưu vết nhật ký chi tiết vào bảng `CrawlLog` (trạng thái: `SUCCESS`, `PARTIAL`, `FAILED`).

### 4.2. Phân hệ 2: Crawler Tin tức & Chính sách Tự động (Deduplication)
- **Mục tiêu**: Thu thập tin tức chính sách, biến động thị trường và thông tư quản lý từ các cơ quan báo chí uy tín.
- **Thiết kế kỹ thuật**:
  - Giao diện chuẩn `INewsAdapter` mở rộng dễ dàng cho các đầu báo.
  - **Cơ chế Khử trùng lặp (Deduplication)**: Tự động chuẩn hóa tiêu đề và kiểm tra URL duy nhất trước khi ghi vào cơ sở dữ liệu để tránh tình trạng trùng lặp bài viết.
  - Hỗ trợ endpoint kích hoạt định kỳ `/api/cron/crawl-news` có xác thực bảo mật.

### 4.3. Phân hệ 3: Dashboard Tài chính & Trực quan hóa Dữ liệu (UI/UX)
- **Ngôn ngữ thiết kế**: Minimalist Light Fintech — Nền trắng tinh gọn, đường viền Slate thanh lịch, điểm nhấn Vàng kim Hổ phách (Amber `#F59E0B`).
- **Typography Chuyên nghiệp**:
  - Font **Inter** cho toàn bộ văn bản và tiêu đề hiển thị sắc nét.
  - Font **JetBrains Mono** với thuộc tính số liệu tài chính `tabular-nums` (`font-feature-settings: 'tnum'`), giúp các con số căn thẳng cột tuyệt đối, không bị giật layout khi số nhảy realtime.
- **Các thành phần giao diện**:
  - **Market Ticker**: Dải thông số nhanh SJC trên đỉnh trang hiển thị giá mua, giá bán và mức biến động.
  - **Stat Cards**: 4 thẻ chỉ số nhanh (Giá Mua SJC, Giá Bán SJC, Chênh lệch Spread, Xu hướng thị trường).
  - **Price Table**: Bảng so sánh đa thương hiệu với chỉ báo màu xanh lá (tăng) / đỏ (giảm), icon xu hướng và chênh lệch Mua - Bán.
  - **Interactive Chart (Recharts)**: Biểu đồ đường kép (Giá Mua & Giá Bán), bộ lọc khoảng thời gian 7 ngày / 30 ngày, selector chọn nhanh thương hiệu vàng.

### 4.4. Phân hệ 4: Dự báo Giá AI, Phân tích Định lượng & Trợ lý AI Chatbox
- **Mục tiêu**: Cung cấp dự báo định lượng ngắn hạn và hỗ trợ hỏi đáp dữ liệu thị trường thực tế thay vì nhận định cảm tính.
- **Thuật toán & Chỉ báo**:
  1. **Mô hình Holt's Linear Exponential Smoothing**:
     - Phân tích chuỗi thời gian lịch sử để bóc tách thành phần Mức độ (Level) và Xu hướng (Trend).
     - Dự báo giá bán cho 3–14 ngày tiếp theo (mặc định 5 ngày) cho đầy đủ 7 mã vàng SJC, DOJI, PNJ.
     - Tính toán khoảng tin cậy 95% (`lowerBound` / `upperBound`) và vẽ trực tiếp **dải vùng tin cậy** trên biểu đồ Recharts.
  2. **Chỉ số Sức mạnh Tương đối Wilder's Smoothed RSI (14 chu kỳ) & SMA-7 / SMA-20**:
     - Đánh giá trạng thái quá mua (Overbought: RSI > 70), quá bán (Oversold: RSI < 30) hoặc trung lập.
  3. **Tín hiệu Tham khảo (`ACCUMULATE` / `TAKE_PROFIT` / `NEUTRAL`)**:
     - Tổng hợp xung lực RSI và tương quan SMA-7/SMA-20 kèm bản diễn giải logic chi tiết.
  4. **Trợ lý AI Tài chính (`/api/chat`)**:
     - Tích hợp Google Gemini API (`gemini-2.5-pro` / `gemini-2.5-flash` / `gemini-2.0-flash`) có grounding dữ liệu trực tiếp từ DB GoldPulse, tự động fallback sang bộ phân tích nội bộ khi thiếu API key và từ chối trung thực các câu hỏi ngoài phạm vi.

### 4.5. Phân hệ 5: Xác thực Người dùng & Phân quyền (Auth & RBAC)
- **Mô hình bảo mật**:
  - Đăng ký và Đăng nhập với mật khẩu băm an toàn qua **bcrypt** (salt rounds = 10).
  - Quản lý phiên làm việc bằng **JSON Web Token (JWT)** lưu trữ trong Cookie an toàn (`HttpOnly`, `SameSite=Lax`, `Secure`).
  - Phân quyền theo vai trò (Role-Based Access Control):
    - `USER`: Sử dụng toàn bộ tính năng người dùng, cấu hình cảnh báo giá cá nhân.
    - `ADMIN`: Có toàn quyền truy cập khu vực quản trị `/admin`.

### 4.6. Phân hệ 6: Động cơ Cảnh báo Giá & Thông báo Email (Price Alert Engine)
- **Quy trình hoạt động**:
  1. Người dùng tạo quy tắc cảnh báo: Chọn loại vàng (SJC, DOJI, PNJ), chọn điều kiện (`ABOVE` - Vượt trên hoặc `BELOW` - Rơi xuống dưới), nhập mức giá mục tiêu.
  2. Mỗi khi có phiên crawl giá mới thành công, hệ thống tự động kích hoạt `/api/alerts/check`.
  3. Kiểm tra các quy tắc đang hoạt động (`isActive = true`), đối chiếu với giá thị trường mới nhất.
  4. Nếu thỏa mãn điều kiện và không nằm trong thời gian cooldown (chống spam thông báo), hệ thống kích hoạt gửi email thông báo chi tiết và lưu lịch sử kiểm toán vào bảng `AlertLog`.

### 4.7. Phân hệ 7: Trung tâm Điều hành & Quản trị Hệ thống (Admin Operations Center)
- **Địa chỉ truy cập**: `/admin` (Bảo vệ bằng RBAC Middleware kiểm tra role `ADMIN`).
- **Các phân khu điều hành**:
  - **Realtime Metrics**: Thống kê số lượng người dùng, quy tắc cảnh báo, số lượt email cảnh báo đã gửi, tổng dữ liệu giá và tin tức.
  - **Crawler Operations Center**: Theo dõi lịch sử các phiên crawl giá và tin tức gần nhất, tỷ lệ thành công/thất bại, thời gian chạy và số lượng bản ghi thu thập.
  - **Manual Trigger**: Nút bấm kích hoạt cào giá vàng và cào tin tức tức thì từ giao diện Admin.
  - **User & Alert Management**: Quản lý danh sách người dùng, xem xét các quy tắc cảnh báo giá toàn hệ thống.

### 4.8. Phân hệ 8: Đóng gói Triển khai & Khả năng Vận hành Đám mây
- **Docker hóa (`Dockerfile`) cho VPS / PaaS (Khuyên dùng cho Production)**: Cung cấp `Dockerfile` đa tầng (Multi-stage build, Next.js `standalone`) sẵn sàng chạy trên VPS đặt tại Việt Nam/Singapore hoặc PaaS container (Railway, Fly.io, Render). Hướng này đảm bảo crawler các nguồn Việt Nam ổn định, giữ tiến trình Node.js liên tục cho Event Bus SSE (`realtime-service.ts`), chủ động lịch cron 5 tác vụ và không bị giới hạn timeout ngắn.
- **Vercel Serverless & Cron (`vercel.json` + Supabase + Upstash Redis)**: Phù hợp triển khai nhanh cho Demo/MVP. Cần lưu ý generate Prisma Client theo `schema.postgresql.prisma`, cấu hình Upstash Redis REST cho đồng bộ đa instance, đặt region gần Việt Nam (`sin1`), và thay lịch cron hàng giờ bằng scheduler ngoài (GitHub Actions / cron-job.org) nếu sử dụng gói Vercel Hobby.
- **Lưu trữ Đa nền tảng**:
  - Hỗ trợ **SQLite với cơ chế giải quyết đường dẫn động (`resolveDatabaseUrl`)**: Tự động phát hiện môi trường local (Windows/OneDrive) hoặc Linux Container khi phát triển cục bộ.
  - Hỗ trợ **PostgreSQL (`schema.postgresql.prisma`)** cho môi trường Production qua `DATABASE_URL` (pooler) và `DIRECT_URL`.
- **Giám sát & An toàn vận hành**: Cung cấp endpoint `GET /api/health` kiểm tra kết nối DB/SSE và bắt buộc vận hành qua HTTPS ở Production để bảo vệ cookie phiên (`gp_token`) và Google OAuth (`gp_google_oauth`). Chi tiết kiến trúc triển khai xem tại mục 10 của [TECHNICAL_SPECIFICATION.md](./TECHNICAL_SPECIFICATION.md).

---

## 5. Tiêu chuẩn Thiết kế UI/UX & Tương tác

1. **Nguyên tắc Mobile-First**:
   - Màn hình điện thoại: Price Table tự động tinh gọn, hiển thị thanh cuộn ngang mượt mà hoặc card view; biểu đồ Recharts tự động co giãn 100% viewport width.
   - Thao tác nhanh: Nút mở Modal Auth và Modal Price Alert luôn sẵn sàng trên Header.
2. **Nguyên tắc Hiển thị Dữ liệu Tài chính**:
   - Tất cả giá tiền đều hiển thị kèm đơn vị rõ ràng (triệu VNĐ / lượng).
   - Màu sắc quy ước tài chính quốc tế: Xanh lá cây (`#16A34A` / `#22C55E`) cho mức tăng, Đỏ tươi (`#DC2626` / `#EF4444`) cho mức giảm, Xám Slate cho mức giá không đổi.
   - Biểu diễn rõ ràng mức chênh lệch Mua - Bán (Spread) giúp người dùng nhận biết biên độ lợi nhuận của nhà vàng.

---

## 6. Tiêu chuẩn Kỹ thuật & Đảm bảo Chất lượng (Quality Assurance)

- **Mã nguồn sạch (Clean Code)**: Phân tầng nghiêm ngặt giữa Data Access (Prisma), Business Logic (Services/Adapters) và Presentation (Next.js Pages/Components).
- **TypeScript Strict Mode**: Không sử dụng kiểu `any` tùy tiện, 100% dữ liệu truyền qua API đều có interface và schema kiểm soát.
- **Hệ thống Kiểm thử Tự động (Automated Test Suite)**:
  - **280+ bài kiểm thử tự động (Vitest)** xuyên suốt 3 workspace (`@goldpulse/crawler`, `@goldpulse/database`, `@goldpulse/web`) kèm **Playwright E2E Smoke Suite** trên Chromium thật:
    - Kiểm thử đồng bộ 100% giữa `schema.prisma` (SQLite) và `schema.postgresql.prisma` (PostgreSQL) với 13 models.
    - Kiểm thử bóc tách HTML/XML/JSON, chuẩn hóa đơn vị tiền tệ, SJC/DOJI/PNJ/BTMC & Coffee adapters và HTTP retry.
    - Kiểm thử khử trùng lặp URL, parse ngày xuất bản tiếng Việt (`publishedAt`), AI News Intelligence (sentiment/impactScore) và cảnh báo lỗi crawler liên tiếp cho Admin (`crawler-health-alert`).
    - Kiểm thử tổng hợp OHLC theo ngày (`DailyPriceRollup`) và cron nén dữ liệu cũ `/api/cron/retention`.
    - Kiểm thử Advanced Market Analytics (`/api/analytics/{history,compare,insights}`), Z-Score anomaly detection và thống kê đa khung thời gian (`7d/30d/90d/6m/1y`).
    - Kiểm thử Module AI Prediction đa biến (`Damped Holt's Linear Trend` 7/14/30 ngày, Walk-Forward MAE/RMSE/MAPE, `PredictionLog` audit).
    - Kiểm thử bảo mật xác thực người dùng (Local + Google OAuth 2.0 + Password Reset), bcrypt, JWT, CSP (`worker-src 'self'`), Same-Origin CSRF và Rate Limiting (in-memory & Upstash Redis REST).
    - Kiểm thử Smart Price Alert (`ABOVE/BELOW/PERCENT_UP/PERCENT_DOWN`), In-App Notifications, Email SMTP, Telegram Bot & Daily Digest, và PWA Web Push (`/api/notifications/push`, `/sw.js`, tự dọn subscription `410 Gone`).
    - Kiểm thử trình duyệt thật Playwright (`npm run test:e2e`): xác minh 6 trang cốt lõi tải HTTP 200, 0 lỗi console/hydration, 0 pageerror, chuyển đổi Theme/Ngôn ngữ và `/sw.js`.
- **Quy trình Git**: Commit rõ ràng, chuẩn Conventional Commits theo quy định tại `AGENTS.md`.
