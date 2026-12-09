# TÀI LIỆU PHƯƠNG ÁN KỸ THUẬT: GOLDPULSE PLATFORM (v4.0 — DUAL-ASSET FINTECH INTELLIGENCE)

> **Dự án**: GoldPulse – Fintech Intelligence (Nền tảng Phân tích, Dự báo AI & Cảnh báo Giá Vàng & Cà phê Việt Nam)  
> **Phiên bản**: 4.0 (Dual-Asset + PWA Web Push + Observability & OHLC Retention)  
> **Ngày cập nhật**: 2026-12-09  
> **Trạng thái**: Đã nghiệm thu — 13 Prisma Models (đồng bộ SQLite/PostgreSQL), 0 lỗi TypeScript/ESLint, 280+ Vitest tests & Playwright E2E passed

---

## 1. Tổng quan Kiến trúc Hệ thống Monorepo

GoldPulse được tổ chức dưới dạng **Monorepo chuẩn hóa bằng npm workspaces**, phân tách độc lập giữa tầng nghiệp vụ cốt lõi (Core Business Services), tầng giao tiếp dữ liệu (Data Access Layer) và tầng giao diện hiển thị / API Routes (Presentation Layer).

### 1.1. Sơ đồ Khối Kiến trúc Hệ thống

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                              GOLDPULSE MONOREPO (v2.0)                                 │
│                                                                                        │
│   ┌────────────────────────────────────────────────────────────────────────────────┐   │
│   │ apps/web (Next.js 15 Fullstack App Router)                                     │   │
│   │  ├── Presentation Layer:                                                       │   │
│   │  │   • Minimalist Light Fintech UI, Inter & JetBrains Mono (tabular-nums)      │   │
│   │  │   • MarketTicker, StatCards, PriceTable, PriceChart (Recharts)              │   │
│   │  │   • AIForecastPanel, AuthModal, PriceAlertModal, NewsHub                    │   │
│   │  │   • Admin Dashboard & Operations Center (/admin)                            │   │
│   │  └── RESTful API & Serverless Handlers:                                        │   │
│   │      • /api/prices (latest, history)    • /api/auth (register, login, me)      │   │
│   │      • /api/forecast (AI signals, RSI)  • /api/alerts (rules, check, notify)   │   │
│   │      • /api/admin (stats, crawls, users)• /api/cron (crawl, crawl-news)        │   │
│   └────────────────────────┬───────────────────────────────┬───────────────────────┘   │
│                            │ Import                        │ Import                    │
│   ┌────────────────────────┴─────────────┐   ┌─────────────┴───────────────────────┐   │
│   │ packages/crawler                     │   │ packages/database                   │   │
│   │  ├── Gold Adapters (SJC, DOJI, PNJ)  │   │  ├── Prisma Schema (6 Models)       │   │
│   │  │   [Adapter Pattern + Fault Tol.]  │   │  ├── SQLite Dynamic Path Resolver   │   │
│   │  ├── News Adapters (VnExpress...)    │   │  ├── PostgreSQL (Supabase ready)    │   │
│   │  │   [Deduplication Algorithm]       │   │  └── Seed Data (Policy & News)      │   │
│   │  └── Crawler Orchestrator Services   │   └─────────────────────┬───────────────┘   │
│   └────────────────────────┬─────────────┘                         │                   │
│                            │ Import                        Import  │                   │
│                            └───────────────────────┬───────────────┘                   │
│                                                    ▼                                   │
│                                      ┌───────────────────────────┐                     │
│                                      │ packages/types            │                     │
│                                      │  • DTOs, Entities         │                     │
│                                      │  • Adapter Interfaces     │                     │
│                                      │  • Forecasting & Signals  │                     │
│                                      └───────────────────────────┘                     │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

### 1.2. Danh mục Gói & Trách nhiệm (Workspaces Directory Map)

```
GoldPulse/
├── apps/
│   └── web/                               # Ứng dụng Web Fullstack Next.js 15
│       ├── app/
│       │   ├── (dashboard)/               # Trang chủ hiển thị Dashboard phân tích
│       │   ├── admin/                     # Trang Quản trị Hệ thống & Operations Center
│       │   └── api/                       # Bộ RESTful Route Handlers
│       │       ├── admin/                 # API Quản trị (stats, crawls, trigger, users, alerts)
│       │       ├── alerts/                # API Cấu hình cảnh báo & Trigger quét (/alerts/check)
│       │       ├── auth/                  # API Xác thực (register, login, logout, me)
│       │       ├── cron/                  # API Định kỳ (crawl, crawl-news)
│       │       ├── forecast/              # API Dự báo AI Holt-Winters & Chỉ báo RSI
│       │       ├── news/                  # API Tin tức chính sách có phân trang
│       │       └── prices/                # API Giá vàng (/latest kèm delta, /history)
│       ├── components/                    # Thư viện UI Components chuẩn Fintech
│       ├── lib/                           # Helpers: AI forecast, auth, alerts, email transporter
│       └── tests/                         # Bộ kiểm thử tích hợp API, Auth, Alerts, Forecast, Admin
├── packages/
│   ├── crawler/                           # Module Crawler độc lập
│   │   ├── src/
│   │   │   ├── adapters/                  # SjcAdapter, DojiAdapter, PnjAdapter
│   │   │   ├── news-adapters/             # VnExpressNewsAdapter, BaseNewsAdapter
│   │   │   ├── interfaces/                # IGoldPriceAdapter, INewsAdapter
│   │   │   ├── crawler.service.ts         # Điều phối cào giá vàng + Fault Tolerance
│   │   │   └── news-crawler.service.ts    # Điều phối cào tin tức + Deduplication
│   │   └── tests/                         # Unit tests cho các Adapter & Crawler Services
│   ├── database/                          # Module Quản lý Cơ sở Dữ liệu & ORM
│   │   ├── prisma/
│   │   │   ├── schema.prisma              # Định nghĩa 6 Models quan hệ
│   │   │   └── seed.ts                    # Script seed dữ liệu khởi tạo
│   │   ├── src/
│   │   │   └── client.ts                  # Dynamic path resolver & Prisma Client Singleton
│   │   └── tests/                         # Unit tests cho Database Client & CRUD operations
│   └── types/                             # Gói Định nghĩa Kiểu Dữ liệu (Strict TypeScript)
│       └── src/index.ts                   # Interfaces dùng chung trên toàn hệ thống
├── Dockerfile                             # Đóng gói Multi-stage Docker
├── vercel.json                            # Cấu hình Cron Jobs tự động trên Vercel
└── vitest.config.ts                       # Bộ cấu hình test tự động cho toàn monorepo
```

---

## 2. Thiết kế Cơ sở Dữ liệu Toàn diện (Prisma Schema v4.0 — 13 Models)

Cơ sở dữ liệu hiện quản lý **13 thực thể** (được kiểm tra đồng bộ tự động 100% giữa `schema.prisma` SQLite và `schema.postgresql.prisma` PostgreSQL qua `packages/database/tests/schema-sync.test.ts`):
- **Nhóm Thị trường & Lưu trữ dài hạn**: `GoldPrice`, `CoffeePrice`, `DailyPriceRollup` (OHLC theo ngày cho dữ liệu > 90 ngày), `News` (kèm AI sentiment/impactScore), `CrawlLog`.
- **Nhóm Người dùng & Bảo mật**: `User` (Local + Google OAuth + Telegram + Daily Digest), `PasswordResetToken`, `PushSubscription` (PWA Web Push VAPID theo thiết bị).
- **Nhóm Cảnh báo, Danh mục & AI**: `PriceAlert`, `AlertLog`, `Notification`, `PortfolioHolding`, `ChatMessage`, `PredictionLog`.

Dưới đây là cấu trúc cốt lõi của các thực thể nền tảng (chi tiết đầy đủ 13 models xem tại `packages/database/prisma/schema.prisma`):

### 2.1. Cấu trúc 6 Thực thể Dữ liệu

```prisma
datasource db {
  provider = "sqlite" // Hỗ trợ chuyển đổi sang "postgresql" cho Supabase Production
  url      = env("DATABASE_URL")
}

generator client {
  provider = "prisma-client-js"
}

// 1. Dữ liệu Giá vàng theo thời gian (Time-series)
model GoldPrice {
  id        String   @id @default(uuid())
  symbol    String   // SJC_1L, DOJI_HN, PNJ_24K...
  name      String   // Tên thương mại ("Vàng miếng SJC 1L - 10L")
  buyPrice  Float    // Giá mua vào (triệu VNĐ/lượng)
  sellPrice Float    // Giá bán ra (triệu VNĐ/lượng)
  source    String   // Nguồn dữ liệu ("SJC", "DOJI", "PNJ")
  createdAt DateTime @default(now())

  @@index([symbol, createdAt])
  @@index([createdAt])
}

// 2. Trung tâm Tin tức & Chính sách Quản lý Vàng
model News {
  id          String   @id @default(uuid())
  title       String   // Tiêu đề bài viết
  summary     String   // Tóm tắt nội dung chính sách
  source      String   // Cơ quan ban hành / Đầu báo (NHNN, VnExpress...)
  url         String   // URL bài viết gốc (Dùng khử trùng lặp)
  publishedAt DateTime // Ngày công bố chính sách
  createdAt   DateTime @default(now())

  @@index([publishedAt])
}

// 3. Nhật ký Vận hành Crawler (Audit & Monitoring)
model CrawlLog {
  id         String   @id @default(uuid())
  source     String   // "SJC", "DOJI", "PNJ", "NEWS" hoặc "ALL"
  status     String   // "SUCCESS" | "PARTIAL" | "FAILED"
  itemsCount Int      @default(0)
  error      String?  // Ghi nhận lỗi chi tiết (nếu có)
  createdAt  DateTime @default(now())
}

// 4. Tài khoản Người dùng & Phân quyền (Auth & RBAC)
model User {
  id           String       @id @default(uuid())
  email        String       @unique
  passwordHash String       // Băm bảo mật bằng bcrypt (10 rounds)
  name         String?
  role         String       @default("USER") // "USER" | "ADMIN"
  createdAt    DateTime     @default(now())
  alerts       PriceAlert[] // Quan hệ 1-N với quy tắc cảnh báo
}

// 5. Quy tắc Cảnh báo Biến động Giá (Price Alert Rules)
model PriceAlert {
  id              String     @id @default(uuid())
  userId          String
  user            User       @relation(fields: [userId], references: [id], onDelete: Cascade)
  symbol          String     // Loại vàng theo dõi (SJC_1L, DOJI_HN...)
  targetPrice     Float      // Ngưỡng giá mục tiêu (triệu VNĐ/lượng)
  condition       String     // "ABOVE" (Vượt trên) | "BELOW" (Rơi xuống dưới)
  channel         String     @default("EMAIL")
  isActive        Boolean    @default(true)
  lastTriggeredAt DateTime?  // Thời điểm kích hoạt gần nhất (Chống spam email)
  createdAt       DateTime   @default(now())
  logs            AlertLog[]

  @@index([symbol, isActive])
  @@index([userId])
}

// 6. Lịch sử Gửi Cảnh báo Giá (Alert Audit Logs)
model AlertLog {
  id          String     @id @default(uuid())
  alertId     String
  alert       PriceAlert @relation(fields: [alertId], references: [id], onDelete: Cascade)
  sentPrice   Float      // Mức giá thực tế tại thời điểm kích hoạt
  sentToEmail String     // Địa chỉ email nhận cảnh báo
  status      String     // "SUCCESS" | "FAILED"
  message     String?    // Chi tiết nội dung thông báo đã chuyển phát
  createdAt   DateTime   @default(now())

  @@index([alertId])
}
```

### 2.2. Cơ chế Giải quyết Đường dẫn SQLite Động (Dynamic Path Resolution)
- Nhằm khắc phục triệt để lỗi xung đột đường dẫn trên Windows (đặc biệt khi dự án nằm trong thư mục đồng bộ OneDrive) và đảm bảo tính tương thích khi đóng gói Docker Linux, tệp `packages/database/src/client.ts` tự động phát hiện đường dẫn tệp `dev.db` tuyệt đối:
  ```typescript
  const dbPath = path.resolve(__dirname, '../prisma/dev.db');
  process.env.DATABASE_URL = `file:${dbPath}`;
  ```
- Khi chuyển đổi sang môi trường Production Supabase: Chỉ cần cấu hình biến môi trường `DATABASE_URL=postgresql://...` và `DIRECT_URL=postgresql://...`, Prisma sẽ tự động chuyển sang cơ sở dữ liệu phân tán không cần sửa đổi mã nguồn.

---

## 3. Thiết kế Động cơ Crawler (Adapter Pattern Kép & Khử Trùng Lặp)

### 3.1. Crawler Giá vàng: Chuẩn Giao tiếp & Cơ chế Chịu Lỗi
- **Interface**:
  ```typescript
  export interface ScrapedGoldPrice {
    symbol: string;
    name: string;
    buyPrice: number;
    sellPrice: number;
    source: string;
  }

  export interface IGoldPriceAdapter {
    readonly source: string;
    fetchPrices(): Promise<ScrapedGoldPrice[]>;
  }
  ```
- **Triển khai Adapters**:
  - `SjcAdapter`: Thu thập dữ liệu vàng miếng 1L-10L và vàng nhẫn 99.99 từ cổng thông tin SJC.
  - `DojiAdapter`: Thu thập dữ liệu bảng giá DOJI Hà Nội, TP.HCM và nhẫn Hưng Thịnh Vượng.
  - `PnjAdapter`: Thu thập dữ liệu PNJ 24K và vàng miếng PNJ.
- **Khả năng chịu lỗi (Fault Tolerance Orchestration)**:
  `CrawlerService.crawlAll()` thực thi đồng thời thông qua `Promise.allSettled()`. Trường hợp một bên bị lỗi kết nối hoặc thay đổi giao diện DOM, hàm điều phối ghi nhận lỗi vào `CrawlLog` với trạng thái `PARTIAL` hoặc `FAILED` mà không làm sập ứng dụng, các nguồn hợp lệ còn lại vẫn được lưu vào cơ sở dữ liệu.

### 3.2. Crawler Tin tức: Chuẩn Giao tiếp & Khử Trùng Lặp (Deduplication)
- **Interface**:
  ```typescript
  export interface ScrapedNewsArticle {
    title: string;
    summary: string;
    source: string;
    url: string;
    publishedAt: Date;
  }

  export interface INewsAdapter {
    readonly source: string;
    fetchNews(): Promise<ScrapedNewsArticle[]>;
  }
  ```
- **Thuật toán Khử trùng lặp**:
  `NewsCrawlerService` kiểm tra sự tồn tại của URL hoặc tiêu đề bài viết trong cơ sở dữ liệu trước khi thêm mới. Chỉ những bài viết chưa từng tồn tại mới được tạo bản ghi, giúp tránh trùng lặp tin tức khi chạy cron định kỳ nhiều lần trong ngày.

---

## 4. Mô hình Toán học: Dự báo Giá AI & Phân tích Định lượng

Tệp `apps/web/lib/forecast-engine.ts` tích hợp hai mô hình toán học định lượng để cung cấp dữ liệu phân tích kỹ thuật khách quan cho nhà đầu tư:

### 4.1. Thuật toán Làm mịn Hàm mũ Holt-Winters (Triple Exponential Smoothing)
Được sử dụng để bóc tách chuỗi dữ liệu giá lịch sử thành 3 thành phần: Mức độ (Level), Xu hướng (Trend) và Mùa vụ (Seasonality) nhằm dự báo giá 3 ngày tiếp theo ($t+1, t+2, t+3$).

- **Công thức tính toán**:
  $$\text{Level: } L_t = \alpha (Y_t - S_{t-m}) + (1 - \alpha)(L_{t-1} + T_{t-1})$$
  $$\text{Trend: } T_t = \beta (L_t - L_{t-1}) + (1 - \beta)T_{t-1}$$
  $$\text{Seasonal: } S_t = \gamma (Y_t - L_t) + (1 - \gamma)S_{t-m}$$
  $$\text{Forecast (h bước): } \hat{Y}_{t+h} = L_t + h \cdot T_t + S_{t-m+h}$$
  *(Trong đó các siêu tham số làm mịn $\alpha = 0.3, \beta = 0.1, \gamma = 0.1$, độ dài chu kỳ $m = 7$ ngày).*

- **Khoảng tin cậy (Confidence Interval - 95%)**:
  Xác định dải biến động rủi ro dựa trên độ lệch chuẩn của phần dư dự báo (Standard Error of Residuals):
  $$\text{Upper Bound} = \hat{Y}_{t+h} + 1.96 \cdot \sigma \cdot \sqrt{h}$$
  $$\text{Lower Bound} = \hat{Y}_{t+h} - 1.96 \cdot \sigma \cdot \sqrt{h}$$

### 4.2. Chỉ số Sức mạnh Tương đối RSI (Relative Strength Index - 14 chu kỳ)
Đo lường tốc độ và sự thay đổi của các biến động giá để phát hiện trạng thái cực đoan của thị trường:
$$RS = \frac{\text{Trung bình Tăng 14 ngày}}{\text{Trung bình Giảm 14 ngày}}$$
$$RSI = 100 - \frac{100}{1 + RS}$$

- **Phân loại vùng thị trường**:
  - **Quá mua (Overbought - RSI > 70)**: Thị trường tăng quá nóng, áp lực chốt lời gia tăng.
  - **Quá bán (Oversold - RSI < 30)**: Thị trường giảm quá sâu, khả năng phục hồi kỹ thuật cao.
  - **Trung lập (Neutral - 30 ≤ RSI ≤ 70)**: Thị trường trong trạng thái tích lũy hoặc biến động đều.

### 4.3. Ma trận Quyết định Tín hiệu AI (AI Trading Signal Matrix)
Kết hợp xung lực RSI và độ dốc xu hướng (Trend Slope) của mô hình Holt-Winters:
- **Tín hiệu BUY (Mua)**: Khi RSI < 40 (hoặc vào vùng quá bán) VÀ Trend Slope > 0 (bắt đầu đảo chiều tăng). Độ tin cậy (Confidence) = 75% - 90%.
- **Tín hiệu SELL (Bán)**: Khi RSI > 65 (vào vùng quá mua) VÀ Trend Slope < 0 (bắt đầu suy yếu). Độ tin cậy = 75% - 90%.
- **Tín hiệu HOLD (Giữ)**: Khi các chỉ số nằm trong vùng trung lập hoặc có sự xung đột giữa RSI và Trend. Độ tin cậy = 60% - 70%.

---

## 5. Tầng Bảo mật, Xác thực & Phân quyền (Auth & RBAC)

### 5.1. Quản lý Mật khẩu & Mã hóa
- Sử dụng thư viện **bcrypt** với 10 vòng lặp (salt rounds = 10) để mã hóa một chiều mật khẩu người dùng trước khi lưu trữ vào trường `passwordHash`. Tuyệt đối không lưu plain text.

### 5.2. Quản lý Phiên làm việc (Session) qua JWT HttpOnly Cookie
- Sau khi xác thực thành công qua `/api/auth/login` hoặc `/api/auth/register`, server cấp phát một token **JSON Web Token (JWT)** mã hóa bằng khóa bí mật `JWT_SECRET`.
- Token được đính kèm vào HTTP Response dưới dạng cookie bảo mật cao:
  - `httpOnly: true` (Ngăn chặn hoàn toàn việc script mã độc XSS truy cập token).
  - `secure: true` (Bắt buộc chạy trên HTTPS ở môi trường Production).
  - `sameSite: 'lax'` (Bảo vệ người dùng khỏi các cuộc tấn công CSRF).
  - `maxAge: 7 * 24 * 60 * 60` (Hạn sử dụng phiên làm việc 7 ngày).

### 5.3. Ma trận Phân quyền theo Vai trò (Role-Based Access Control - RBAC)

| Vai trò (Role) | Xem Dashboard & Biểu đồ | Tạo Cảnh báo Giá cá nhân | Xem /admin | Kích hoạt Crawler thủ công | Quản lý Người dùng hệ thống |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Guest (Chưa đăng nhập)** | ✅ | ❌ | ❌ | ❌ | ❌ |
| **USER (Đã xác thực)** | ✅ | ✅ | ❌ | ❌ | ❌ |
| **ADMIN (Quản trị viên)** | ✅ | ✅ | ✅ | ✅ | ✅ |

- **Hàm thẩm định vai trò Quản trị**:
  Tất cả các route handler thuộc `/api/admin/*` đều bắt buộc gọi helper `verifyAdminRole(request)`:
  1. Đọc cookie `goldpulse_token`.
  2. Xác minh chữ ký JWT và thời hạn sử dụng.
  3. Kiểm tra trường `payload.role === 'ADMIN'`. Nếu vi phạm, lập tức trả về mã lỗi `403 Forbidden` hoặc `401 Unauthorized`.

---

## 6. Động cơ Cảnh báo Giá Tự động & Dịch vụ Gửi Email

### 6.1. Quy trình Hoạt động (Workflow)
```
[Crawl Thành Công] ──► Gọi /api/alerts/check
                               │
                               ▼
            Truy vấn các quy tắc: isActive = true
                               │
                               ▼
        Đối chiếu giá mới nhất với targetPrice & condition
               ┌───────────────┴───────────────┐
               ▼                               ▼
    Thỏa mãn điều kiện             Không thỏa mãn (Bỏ qua)
               │
               ▼
   Kiểm tra Cooldown (Chống Spam)
   (lastTriggeredAt cách > 4 tiếng?)
               ┌───────────────┴───────────────┐
               ▼                               ▼
            Đủ điều kiện                  Chưa hết cooldown (Bỏ qua)
               │
               ▼
   Gửi thông báo Email chi tiết
   Cập nhật lastTriggeredAt
   Ghi lịch sử kiểm toán vào AlertLog
```

### 6.2. Dịch vụ Chuyển phát Email (Fintech Email Transporter)
- Tệp `apps/web/lib/email-service.ts` hỗ trợ 2 chế độ:
  1. **Production Mode**: Kết nối SMTP máy chủ thực tế (SendGrid, Resend, Amazon SES hoặc Gmail App Password) qua các biến môi trường `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`.
  2. **Simulator / Test Mode**: Khi chạy trong môi trường dev/test hoặc chưa cấu hình SMTP, hệ thống tự động kích hoạt **Fintech Email Simulator**, sinh mã định danh `messageId` mô phỏng và ghi log chi tiết nội dung cảnh báo ra console giúp quá trình kiểm thử tự động không phụ thuộc vào internet.

---

## 7. Đặc tả Toàn diện Bộ RESTful API

### 7.1. Nhóm API Dữ liệu Giá & Thị trường
- `GET /api/prices/latest`:
  - Trả về danh sách giá mới nhất của các thương hiệu.
  - Tự động tính toán mức biến động so với phiên trước: `deltaBuy`, `deltaSell`, tỷ lệ `%` và mức chênh lệch `spread = sellPrice - buyPrice`.
- `GET /api/prices/history?symbol=SJC_1L&range=7d|30d`:
  - Trả về mảng dữ liệu chuỗi thời gian `{ timestamp, buyPrice, sellPrice }` được chuẩn hóa phục vụ vẽ biểu đồ Recharts.

### 7.2. Nhóm API Dự báo AI & Phân tích
- `GET /api/forecast?symbol=SJC_1L`:
  - Trả về giá hiện tại, chỉ số RSI (kèm đánh giá Overbought/Oversold/Neutral), khuyến nghị tín hiệu AI (`BUY`/`SELL`/`HOLD`), độ tin cậy và mảng 3 ngày dự báo Holt-Winters kèm biên trên/dưới.

### 7.3. Nhóm API Tin tức & Chính sách
- `GET /api/news?page=1&limit=6`:
  - Trả về danh sách tin tức chính sách sắp xếp theo ngày công bố mới nhất, đi kèm metadata phân trang (`page`, `limit`, `totalItems`, `totalPages`).

### 7.4. Nhóm API Xác thực Người dùng (Auth)
- `POST /api/auth/register`: Nhận `{ email, password, name }`, kiểm tra trùng lặp email, băm bcrypt, tạo user và trả về cookie phiên làm việc.
- `POST /api/auth/login`: Nhận `{ email, password }`, so khớp mật khẩu bcrypt, tạo JWT token gắn vào HttpOnly cookie.
- `POST /api/auth/logout`: Xóa bỏ cookie `goldpulse_token` để kết thúc phiên làm việc.
- `GET /api/auth/me`: Đọc cookie token, xác minh phiên và trả về thông tin người dùng hiện tại `{ id, email, name, role }`.

### 7.5. Nhóm API Cảnh báo Giá (Alerts)
- `GET /api/alerts`: Trả về danh sách quy tắc cảnh báo của người dùng đang đăng nhập.
- `POST /api/alerts`: Tạo quy tắc cảnh báo mới `{ symbol, targetPrice, condition, channel }`.
- `DELETE /api/alerts?id=...`: Xóa quy tắc cảnh báo.
- `POST /api/alerts/check`: Quét tự động toàn bộ quy tắc kích hoạt và gửi email thông báo.

### 7.6. Nhóm API Quản trị Hệ thống (Admin Only)
- `GET /api/admin/stats`: Trả về số liệu thống kê thời gian thực (tổng users, alerts active, emails sent, prices, news).
- `GET /api/admin/crawls`: Trả về danh sách 50 phiên crawl gần nhất kèm chi tiết log lỗi.
- `POST /api/admin/crawls/trigger`: Kích hoạt crawler thủ công ngay trên giao diện Admin (`target: "prices" | "news" | "all"`).
- `GET /api/admin/users`: Danh sách toàn bộ tài khoản người dùng và vai trò trong hệ thống.
- `GET /api/admin/alerts`: Danh sách toàn bộ quy tắc cảnh báo trên toàn hệ thống kèm trạng thái.

### 7.7. Nhóm API Cron Vận hành Tự động
- `GET /api/cron/crawl`: Endpoint cào giá vàng định kỳ, bảo vệ bằng header `Authorization: Bearer <CRON_SECRET>`.
- `GET /api/cron/crawl-news`: Endpoint cào tin tức chính sách định kỳ, bảo vệ bằng header `Authorization: Bearer <CRON_SECRET>`.

---

## 8. Tiêu chuẩn Thiết kế Giao diện & Typography Fintech

1. **Hệ thống Font Chữ Kép**:
   - **Inter**: Font không chân hiện đại, độ dễ đọc cao trên màn hình kỹ thuật số, áp dụng cho tiêu đề, nội dung thẻ, tin tức và các nút bấm điều hướng.
   - **JetBrains Mono với `tabular-nums`**: Font đơn cách chuyên dụng cho giới lập trình và tài chính, áp dụng cho toàn bộ các số liệu giá Mua, giá Bán, tỷ lệ phần trăm và các mốc thời gian.
   - **Quy tắc CSS `tabular-nums`**:
     ```css
     .font-mono, table td, .tabular-nums {
       font-variant-numeric: tabular-nums;
       font-feature-settings: 'tnum';
     }
     ```
     Đảm bảo chiều rộng của tất cả các chữ số (từ 0 đến 9) hoàn toàn bằng nhau, ngăn chặn hiện tượng giật rung layout cột khi số liệu cập nhật nhảy liên tục.

2. **Bảng màu Minimalist Light Fintech**:
   - **Nền chính**: Trắng tinh khôi `#FFFFFF` và nền phụ xám nhạt `#F8FAFC` tạo cảm giác thanh thoát, chuyên nghiệp.
   - **Đường biên viền**: Slate thanh mảnh `#E2E8F0` phân chia rành mạch các khối chức năng.
   - **Điểm nhấn Vàng kim Hổ phách**: `#F59E0B` (Amber-500) và `#D97706` (Amber-600) đại diện cho màu sắc vàng quý kim.
   - **Chỉ báo biến động**: Xanh lá cây tăng trưởng `#16A34A` và Đỏ cảnh báo sụt giảm `#DC2626`.

---

## 9. Chiến lược Kiểm thử Tự động Toàn diện (129/129 Tests Passed)

Dự án thiết lập hệ thống kiểm thử tự động bằng **Vitest** bao phủ 100% các thành phần nghiệp vụ, tuân thủ nguyên tắc cách ly và không phụ thuộc mạng:

```
┌────────────────────────────────────────────────────────────────────────┐
│            KẾT QUẢ KIỂM THỬ TỰ ĐỘNG TOÀN HỆ THỐNG (v3.0)               │
├───────────────────────────────┬────────────┬─────────────┬─────────────┤
│ Gói / Module                  │ Tệp Test   │ Số bài Test │ Trạng thái  │
├───────────────────────────────┼────────────┼─────────────┼─────────────┤
│ @goldpulse/crawler            │ 2 tệp      │ 16 tests    │ ✅ 100% Pass│
│  • crawler.test.ts (SJC/DOJI/ │            │  9 tests    │             │
│    PNJ/BTMC + HTTP retry)     │            │             │             │
│  • news-crawler.test.ts       │            │  7 tests    │             │
├───────────────────────────────┼────────────┼─────────────┼─────────────┤
│ @goldpulse/database           │ 1 tệp      │  4 tests    │ ✅ 100% Pass│
│  • database.test.ts           │            │  4 tests    │             │
├───────────────────────────────┼────────────┼─────────────┼─────────────┤
│ @goldpulse/web                │ 16 tệp     │ 109 tests   │ ✅ 100% Pass│
│  • analytics.test.ts (Phase 1)│            │  5 tests    │             │
│  • prediction.test.ts (Phase2)│            │  5 tests    │             │
│  • smart-alerts.test.ts (P3)  │            │  1 test     │             │
│  • chat.test.ts (Phase 4)     │            │ 15 tests    │             │
│  • alerts.test.ts             │            │ 10 tests    │             │
│  • forecasting.test.ts        │            │ 10 tests    │             │
│  • api.test.ts                │            │  9 tests    │             │
│  • optimizations.test.ts      │            │  9 tests    │             │
│  • auth.test.ts               │            │  8 tests    │             │
│  • realtime.test.ts           │            │  8 tests    │             │
│  • admin.test.ts              │            │  7 tests    │             │
│  • rate-limit.test.ts         │            │  5 tests    │             │
│  • validators.test.ts         │            │  5 tests    │             │
│  • world-gold.test.ts         │            │  5 tests    │             │
│  • formatters.test.ts         │            │  4 tests    │             │
│  • csrf.test.ts               │            │  3 tests    │             │
├───────────────────────────────┴────────────┴─────────────┴─────────────┤
│ TỔNG CỘNG: 19 tệp kiểm thử — 129 bài kiểm thử hoàn tất xuất sắc        │
└────────────────────────────────────────────────────────────────────────┘
```

### 9.1. Bổ sung Kiến trúc v3.0 — 4 Phân hệ Fintech Intelligence

1. **Phase 1 — Advanced Gold Market Analytics (`/analytics`)**:
   - `packages/crawler/src/adapters/btmc.adapter.ts`: Thu thập giá vàng Bảo Tín Minh Châu (`BTMC_SJC`, `BTMC_NHAN`).
   - `apps/web/lib/analytics-service.ts` + `/api/analytics/{history,compare,insights}`: Lịch sử `7d/30d/90d/6m/1y` (cảnh báo minh bạch khi lịch sử DB chưa đủ), so sánh đa thương hiệu, quy đổi XAU/USD ghi rõ giả định thuế/phí, phát hiện phiên biến động bất thường Z-Score.
2. **Phase 2 — AI Gold Price Prediction (`/prediction`)**:
   - Module độc lập `apps/web/lib/prediction/` (`model.ts`, `explainer.ts`, `service.ts`, `index.ts`) + `GET /api/prediction`.
   - Dự báo 7/14/30 ngày cho SJC, DOJI, PNJ, BTMC và XAU/USD (DEMO MODE minh bạch khi DB chưa có chuỗi XAU/USD); Walk-Forward Backtest tính MAE, RMSE, MAPE; hỗ trợ tùy chọn nối Python ML microservice qua `AI_PREDICTION_SERVICE_URL`.
3. **Phase 3 — Smart Gold Price Alert & In-App Notifications (`/alerts`)**:
   - Mở rộng bảng `PriceAlert` thêm `percentThreshold Float?` và `baselinePrice Float?` cho điều kiện `PERCENT_UP` / `PERCENT_DOWN`.
   - Bổ sung bảng `Notification` (`userId`, `alertId`, `title`, `message`, `type`, `isRead`, `createdAt`) cùng API `GET/PATCH /api/notifications` và component `NotificationBell` gắn trên thanh điều hướng.
   - Hỗ trợ chỉnh sửa inline (`PATCH /api/alerts`), cập nhật `baselinePrice` và cooldown 120 phút chống spam.
4. **Phase 4 — AI Financial Assistant toàn cục**:
   - `GlobalChatboxMount` gắn trên `apps/web/app/layout.tsx`, lưu lịch sử trên `localStorage`.
   - `chat-context.ts` và `chat-service.ts` tích hợp lịch sử 30 ngày, module `AI Prediction`, giải thích chênh lệch nội – ngoại, so sánh thương hiệu và sinh dữ liệu biểu đồ có cấu trúc (`ChatChartData`) để render mini-chart Recharts nội tuyến kèm nguồn dữ liệu (`dataSources`) và thời điểm cập nhật (`dataUpdatedAt`).

---

## 10. Phương án Triển khai & Vận hành Đám mây (Cloud & DevOps)

### 10.1. Đặc thù Kiến trúc Ảnh hưởng đến Lựa chọn Hạ tầng

Trước khi chọn nền tảng deploy, cần nắm 5 đặc điểm runtime thực tế trong mã nguồn GoldPulse:

1. **Monorepo hợp nhất không cần backend riêng:** Toàn bộ giao diện, REST API, thuật toán dự báo định lượng (`apps/web/lib/prediction/` dùng Damped Holt + Walk-Forward Backtest bằng TypeScript) và bộ crawler (`packages/crawler` dùng `axios` + `cheerio` thuần HTTP, không cần Chromium/Puppeteer) đều chạy trong ứng dụng Next.js 15 (`apps/web`). Biến `AI_PREDICTION_SERVICE_URL` trong `.env.example` hiện chỉ là cấu hình dự phòng chưa gọi tới Python microservice.
2. **Không ghi tệp lên ổ đĩa lúc vận hành:** Các route API không lưu tệp upload cục bộ; trạng thái bền vững nằm hoàn toàn trong cơ sở dữ liệu (trừ trường hợp dùng SQLite `dev.db` khi phát triển cục bộ).
3. **Crawler truy cập trực tiếp nguồn dữ liệu Việt Nam:** Các adapter trong `packages/crawler/src/adapters/` gọi HTTP/HTTPS tới `sjc.com.vn`, `giavang.doji.vn`, `giavang.pnj.com.vn`, `api.btmc.vn` (HTTP), `sbv.gov.vn`, `cafef.vn`, `giacaphe.com`, `tintaynguyen.com`, `nongnghiep.vn` cùng các API quốc tế (`query1.finance.yahoo.com`, `api.gold-api.com`, `open.er-api.com`).
4. **SSE Realtime kết hợp In-Memory Event Bus & DB Poll:** `GET /api/prices/stream` (`apps/web/lib/realtime-service.ts`) quản lý kết nối bằng `globalThis.__goldpulseMarketListeners`, kết hợp kiểm tra snapshot DB mỗi `15_000` ms, gửi heartbeat mỗi `20_000` ms và tự đóng phiên sau `SSE_MAX_LIFETIME_MS` (mặc định `55_000` ms) để trình duyệt tự nối lại hoặc chuyển sang polling `30_000` ms (`apps/web/lib/use-realtime-market.ts`).
5. **Tác vụ có thời lượng thực thi dài & Yêu cầu HTTPS Production:** AI Chat (`apps/web/lib/chat-service.ts`) đặt `GEMINI_TIMEOUT_MS = 25_000` với chuỗi fallback tối đa 3 model; các cron crawler chạy HTTP retry (`timeoutMs: 8000`, `maxRetries: 2`) nối tiếp `checkAndTriggerPriceAlerts` và gửi Email/Telegram. Đồng thời cookie `gp_token` (`apps/web/lib/auth.ts`) và `gp_google_oauth` (`apps/web/lib/google-oauth.ts`) đặt `secure: true` khi `NODE_ENV === 'production'`, nên bản production **bắt buộc chạy qua HTTPS**.

### 10.2. So sánh Phương án Triển khai & Khuyến nghị

| Tiêu chí | Phương án A: Docker trên VPS (VN/Singapore) *(Khuyên dùng cho Production)* | Phương án B: PaaS Container (Railway / Fly.io / Render) | Phương án C: Vercel Serverless + Supabase *(Phù hợp Demo / MVP)* |
|---|---|---|---|
| **Độ ổn định Crawler VN** | Cao nhất khi đặt tại VN/Singapore (ít bị WAF chặn hoặc timeout từ IP Âu/Mỹ) | Tốt nếu chọn region Singapore (Railway / Fly.io) | Trung bình–Khá nếu đặt region `sin1`; vẫn có rủi ro IP cloud bị nguồn VN giới hạn |
| **SSE Realtime (`realtime-service.ts`)** | Chạy 1 tiến trình `node apps/web/server.js`, `notifyMarketPricesUpdated()` đẩy tức thời tới mọi client | Tốt nếu giữ container chạy 24/7 (tránh gói free tự sleep) | Chạy theo cơ chế ngắt `55s` + reconnect; mỗi instance giữ listener riêng nên phụ thuộc vòng poll DB `15s` |
| **Cron Jobs (5 lịch định kỳ)** | Tự do đặt `crontab` / scheduler nội bộ không giới hạn tần suất | Dùng scheduler của nền tảng hoặc cron container riêng | Gói Vercel Hobby giới hạn tần suất/số lượng cron; cần tách cron sang dịch vụ ngoài hoặc nâng Pro |
| **Timeout AI Chat & Daily Digest** | Không bị cắt bởi giới hạn ngắn của serverless | Không bị cắt bởi giới hạn serverless | Cần cấu hình `maxDuration` phù hợp gói Vercel (các route hiện chưa export `maxDuration`) |
| **Cơ sở dữ liệu & Cache** | Managed PostgreSQL (Supabase/Neon) hoặc Postgres container; Redis tùy chọn | Managed PostgreSQL + Redis tùy chọn | Bắt buộc PostgreSQL (Supabase/Neon) + khuyến nghị Upstash Redis REST cho đa instance |
| **Công sức vận hành** | Cần tự cấu hình Reverse Proxy (Nginx/Caddy) + SSL & bảo trì VPS | Thấp, dùng trực tiếp `Dockerfile` và HTTPS có sẵn | Thấp nhất cho Frontend/API, nhưng cần chỉnh build Prisma & cron ngoài nếu dùng Hobby |

- **Khuyến nghị tổng thể:**
  - Chọn **Phương án A (VPS VN/Singapore + Docker)** hoặc **Phương án B (Railway/Fly.io region Singapore chạy `Dockerfile` + Managed PostgreSQL)** nếu mục tiêu là vận hành ổn định, crawl nguồn Việt Nam đều đặn theo giờ, SSE mượt và không lo giới hạn timeout/cron.
  - Chọn **Phương án C (Vercel + Supabase PostgreSQL + Upstash Redis + Cron ngoài)** nếu ưu tiên triển khai nhanh, chi phí khởi điểm thấp cho mục đích demo hoặc MVP, với điều kiện xử lý đúng các lưu ý ở mục 10.3.

### 10.3. Cấu hình Serverless, Cron Jobs (`vercel.json`) & Lưu ý Vercel

Cấu hình `vercel.json` hiện tại định nghĩa **6 Cron Jobs** (giờ UTC; múi giờ Việt Nam là UTC+7):

```json
{
  "crons": [
    {
      "path": "/api/cron/crawl",
      "schedule": "0 * * * *"
    },
    {
      "path": "/api/cron/crawl-coffee",
      "schedule": "15 * * * *"
    },
    {
      "path": "/api/cron/crawl-news",
      "schedule": "0 */2 * * *"
    },
    {
      "path": "/api/cron/daily-digest?session=MORNING",
      "schedule": "30 1 * * *"
    },
    {
      "path": "/api/cron/daily-digest?session=EVENING",
      "schedule": "0 10 * * *"
    },
    {
      "path": "/api/cron/retention",
      "schedule": "0 2 * * *"
    }
  ]
}
```

- `/api/cron/crawl` (`0 * * * *`): Cào giá vàng (SJC, DOJI, PNJ, BTMC), quét cảnh báo `GOLD`, phát tán SSE và kiểm tra cảnh báo lỗi crawler liên tiếp (`crawler-health-alert.ts`).
- `/api/cron/crawl-coffee` (`15 * * * *`): Cào giá cà phê nội địa & sàn quốc tế, quét cảnh báo `COFFEE` và kiểm tra sức khỏe crawler.
- `/api/cron/crawl-news` (`0 */2 * * *`): Cào tin tức chính sách Vàng & Cà phê kèm khử trùng lặp URL.
- `/api/cron/daily-digest?session=MORNING` (`30 1 * * *` UTC = 08:30 giờ VN) & `EVENING` (`0 10 * * *` UTC = 17:00 giờ VN): Gửi bản tin thị trường qua Email/Telegram.
- `/api/cron/retention` (`0 2 * * *` UTC = 09:00 giờ VN): Tổng hợp OHLC theo ngày vào `DailyPriceRollup` cho dữ liệu > 90 ngày và nén các bản ghi intraday dư thừa.

**4 lưu ý bắt buộc khi triển khai lên Vercel:**
1. **Lịch Cron trên Vercel Hobby:** Gói miễn phí (Hobby) giới hạn số lượng và tần suất cron (không cho phép chạy hàng giờ như cấu hình trên). Nếu dùng Vercel Hobby, cần lược bỏ cron dày đặc trong `vercel.json` và dùng **GitHub Actions (`schedule`)** hoặc **cron-job.org** gọi HTTP `GET`/`POST` tới các endpoint `/api/cron/*` kèm header `Authorization: Bearer <CRON_SECRET>`.
2. **Generate đúng Prisma Schema PostgreSQL:** Lệnh mặc định `npm run generate` trong `packages/database/package.json` đọc `prisma/schema.prisma` (`sqlite`). Trên Vercel Build Command, bắt buộc chạy tường minh:
   ```bash
   npx --workspace=packages/database prisma generate --schema=prisma/schema.postgresql.prisma && npm run build
   ```
3. **Chọn Function Region & Theo dõi Timeout:** Cấu hình Function Region tại **Singapore (`sin1`)** gần DB Supabase (`ap-southeast-1`) và các nguồn crawl Việt Nam; đồng thời cân nhắc bổ sung `export const maxDuration` cho `/api/chat` và `/api/cron/*` tùy theo giới hạn gói Vercel.
4. **Bật Upstash Redis REST:** Khai báo `UPSTASH_REDIS_REST_URL` và `UPSTASH_REDIS_REST_TOKEN` để đồng bộ Rate Limiting (`apps/web/lib/rate-limit.ts`) và cache giá thế giới (`world-gold-service.ts`, `world-coffee-service.ts`) giữa các serverless instances.

### 10.4. Đóng gói Container Đa tầng (`Dockerfile`) & Chạy trên VPS / PaaS

`Dockerfile` sử dụng kiến trúc **Multi-stage build** trên nền `node:20-alpine3.21` (4 stage: `base` → `deps` → `builder` → `runner`), kích hoạt `DOCKER_BUILD=1` để `apps/web/next.config.ts` xuất bản `output: 'standalone'`, chạy dưới user không đặc quyền `nextjs` tại cổng `3000` (`node apps/web/server.js`).

```bash
# 1. Build image cho môi trường Production dùng PostgreSQL
docker build \
  --build-arg PRISMA_SCHEMA=schema.postgresql.prisma \
  -t goldpulse:latest .

# 2. Đồng bộ schema lên PostgreSQL trước khi khởi chạy (từ thư mục repo hoặc CI)
DATABASE_URL="postgresql://..." DIRECT_URL="postgresql://..." \
  npx --workspace=packages/database prisma db push --schema=prisma/schema.postgresql.prisma

# 3. Khởi chạy container
docker run -d --name goldpulse -p 3000:3000 --restart unless-stopped \
  -e DATABASE_URL="postgresql://..." \
  -e DIRECT_URL="postgresql://..." \
  -e JWT_SECRET="your_strong_random_jwt_secret_min_32_chars" \
  -e CRON_SECRET="your_strong_random_cron_secret_min_32_chars" \
  -e NEXT_PUBLIC_APP_URL="https://your-domain.com" \
  goldpulse:latest
```

Trên VPS, cấu hình `crontab` gọi trực tiếp vào `http://127.0.0.1:3000/api/cron/...` theo đúng lịch mong muốn:

```cron
0 * * * * curl -fsS -H "Authorization: Bearer $CRON_SECRET" http://127.0.0.1:3000/api/cron/crawl >/dev/null
15 * * * * curl -fsS -H "Authorization: Bearer $CRON_SECRET" http://127.0.0.1:3000/api/cron/crawl-coffee >/dev/null
0 */2 * * * curl -fsS -H "Authorization: Bearer $CRON_SECRET" http://127.0.0.1:3000/api/cron/crawl-news >/dev/null
30 1 * * * curl -fsS -H "Authorization: Bearer $CRON_SECRET" "http://127.0.0.1:3000/api/cron/daily-digest?session=MORNING" >/dev/null
0 10 * * * curl -fsS -H "Authorization: Bearer $CRON_SECRET" "http://127.0.0.1:3000/api/cron/daily-digest?session=EVENING" >/dev/null
```

### 10.5. Danh mục Biến Môi trường (`.env.example`)

| Nhóm | Biến môi trường | Bắt buộc Production | Ghi chú |
|---|---|:---:|---|
| **Database** | `DATABASE_URL`, `DIRECT_URL` | ✅ | Dùng `schema.postgresql.prisma`; trên Supabase dùng pooler cổng `6543` (`?pgbouncer=true`) cho `DATABASE_URL` và cổng `5432` cho `DIRECT_URL` |
| **Bảo mật & App URL** | `JWT_SECRET`, `CRON_SECRET`, `NEXT_PUBLIC_APP_URL` | ✅ | Thiếu `JWT_SECRET` hoặc `CRON_SECRET` khi `NODE_ENV=production` sẽ throw lỗi; `NEXT_PUBLIC_APP_URL` phải dùng `https://...` |
| **Google OAuth** | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | Tùy chọn | Authorized redirect URI: `https://<domain>/api/auth/google/callback` |
| **Email SMTP** | `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Tùy chọn | Để trống sẽ chạy Fintech Email Simulator |
| **Telegram Bot** | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME` | Tùy chọn | Để trống sẽ chạy Telegram Simulator |
| **PWA Web Push** | `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Tùy chọn | Tạo bằng `npx web-push generate-vapid-keys`; để trống sẽ chạy Web Push Simulator |
| **AI Chat (Gemini)** | `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_BALANCED_MODEL`, `GEMINI_FALLBACK_MODELS` | Tùy chọn | Mặc định chuỗi `gemini-2.5-pro` → `gemini-2.5-flash` → `gemini-2.0-flash`; thiếu key tự động chạy phân tích nội bộ |
| **Redis & SSE** | `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `SSE_MAX_LIFETIME_MS` | Khuyến nghị (Serverless) | Đồng bộ rate limit & cache đa instance; `SSE_MAX_LIFETIME_MS` mặc định `55000` |
| **ML mở rộng** | `AI_PREDICTION_SERVICE_URL` | Dự phòng | Biến tùy chọn dự phòng cho Python ML microservice ngoài |

### 10.6. Checklist Go-Live & Giám sát Vận hành

1. **Xác minh HTTPS & Cookies:** Đảm bảo Reverse Proxy/CDN kết thúc SSL chuẩn và truyền `X-Forwarded-Proto: https` / `X-Forwarded-Host` để đăng nhập JWT và Google OAuth PKCE hoạt động bình thường.
2. **Kiểm tra Health Check:** Gắn endpoint `GET /api/health` (`apps/web/app/api/health/route.ts`) vào hệ thống giám sát uptime hoặc container healthcheck (trả HTTP `200`, `status: 'ok'`, `database: 'up'`, `latencyMs`, `activeSseSubscribers`, `crawlerHealth`).
3. **Chạy thử Crawler & Cron sau deploy:** Gọi kiểm tra `/api/cron/crawl`, `/api/cron/crawl-coffee`, `/api/cron/crawl-news` bằng `CRON_SECRET` và kiểm tra nhật ký trong `/admin` (`CrawlLog`) để chắc chắn IP máy chủ không bị các trang nguồn Việt Nam chặn.
