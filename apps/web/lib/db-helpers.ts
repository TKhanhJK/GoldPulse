/**
 * Các tiện ích truy vấn cơ sở dữ liệu tương thích chéo giữa SQLite (local/test) và PostgreSQL (production).
 */

export interface ContainsFilter {
  contains: string;
}

/**
 * Xác định nhanh datasource hiện tại có phải PostgreSQL hay không dựa trên DATABASE_URL.
 */
export function isPostgresDatabaseUrl(databaseUrl: string | undefined = process.env.DATABASE_URL): boolean {
  if (!databaseUrl) return false;
  return /^postgres(ql)?:/i.test(databaseUrl.trim());
}

/**
 * Tạo bộ lọc `contains` không phân biệt hoa/thường trên PostgreSQL (`mode: 'insensitive'`)
 * nhưng vẫn tương thích kiểu TypeScript và runtime của SQLite Prisma Client.
 */
export function buildContainsFilter(
  query: string,
  databaseUrl: string | undefined = process.env.DATABASE_URL
): ContainsFilter {
  if (isPostgresDatabaseUrl(databaseUrl)) {
    return { contains: query, mode: 'insensitive' } as ContainsFilter;
  }
  return { contains: query };
}

/**
 * Chuẩn hóa giá trị thời gian trả về từ `$queryRaw` (Date, epoch ms number/bigint, hoặc chuỗi ISO) thành Date.
 */
export function normalizeSqlDate(value: unknown): Date {
  if (value instanceof Date) {
    return value;
  }
  if (typeof value === 'bigint') {
    return new Date(Number(value));
  }
  if (typeof value === 'number') {
    return new Date(value);
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (/^\d+$/.test(trimmed)) {
      return new Date(Number(trimmed));
    }
    return new Date(trimmed);
  }
  return new Date(0);
}

/**
 * Chuyển đổi an toàn giá trị số từ `$queryRaw` thành number hữu hạn.
 */
export function toFiniteNumber(value: unknown): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  if (typeof value === 'bigint') {
    return Number(value);
  }
  if (typeof value === 'string') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

/**
 * Gom nhóm tối đa 2 bản ghi mới nhất theo từng `symbol` (bản ghi hiện tại + bản ghi liền trước)
 * từ danh sách đã được sắp xếp theo `rn` tăng dần.
 */
export function groupTopTwoBySymbol<T extends { symbol: string }>(
  rows: T[]
): Array<[T, T | null]> {
  const grouped = new Map<string, T[]>();
  for (const row of rows) {
    const bucket = grouped.get(row.symbol);
    if (!bucket) {
      grouped.set(row.symbol, [row]);
    } else if (bucket.length < 2) {
      bucket.push(row);
    }
  }
  return Array.from(grouped.values()).map(([current, previous]) => [
    current,
    previous ?? null,
  ]);
}
