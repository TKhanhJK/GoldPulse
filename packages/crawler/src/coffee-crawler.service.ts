import { prisma as defaultPrisma, PrismaClient } from '@goldpulse/database';
import {
  CrawlLogItem,
  CrawlResult,
  ICoffeePriceAdapter,
} from '@goldpulse/types';
import { GiacapheAdapter } from './adapters/giacaphe.adapter';
import { TinTayNguyenCoffeeAdapter } from './adapters/tintaynguyen-coffee.adapter';
import { WorldCoffeeAdapter } from './adapters/world-coffee.adapter';

export class CoffeeCrawlerService {
  private adapters: ICoffeePriceAdapter[] = [];
  private db: PrismaClient;

  constructor(adapters?: ICoffeePriceAdapter[], dbClient?: PrismaClient) {
    this.adapters =
      adapters && adapters.length > 0
        ? adapters
        : [
            new GiacapheAdapter(),
            new TinTayNguyenCoffeeAdapter(),
            new WorldCoffeeAdapter(),
          ];
    this.db = dbClient || defaultPrisma;
  }

  public registerAdapter(adapter: ICoffeePriceAdapter): void {
    this.adapters.push(adapter);
  }

  public getAdapters(): ICoffeePriceAdapter[] {
    return [...this.adapters];
  }

  /**
   * Chạy crawl giá cà phê song song với cơ chế cách ly lỗi (Fault Tolerance)
   * và chống lưu trùng symbol giữa nguồn nội địa chính & dự phòng trong cùng một phiên.
   */
  public async crawlAll(): Promise<CrawlResult> {
    const timestamp = new Date().toISOString();
    const logs: CrawlLogItem[] = [];
    const savedSymbolsInRun = new Set<string>();
    let totalSaved = 0;

    const settledResults = await Promise.allSettled(
      this.adapters.map(async (adapter) => {
        const prices = await adapter.fetchPrices();
        return {
          source: adapter.source,
          prices,
        };
      })
    );

    for (let i = 0; i < this.adapters.length; i++) {
      const adapter = this.adapters[i];
      const result = settledResults[i];

      if (result.status === 'fulfilled') {
        const { source, prices } = result.value;
        let savedForAdapter = 0;

        for (const item of prices) {
          if (savedSymbolsInRun.has(item.symbol)) {
            continue;
          }

          await this.db.coffeePrice.create({
            data: {
              symbol: item.symbol,
              name: item.name,
              region: item.region,
              coffeeType: item.coffeeType,
              price: item.price,
              unit: item.unit,
              currency: item.currency,
              source: item.source,
            },
          });

          savedSymbolsInRun.add(item.symbol);
          savedForAdapter++;
          totalSaved++;
        }

        const log = await this.db.crawlLog.create({
          data: {
            source,
            status: 'SUCCESS',
            itemsCount: savedForAdapter,
            error: null,
          },
        });

        logs.push({
          id: log.id,
          source,
          status: 'SUCCESS',
          itemsCount: savedForAdapter,
          createdAt: log.createdAt,
        });
      } else {
        const errorMessage =
          result.reason instanceof Error
            ? result.reason.message
            : String(result.reason);

        const log = await this.db.crawlLog.create({
          data: {
            source: adapter.source,
            status: 'FAILED',
            itemsCount: 0,
            error: errorMessage,
          },
        });

        logs.push({
          id: log.id,
          source: adapter.source,
          status: 'FAILED',
          itemsCount: 0,
          error: errorMessage,
          createdAt: log.createdAt,
        });
      }
    }

    return {
      success: logs.some((l) => l.status === 'SUCCESS'),
      totalSaved,
      logs,
      timestamp,
    };
  }
}
