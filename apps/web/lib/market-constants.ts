import type { Locale } from './preferences';

/**
 * Hằng số thị trường mặc định dùng chung cho toàn ứng dụng web (tránh hardcode rải rác).
 */
export const DEFAULT_FALLBACK_SJC_SELL = 89.5;
export const DEFAULT_REFERENCE_XAU_USD = 2700;
export const DEFAULT_REFERENCE_USD_VND = 25400;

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

export const PREDICTION_SYMBOL_OPTIONS = [
  ...GOLD_SYMBOL_OPTIONS,
  {
    symbol: 'XAU_USD',
    label: 'Vàng Thế Giới (XAU/USD)',
    labelEn: 'World Spot Gold (XAU/USD)',
    source: 'WORLD' as const,
  },
] as const;

export function getSymbolLabel(symbol: string, locale: Locale = 'vi', fallback?: string): string {
  const match = PREDICTION_SYMBOL_OPTIONS.find((item) => item.symbol === symbol);
  if (match) {
    return locale === 'en' ? match.labelEn : match.label;
  }
  return fallback || symbol;
}
