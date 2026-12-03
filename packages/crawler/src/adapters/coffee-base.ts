import type { ICoffeePriceAdapter, ScrapedCoffeePrice } from '@goldpulse/types';

export type { ICoffeePriceAdapter, ScrapedCoffeePrice };

/**
 * Chuẩn hóa chuỗi giá cà phê nhân xô nội địa sang VNĐ/kg (VD: "124,500" -> 124500, "124.5" -> 124500)
 */
export function normalizeCoffeeVndPerKg(raw: string | number): number {
  let numericValue = 0;

  if (typeof raw === 'number') {
    numericValue = raw;
  } else {
    if (!raw) return 0;
    const cleaned = raw.trim().replace(/[^\d.,]/g, '');
    if (!cleaned) return 0;

    if (cleaned.includes('.') && cleaned.includes(',')) {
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
  }

  if (!Number.isFinite(numericValue) || numericValue <= 0) return 0;

  // Nếu nguồn ghi theo nghìn đồng/kg (VD: 124.5 -> 124500)
  if (numericValue >= 20 && numericValue <= 500) {
    numericValue = numericValue * 1000;
  }

  const rounded = Math.round(numericValue);
  // Kiểm tra biên hợp lệ của giá cà phê nhân xô Việt Nam (20.000 - 500.000 VNĐ/kg)
  if (rounded < 20_000 || rounded > 500_000) {
    return 0;
  }

  return rounded;
}

/**
 * Chuẩn hóa giá cà phê sàn quốc tế:
 * - USD_PER_TON (Robusta London): biên hợp lệ 500 - 20.000 USD/tấn
 * - USC_PER_LB (Arabica New York): biên hợp lệ 50 - 1.000 US cent/lb
 */
export function normalizeWorldCoffeePrice(
  raw: string | number,
  unit: 'USD_PER_TON' | 'USC_PER_LB'
): number {
  let numericValue = 0;

  if (typeof raw === 'number') {
    numericValue = raw;
  } else {
    if (!raw) return 0;
    const cleaned = raw.trim().replace(/[^\d.,]/g, '');
    if (!cleaned) return 0;

    if (cleaned.includes(',') && cleaned.includes('.')) {
      if (cleaned.indexOf(',') < cleaned.indexOf('.')) {
        numericValue = parseFloat(cleaned.replace(/,/g, ''));
      } else {
        numericValue = parseFloat(cleaned.replace(/\./g, '').replace(',', '.'));
      }
    } else if (cleaned.includes(',')) {
      const parts = cleaned.split(',');
      if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
        numericValue = parseFloat(cleaned.replace(/,/g, ''));
      } else {
        numericValue = parseFloat(cleaned.replace(',', '.'));
      }
    } else {
      numericValue = parseFloat(cleaned);
    }
  }

  if (!Number.isFinite(numericValue) || numericValue <= 0) return 0;

  if (unit === 'USD_PER_TON') {
    if (numericValue < 500 || numericValue > 20_000) return 0;
    return Math.round(numericValue * 100) / 100;
  }

  if (numericValue < 50 || numericValue > 1_000) return 0;
  return Math.round(numericValue * 100) / 100;
}

/**
 * Chuẩn hóa text tiếng Việt sang chữ thường không dấu để đối khớp tên tỉnh Tây Nguyên
 */
export function normalizeVietnameseRegion(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

export interface CoffeeRegionClassification {
  symbol: string;
  name: string;
  region: string;
  coffeeType: 'ROBUSTA' | 'DOMESTIC_AVG';
}

export function classifyVietnameseCoffeeRegion(text: string): CoffeeRegionClassification | null {
  const n = normalizeVietnameseRegion(text);
  if (!n) return null;

  if (n.includes('trung binh') || n.includes('tay nguyen')) {
    return {
      symbol: 'COFFEE_VN_AVG',
      name: 'Cà phê Tây Nguyên (Trung bình)',
      region: 'Tây Nguyên',
      coffeeType: 'DOMESTIC_AVG',
    };
  }
  if (n.includes('dak lak') || n.includes('daklak') || n.includes('cu m') || n.includes('ea h') || n.includes('buon ho')) {
    return {
      symbol: 'COFFEE_DAK_LAK',
      name: 'Cà phê Đắk Lắk (Robusta nhân xô)',
      region: 'Đắk Lắk',
      coffeeType: 'ROBUSTA',
    };
  }
  if (n.includes('dak nong') || n.includes('daknong') || n.includes('gia nghia') || n.includes('dak r')) {
    return {
      symbol: 'COFFEE_DAK_NONG',
      name: 'Cà phê Đắk Nông (Robusta nhân xô)',
      region: 'Đắk Nông',
      coffeeType: 'ROBUSTA',
    };
  }
  if (n.includes('gia lai') || n.includes('gialai') || n.includes('pleiku') || n.includes('chu prong')) {
    return {
      symbol: 'COFFEE_GIA_LAI',
      name: 'Cà phê Gia Lai (Robusta nhân xô)',
      region: 'Gia Lai',
      coffeeType: 'ROBUSTA',
    };
  }
  if (n.includes('lam dong') || n.includes('lamdong') || n.includes('di linh') || n.includes('bao loc') || n.includes('lam ha')) {
    return {
      symbol: 'COFFEE_LAM_DONG',
      name: 'Cà phê Lâm Đồng (Di Linh, Bảo Lộc)',
      region: 'Lâm Đồng',
      coffeeType: 'ROBUSTA',
    };
  }

  return null;
}

/**
 * Tự động bổ sung mã trung bình Tây Nguyên (COFFEE_VN_AVG) nếu nguồn chỉ trả các tỉnh riêng lẻ
 */
export function ensureDomesticAverageItem(
  items: ScrapedCoffeePrice[],
  source: string
): ScrapedCoffeePrice[] {
  if (items.some((item) => item.symbol === 'COFFEE_VN_AVG')) {
    return items;
  }

  const provincialItems = items.filter(
    (item) =>
      item.unit === 'VND_PER_KG' &&
      ['COFFEE_DAK_LAK', 'COFFEE_DAK_NONG', 'COFFEE_GIA_LAI', 'COFFEE_LAM_DONG'].includes(item.symbol)
  );

  if (provincialItems.length === 0) {
    return items;
  }

  const avg = Math.round(
    provincialItems.reduce((sum, item) => sum + item.price, 0) / provincialItems.length / 100
  ) * 100;

  return [
    {
      symbol: 'COFFEE_VN_AVG',
      name: 'Cà phê Tây Nguyên (Trung bình)',
      region: 'Tây Nguyên',
      coffeeType: 'DOMESTIC_AVG',
      price: avg,
      unit: 'VND_PER_KG',
      currency: 'VND',
      source,
    },
    ...items,
  ];
}
