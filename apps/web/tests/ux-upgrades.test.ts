import fs from 'fs';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NewsCrawlerService, RssNewsAdapter } from '@goldpulse/crawler';
import { NextRequest } from 'next/server';
import { clearRateLimitStore } from '../lib/rate-limit';
import { resetNewsRefreshCooldown } from '../lib/news-intelligence';
import { POST as postNewsRefresh } from '../app/api/news/refresh/route';
import { serializeMarketContextForPrompt, type ChatMarketContext } from '../lib/chat-context';
import {
  buildStalenessNotice,
  detectFactCheckClaim,
  detectGoldUnitPreference,
  generateChatReply,
} from '../lib/chat-service';

describe('UX & Content Upgrades — Numeric Font, Brand Logos, 1-Chi Price, Expandable Chatbox & RSS News', () => {
  beforeEach(() => {
    clearRateLimitStore();
    resetNewsRefreshCooldown();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('1. Font chữ số đã chuyển sang Plus Jakarta Sans (tabular-nums, không gạch chéo số 0)', () => {
    const layoutContent = fs.readFileSync(
      path.resolve(__dirname, '../app/layout.tsx'),
      'utf8'
    );
    const cssContent = fs.readFileSync(
      path.resolve(__dirname, '../app/globals.css'),
      'utf8'
    );

    expect(layoutContent).toContain('Plus_Jakarta_Sans');
    expect(layoutContent).toContain('--font-numeric');
    expect(cssContent).toContain('var(--font-numeric)');
    expect(cssContent).toContain('"zero" 0');
    expect(cssContent).toContain('tabular-nums');
  });

  it('2. AiChatbox hỗ trợ nút Phóng to / Thu nhỏ (isExpanded + Maximize2/Minimize2 + backdrop)', () => {
    const chatboxContent = fs.readFileSync(
      path.resolve(__dirname, '../components/ai-chatbox.tsx'),
      'utf8'
    );

    expect(chatboxContent).toContain('isExpanded');
    expect(chatboxContent).toContain('Maximize2');
    expect(chatboxContent).toContain('Minimize2');
    expect(chatboxContent).toContain('w-[min(94vw,860px)]');
  });

  it('3. PriceTable và StatCards tích hợp GoldBrandLogo (SJC/DOJI/PNJ/BTMC) & hiển thị giá theo 1 chỉ', () => {
    const logoContent = fs.readFileSync(
      path.resolve(__dirname, '../components/gold-brand-logo.tsx'),
      'utf8'
    );
    expect(logoContent).toContain('SJC');
    expect(logoContent).toContain('DOJI');
    expect(logoContent).toContain('PNJ');
    expect(logoContent).toContain('BTMC');

    const tableContent = fs.readFileSync(
      path.resolve(__dirname, '../components/price-table.tsx'),
      'utf8'
    );
    expect(tableContent).toContain('GoldBrandLogo');
    expect(tableContent).toContain('displayUnit');
    expect(tableContent).toContain("1 Chỉ");
    expect(tableContent).toContain('1 chỉ:');

    const cardsContent = fs.readFileSync(
      path.resolve(__dirname, '../components/stat-cards.tsx'),
      'utf8'
    );
    expect(cardsContent).toContain('GoldBrandLogo');
    expect(cardsContent).toContain('buyPerChi');
    expect(cardsContent).toContain('sellPerChi');
  });

  it('4. RssNewsAdapter bóc tách đúng XML RSS 2.0, phân loại GOLD / COFFEE và lọc bỏ tin không liên quan', () => {
    const adapter = new RssNewsAdapter();
    const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
      <rss version="2.0">
        <channel>
          <item>
            <title><![CDATA[Giá vàng miếng SJC sáng nay bật tăng mạnh theo giá thế giới]]></title>
            <link>https://vnexpress.net/gia-vang-sjc-bat-tang-12345.html</link>
            <description><![CDATA[<img src="a.jpg" />Vàng miếng SJC và vàng nhẫn 9999 tăng 500.000 đồng mỗi lượng.]]></description>
            <pubDate>Tue, 08 Dec 2026 08:30:00 +0700</pubDate>
          </item>
          <item>
            <title><![CDATA[Giá cà phê Tây Nguyên vượt 126.000 đồng/kg nhờ sàn Robusta London]]></title>
            <link>https://tuoitre.vn/gia-ca-phe-tay-nguyen-12345.htm</link>
            <description><![CDATA[Cà phê Đắk Lắk tăng mạnh theo tồn kho ICE giảm.]]></description>
            <pubDate>Tue, 08 Dec 2026 09:00:00 +0700</pubDate>
          </item>
          <item>
            <title><![CDATA[Kết quả bóng đá đêm qua giải Ngoại hạng Anh]]></title>
            <link>https://vnexpress.net/bong-da-99999.html</link>
            <description><![CDATA[Trận đấu kịch tính giữa hai đội bóng.]]></description>
            <pubDate>Tue, 08 Dec 2026 07:00:00 +0700</pubDate>
          </item>
        </channel>
      </rss>`;

    const items = adapter.parseRssXml(sampleXml, 'VnExpress Kinh doanh');
    expect(items).toHaveLength(2);
    expect(items[0].category).toBe('GOLD');
    expect(items[0].summary).not.toContain('<img');
    expect(items[1].category).toBe('COFFEE');
    expect(items[1].source).toBe('VnExpress Kinh doanh');
  });

  it('5. POST /api/news/refresh trả về 200 kèm danh sách tin tức mới nhất & NewsHub gắn nút cập nhật', async () => {
    const hubContent = fs.readFileSync(
      path.resolve(__dirname, '../components/news-hub.tsx'),
      'utf8'
    );
    expect(hubContent).toContain('/api/news/refresh');
    expect(hubContent).toContain('handleRefreshLatestNews');

    // Mock crawlAllNews để kiểm thử API & cooldown nhanh, độc lập mạng ngoài
    const crawlSpy = vi.spyOn(NewsCrawlerService.prototype, 'crawlAllNews').mockResolvedValue({
      success: true,
      totalSaved: 2,
      totalSkipped: 1,
      logs: [],
      timestamp: new Date().toISOString(),
    });

    const res = await postNewsRefresh(
      new NextRequest('http://localhost:3000/api/news/refresh', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-forwarded-for': '198.51.100.91',
        },
        body: JSON.stringify({ category: 'GOLD' }),
      })
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.totalSaved).toBe(2);
    expect(json.cached).toBe(false);
    expect(json.news?.success).toBe(true);
    expect(crawlSpy).toHaveBeenCalledTimes(1);

    // Gọi lần 2 ngay lập tức -> kích hoạt cooldown chống spam (cached = true, không gọi lại crawler)
    const secondRes = await postNewsRefresh(
      new NextRequest('http://localhost:3000/api/news/refresh', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-forwarded-for': '198.51.100.91',
        },
        body: JSON.stringify({ category: 'GOLD' }),
      })
    );
    expect(secondRes.status).toBe(200);
    const secondJson = await secondRes.json();
    expect(secondJson.cached).toBe(true);
    expect(crawlSpy).toHaveBeenCalledTimes(1);
  });

  it('6. Chatbox kiểm chứng "đúng hay sai" theo đơn vị 1 chỉ, hiển thị đủ SJC miếng + nhẫn 9999 và cảnh báo dữ liệu cũ', async () => {
    const msg =
      'Hôm nay (08/12/2026), giá 1 chỉ vàng miếng SJC và vàng nhẫn 9999 phổ biến quanh mức 13,28 – 13,80 triệu đồng/chỉ, tùy thương hiệu và loại vàng đúng hay sai';

    expect(detectGoldUnitPreference(msg)).toBe('CHI');
    expect(detectFactCheckClaim(msg)).toEqual({ min: 13.28, max: 13.8, unit: 'CHI' });
    expect(buildStalenessNotice(msg, '2026-12-03T10:59:00.000Z')).toContain('03/12/2026');

    const ctx: ChatMarketContext = {
      targetSymbol: 'SJC_NHAN',
      scope: 'GOLD',
      updatedAt: '2026-12-03T10:59:00.000Z',
      prices: [
        {
          id: 'g1',
          symbol: 'SJC_1L',
          name: 'Vàng miếng SJC 1L - 10L',
          source: 'SJC',
          buyPrice: 91.5,
          sellPrice: 93.5,
          deltaBuy: 0.5,
          deltaSell: 0.5,
          spread: 2.0,
          updatedAt: '2026-12-03T10:59:00.000Z',
        },
        {
          id: 'g2',
          symbol: 'SJC_NHAN',
          name: 'Vàng nhẫn SJC 99,99%',
          source: 'SJC',
          buyPrice: 90.8,
          sellPrice: 92.2,
          deltaBuy: 0.4,
          deltaSell: 0.4,
          spread: 1.4,
          updatedAt: '2026-12-03T10:59:00.000Z',
        },
      ],
      worldGold: null,
      forecast: null,
      news: [],
      userAlerts: [],
      user: null,
    };

    const promptCtx = serializeMarketContextForPrompt(ctx);
    expect(promptCtx).toContain('1 chỉ: Mua 9.15 — Bán 9.35 tr/chỉ');

    const res = await generateChatReply({ message: msg, context: ctx }, { apiKey: '' });
    expect(res.success).toBe(true);
    expect(res.reply).toContain('CHƯA KHỚP / SAI');
    expect(res.reply).toContain('SJC_1L');
    expect(res.reply).toContain('SJC_NHAN');
    expect(res.reply).toContain('9.35 tr/chỉ');
    expect(res.reply).toContain('9.22 tr/chỉ');
    expect(res.reply).toContain('03/12/2026');
    expect(res.metrics?.[0]?.value).toContain('tr/chỉ');
  });
});
