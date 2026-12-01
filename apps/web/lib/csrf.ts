import { NextResponse } from 'next/server';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function normalizeOrigin(value: string): string | null {
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.origin.toLowerCase();
  } catch {
    return null;
  }
}

function getAllowedOrigins(request: Request): Set<string> {
  const allowed = new Set<string>();

  try {
    const reqUrl = new URL(request.url);
    allowed.add(reqUrl.origin.toLowerCase());
  } catch {
    // Bỏ qua nếu request.url không phải URL đầy đủ
  }

  const host = request.headers.get('x-forwarded-host') || request.headers.get('host');
  const proto =
    request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() ||
    (request.url.startsWith('https://') ? 'https' : 'http');

  if (host) {
    const cleanHost = host.split(',')[0]?.trim();
    if (cleanHost) {
      allowed.add(`${proto}://${cleanHost}`.toLowerCase());
    }
  }

  const configuredUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configuredUrl) {
    const normalized = normalizeOrigin(configuredUrl);
    if (normalized) {
      allowed.add(normalized);
    }
  }

  return allowed;
}

/**
 * Kiểm tra Same-Origin (chống CSRF) cho các request thay đổi dữ liệu sử dụng Cookie phiên.
 * - Bỏ qua các phương thức an toàn (GET/HEAD/OPTIONS)
 * - Bỏ qua request dùng Authorization: Bearer (API client / Cron / Server-to-server)
 * - Nếu trình duyệt gửi header Origin hoặc Referer khác nguồn cho phép -> trả về 403 Forbidden
 */
export function verifySameOriginRequest(request: Request): NextResponse | null {
  const method = request.method.toUpperCase();
  if (SAFE_METHODS.has(method)) {
    return null;
  }

  const authHeader = request.headers.get('authorization');
  if (authHeader && /^Bearer\s+/i.test(authHeader)) {
    return null;
  }

  const originHeader = request.headers.get('origin');
  const refererHeader = request.headers.get('referer');

  // Không có cả Origin lẫn Referer (ví dụ: CLI / integration test trực tiếp) -> cho qua
  if (!originHeader && !refererHeader) {
    return null;
  }

  const allowedOrigins = getAllowedOrigins(request);
  const candidateOrigin = originHeader
    ? normalizeOrigin(originHeader)
    : refererHeader
    ? normalizeOrigin(refererHeader)
    : null;

  if (!candidateOrigin || !allowedOrigins.has(candidateOrigin)) {
    return NextResponse.json(
      {
        success: false,
        error: 'Yêu cầu bị từ chối do vi phạm chính sách bảo mật nguồn gốc (CSRF)',
      },
      { status: 403 }
    );
  }

  return null;
}
