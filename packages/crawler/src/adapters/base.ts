import type { ScrapedGoldPrice, IGoldPriceAdapter } from '@goldpulse/types';

export type { ScrapedGoldPrice, IGoldPriceAdapter };

function convertNumericToMillionPerTael(value: number): number {
  if (value >= 1_000_000) {
    // Đơn vị đồng/lượng (VD: 88.500.000 -> 88.5)
    return Math.round((value / 1_000_000) * 100) / 100;
  }
  if (value >= 30_000) {
    // Đơn vị nghìn đồng/lượng (chuẩn XML SJC: 87.500 -> 87.5)
    return Math.round((value / 1_000) * 100) / 100;
  }
  if (value > 1_000) {
    // Đơn vị nghìn đồng/chỉ (1 lượng = 10 chỉ, VD: 8.850 -> 88.5)
    return Math.round(((value * 10) / 1_000) * 100) / 100;
  }
  return Math.round(value * 100) / 100;
}

/**
 * Hàm chuẩn hóa chuỗi giá số liệu tiếng Việt sang số thực (triệu VNĐ/lượng)
 * Ví dụ:
 *  "88,500,000" (đồng/lượng) -> 88.5
 *  "88.500.000" (đồng/lượng) -> 88.5
 *  "87.500"     (nghìn/lượng - XML SJC) -> 87.5
 *  "8,850"      (nghìn/chỉ)  -> 88.5
 *  "88.5"       (triệu/lượng) -> 88.5
 */
export function normalizePrice(raw: string | number): number {
  if (typeof raw === 'number') {
    return convertNumericToMillionPerTael(raw);
  }

  if (!raw) return 0;

  // Xóa mọi ký tự ngoại trừ chữ số, dấu chấm, dấu phẩy
  const cleaned = raw.trim().replace(/[^\d.,]/g, '');
  if (!cleaned) return 0;

  // Xác định định dạng phân cách
  let numericValue = 0;
  if (cleaned.includes('.') && cleaned.includes(',')) {
    // Kiểu 88.500,00 hoặc 88,500.00
    if (cleaned.indexOf('.') < cleaned.indexOf(',')) {
      numericValue = parseFloat(cleaned.replace(/\./g, '').replace(',', '.'));
    } else {
      numericValue = parseFloat(cleaned.replace(/,/g, ''));
    }
  } else if (cleaned.includes(',')) {
    const parts = cleaned.split(',');
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
      numericValue = parseFloat(cleaned.replace(/,/g, ''));
    } else {
      numericValue = parseFloat(cleaned.replace(',', '.'));
    }
  } else if (cleaned.includes('.')) {
    const parts = cleaned.split('.');
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
      numericValue = parseFloat(cleaned.replace(/\./g, ''));
    } else {
      numericValue = parseFloat(cleaned);
    }
  } else {
    numericValue = parseFloat(cleaned);
  }

  if (isNaN(numericValue)) return 0;

  return convertNumericToMillionPerTael(numericValue);
}
