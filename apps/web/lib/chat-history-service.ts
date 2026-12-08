import { prisma } from '@goldpulse/database';
import type {
  ChatAlertDraftAction,
  ChatChartData,
  ChatCitation,
  ChatHighlightMetric,
  ChatMessageItem,
  ChatProviderMode,
  ChatResponsePayload,
  ChatToolCallTrace,
} from '@goldpulse/types';

export const MAX_DB_CHAT_MESSAGES_PER_USER = 60;

interface StoredChatMetadata {
  citations?: ChatCitation[];
  metrics?: ChatHighlightMetric[];
  chart?: ChatChartData;
  dataSources?: string[];
  dataUpdatedAt?: string;
  suggestedQuestions?: string[];
  toolCalls?: ChatToolCallTrace[];
  actionDraft?: ChatAlertDraftAction;
}

function parseMetadata(raw: string | null): StoredChatMetadata {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as StoredChatMetadata;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

/**
 * Lấy lịch sử hội thoại AI của người dùng đã đăng nhập (tối đa 60 tin gần nhất, theo thứ tự thời gian tăng dần)
 */
export async function getPersistedChatMessages(userId: string): Promise<ChatMessageItem[]> {
  const rows = await prisma.chatMessage.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take: MAX_DB_CHAT_MESSAGES_PER_USER,
  });

  return rows.reverse().map((row) => {
    const meta = parseMetadata(row.metadata);
    return {
      id: row.id,
      role: row.role === 'assistant' ? 'assistant' : 'user',
      content: row.content,
      createdAt: row.createdAt.toISOString(),
      mode:
        row.mode === 'gemini' || row.mode === 'local-fallback'
          ? (row.mode as ChatProviderMode)
          : undefined,
      model: row.model ?? undefined,
      citations: meta.citations,
      metrics: meta.metrics,
      chart: meta.chart,
      dataSources: meta.dataSources,
      dataUpdatedAt: meta.dataUpdatedAt,
      suggestedQuestions: meta.suggestedQuestions,
      toolCalls: meta.toolCalls,
      actionDraft: meta.actionDraft,
    };
  });
}

/**
 * Lưu 1 lượt hội thoại (user + assistant) vào DB và tự động cắt gọn tin nhắn quá giới hạn
 */
export async function persistChatTurn(
  userId: string,
  userContent: string,
  assistantPayload: ChatResponsePayload
): Promise<void> {
  if (!assistantPayload.reply) return;

  const now = new Date();
  const assistantCreatedAt = new Date(now.getTime() + 10);

  const metadata: StoredChatMetadata = {
    citations: assistantPayload.citations,
    metrics: assistantPayload.metrics,
    chart: assistantPayload.chart,
    dataSources: assistantPayload.dataSources,
    dataUpdatedAt: assistantPayload.dataUpdatedAt,
    suggestedQuestions: assistantPayload.suggestedQuestions,
    toolCalls: assistantPayload.toolCalls,
    actionDraft: assistantPayload.actionDraft,
  };

  await prisma.$transaction([
    prisma.chatMessage.create({
      data: {
        userId,
        role: 'user',
        content: userContent,
        createdAt: now,
      },
    }),
    prisma.chatMessage.create({
      data: {
        userId,
        role: 'assistant',
        content: assistantPayload.reply,
        mode: assistantPayload.mode ?? null,
        model: assistantPayload.model ?? null,
        metadata: JSON.stringify(metadata),
        createdAt: assistantCreatedAt,
      },
    }),
  ]);

  // Cắt gọn tin cũ vượt quá giới hạn MAX_DB_CHAT_MESSAGES_PER_USER
  const overflow = await prisma.chatMessage.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    skip: MAX_DB_CHAT_MESSAGES_PER_USER,
    select: { id: true },
  });

  if (overflow.length > 0) {
    await prisma.chatMessage.deleteMany({
      where: { id: { in: overflow.map((o) => o.id) } },
    });
  }
}

/**
 * Xóa toàn bộ lịch sử hội thoại AI của người dùng trên DB
 */
export async function clearPersistedChatMessages(userId: string): Promise<number> {
  const result = await prisma.chatMessage.deleteMany({
    where: { userId },
  });
  return result.count;
}
