import type { AssetType, CoffeeType, PredictionUnitLabel, PriceUnit } from '@goldpulse/types';
import type { Locale } from './preferences';

/**
 * Hằng số thị trường mặc định dùng chung cho toàn ứng dụng web (tránh hardcode rải rác).
 */
export const DEFAULT_FALLBACK_SJC_SELL = 89.5;
export const DEFAULT_REFERENCE_XAU_USD = 2700;
export const DEFAULT_REFERENCE_USD_VND = 25400;

export const DEFAULT_FALLBACK_COFFEE_VN_AVG = 124500;
export const DEFAULT_REFERENCE_ROBUSTA_USD_TON = 4850;
export const DEFAULT_REFERENCE_ARABICA_USC_LB = 295;

export interface GoldSymbolOption {
  symbol: string;
  label: string;
  labelEn: string;
  source: 'SJC' | 'DOJI' | 'PNJ' | 'BTMC';
}

export const GOLD_SYMBOL_OPTIONS: readonly GoldSymbolOption[] = [
  { symbol: 'SJC_1L', label: 'Vàng miếng SJC 1L - 10L', labelEn: 'SJC Gold Bar 1L - 10L', source: 'SJC' },
  { symbol: 'SJC_NHAN', label: 'Vàng nhẫn SJC 99,99%', labelEn: 'SJC 99.99% Gold Ring', source: 'SJC' },
  { symbol: 'DOJI_HN', label: 'DOJI Hà Nội', labelEn: 'DOJI Hanoi', source: 'DOJI' },
  { symbol: 'DOJI_HCM', label: 'DOJI TP.HCM', labelEn: 'DOJI Ho Chi Minh City', source: 'DOJI' },
  { symbol: 'DOJI_NHAN', label: 'Nhẫn Tròn 9999 Hưng Thịnh Vượng', labelEn: 'DOJI 9999 Hung Thinh Vuong Ring', source: 'DOJI' },
  { symbol: 'PNJ_24K', label: 'Vàng PNJ 24K', labelEn: 'PNJ 24K Gold', source: 'PNJ' },
  { symbol: 'PNJ_TRANGSUC', label: 'Vàng nữ trang 999.9 PNJ', labelEn: 'PNJ 999.9 Gold Jewelry', source: 'PNJ' },
  { symbol: 'BTMC_SJC', label: 'Vàng miếng SJC tại BTMC', labelEn: 'SJC Gold Bar at BTMC', source: 'BTMC' },
  { symbol: 'BTMC_NHAN', label: 'Nhẫn tròn trơn Vàng Rồng Thăng Long (BTMC)', labelEn: 'Thang Long Dragon Plain Ring (BTMC)', source: 'BTMC' },
] as const;

export interface CoffeeSymbolOption {
  symbol: string;
  label: string;
  labelEn: string;
  region: string;
  regionEn: string;
  coffeeType: CoffeeType;
  market: 'DOMESTIC' | 'INTERNATIONAL';
  unit: 'VND_PER_KG' | 'USD_PER_TON' | 'USC_PER_LB';
  currency: 'VND' | 'USD' | 'USC';
  source: string;
}

export const COFFEE_SYMBOL_OPTIONS: readonly CoffeeSymbolOption[] = [
  {
    symbol: 'COFFEE_VN_AVG',
    label: 'Cà phê Tây Nguyên (Trung bình)',
    labelEn: 'Central Highlands Coffee (Average)',
    region: 'Tây Nguyên',
    regionEn: 'Central Highlands',
    coffeeType: 'DOMESTIC_AVG',
    market: 'DOMESTIC',
    unit: 'VND_PER_KG',
    currency: 'VND',
    source: 'COFFEE_GIACAPHE',
  },
  {
    symbol: 'COFFEE_DAK_LAK',
    label: 'Cà phê Đắk Lắk (Robusta nhân xô)',
    labelEn: 'Dak Lak Green Robusta',
    region: 'Đắk Lắk',
    regionEn: 'Dak Lak',
    coffeeType: 'ROBUSTA',
    market: 'DOMESTIC',
    unit: 'VND_PER_KG',
    currency: 'VND',
    source: 'COFFEE_GIACAPHE',
  },
  {
    symbol: 'COFFEE_DAK_NONG',
    label: 'Cà phê Đắk Nông (Robusta nhân xô)',
    labelEn: 'Dak Nong Green Robusta',
    region: 'Đắk Nông',
    regionEn: 'Dak Nong',
    coffeeType: 'ROBUSTA',
    market: 'DOMESTIC',
    unit: 'VND_PER_KG',
    currency: 'VND',
    source: 'COFFEE_GIACAPHE',
  },
  {
    symbol: 'COFFEE_GIA_LAI',
    label: 'Cà phê Gia Lai (Robusta nhân xô)',
    labelEn: 'Gia Lai Green Robusta',
    region: 'Gia Lai',
    regionEn: 'Gia Lai',
    coffeeType: 'ROBUSTA',
    market: 'DOMESTIC',
    unit: 'VND_PER_KG',
    currency: 'VND',
    source: 'COFFEE_GIACAPHE',
  },
  {
    symbol: 'COFFEE_LAM_DONG',
    label: 'Cà phê Lâm Đồng (Di Linh, Bảo Lộc)',
    labelEn: 'Lam Dong Green Robusta',
    region: 'Lâm Đồng',
    regionEn: 'Lam Dong',
    coffeeType: 'ROBUSTA',
    market: 'DOMESTIC',
    unit: 'VND_PER_KG',
    currency: 'VND',
    source: 'COFFEE_GIACAPHE',
  },
  {
    symbol: 'COFFEE_ROBUSTA_LONDON',
    label: 'Robusta London (ICE Europe)',
    labelEn: 'Robusta London (ICE Europe)',
    region: 'London ICE',
    regionEn: 'London ICE',
    coffeeType: 'ROBUSTA',
    market: 'INTERNATIONAL',
    unit: 'USD_PER_TON',
    currency: 'USD',
    source: 'COFFEE_WORLD',
  },
  {
    symbol: 'COFFEE_ARABICA_NY',
    label: 'Arabica New York (ICE US)',
    labelEn: 'Arabica New York (ICE US)',
    region: 'New York ICE',
    regionEn: 'New York ICE',
    coffeeType: 'ARABICA',
    market: 'INTERNATIONAL',
    unit: 'USC_PER_LB',
    currency: 'USC',
    source: 'COFFEE_WORLD',
  },
] as const;

export const PREDICTION_SYMBOL_OPTIONS = [
  ...GOLD_SYMBOL_OPTIONS,
  {
    symbol: 'XAU_USD',
    label: 'Vàng Thế Giới (XAU/USD)',
    labelEn: 'World Spot Gold (XAU/USD)',
    source: 'WORLD' as const,
  },
] as const;

export const ALL_PREDICTION_SYMBOL_OPTIONS = [
  ...PREDICTION_SYMBOL_OPTIONS,
  ...COFFEE_SYMBOL_OPTIONS,
] as const;

export function isCoffeeSymbol(symbol: string): boolean {
  const normalized = symbol.trim().toUpperCase();
  return (
    normalized.startsWith('COFFEE_') ||
    COFFEE_SYMBOL_OPTIONS.some((item) => item.symbol === normalized)
  );
}

export function getAssetTypeForSymbol(symbol: string): AssetType {
  return isCoffeeSymbol(symbol) ? 'COFFEE' : 'GOLD';
}

export function getPriceUnitForSymbol(symbol: string): PriceUnit {
  const normalized = symbol.trim().toUpperCase();
  if (normalized === 'XAU_USD') return 'USD_PER_OZ';
  const coffee = COFFEE_SYMBOL_OPTIONS.find((item) => item.symbol === normalized);
  if (coffee) return coffee.unit;
  if (normalized.startsWith('COFFEE_')) return 'VND_PER_KG';
  return 'MILLION_VND_PER_TAEL';
}

export function getPredictionUnitLabel(symbol: string): PredictionUnitLabel {
  const unit = getPriceUnitForSymbol(symbol);
  switch (unit) {
    case 'USD_PER_OZ':
      return 'USD/oz';
    case 'VND_PER_KG':
      return 'VNĐ/kg';
    case 'USD_PER_TON':
      return 'USD/tấn';
    case 'USC_PER_LB':
      return 'USc/lb';
    default:
      return 'triệu VNĐ/lượng';
  }
}

export function getSymbolLabel(symbol: string, locale: Locale = 'vi', fallback?: string): string {
  const match = ALL_PREDICTION_SYMBOL_OPTIONS.find((item) => item.symbol === symbol);
  if (match) {
    return locale === 'en' ? match.labelEn : match.label;
  }
  return fallback || symbol;
}
