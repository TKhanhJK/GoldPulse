import { GoldPriceItem, PriceChangeDirection } from '@goldpulse/types';

/**
 * So sánh danh sách giá cũ và mới để xác định các mã vàng vừa biến động
 * (phục vụ hiệu ứng highlight thời gian thực trên UI)
 */
export function detectPriceChanges(
  previous: GoldPriceItem[],
  next: GoldPriceItem[]
): Record<string, PriceChangeDirection> {
  if (!previous || previous.length === 0 || !next || next.length === 0) {
    return {};
  }

  const prevMap = new Map<string, GoldPriceItem>();
  for (const item of previous) {
    prevMap.set(item.symbol, item);
  }

  const changes: Record<string, PriceChangeDirection> = {};

  for (const item of next) {
    const prev = prevMap.get(item.symbol);
    if (!prev) {
      changes[item.symbol] = 'changed';
      continue;
    }

    if (item.sellPrice > prev.sellPrice) {
      changes[item.symbol] = 'up';
    } else if (item.sellPrice < prev.sellPrice) {
      changes[item.symbol] = 'down';
    } else if (item.buyPrice > prev.buyPrice) {
      changes[item.symbol] = 'up';
    } else if (item.buyPrice < prev.buyPrice) {
      changes[item.symbol] = 'down';
    } else if (String(item.updatedAt) !== String(prev.updatedAt)) {
      changes[item.symbol] = 'changed';
    }
  }

  return changes;
}
