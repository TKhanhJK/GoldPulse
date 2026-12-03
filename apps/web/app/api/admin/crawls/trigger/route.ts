import { NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/admin-auth';
import { verifySameOriginRequest } from '@/lib/csrf';
import { CoffeeCrawlerService, CrawlerService, NewsCrawlerService } from '@goldpulse/crawler';
import { checkAndTriggerPriceAlerts } from '@/lib/alert-engine';
import { notifyMarketPricesUpdated } from '@/lib/realtime-service';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const csrfError = verifySameOriginRequest(request);
  if (csrfError) return csrfError;

  const auth = await verifyAdminRequest(request);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { searchParams } = new URL(request.url);
    const type = searchParams.get('type') || 'prices'; // 'prices' | 'coffee' | 'news'

    if (type === 'news') {
      const newsCrawler = new NewsCrawlerService();
      const result = await newsCrawler.crawlAllNews();
      return NextResponse.json({
        success: true,
        type: 'news',
        result,
      });
    }

    if (type === 'coffee') {
      const coffeeCrawler = new CoffeeCrawlerService();
      const result = await coffeeCrawler.crawlAll();

      let alertCheck = null;
      if (result.totalSaved > 0) {
        try {
          alertCheck = await checkAndTriggerPriceAlerts([], { assetType: 'COFFEE' });
        } catch (err) {
          console.error('[ADMIN TRIGGER COFFEE ALERT CHECK ERROR]', err);
        }
      }

      return NextResponse.json({
        success: true,
        type: 'coffee',
        result,
        alertCheck,
      });
    }

    // Mặc định crawl giá vàng
    const crawler = new CrawlerService();
    const result = await crawler.crawlAll();

    // Tự động kiểm tra cảnh báo giá và đẩy dữ liệu SSE sau khi crawl có dữ liệu mới
    let alertCheck = null;
    if (result.totalSaved > 0) {
      try {
        alertCheck = await checkAndTriggerPriceAlerts();
      } catch (err) {
        console.error('[ADMIN TRIGGER ALERT CHECK ERROR]', err);
      }

      try {
        await notifyMarketPricesUpdated();
      } catch (err) {
        console.error('[ADMIN TRIGGER REALTIME NOTIFY ERROR]', err);
      }
    }

    return NextResponse.json({
      success: true,
      type: 'prices',
      result,
      alertCheck,
    });
  } catch (error) {
    console.error('[ADMIN TRIGGER CRAWL ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Lỗi trong quá trình kích hoạt crawler thủ công' },
      { status: 500 }
    );
  }
}
