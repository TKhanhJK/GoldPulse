const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SYMBOL_REGEX = /^[A-Z0-9_]{2,32}$/;

export type IntParamResult =
  | { ok: true; value: number }
  | { ok: false; error: string };

/**
 * Kiểm tra định dạng địa chỉ email hợp lệ
 */
export function isValidEmail(email: unknown): email is string {
  return typeof email === 'string' && EMAIL_REGEX.test(email.trim());
}

/**
 * Kiểm tra mã sản phẩm vàng hợp lệ (chữ hoa, số, gạch dưới; 2-32 ký tự)
 */
export function isValidGoldSymbol(symbol: unknown): symbol is string {
  return typeof symbol === 'string' && SYMBOL_REGEX.test(symbol.trim());
}

/**
 * Chuẩn hóa và kiểm tra mức giá mục tiêu (> 0 và hữu hạn, đơn vị triệu VNĐ/lượng)
 */
export function parseTargetPrice(raw: unknown): number | null {
  const num = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN;
  if (!Number.isFinite(num) || num <= 0 || num > 10000) {
    return null;
  }
  return Math.round(num * 100) / 100;
}

/**
 * Parse tham số số nguyên dương từ query string, tránh lỗi NaN
 */
export function parsePositiveIntParam(
  raw: string | null,
  defaultValue: number,
  options?: { min?: number; max?: number; fieldName?: string }
): IntParamResult {
  const fieldName = options?.fieldName || 'tham số';

  if (raw === null || raw.trim() === '') {
    return { ok: true, value: defaultValue };
  }

  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    return { ok: false, error: `Tham số "${fieldName}" phải là số nguyên dương hợp lệ` };
  }

  let parsed = Number.parseInt(trimmed, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return { ok: false, error: `Tham số "${fieldName}" phải lớn hơn 0` };
  }

  if (options?.min !== undefined) {
    parsed = Math.max(options.min, parsed);
  }
  if (options?.max !== undefined) {
    parsed = Math.min(options.max, parsed);
  }

  return { ok: true, value: parsed };
}
