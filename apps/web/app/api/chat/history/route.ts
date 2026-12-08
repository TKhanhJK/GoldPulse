import { NextResponse } from 'next/server';
import { getUserFromRequest } from '@/lib/auth';
import {
  clearPersistedChatMessages,
  getPersistedChatMessages,
} from '@/lib/chat-history-service';
import { verifySameOriginRequest } from '@/lib/csrf';

export const dynamic = 'force-dynamic';

/**
 * GET /api/chat/history — Lấy lịch sử hội thoại AI đã đồng bộ theo tài khoản
 */
export async function GET(request: Request) {
  try {
    let user = null;
    try {
      user = await getUserFromRequest(request);
    } catch {
      user = null;
    }

    if (!user) {
      return NextResponse.json(
        {
          success: true,
          authenticated: false,
          messages: [],
        },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const messages = await getPersistedChatMessages(user.id);
    return NextResponse.json(
      {
        success: true,
        authenticated: true,
        userEmail: user.email,
        messages,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error('[GET CHAT HISTORY ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Không thể tải lịch sử hội thoại AI' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}

/**
 * DELETE /api/chat/history — Xóa toàn bộ lịch sử hội thoại AI của tài khoản hiện tại trên máy chủ
 */
export async function DELETE(request: Request) {
  try {
    const csrfError = verifySameOriginRequest(request);
    if (csrfError) return csrfError;

    const user = await getUserFromRequest(request);
    if (!user) {
      return NextResponse.json(
        { success: false, error: 'Yêu cầu đăng nhập để xóa lịch sử hội thoại đồng bộ' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const deletedCount = await clearPersistedChatMessages(user.id);
    return NextResponse.json(
      {
        success: true,
        deletedCount,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error('[DELETE CHAT HISTORY ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Không thể xóa lịch sử hội thoại AI' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
