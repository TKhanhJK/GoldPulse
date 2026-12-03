import type {
  AssetType,
  CoffeePriceItem,
  CoffeeWeightInputUnit,
  GoldPriceItem,
  GoldWeightInputUnit,
  HoldingQuantityUnit,
  PortfolioHoldingItem,
  PortfolioSummary,
  PriceUnit,
} from '@goldpulse/types';
import {
  DEFAULT_FALLBACK_COFFEE_VN_AVG,
  DEFAULT_FALLBACK_SJC_SELL,
  DEFAULT_REFERENCE_ARABICA_USC_LB,
  DEFAULT_REFERENCE_ROBUSTA_USD_TON,
  DEFAULT_REFERENCE_USD_VND,
  getAssetTypeForSymbol,
  getPriceUnitForSymbol,
  getSymbolLabel,
} from './market-constants';

// Quy chuẩn khối lượng Vàng Việt Nam & Quốc tế
// 1 lượng = 10 chỉ = 37.5 gram; 1 troy ounce = 31.1034768 gram
export const GRAMS_PER_TAEL = 37.5;
export const GRAMS_PER_CHI = 3.75;
export const GRAMS_PER_TROY_OZ = 31.1034768;

// Quy chuẩn khối lượng Cà phê
// 1 tấn = 10 tạ = 1000 kg; 1 bao xuất khẩu = 60 kg; 1 kg = 2.20462262185 lb
export const KG_PER_QUINTAL = 100;
export const KG_PER_TON = 1000;
export const KG_PER_BAG = 60;
export const LBS_PER_KG_PORTFOLIO = 2.20462262185;

/**
 * Quy đổi khối lượng Vàng giữa Lượng (TAEL), Chỉ (CHI), Gram (GRAM), Troy Ounce (OZ)
 */
export function convertGoldWeight(
  amount: number,
  from: GoldWeightInputUnit,
  to: GoldWeightInputUnit
): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  let grams = 0;
  switch (from) {
    case 'TAEL':
      grams = amount * GRAMS_PER_TAEL;
      break;
    case 'CHI':
      grams = amount * GRAMS_PER_CHI;
      break;
    case 'OZ':
      grams = amount * GRAMS_PER_TROY_OZ;
      break;
    case 'GRAM':
    default:
      grams = amount;
      break;
  }

  switch (to) {
    case 'TAEL':
      return grams / GRAMS_PER_TAEL;
    case 'CHI':
      return grams / GRAMS_PER_CHI;
    case 'OZ':
      return grams / GRAMS_PER_TROY_OZ;
    case 'GRAM':
    default:
      return grams;
  }
}

/**
 * Quy đổi khối lượng Cà phê giữa Kilogram (KG), Tạ (QUINTAL), Tấn (TON), Bao 60kg (BAG_60KG), Pound (LB)
 */
export function convertCoffeeWeight(
  amount: number,
  from: CoffeeWeightInputUnit,
  to: CoffeeWeightInputUnit
): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  let kg = 0;
  switch (from) {
    case 'QUINTAL':
      kg = amount * KG_PER_QUINTAL;
      break;
    case 'TON':
      kg = amount * KG_PER_TON;
      break;
    case 'BAG_60KG':
      kg = amount * KG_PER_BAG;
      break;
    case 'LB':
      kg = amount / LBS_PER_KG_PORTFOLIO;
      break;
    case 'KG':
    default:
      kg = amount;
      break;
  }

  switch (to) {
    case 'QUINTAL':
      return kg / KG_PER_QUINTAL;
    case 'TON':
      return kg / KG_PER_TON;
    case 'BAG_60KG':
      return kg / KG_PER_BAG;
    case 'LB':
      return kg * LBS_PER_KG_PORTFOLIO;
    case 'KG':
    default:
      return kg;
  }
}

/**
 * Tính khối lượng sạch sau khi trừ tỷ lệ hao hụt/tạp chất (0% - 30%)
 */
export function applyImpurityDeduction(kg: number, impurityPercent: number): number {
  if (!Number.isFinite(kg) || kg <= 0) return 0;
  const clamped = Math.max(0, Math.min(30, Number.isFinite(impurityPercent) ? impurityPercent : 0));
  return kg * (1 - clamped / 100);
}

/**
 * Xác định đơn vị số lượng chuẩn (base unit) theo từng symbol
 */
export function getBaseQuantityUnitForSymbol(symbol: string): HoldingQuantityUnit {
  const unit = getPriceUnitForSymbol(symbol);
  switch (unit) {
    case 'USD_PER_TON':
      return 'TON';
    case 'USC_PER_LB':
      return 'LB';
    case 'VND_PER_KG':
      return 'KG';
    case 'MILLION_VND_PER_TAEL':
    default:
      return 'TAEL';
  }
}

export function getQuantityUnitLabel(unit: HoldingQuantityUnit, locale: 'vi' | 'en' = 'vi'): string {
  switch (unit) {
    case 'TAEL':
      return locale === 'en' ? 'tael' : 'lượng';
    case 'KG':
      return 'kg';
    case 'TON':
      return locale === 'en' ? 'MT' : 'tấn';
    case 'LB':
      return 'lb';
    default:
      return unit;
  }
}

/**
 * Quy đổi một khoản giá trị theo (số lượng base unit × đơn giá theo priceUnit) về VNĐ
 */
export function convertPositionToVnd(
  quantity: number,
  unitPrice: number,
  priceUnit: PriceUnit,
  usdVndRate: number
): number {
  if (!Number.isFinite(quantity) || !Number.isFinite(unitPrice) || quantity <= 0 || unitPrice <= 0) {
    return 0;
  }
  const fx = Number.isFinite(usdVndRate) && usdVndRate > 1000 ? usdVndRate : DEFAULT_REFERENCE_USD_VND;

  switch (priceUnit) {
    case 'MILLION_VND_PER_TAEL':
      return Math.round(quantity * unitPrice * 1_000_000);
    case 'VND_PER_KG':
      return Math.round(quantity * unitPrice);
    case 'USD_PER_TON':
      // quantity đang ở đơn vị TON (tấn), unitPrice ở USD/tấn
      return Math.round(quantity * unitPrice * fx);
    case 'USC_PER_LB':
      // quantity đang ở đơn vị LB, unitPrice ở US cent/lb (chia 100 để ra USD/lb)
      return Math.round(quantity * (unitPrice / 100) * fx);
    case 'USD_PER_OZ':
      return Math.round(quantity * unitPrice * fx);
    default:
      return Math.round(quantity * unitPrice);
  }
}

export interface RawHoldingRecord {
  id: string;
  symbol: string;
  assetType?: string;
  quantity: number;
  quantityUnit?: string;
  avgBuyPrice: number;
  priceUnit?: string;
  boughtAt: string | Date;
  note?: string | null;
  createdAt?: string | Date;
}

export interface PortfolioValuationMarketData {
  goldPrices: GoldPriceItem[];
  coffeePrices: CoffeePriceItem[];
  usdVndRate?: number;
  updatedAt?: string;
}

/**
 * Định giá toàn bộ danh mục tài sản (Vàng + Cà phê) thống nhất theo VNĐ:
 * - Vàng trong nước định giá theo giá Mua vào (buyPrice) của tiệm -> phản ánh tiền thực nhận khi bán (đã tính spread).
 * - Cà phê nội địa & quốc tế định giá theo giá thị trường hiện hành, tự quy đổi sang VNĐ theo tỷ giá USD/VND.
 */
export function evaluatePortfolioHoldings(
  rawHoldings: RawHoldingRecord[],
  market: PortfolioValuationMarketData
): PortfolioSummary {
  const usdVndRate =
    market.usdVndRate && Number.isFinite(market.usdVndRate) && market.usdVndRate > 1000
      ? Math.round(market.usdVndRate)
      : DEFAULT_REFERENCE_USD_VND;

  const goldMap = new Map(market.goldPrices.map((g) => [g.symbol.toUpperCase(), g]));
  const coffeeMap = new Map(market.coffeePrices.map((c) => [c.symbol.toUpperCase(), c]));

  let totalCostVnd = 0;
  let totalValueVnd = 0;
  let goldCostVnd = 0;
  let goldValueVnd = 0;
  let coffeeCostVnd = 0;
  let coffeeValueVnd = 0;

  const provisionalItems: PortfolioHoldingItem[] = rawHoldings.map((rec) => {
    const symbol = rec.symbol.trim().toUpperCase();
    const assetType: AssetType =
      rec.assetType === 'COFFEE' ? 'COFFEE' : getAssetTypeForSymbol(symbol);
    const priceUnit = (rec.priceUnit || getPriceUnitForSymbol(symbol)) as PriceUnit;
    const quantityUnit = (rec.quantityUnit ||
      getBaseQuantityUnitForSymbol(symbol)) as HoldingQuantityUnit;

    let currentPrice = rec.avgBuyPrice;
    let name = getSymbolLabel(symbol, 'vi');
    let valuationBasis: 'BUY_PRICE' | 'SPOT_PRICE' =
      assetType === 'GOLD' ? 'BUY_PRICE' : 'SPOT_PRICE';

    if (assetType === 'GOLD') {
      const match = goldMap.get(symbol);
      if (match) {
        currentPrice = match.buyPrice > 0 ? match.buyPrice : match.sellPrice;
        name = match.name || name;
        valuationBasis = 'BUY_PRICE';
      } else if (priceUnit === 'MILLION_VND_PER_TAEL' && currentPrice <= 0) {
        currentPrice = DEFAULT_FALLBACK_SJC_SELL - 2;
      }
    } else {
      const match = coffeeMap.get(symbol);
      if (match) {
        currentPrice = match.price;
        name = match.name || name;
        valuationBasis = 'SPOT_PRICE';
      } else if (currentPrice <= 0) {
        currentPrice =
          priceUnit === 'USD_PER_TON'
            ? DEFAULT_REFERENCE_ROBUSTA_USD_TON
            : priceUnit === 'USC_PER_LB'
            ? DEFAULT_REFERENCE_ARABICA_USC_LB
            : DEFAULT_FALLBACK_COFFEE_VN_AVG;
      }
    }

    const costBasisVnd = convertPositionToVnd(rec.quantity, rec.avgBuyPrice, priceUnit, usdVndRate);
    const currentValueVnd = convertPositionToVnd(rec.quantity, currentPrice, priceUnit, usdVndRate);
    const pnlVnd = currentValueVnd - costBasisVnd;
    const pnlPercent =
      costBasisVnd > 0 ? Math.round((pnlVnd / costBasisVnd) * 10000) / 100 : 0;

    totalCostVnd += costBasisVnd;
    totalValueVnd += currentValueVnd;
    if (assetType === 'GOLD') {
      goldCostVnd += costBasisVnd;
      goldValueVnd += currentValueVnd;
    } else {
      coffeeCostVnd += costBasisVnd;
      coffeeValueVnd += currentValueVnd;
    }

    return {
      id: rec.id,
      symbol,
      name,
      assetType,
      quantity: Math.round(rec.quantity * 10000) / 10000,
      quantityUnit,
      avgBuyPrice: rec.avgBuyPrice,
      priceUnit,
      currentPrice,
      valuationBasis,
      costBasisVnd,
      currentValueVnd,
      pnlVnd,
      pnlPercent,
      allocationPercent: 0,
      boughtAt:
        typeof rec.boughtAt === 'string'
          ? rec.boughtAt
          : rec.boughtAt.toISOString(),
      note: rec.note ?? null,
      createdAt: rec.createdAt
        ? typeof rec.createdAt === 'string'
          ? rec.createdAt
          : rec.createdAt.toISOString()
        : undefined,
    };
  });

  const holdings = provisionalItems.map((item) => ({
    ...item,
    allocationPercent:
      totalValueVnd > 0
        ? Math.round((item.currentValueVnd / totalValueVnd) * 10000) / 100
        : 0,
  }));

  const totalPnlVnd = totalValueVnd - totalCostVnd;
  const totalPnlPercent =
    totalCostVnd > 0 ? Math.round((totalPnlVnd / totalCostVnd) * 10000) / 100 : 0;
  const goldAllocationPercent =
    totalValueVnd > 0 ? Math.round((goldValueVnd / totalValueVnd) * 10000) / 100 : 0;
  const coffeeAllocationPercent =
    totalValueVnd > 0 ? Math.round((coffeeValueVnd / totalValueVnd) * 10000) / 100 : 0;

  return {
    holdingsCount: holdings.length,
    totalCostVnd,
    totalValueVnd,
    totalPnlVnd,
    totalPnlPercent,
    goldCostVnd,
    goldValueVnd,
    goldPnlVnd: goldValueVnd - goldCostVnd,
    goldAllocationPercent,
    coffeeCostVnd,
    coffeeValueVnd,
    coffeePnlVnd: coffeeValueVnd - coffeeCostVnd,
    coffeeAllocationPercent,
    usdVndRate,
    updatedAt: market.updatedAt || new Date().toISOString(),
    holdings,
  };
}
