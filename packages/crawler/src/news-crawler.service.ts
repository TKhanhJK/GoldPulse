import { prisma as defaultPrisma, PrismaClient } from '@goldpulse/database';
import { INewsAdapter, NewsCrawlResult, CrawlLogItem } from '@goldpulse/types';
import { SbvNewsAdapter } from './adapters/sbv-news.adapter';
import { CafefNewsAdapter } from './adapters/cafef-news.adapter';
import { CoffeeNewsAdapter } from './adapters/coffee-news.adapter';
import { RssNewsAdapter } from './adapters/rss-news.adapter';
import { analyzeNewsArticleWithAi } from './news-sentiment';

export class NewsCrawlerService {
  private adapters: INewsAdapter[] = [];
  private db: PrismaClient;

  constructor(adapters?: INewsAdapter[], dbClient?: PrismaClient) {
    this.adapters =
      adapters && adapters.length > 0
        ? adapters
        : [
            new RssNewsAdapter(),
            new SbvNewsAdapter(),
            new CafefNewsAdapter(),
            new CoffeeNewsAdapter(),
          ];
    this.db = dbClient || defaultPrisma;
  }

  public registerAdapter(adapter: INewsAdapter): void {
    this.adapters.push(adapter);
  }

  public getAdapters(): INewsAdapter[] {
    return [...this.adapters];
  }

  /**
   * Cào tin tức tự động với Fault Tolerance và chống trùng lặp (Deduplication)
   */
  public async crawlAllNews(): Promise<NewsCrawlResult> {
    const timestamp = new Date().toISOString();
    const logs: CrawlLogItem[] = [];
    let totalSaved = 0;
    let totalSkipped = 0;

    const settledResults = await Promise.allSettled(
      this.adapters.map(async (adapter) => {
        const news = await adapter.fetchNews();
        return {
          source: adapter.source,
          news,
        };
      })
    );

    for (let i = 0; i < this.adapters.length; i++) {
      const adapter = this.adapters[i];
      const result = settledResults[i];

      if (result.status === 'fulfilled') {
        const { source, news } = result.value;
        let adapterSaved = 0;

        for (const item of news) {
          // Cơ chế chống trùng lặp theo unique index URL (tối ưu O(log N) + chống race condition P2002)
          const existing = await this.db.news.findUnique({
            where: { url: item.url },
            select: { id: true },
          });

          if (!existing) {
            try {
              const aiMeta =
                item.sentiment && item.impactScore
                  ? {
                      sentiment: item.sentiment,
                      impactScore: item.impactScore,
                      tags: item.tags ?? [],
                      aiSummary: item.aiSummary ?? item.summary,
                    }
                  : await analyzeNewsArticleWithAi(item);

              await this.db.news.create({
                data: {
                  title: item.title,
                  summary: item.summary,
                  source: item.source,
                  url: item.url,
                  category: item.category ?? 'GOLD',
                  sentiment: aiMeta.sentiment,
                  impactScore: aiMeta.impactScore,
                  aiSummary: aiMeta.aiSummary,
                  tags: JSON.stringify(aiMeta.tags),
                  analyzedAt: new Date(),
                  publishedAt: new Date(item.publishedAt),
                },
              });
              adapterSaved++;
              totalSaved++;
            } catch (err: unknown) {
              if (typeof err === 'object' && err !== null && 'code' in err && (err as { code?: string }).code === 'P2002') {
                totalSkipped++;
              } else {
                throw err;
              }
            }
          } else {
            totalSkipped++;
          }
        }

        const log = await this.db.crawlLog.create({
          data: {
            source,
            status: 'SUCCESS',
            itemsCount: adapterSaved,
            error: null,
          },
        });

        logs.push({
          id: log.id,
          source,
          status: 'SUCCESS',
          itemsCount: adapterSaved,
          createdAt: log.createdAt,
        });
      } else {
        const errorMessage = result.reason instanceof Error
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
      success: logs.some(l => l.status === 'SUCCESS'),
      totalSaved,
      totalSkipped,
      logs,
      timestamp,
    };
  }
}

