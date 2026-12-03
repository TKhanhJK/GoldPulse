import type { PriceUnit } from '@goldpulse/types';
import type { Locale } from './preferences';

/**
 * Format giá vàng (triệu VNĐ/lượng)
 * Ví dụ: 88.5 -> "88.500.000 ₫" hoặc "88.50 triệu/lượng"
 */
export function formatCurrencyVND(millionVnd: number): string {
  if (millionVnd === undefined || millionVnd === null || isNaN(millionVnd)) return '0 ₫';
  const vnd = Math.round(millionVnd * 1000000);
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(vnd);
}

export function formatMillionVND(millionVnd: number): string {
  if (millionVnd === undefined || millionVnd === null || isNaN(millionVnd)) return '0.00';
  return (Math.round(millionVnd * 100) / 100).toFixed(2);
}

export function formatDelta(delta: number): string {
  if (!delta || delta === 0) return '0.00';
  const sign = delta > 0 ? '+' : '';
  return `${sign}${delta.toFixed(2)}`;
}

/**
 * Định dạng giá cà phê theo đúng đơn vị thị trường (VNĐ/kg, USD/tấn, USc/lb)
 */
export function formatCoffeePrice(
  value: number,
  unit: 'VND_PER_KG' | 'USD_PER_TON' | 'USC_PER_LB',
  locale: Locale = 'vi'
): string {
  if (value === undefined || value === null || Number.isNaN(value)) {
    if (unit === 'VND_PER_KG') return '0 ₫/kg';
    if (unit === 'USD_PER_TON') return locale === 'en' ? '$0/MT' : '$0/tấn';
    return '0.00 ¢/lb';
  }

  if (unit === 'VND_PER_KG') {
    const formatted = new Intl.NumberFormat('vi-VN', {
      maximumFractionDigits: 0,
    }).format(Math.round(value));
    return `${formatted} ₫/kg`;
  }

  if (unit === 'USD_PER_TON') {
    const formatted = new Intl.NumberFormat('en-US', {
      minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(value);
    return locale === 'en' ? `$${formatted}/MT` : `$${formatted}/tấn`;
  }

  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
  return `${formatted} ¢/lb`;
}

/**
 * Định dạng chênh lệch giá cà phê theo đúng đơn vị
 */
export function formatCoffeeDelta(
  delta: number,
  unit: 'VND_PER_KG' | 'USD_PER_TON' | 'USC_PER_LB'
): string {
  if (!delta || delta === 0) {
    return unit === 'VND_PER_KG' ? '0' : '0.00';
  }
  const sign = delta > 0 ? '+' : '';
  if (unit === 'VND_PER_KG') {
    return `${sign}${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(Math.round(delta))}`;
  }
  if (unit === 'USD_PER_TON') {
    return `${sign}${new Intl.NumberFormat('en-US', {
      maximumFractionDigits: 2,
    }).format(delta)}`;
  }
  return `${sign}${delta.toFixed(2)}`;
}

/**
 * Định dạng giá thống nhất cho mọi loại tài sản (Vàng & Cà phê) theo PriceUnit
 */
export function formatPriceByUnit(
  value: number,
  unit: PriceUnit = 'MILLION_VND_PER_TAEL',
  locale: Locale = 'vi'
): string {
  switch (unit) {
    case 'VND_PER_KG':
    case 'USD_PER_TON':
    case 'USC_PER_LB':
      return formatCoffeePrice(value, unit, locale);
    case 'USD_PER_OZ':
      return `$${new Intl.NumberFormat('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(value)}/oz`;
    case 'MILLION_VND_PER_TAEL':
    default:
      return locale === 'en'
        ? `${formatMillionVND(value)}M VND/tael`
        : `${formatMillionVND(value)} tr/lượng`;
  }
}

export function getShortUnitLabel(unit: PriceUnit, locale: Locale = 'vi'): string {
  switch (unit) {
    case 'VND_PER_KG':
      return 'đ/kg';
    case 'USD_PER_TON':
      return locale === 'en' ? 'USD/MT' : 'USD/tấn';
    case 'USC_PER_LB':
      return '¢/lb';
    case 'USD_PER_OZ':
      return 'USD/oz';
    case 'MILLION_VND_PER_TAEL':
    default:
      return locale === 'en' ? 'M VND/tael' : 'tr/lượng';
  }
}

export function formatDateVN(dateStr: string | Date): string {
  try {
    const d = new Date(dateStr);
    return new Intl.DateTimeFormat('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(d);
  } catch {
    return String(dateStr);
  }
}

export function formatDateLocalized(dateStr: string | Date, locale: Locale = 'vi'): string {
  if (locale === 'vi') return formatDateVN(dateStr);
  try {
    const d = new Date(dateStr);
    return new Intl.DateTimeFormat('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      month: 'short',
      day: '2-digit',
      year: 'numeric',
    }).format(d);
  } catch {
    return String(dateStr);
  }
}

export function formatDateOnlyLocalized(dateStr: string | Date, locale: Locale = 'vi'): string {
  try {
    const d = new Date(dateStr);
    return new Intl.DateTimeFormat(locale === 'en' ? 'en-US' : 'vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(d);
  } catch {
    return String(dateStr);
  }
}
