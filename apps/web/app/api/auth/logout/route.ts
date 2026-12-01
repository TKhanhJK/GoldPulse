import { NextResponse } from 'next/server';
import { AUTH_COOKIE_NAME, getAuthCookieOptions } from '@/lib/auth';

export async function POST() {
  const response = NextResponse.json({
    success: true,
    message: 'Đăng xuất thành công',
  });

  // Xóa cookie phiên đăng nhập
  response.cookies.set(AUTH_COOKIE_NAME, '', getAuthCookieOptions(0));

  return response;
}

