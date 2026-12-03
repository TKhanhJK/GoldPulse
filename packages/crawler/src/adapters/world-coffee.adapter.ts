import {
  ICoffeePriceAdapter,
  ScrapedCoffeePrice,
  normalizeWorldCoffeePrice,
} from './coffee-base';
import { fetchWithRetry, FetchRetryOptions } from '../utils/http';

interface YahooChartSpec {
  symbol: string;
  name: string;
  region: string;
  coffeeType: 'ROBUSTA' | 'ARABICA';
  unit: 'USD_PER_TON' | 'USC_PER_LB';
  currency: 'USD' | 'USC';
  yahooTickers: string[];
}

const DEFAULT_WORLD_SPECS: YahooChartSpec[] = [
  {
    symbol: 'COFFEE_ROBUSTA_LONDON',
    name: 'Robusta London (ICE Europe)',
    region: 'London ICE',
    coffeeType: 'ROBUSTA',
    unit: 'USD_PER_TON',
    currency: 'USD',
    yahooTickers: ['RM=F', 'RC=F'],
  },
  {
    symbol: 'COFFEE_ARABICA_NY',
    name: 'Arabica New York (ICE US)',
    region: 'New York ICE',
    coffeeType: 'ARABICA',
    unit: 'USC_PER_LB',
    currency: 'USC',
    yahooTickers: ['KC=F'],
  },
];

export type WorldCoffeeRawFetcher = (url: string) => Promise<unknown>;

export class WorldCoffeeAdapter implements ICoffeePriceAdapter {
  readonly source = 'COFFEE_WORLD';
  private retryOptions?: FetchRetryOptions;
  private customFetcher?: WorldCoffeeRawFetcher;

  constructor(options?: { retryOptions?: FetchRetryOptions; fetcher?: WorldCoffeeRawFetcher }) {
    this.retryOptions = options?.retryOptions;
    this.customFetcher = options?.fetcher;
  }

  /**
   * Trích xuất giá giao dịch mới nhất từ payload JSON Yahoo Finance Chart API
   */
  public parseYahooChartResponse(
    payload: unknown,
    unit: 'USD_PER_TON' | 'USC_PER_LB'
  ): number {
    if (!payload || typeof payload !== 'object') return 0;

    const root = payload as {
      chart?: {
        result?: Array<{
          meta?: { regularMarketPrice?: unknown; chartPreviousClose?: unknown };
          indicators?: { quote?: Array<{ close?: Array<number | null> }> };
        }>;
      };
    };

    const result = root.chart?.result?.[0];
    if (!result) return 0;

    const candidates: unknown[] = [
      result.meta?.regularMarketPrice,
      result.meta?.chartPreviousClose,
    ];

    const closes = result.indicators?.quote?.[0]?.close;
    if (Array.isArray(closes)) {
      for (let i = closes.length - 1; i >= 0; i--) {
        if (typeof closes[i] === 'number' && Number.isFinite(closes[i])) {
          candidates.push(closes[i]);
          break;
        }
      }
    }

    for (const candidate of candidates) {
      if (typeof candidate === 'number' || typeof candidate === 'string') {
        const normalized = normalizeWorldCoffeePrice(candidate, unit);
        if (normalized > 0) return normalized;
      }
    }

    return 0;
  }

  private async fetchTickerPrice(
    ticker: string,
    unit: 'USD_PER_TON' | 'USC_PER_LB'
  ): Promise<number> {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
      ticker
    )}?interval=1d&range=5d`;
    const raw = this.customFetcher
      ? await this.customFetcher(url)
      : await fetchWithRetry<unknown>(url, this.retryOptions);

    const parsedJson = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return this.parseYahooChartResponse(parsedJson, unit);
  }

  async fetchPrices(): Promise<ScrapedCoffeePrice[]> {
    const results: ScrapedCoffeePrice[] = [];
    const errors: string[] = [];

    for (const spec of DEFAULT_WORLD_SPECS) {
      let fetched = 0;
      for (const ticker of spec.yahooTickers) {
        try {
          const price = await this.fetchTickerPrice(ticker, spec.unit);
          if (price > 0) {
            fetched = price;
            break;
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          errors.push(`${ticker}: ${msg}`);
        }
      }

      if (fetched > 0) {
        results.push({
          symbol: spec.symbol,
          name: spec.name,
          region: spec.region,
          coffeeType: spec.coffeeType,
          price: fetched,
          unit: spec.unit,
          currency: spec.currency,
          source: this.source,
        });
      }
    }

    if (results.length === 0) {
      throw new Error(
        `[${this.source}] Không lấy được giá sàn cà phê quốc tế (${errors.join(' | ') || 'no valid quotes'})`
      );
    }

    return results;
  }
}
