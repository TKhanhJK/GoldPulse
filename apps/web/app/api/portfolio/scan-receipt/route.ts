import { NextResponse } from 'next/server';
import type { ScanReceiptResponse } from '@goldpulse/types';
import { getUserFromRequest } from '@/lib/auth';
import { verifySameOriginRequest } from '@/lib/csrf';
import {
  buildRateLimitHeaders,
  checkRateLimitAsync,
  getClientIp,
} from '@/lib/rate-limit';
import {
  MAX_RECEIPT_IMAGE_BYTES,
  scanReceiptWithAi,
} from '@/lib/receipt-scanner';

export const dynamic = 'force-dynamic';

const SCAN_RATE_LIMIT = { limit: 12, windowMs: 60 * 1000 }; // 12 lượt quét / phút

export async function POST(request: Request) {
  try {
    const csrfError = verifySameOriginRequest(request);
    if (csrfError) return csrfError;

    let user = null;
    try {
      user = await getUserFromRequest(request);
    } catch {
      user = null;
    }

    const rateKey = user ? `scan:user:${user.id}` : `scan:ip:${getClientIp(request)}`;
    const rateCheck = await checkRateLimitAsync(rateKey, SCAN_RATE_LIMIT);
    const rateHeaders = buildRateLimitHeaders(rateCheck);

    if (!rateCheck.allowed) {
      return NextResponse.json<ScanReceiptResponse>(
        {
          success: false,
          error: `Bạn đang quét chứng từ quá nhanh. Vui lòng thử lại sau ${rateCheck.retryAfterSeconds} giây.`,
        },
        { status: 429, headers: { ...rateHeaders, 'Cache-Control': 'no-store' } }
      );
    }

    const contentType = request.headers.get('content-type') || '';
    let imageBase64: string | undefined;
    let mimeType: string | undefined;
    let hintText: string | undefined;

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      const fileEntry = formData.get('file');
      const hintEntry = formData.get('hintText');
      if (typeof hintEntry === 'string' && hintEntry.trim()) {
        hintText = hintEntry.trim();
      }

      if (fileEntry && typeof fileEntry === 'object' && 'arrayBuffer' in fileEntry) {
        const fileObj = fileEntry as File;
        if (fileObj.size > MAX_RECEIPT_IMAGE_BYTES) {
          return NextResponse.json<ScanReceiptResponse>(
            { success: false, error: 'Ảnh chứng từ vượt quá giới hạn tối đa 5MB.' },
            { status: 413, headers: { ...rateHeaders, 'Cache-Control': 'no-store' } }
          );
        }
        const buffer = Buffer.from(await fileObj.arrayBuffer());
        imageBase64 = buffer.toString('base64');
        mimeType = fileObj.type || 'image/jpeg';
      }
    } else {
      const body = (await request.json().catch(() => null)) as {
        imageBase64?: unknown;
        mimeType?: unknown;
        hintText?: unknown;
      } | null;

      if (!body || typeof body !== 'object') {
        return NextResponse.json<ScanReceiptResponse>(
          { success: false, error: 'Dữ liệu đầu vào không hợp lệ.' },
          { status: 400, headers: { ...rateHeaders, 'Cache-Control': 'no-store' } }
        );
      }

      if (typeof body.imageBase64 === 'string') imageBase64 = body.imageBase64;
      if (typeof body.mimeType === 'string') mimeType = body.mimeType;
      if (typeof body.hintText === 'string') hintText = body.hintText;
    }

    const draft = await scanReceiptWithAi({
      imageBase64,
      mimeType,
      hintText,
    });

    return NextResponse.json<ScanReceiptResponse>(
      {
        success: true,
        draft,
      },
      { status: 200, headers: { ...rateHeaders, 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    const msg =
      error instanceof Error ? error.message : 'Không thể đọc thông tin từ chứng từ.';
    return NextResponse.json<ScanReceiptResponse>(
      { success: false, error: msg },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
