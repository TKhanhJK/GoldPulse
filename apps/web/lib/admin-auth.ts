import { NextResponse } from 'next/server';
import { getUserFromRequest } from './auth';
import { UserSession } from '@goldpulse/types';

export interface AdminAuthResult {
  user: UserSession | null;
  errorResponse: NextResponse | null;
}

export const ADMIN_NO_STORE_HEADERS = {
  'Cache-Control': 'no-store',
} as const;

/**
 * Tạo JSON response cho Admin API kèm header Cache-Control: no-store
 */
export function adminJsonResponse<T>(body: T, init?: ResponseInit): NextResponse<T> {
  const headers = new Headers(init?.headers);
  headers.set('Cache-Control', 'no-store');
  return NextResponse.json(body, {
    ...init,
    headers,
  });
}

/**
 * Kiểm tra quyền hạn Quản trị viên (ADMIN) cho các API Routes hoặc Server Actions
 */
export async function verifyAdminRequest(request: Request): Promise<AdminAuthResult> {
  const user = await getUserFromRequest(request);

  if (!user) {
    return {
      user: null,
      errorResponse: NextResponse.json(
        { success: false, error: 'Yêu cầu đăng nhập tài khoản Quản trị viên' },
        { status: 401, headers: ADMIN_NO_STORE_HEADERS }
      ),
    };
  }

  if (user.role !== 'ADMIN') {
    return {
      user: null,
      errorResponse: NextResponse.json(
        { success: false, error: 'Truy cập bị từ chối: Yêu cầu quyền hạn ADMIN' },
        { status: 403, headers: ADMIN_NO_STORE_HEADERS }
      ),
    };
  }

  return {
    user,
    errorResponse: null,
  };
}
