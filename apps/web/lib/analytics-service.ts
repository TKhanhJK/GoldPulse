import {
  AnalyticsHistoryResponse,
  BrandComparisonEntry,
  BrandComparisonResponse,
  BrandComparisonSeriesPoint,
  HistoryRange,
  MarketAnomalyItem,
  MarketInsightsResponse,
  PeriodPerformance,
  PriceHistoryPoint,
  PriceUnit,
} from '@goldpulse/types';
import {
  getLatestPricesData,
  getPriceHistoryData,
  HISTORY_RANGE_DAYS,
} from './api-services';
import {
  getCoffeePriceHistoryData,
  getLatestCoffeePricesData,
} from './coffee-service';
import {
  getAssetTypeForSymbol,
  getPriceUnitForSymbol,
  isCoffeeSymbol,
} from './market-constants';
import { formatPriceByUnit, getShortUnitLabel } from './formatters';
import { attributeAnomaliesWithNews } from './news-intelligence';

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

async function fetchAssetHistoryPoints(
  symbol: string,
  range: HistoryRange
): Promise<{ data: PriceHistoryPoint[]; unit: PriceUnit }> {
  if (isCoffeeSymbol(symbol)) {
    const hist = await getCoffeePriceHistoryData(symbol, range);
    return {
      unit: hist.unit,
      data: hist.data.map((p) => ({
        timestamp: p.timestamp,
        buyPrice: p.price,
        sellPrice: p.price,
      })),
    };
  }

  const hist = await getPriceHistoryData(symbol, range);
  return {
    unit: getPriceUnitForSymbol(symbol),
    data: hist.data,
  };
}

/**
 * Tính toán thống kê lịch sử giá vàng (Cao nhất, Thấp nhất, Trung bình, % thay đổi)
 * và minh bạch số ngày dữ liệu thực tế có trong cơ sở dữ liệu.
 */
export function computeHistorySummary(
  points: PriceHistoryPoint[],
  range: HistoryRange
): AnalyticsHistoryResponse['summary'] {
  const requestedDays = HISTORY_RANGE_DAYS[range];
  const actualDaysAvailable = points.length;

  if (points.length === 0) {
    return {
      latestBuy: 0,
      latestSell: 0,
      highestSell: 0,
      lowestSell: 0,
      averageSell: 0,
      averageSpread: 0,
      changeVnd: 0,
      changePercent: 0,
      requestedDays,
      actualDaysAvailable: 0,
      isPartialData: true,
    };
  }

  const first = points[0];
  const latest = points[points.length - 1];
  let highestSell = -Infinity;
  let lowestSell = Infinity;
  let sumSell = 0;
  let sumSpread = 0;

  for (const p of points) {
    if (p.sellPrice > highestSell) highestSell = p.sellPrice;
    if (p.sellPrice < lowestSell) lowestSell = p.sellPrice;
    sumSell += p.sellPrice;
    sumSpread += Math.max(0, p.sellPrice - p.buyPrice);
  }

  const changeVnd = round2(latest.sellPrice - first.sellPrice);
  const changePercent =
    first.sellPrice > 0 ? round2(((latest.sellPrice - first.sellPrice) / first.sellPrice) * 100) : 0;

  // Coi là dữ liệu một phần nếu số ngày thực có ít hơn 70% số ngày người dùng chọn
  const isPartialData = actualDaysAvailable < Math.max(2, Math.floor(requestedDays * 0.7));

  return {
    latestBuy: round2(latest.buyPrice),
    latestSell: round2(latest.sellPrice),
    highestSell: round2(highestSell),
    lowestSell: round2(lowestSell),
    averageSell: round2(sumSell / points.length),
    averageSpread: round2(sumSpread / points.length),
    changeVnd,
    changePercent,
    requestedDays,
    actualDaysAvailable,
    isPartialData,
  };
}

/**
 * 2.1. Lấy lịch sử giá nâng cao (7d / 30d / 90d / 6m / 1y) kèm chỉ số thống kê (Vàng & Cà phê)
 */
export async function getAnalyticsHistory(
  symbol: string,
  range: HistoryRange = '30d'
): Promise<AnalyticsHistoryResponse> {
  const normalizedSymbol = symbol.trim().toUpperCase();
  const assetType = getAssetTypeForSymbol(normalizedSymbol);
  const history = await fetchAssetHistoryPoints(normalizedSymbol, range);
  const summary = computeHistorySummary(history.data, range);
  const latestTimestamp =
    history.data[history.data.length - 1]?.timestamp || new Date().toISOString();

  return {
    success: true,
    symbol: normalizedSymbol,
    assetType,
    unit: history.unit,
    range,
    summary,
    data: history.data,
    updatedAt: latestTimestamp,
  };
}

/**
 * 2.2. So sánh đa thương hiệu / đa khu vực (Vàng: SJC/DOJI/PNJ/BTMC | Cà phê: Đắk Lắk/Lâm Đồng/Gia Lai/Đắk Nông)
 */
export async function getBrandComparisonData(
  symbols: string[],
  range: HistoryRange = '30d'
): Promise<BrandComparisonResponse> {
  const cleanSymbols = Array.from(
    new Set(symbols.map((s) => s.trim().toUpperCase()).filter(Boolean))
  ).slice(0, 8);

  const targetSymbols =
    cleanSymbols.length > 0 ? cleanSymbols : ['SJC_1L', 'DOJI_HN', 'PNJ_24K', 'BTMC_SJC'];

  const isCoffeeBatch = isCoffeeSymbol(targetSymbols[0]);
  const assetType = isCoffeeBatch ? 'COFFEE' : 'GOLD';

  if (isCoffeeBatch) {
    const [latestCoffee, ...historyResponses] = await Promise.all([
      getLatestCoffeePricesData(),
      ...targetSymbols.map((sym) => fetchAssetHistoryPoints(sym, range)),
    ]);

    const latestMap = new Map(latestCoffee.data.map((item) => [item.symbol, item]));
    const brands: BrandComparisonEntry[] = [];
    const missingSymbols: string[] = [];

    for (const sym of targetSymbols) {
      const item = latestMap.get(sym);
      if (item) {
        brands.push({
          symbol: item.symbol,
          name: item.name,
          source: item.region,
          unit: item.unit,
          buyPrice: item.price,
          sellPrice: item.price,
          spread: 0,
          deltaSell: item.delta,
          updatedAt: String(item.updatedAt),
          hasLiveData: true,
        });
      } else {
        missingSymbols.push(sym);
      }
    }

    const dateBuckets = new Map<string, BrandComparisonSeriesPoint>();
    for (let idx = 0; idx < targetSymbols.length; idx++) {
      const sym = targetSymbols[idx];
      const hist = historyResponses[idx];
      for (const point of hist.data) {
        const dateKey = point.timestamp.slice(0, 10);
        let row = dateBuckets.get(dateKey);
        if (!row) {
          row = { date: dateKey };
          for (const s of targetSymbols) {
            row[s] = null;
          }
          dateBuckets.set(dateKey, row);
        }
        row[sym] = point.sellPrice;
      }
    }

    const series = Array.from(dateBuckets.values()).sort((a, b) => a.date.localeCompare(b.date));
    const unit = brands[0]?.unit ?? getPriceUnitForSymbol(targetSymbols[0]);

    return {
      success: true,
      assetType,
      unit,
      range,
      symbols: targetSymbols,
      brands,
      missingSymbols,
      series,
      updatedAt: latestCoffee.updatedAt,
    };
  }

  const [latestResponse, ...historyResponses] = await Promise.all([
    getLatestPricesData(),
    ...targetSymbols.map((sym) => getPriceHistoryData(sym, range)),
  ]);

  const latestMap = new Map(latestResponse.data.map((item) => [item.symbol, item]));
  const brands: BrandComparisonEntry[] = [];
  const missingSymbols: string[] = [];

  for (const sym of targetSymbols) {
    const item = latestMap.get(sym);
    if (item) {
      brands.push({
        symbol: item.symbol,
        name: item.name,
        source: item.source,
        unit: 'MILLION_VND_PER_TAEL',
        buyPrice: item.buyPrice,
        sellPrice: item.sellPrice,
        spread: item.spread,
        deltaSell: item.deltaSell,
        updatedAt: String(item.updatedAt),
        hasLiveData: true,
      });
    } else {
      missingSymbols.push(sym);
    }
  }

  // Gộp chuỗi thời gian theo ngày (YYYY-MM-DD) để vẽ nhiều thương hiệu trên cùng 1 biểu đồ
  const dateBuckets = new Map<string, BrandComparisonSeriesPoint>();

  for (let idx = 0; idx < targetSymbols.length; idx++) {
    const sym = targetSymbols[idx];
    const hist = historyResponses[idx];
    for (const point of hist.data) {
      const dateKey = point.timestamp.slice(0, 10);
      let row = dateBuckets.get(dateKey);
      if (!row) {
        row = { date: dateKey };
        for (const s of targetSymbols) {
          row[s] = null;
        }
        dateBuckets.set(dateKey, row);
      }
      row[sym] = point.sellPrice;
    }
  }

  const series = Array.from(dateBuckets.values()).sort((a, b) => a.date.localeCompare(b.date));

  return {
    success: true,
    assetType,
    unit: 'MILLION_VND_PER_TAEL',
    range,
    symbols: targetSymbols,
    brands,
    missingSymbols,
    series,
    updatedAt: latestResponse.updatedAt,
  };
}

/**
 * Phát hiện các phiên biến động giá bất thường theo phương pháp Z-score trên biến động ngày
 */
export function detectPriceAnomalies(
  symbol: string,
  points: PriceHistoryPoint[],
  zThreshold = 1.8
): MarketAnomalyItem[] {
  if (points.length < 5) return [];

  const dailyDeltas: Array<{
    date: string;
    sellPrice: number;
    prevSellPrice: number;
    changeVnd: number;
    changePercent: number;
  }> = [];

  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const changeVnd = round2(curr.sellPrice - prev.sellPrice);
    const changePercent =
      prev.sellPrice > 0 ? round2((changeVnd / prev.sellPrice) * 100) : 0;
    dailyDeltas.push({
      date: curr.timestamp.slice(0, 10),
      sellPrice: curr.sellPrice,
      prevSellPrice: prev.sellPrice,
      changeVnd,
      changePercent,
    });
  }

  const mean =
    dailyDeltas.reduce((acc, d) => acc + d.changePercent, 0) / dailyDeltas.length;
  const variance =
    dailyDeltas.reduce((acc, d) => acc + Math.pow(d.changePercent - mean, 2), 0) /
    dailyDeltas.length;
  const std = Math.sqrt(variance);

  if (!Number.isFinite(std) || std < 0.05) {
    return [];
  }

  const isCoffee = isCoffeeSymbol(symbol);
  const unit = getPriceUnitForSymbol(symbol);
  const shortUnit = getShortUnitLabel(unit, 'vi');

  const anomalies: MarketAnomalyItem[] = [];
  for (const d of dailyDeltas) {
    const zScore = round2((d.changePercent - mean) / std);
    const passesMagnitude = isCoffee
      ? Math.abs(d.changePercent) >= 0.5
      : Math.abs(d.changeVnd) >= 0.4;

    if (Math.abs(zScore) >= zThreshold && passesMagnitude) {
      const direction = zScore > 0 ? 'SPIKE_UP' : 'DROP_DOWN';
      const formattedChange =
        unit === 'VND_PER_KG'
          ? `${d.changeVnd > 0 ? '+' : ''}${Math.round(d.changeVnd).toLocaleString('vi-VN')} ${shortUnit}`
          : `${d.changeVnd > 0 ? '+' : ''}${d.changeVnd.toFixed(2)} ${isCoffee ? shortUnit : 'tr'}`;
      anomalies.push({
        date: d.date,
        symbol,
        sellPrice: d.sellPrice,
        dailyChangeVnd: d.changeVnd,
        dailyChangePercent: d.changePercent,
        zScore,
        direction,
        note:
          direction === 'SPIKE_UP'
            ? `Biến động tăng đột biến ${formattedChange} (+${d.changePercent.toFixed(2)}%, Z=${zScore})`
            : `Biến động giảm mạnh ${formattedChange} (${d.changePercent.toFixed(2)}%, Z=${zScore})`,
      });
    }
  }

  return anomalies.sort((a, b) => Math.abs(b.zScore) - Math.abs(a.zScore)).slice(0, 5);
}

function computePeriodPerformance(
  points: PriceHistoryPoint[],
  lookbackDays: number
): PeriodPerformance {
  if (points.length < 2) {
    return { changeVnd: null, changePercent: null, daysCovered: points.length };
  }
  const latest = points[points.length - 1];
  const baseIdx = Math.max(0, points.length - 1 - lookbackDays);
  const base = points[baseIdx];
  const changeVnd = round2(latest.sellPrice - base.sellPrice);
  const changePercent =
    base.sellPrice > 0 ? round2((changeVnd / base.sellPrice) * 100) : 0;

  return {
    changeVnd,
    changePercent,
    daysCovered: points.length - 1 - baseIdx,
  };
}

/**
 * 2.4. Tổng hợp Market Insights: biến động ngày/tuần/tháng, phát hiện bất thường và thống kê Spread (Vàng & Cà phê)
 */
export async function getMarketInsights(symbol = 'SJC_1L'): Promise<MarketInsightsResponse> {
  const normalizedSymbol = symbol.trim().toUpperCase();
  const isCoffee = isCoffeeSymbol(normalizedSymbol);
  const assetType = isCoffee ? 'COFFEE' : 'GOLD';

  if (isCoffee) {
    const [history30d, latestCoffee] = await Promise.all([
      fetchAssetHistoryPoints(normalizedSymbol, '30d'),
      getLatestCoffeePricesData(),
    ]);

    const points = history30d.data;
    const daily = computePeriodPerformance(points, 1);
    const weekly = computePeriodPerformance(points, 7);
    const monthly = computePeriodPerformance(points, 29);

    const refPct = weekly.changePercent ?? daily.changePercent ?? 0;
    const trendDirection: 'UP' | 'DOWN' | 'SIDEWAYS' =
      refPct >= 0.4 ? 'UP' : refPct <= -0.4 ? 'DOWN' : 'SIDEWAYS';

    const rawAnomalies = detectPriceAnomalies(normalizedSymbol, points);
    const anomalies = await attributeAnomaliesWithNews(normalizedSymbol, rawAnomalies, 'COFFEE').catch(
      () => rawAnomalies
    );
    const latestItem = latestCoffee.data.find((p) => p.symbol === normalizedSymbol);
    const unit = latestItem?.unit ?? history30d.unit;

    const trendLabel =
      trendDirection === 'UP'
        ? 'xu hướng tăng'
        : trendDirection === 'DOWN'
        ? 'xu hướng giảm'
        : 'đi ngang ổn định';
    const weeklyText =
      weekly.changePercent !== null
        ? `${weekly.changePercent >= 0 ? '+' : ''}${weekly.changePercent.toFixed(2)}% trong 7 phiên gần nhất`
        : 'chưa đủ chuỗi dữ liệu tuần';
    const anomalyText =
      anomalies.length > 0
        ? `Hệ thống phát hiện ${anomalies.length} phiên biến động bất thường trong 30 ngày qua.`
        : 'Chưa ghi nhận phiên biến động bất thường nào vượt ngưỡng thống kê Z-score.';

    const currentPriceText = latestItem
      ? formatPriceByUnit(latestItem.price, unit, 'vi')
      : 'chưa có dữ liệu mới nhất';

    const summaryText = `Mã cà phê ${normalizedSymbol} hiện ở mức ${currentPriceText}, đang duy trì ${trendLabel} (${weeklyText}). ${anomalyText}`;

    return {
      success: true,
      symbol: normalizedSymbol,
      assetType,
      unit,
      trendDirection,
      performance: { daily, weekly, monthly },
      spreadStats: {
        currentSpread: 0,
        averageSpread: 0,
        minSpread: 0,
        maxSpread: 0,
        widestBrand: null,
        narrowestBrand: null,
      },
      anomalies,
      summaryText,
      updatedAt: latestCoffee.updatedAt,
    };
  }

  const [history30d, latestResp] = await Promise.all([
    getPriceHistoryData(normalizedSymbol, '30d'),
    getLatestPricesData(),
  ]);

  const points = history30d.data;
  const daily = computePeriodPerformance(points, 1);
  const weekly = computePeriodPerformance(points, 7);
  const monthly = computePeriodPerformance(points, 29);

  const refPct = weekly.changePercent ?? daily.changePercent ?? 0;
  const trendDirection: 'UP' | 'DOWN' | 'SIDEWAYS' =
    refPct >= 0.4 ? 'UP' : refPct <= -0.4 ? 'DOWN' : 'SIDEWAYS';

  const spreads = points.map((p) => round2(Math.max(0, p.sellPrice - p.buyPrice)));
  const latestItem = latestResp.data.find((p) => p.symbol === normalizedSymbol);
  const currentSpread =
    latestItem?.spread ?? (spreads.length > 0 ? spreads[spreads.length - 1] : 0);
  const averageSpread =
    spreads.length > 0
      ? round2(spreads.reduce((acc, s) => acc + s, 0) / spreads.length)
      : currentSpread;
  const minSpread = spreads.length > 0 ? Math.min(...spreads) : currentSpread;
  const maxSpread = spreads.length > 0 ? Math.max(...spreads) : currentSpread;

  const sortedBySpread = [...latestResp.data].sort((a, b) => a.spread - b.spread);
  const narrowest = sortedBySpread[0]
    ? {
        symbol: sortedBySpread[0].symbol,
        source: sortedBySpread[0].source,
        spread: sortedBySpread[0].spread,
      }
    : null;
  const widest = sortedBySpread[sortedBySpread.length - 1]
    ? {
        symbol: sortedBySpread[sortedBySpread.length - 1].symbol,
        source: sortedBySpread[sortedBySpread.length - 1].source,
        spread: sortedBySpread[sortedBySpread.length - 1].spread,
      }
    : null;

  const rawAnomalies = detectPriceAnomalies(normalizedSymbol, points);
  const anomalies = await attributeAnomaliesWithNews(normalizedSymbol, rawAnomalies, 'GOLD').catch(
    () => rawAnomalies
  );

  const trendLabel =
    trendDirection === 'UP'
      ? 'xu hướng tăng'
      : trendDirection === 'DOWN'
      ? 'xu hướng giảm'
      : 'đi ngang ổn định';

  const weeklyText =
    weekly.changePercent !== null
      ? `${weekly.changePercent >= 0 ? '+' : ''}${weekly.changePercent.toFixed(2)}% trong 7 phiên gần nhất`
      : 'chưa đủ chuỗi dữ liệu tuần';
  const anomalyText =
    anomalies.length > 0
      ? `Hệ thống phát hiện ${anomalies.length} phiên biến động bất thường trong 30 ngày qua.`
      : 'Chưa ghi nhận phiên biến động bất thường nào vượt ngưỡng thống kê Z-score.';

  const summaryText = `Mã ${normalizedSymbol} đang duy trì ${trendLabel} (${weeklyText}) với biên độ chênh lệch mua – bán hiện tại ${currentSpread.toFixed(
    2
  )} triệu VNĐ/lượng (trung bình 30 ngày: ${averageSpread.toFixed(2)} tr). ${anomalyText}`;

  return {
    success: true,
    symbol: normalizedSymbol,
    assetType,
    unit: 'MILLION_VND_PER_TAEL',
    trendDirection,
    performance: {
      daily,
      weekly,
      monthly,
    },
    spreadStats: {
      currentSpread,
      averageSpread,
      minSpread,
      maxSpread,
      widestBrand: widest,
      narrowestBrand: narrowest,
    },
    anomalies,
    summaryText,
    updatedAt: latestResp.updatedAt,
  };
}
