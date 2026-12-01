/**
 * Hằng số thị trường mặc định dùng chung cho toàn ứng dụng web (tránh hardcode rải rác).
 */
export const DEFAULT_FALLBACK_SJC_SELL = 89.5;
export const DEFAULT_REFERENCE_XAU_USD = 2700;
export const DEFAULT_REFERENCE_USD_VND = 25400;

export interface GoldSymbolOption {
  symbol: string;
  label: string;
  source: 'SJC' | 'DOJI' | 'PNJ' | 'BTMC';
}

export const GOLD_SYMBOL_OPTIONS: readonly GoldSymbolOption[] = [
  { symbol: 'SJC_1L', label: 'Vàng miếng SJC 1L - 10L', source: 'SJC' },
  { symbol: 'SJC_NHAN', label: 'Vàng nhẫn SJC 99,99%', source: 'SJC' },
  { symbol: 'DOJI_HN', label: 'DOJI Hà Nội', source: 'DOJI' },
  { symbol: 'DOJI_HCM', label: 'DOJI TP.HCM', source: 'DOJI' },
  { symbol: 'DOJI_NHAN', label: 'Nhẫn Tròn 9999 Hưng Thịnh Vượng', source: 'DOJI' },
  { symbol: 'PNJ_24K', label: 'Vàng PNJ 24K', source: 'PNJ' },
  { symbol: 'PNJ_TRANGSUC', label: 'Vàng nữ trang 999.9 PNJ', source: 'PNJ' },
  { symbol: 'BTMC_SJC', label: 'Vàng miếng SJC tại BTMC', source: 'BTMC' },
  { symbol: 'BTMC_NHAN', label: 'Nhẫn tròn trơn Vàng Rồng Thăng Long (BTMC)', source: 'BTMC' },
] as const;

export const PREDICTION_SYMBOL_OPTIONS = [
  ...GOLD_SYMBOL_OPTIONS,
  { symbol: 'XAU_USD', label: 'Vàng Thế Giới (XAU/USD)', source: 'WORLD' as const },
] as const;
