import { NextResponse } from 'next/server';
import { AUTH_COOKIE_NAME, getAuthCookieOptions } from '@/lib/auth';
import { verifySameOriginRequest } from '@/lib/csrf';

export async function POST(request: Request) {
  const csrfError = verifySameOriginRequest(request);
  if (csrfError) return csrfError;

  const response = NextResponse.json({
    success: true,
    message: 'Đăng xuất thành công',
  });

  // Xóa cookie phiên đăng nhập
  response.cookies.set(AUTH_COOKIE_NAME, '', getAuthCookieOptions(0));

  return response;
}

