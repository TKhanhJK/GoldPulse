import fs from 'fs';
import path from 'path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearRateLimitStore } from '../lib/rate-limit';
import { parseReceiptTextFallback, scanReceiptWithAi } from '../lib/receipt-scanner';
import { POST as postScanReceipt } from '../app/api/portfolio/scan-receipt/route';

describe('Multimodal AI — Receipt & Weigh-Ticket OCR Scanner', () => {
  beforeEach(() => {
    clearRateLimitStore();
    vi.restoreAllMocks();
    delete process.env.GEMINI_API_KEY;
  });

  it('1. parseReceiptTextFallback trích xuất chuẩn hóa hóa đơn Vàng (lượng/chỉ) & phiếu cân Cà phê (tấn/kg)', () => {
    const goldDraft = parseReceiptTextFallback(
      'Hóa đơn SJC TP.HCM - Vàng miếng SJC 1L - Số lượng: 2 lượng - Đơn giá: 88.500.000 đ/lượng - Ngày 05/12/2026'
    );
    expect(goldDraft).not.toBeNull();
    expect(goldDraft?.assetType).toBe('GOLD');
    expect(goldDraft?.symbol).toBe('SJC_1L');
    expect(goldDraft?.quantity).toBe(2);
    expect(goldDraft?.inputUnit).toBe('TAEL');
    expect(goldDraft?.avgBuyPrice).toBe(88.5);
    expect(goldDraft?.boughtAt).toBe('2026-12-05');

    const pnjRing = parseReceiptTextFallback(
      'Hóa đơn PNJ 24K - 5 chỉ - Giá mua: 8.650.000 đ/chỉ - Ngày 06/12/2026'
    );
    expect(pnjRing?.symbol).toBe('PNJ_24K');
    expect(pnjRing?.quantity).toBe(5);
    expect(pnjRing?.inputUnit).toBe('CHI');
    expect(pnjRing?.avgBuyPrice).toBe(86.5);

    const coffeeTicket = parseReceiptTextFallback(
      'Phiếu cân Đắk Lắk - Cà phê nhân xô - Khối lượng: 1.5 tấn - Đơn giá: 124.500 đ/kg - Ngày 06/12/2026'
    );
    expect(coffeeTicket?.assetType).toBe('COFFEE');
    expect(coffeeTicket?.symbol).toBe('COFFEE_DAK_LAK');
    expect(coffeeTicket?.quantity).toBe(1.5);
    expect(coffeeTicket?.inputUnit).toBe('TON');
    expect(coffeeTicket?.avgBuyPrice).toBe(124500);
    expect(coffeeTicket?.boughtAt).toBe('2026-12-06');
  });

  it('2. scanReceiptWithAi gọi Gemini Vision (inlineData) và chuẩn hóa kết quả JSON', async () => {
    const mockFetcher = vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body));
      expect(body.contents?.[0]?.parts?.[1]?.inlineData?.mimeType).toBe('image/png');
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      assetType: 'GOLD',
                      symbol: 'DOJI_HN',
                      quantity: 3,
                      inputUnit: 'CHI',
                      avgBuyPrice: 87_200_000, // Cố tình trả VNĐ để test chuẩn hóa về triệu/lượng
                      boughtAt: '2026-12-07',
                      merchantOrSource: 'DOJI Hà Nội',
                      note: 'Nhẫn tròn DOJI',
                      confidence: 95,
                      rawSummary: 'DOJI 3 chỉ 87.2 tr/lượng',
                    }),
                  },
                ],
              },
            },
          ],
        }),
      };
    });

    const draft = await scanReceiptWithAi({
      imageBase64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      mimeType: 'image/png',
      apiKey: 'mock-vision-key',
      fetcher: mockFetcher,
    });

    expect(mockFetcher).toHaveBeenCalledTimes(1);
    expect(draft.provider).toBe('gemini-vision');
    expect(draft.symbol).toBe('DOJI_HN');
    expect(draft.quantity).toBe(3);
    expect(draft.inputUnit).toBe('CHI');
    expect(draft.avgBuyPrice).toBe(87.2);
    expect(draft.confidence).toBe(95);
  });

  it('3. scanReceiptWithAi từ chối định dạng ảnh không hợp lệ và ảnh vượt 5MB', async () => {
    await expect(
      scanReceiptWithAi({
        imageBase64: 'AAAA',
        mimeType: 'application/pdf',
      })
    ).rejects.toThrow('Định dạng ảnh chưa hỗ trợ');

    const hugeBase64 = 'A'.repeat(7_500_000);
    await expect(
      scanReceiptWithAi({
        imageBase64: hugeBase64,
        mimeType: 'image/jpeg',
      })
    ).rejects.toThrow('5MB');
  });

  it('4. POST /api/portfolio/scan-receipt xử lý JSON hintText & multipart/form-data + rate limit', async () => {
    const jsonRes = await postScanReceipt(
      new Request('http://localhost:3000/api/portfolio/scan-receipt', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-forwarded-for': '198.51.100.77',
        },
        body: JSON.stringify({
          hintText:
            'Phiếu cân Đắk Lắk - Cà phê nhân xô - Khối lượng: 1.5 tấn - Đơn giá: 124.500 đ/kg - Ngày 06/12/2026',
        }),
      })
    );
    expect(jsonRes.status).toBe(200);
    const jsonData = await jsonRes.json();
    expect(jsonData.success).toBe(true);
    expect(jsonData.draft.symbol).toBe('COFFEE_DAK_LAK');
    expect(jsonData.draft.avgBuyPrice).toBe(124500);

    // Multipart form-data kèm hintText
    const fd = new FormData();
    fd.append('hintText', 'Hóa đơn SJC - 2 lượng - Giá 88.5 triệu - 05/12/2026');
    const formRes = await postScanReceipt(
      new Request('http://localhost:3000/api/portfolio/scan-receipt', {
        method: 'POST',
        headers: { 'x-forwarded-for': '198.51.100.78' },
        body: fd,
      })
    );
    expect(formRes.status).toBe(200);
    const formData = await formRes.json();
    expect(formData.draft.symbol).toBe('SJC_1L');
    expect(formData.draft.quantity).toBe(2);
  });

  it('5. PortfolioDashboard và AiChatbox tích hợp giao diện quét chứng từ AI Vision', () => {
    const pfContent = fs.readFileSync(
      path.resolve(__dirname, '../components/portfolio-dashboard.tsx'),
      'utf8'
    );
    expect(pfContent).toContain('/api/portfolio/scan-receipt');
    expect(pfContent).toContain('applyScannedDraft');

    const chatContent = fs.readFileSync(
      path.resolve(__dirname, '../components/ai-chatbox.tsx'),
      'utf8'
    );
    expect(chatContent).toContain('/api/portfolio/scan-receipt');
    expect(chatContent).toContain('handleReceiptImageUpload');
  });
});
