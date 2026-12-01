export interface SecurityHeaderEntry {
  key: string;
  value: string;
}

/**
 * Bộ HTTP Security Headers chuẩn bảo vệ ứng dụng web khỏi clickjacking, MIME sniffing,
 * rò rỉ referrer và giới hạn quyền thiết bị không cần thiết.
 */
export function getSecurityHeaders(isProduction = process.env.NODE_ENV === 'production'): SecurityHeaderEntry[] {
  const headers: SecurityHeaderEntry[] = [
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'X-Frame-Options', value: 'DENY' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
    { key: 'X-DNS-Prefetch-Control', value: 'on' },
  ];

  if (isProduction) {
    headers.push({
      key: 'Strict-Transport-Security',
      value: 'max-age=31536000; includeSubDomains',
    });
  }

  return headers;
}
