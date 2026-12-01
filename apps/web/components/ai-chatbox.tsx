'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  ChatHistoryTurn,
  ChatMessageItem,
  ChatModelTier,
  ChatProviderMode,
  ChatResponsePayload,
} from '@goldpulse/types';
import {
  Bot,
  Send,
  Sparkles,
  X,
  Trash2,
  ExternalLink,
  Bell,
  Loader2,
  AlertCircle,
  MessageSquare,
  Zap,
  Brain,
} from 'lucide-react';
import { CHAT_MAX_MESSAGE_LENGTH } from '@/lib/validators';

const CHAT_STORAGE_KEY = 'goldpulse_ai_chat_history_v1';
const MAX_STORED_MESSAGES = 30;
const MAX_SENT_HISTORY = 8;

const INITIAL_QUICK_PROMPTS = [
  'Giá vàng SJC, DOJI, PNJ hôm nay thế nào?',
  'Chênh lệch vàng SJC và thế giới là bao nhiêu?',
  'Phân tích dự báo xu hướng 5 ngày tới',
  'Tóm tắt tin tức chính sách NHNN mới nhất',
];

const DEFAULT_DISCLAIMER =
  'Thông tin chỉ mang tính tham khảo từ dữ liệu GoldPulse, không phải khuyến nghị đầu tư tài chính.';

interface AiChatboxProps {
  defaultSymbol?: string;
  onOpenAlert?: (symbol: string) => void;
}

function createMessageId(): string {
  return `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Render nội dung văn bản có hỗ trợ định dạng **in đậm** và xuống dòng an toàn (không dùng innerHTML)
 */
function renderFormattedContent(content: string): React.ReactNode {
  const lines = content.split('\n');
  return lines.map((line, lineIdx) => {
    const tokens = line.split(/(\*\*[^*]+\*\*)/g);
    return (
      <React.Fragment key={lineIdx}>
        {tokens.map((token, tokenIdx) => {
          if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
            return (
              <strong key={tokenIdx} className="font-semibold text-slate-900">
                {token.slice(2, -2)}
              </strong>
            );
          }
          return <React.Fragment key={tokenIdx}>{token}</React.Fragment>;
        })}
        {lineIdx < lines.length - 1 && <br />}
      </React.Fragment>
    );
  });
}

function loadMessagesFromSession(): ChatMessageItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.sessionStorage.getItem(CHAT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is ChatMessageItem =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          (item.role === 'user' || item.role === 'assistant') &&
          typeof item.content === 'string'
      )
      .slice(-MAX_STORED_MESSAGES);
  } catch {
    return [];
  }
}

function saveMessagesToSession(messages: ChatMessageItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(
      CHAT_STORAGE_KEY,
      JSON.stringify(messages.slice(-MAX_STORED_MESSAGES))
    );
  } catch {
    // Bỏ qua lỗi quota của sessionStorage
  }
}

export function AiChatbox({ defaultSymbol = 'SJC_1L', onOpenAlert }: AiChatboxProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeMode, setActiveMode] = useState<ChatProviderMode | null>(null);
  const [activeModel, setActiveModel] = useState<string | null>(null);
  const [modelTier, setModelTier] = useState<ChatModelTier>('deep');
  const [hydrated, setHydrated] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  // Khôi phục lịch sử hội thoại tạm trong phiên trình duyệt
  useEffect(() => {
    setMessages(loadMessagesFromSession());
    setHydrated(true);
  }, []);

  // Lưu lịch sử mỗi khi danh sách tin nhắn thay đổi
  useEffect(() => {
    if (!hydrated) return;
    saveMessagesToSession(messages);
  }, [messages, hydrated]);

  // Cuộn xuống tin nhắn mới nhất khi mở hoặc có tin mới
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isSending, isOpen]);

  // Focus ô nhập liệu khi mở hộp thoại và hỗ trợ phím Escape để đóng
  useEffect(() => {
    if (!isOpen) return;
    inputRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const sendMessage = useCallback(
    async (rawText: string) => {
      const trimmed = rawText.trim();
      if (!trimmed || isSending) return;

      if (trimmed.length > CHAT_MAX_MESSAGE_LENGTH) {
        setErrorMessage(`Câu hỏi tối đa ${CHAT_MAX_MESSAGE_LENGTH} ký tự.`);
        return;
      }

      setErrorMessage(null);
      setInputValue('');

      const userMsg: ChatMessageItem = {
        id: createMessageId(),
        role: 'user',
        content: trimmed,
        createdAt: new Date().toISOString(),
      };

      const historyPayload: ChatHistoryTurn[] = messages
        .slice(-MAX_SENT_HISTORY)
        .map((m) => ({
          role: m.role,
          content: m.content,
        }));

      setMessages((prev) => [...prev.slice(-(MAX_STORED_MESSAGES - 1)), userMsg]);
      setIsSending(true);

      try {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: trimmed,
            history: historyPayload,
            selectedSymbol: defaultSymbol,
            modelTier,
          }),
        });

        const data = (await res.json()) as ChatResponsePayload;

        if (!res.ok || !data.success || !data.reply) {
          setErrorMessage(data.error || 'Không thể nhận phản hồi từ trợ lý AI. Vui lòng thử lại.');
          return;
        }

        if (data.mode) {
          setActiveMode(data.mode);
        }
        if (data.model) {
          setActiveModel(data.model);
        }

        const assistantMsg: ChatMessageItem = {
          id: createMessageId(),
          role: 'assistant',
          content: data.reply,
          createdAt: data.generatedAt || new Date().toISOString(),
          mode: data.mode,
          model: data.model,
          citations: data.citations,
          metrics: data.metrics,
          suggestedQuestions: data.suggestedQuestions,
        };

        setMessages((prev) => [...prev.slice(-(MAX_STORED_MESSAGES - 1)), assistantMsg]);
      } catch {
        setErrorMessage('Mất kết nối tới máy chủ GoldPulse. Vui lòng kiểm tra mạng và thử lại.');
      } finally {
        setIsSending(false);
      }
    },
    [defaultSymbol, isSending, messages, modelTier]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage(inputValue);
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendMessage(inputValue);
    }
  };

  const handleClearHistory = () => {
    setMessages([]);
    setErrorMessage(null);
    if (typeof window !== 'undefined') {
      try {
        window.sessionStorage.removeItem(CHAT_STORAGE_KEY);
      } catch {
        // Ignore
      }
    }
  };

  const lastMessage = messages[messages.length - 1];
  const remainingChars = CHAT_MAX_MESSAGE_LENGTH - inputValue.length;

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end">
      {/* Cửa sổ Chat Drawer */}
      {isOpen && (
        <section
          aria-label="Trợ lý AI Tài chính GoldPulse"
          className="mb-3 w-[calc(100vw-2rem)] sm:w-[410px] h-[560px] max-h-[80vh] bg-white border border-slate-200 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="bg-slate-900 text-white px-4 pt-3.5 pb-2.5 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center shadow-sm shrink-0">
                  <Bot className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h2 className="text-sm font-bold tracking-tight truncate">
                      Trợ lý AI GoldPulse
                    </h2>
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/30 shrink-0 max-w-[130px] truncate">
                      <Sparkles className="w-2.5 h-2.5 shrink-0" />
                      <span className="truncate">
                        {activeMode === 'gemini' && activeModel ? activeModel : 'Dữ liệu thực'}
                      </span>
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 truncate">
                    Hỏi đáp giá SJC/DOJI/PNJ, dự báo & tin NHNN
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {onOpenAlert && (
                  <button
                    type="button"
                    onClick={() => onOpenAlert(defaultSymbol)}
                    className="p-1.5 rounded-lg text-slate-300 hover:text-amber-300 hover:bg-slate-800 transition-colors"
                    title="Mở thiết lập Cảnh báo giá"
                    aria-label="Mở thiết lập Cảnh báo giá"
                  >
                    <Bell className="w-4 h-4" />
                  </button>
                )}
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearHistory}
                    className="p-1.5 rounded-lg text-slate-300 hover:text-red-300 hover:bg-slate-800 transition-colors"
                    title="Xóa lịch sử trò chuyện phiên này"
                    aria-label="Xóa lịch sử trò chuyện"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
                  title="Đóng trợ lý (Esc)"
                  aria-label="Đóng trợ lý AI"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Thanh chuyển đổi chế độ Model AI */}
            <div className="mt-2.5 flex items-center justify-between gap-2 pt-2 border-t border-slate-800">
              <span className="text-[10px] font-medium text-slate-400">Chế độ AI:</span>
              <div
                role="group"
                aria-label="Chọn chế độ model AI"
                className="inline-flex rounded-lg bg-slate-800/90 p-0.5 border border-slate-700/80"
              >
                <button
                  type="button"
                  onClick={() => setModelTier('deep')}
                  disabled={isSending}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold transition-all ${
                    modelTier === 'deep'
                      ? 'bg-amber-500 text-slate-950 shadow-2xs'
                      : 'text-slate-300 hover:text-white'
                  }`}
                  title="Ưu tiên Gemini 2.5 Pro — phân tích chuyên sâu mạnh nhất"
                >
                  <Brain className="w-3 h-3" />
                  <span>Chuyên sâu</span>
                </button>
                <button
                  type="button"
                  onClick={() => setModelTier('balanced')}
                  disabled={isSending}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold transition-all ${
                    modelTier === 'balanced'
                      ? 'bg-amber-500 text-slate-950 shadow-2xs'
                      : 'text-slate-300 hover:text-white'
                  }`}
                  title="Ưu tiên Gemini 2.5 Flash — phản hồi nhanh, cân bằng"
                >
                  <Zap className="w-3 h-3" />
                  <span>Cân bằng</span>
                </button>
              </div>
            </div>
          </div>

          {/* Danh sách tin nhắn */}
          <div className="flex-1 overflow-y-auto bg-slate-50/90 px-4 py-4 space-y-3.5">
            {messages.length === 0 ? (
              <div className="space-y-4">
                <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-700 mb-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                    Xin chào! Tôi có thể giúp gì cho bạn?
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Tôi kết nối trực tiếp với dữ liệu giá vàng <strong>SJC, DOJI, PNJ</strong>, quy đổi{' '}
                    <strong>XAU/USD</strong>, mô hình dự báo <strong>Holt&apos;s Linear / RSI</strong> và tin tức{' '}
                    <strong>NHNN</strong> trên GoldPulse.
                  </p>
                </div>

                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
                    Gợi ý câu hỏi nhanh
                  </p>
                  <div className="grid grid-cols-1 gap-2">
                    {INITIAL_QUICK_PROMPTS.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        disabled={isSending}
                        onClick={() => void sendMessage(prompt)}
                        className="text-left text-xs font-medium text-slate-700 bg-white hover:bg-amber-50 hover:text-amber-900 hover:border-amber-300 border border-slate-200 rounded-xl px-3 py-2.5 transition-all shadow-2xs disabled:opacity-50"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-2xs ${
                      msg.role === 'user'
                        ? 'bg-slate-900 text-white rounded-br-md'
                        : 'bg-white border border-slate-200 text-slate-700 rounded-bl-md'
                    }`}
                  >
                    {msg.role === 'user' ? msg.content : renderFormattedContent(msg.content)}
                  </div>

                  {/* Thẻ chỉ số nổi bật (Metrics) */}
                  {msg.role === 'assistant' && msg.metrics && msg.metrics.length > 0 && (
                    <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5 w-full max-w-[94%]">
                      {msg.metrics.map((metric, idx) => (
                        <div
                          key={`${msg.id}_metric_${idx}`}
                          className="bg-amber-50/70 border border-amber-200/80 rounded-xl px-2.5 py-1.5"
                        >
                          <div className="text-[10px] font-semibold text-amber-800 truncate">
                            {metric.label}
                          </div>
                          <div className="text-xs font-mono font-bold text-slate-900 tabular-nums">
                            {metric.value}
                          </div>
                          {metric.subtext && (
                            <div className="text-[10px] text-slate-600 font-mono tabular-nums truncate">
                              {metric.subtext}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Trích dẫn nguồn tin tức */}
                  {msg.role === 'assistant' && msg.citations && msg.citations.length > 0 && (
                    <div className="mt-2 space-y-1 w-full max-w-[94%]">
                      {msg.citations.map((cite, idx) => (
                        <a
                          key={`${msg.id}_cite_${idx}`}
                          href={cite.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between gap-2 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-[11px] text-slate-700 transition-colors group"
                        >
                          <span className="truncate">
                            <span className="font-semibold text-amber-700 mr-1">[{cite.source}]</span>
                            {cite.title}
                          </span>
                          <ExternalLink className="w-3 h-3 text-slate-400 group-hover:text-amber-600 shrink-0" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}

            {/* Gợi ý câu hỏi tiếp theo sau phản hồi mới nhất */}
            {!isSending &&
              lastMessage?.role === 'assistant' &&
              lastMessage.suggestedQuestions &&
              lastMessage.suggestedQuestions.length > 0 && (
                <div className="pt-1 flex flex-wrap gap-1.5">
                  {lastMessage.suggestedQuestions.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => void sendMessage(suggestion)}
                      className="text-[11px] font-medium bg-white hover:bg-amber-50 text-slate-600 hover:text-amber-900 border border-slate-200 hover:border-amber-300 rounded-full px-2.5 py-1 transition-colors"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              )}

            {/* Trạng thái đang phân tích */}
            {isSending && (
              <div className="flex items-start">
                <div className="inline-flex items-center gap-2 bg-white border border-slate-200 rounded-2xl rounded-bl-md px-3.5 py-2.5 text-xs text-slate-600 shadow-2xs">
                  <Loader2 className="w-3.5 h-3.5 text-amber-600 animate-spin" />
                  <span>Đang phân tích dữ liệu thị trường...</span>
                </div>
              </div>
            )}

            {/* Thông báo lỗi */}
            {errorMessage && (
              <div
                role="alert"
                className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-700 rounded-xl px-3 py-2 text-xs"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Form nhập tin nhắn */}
          <form
            onSubmit={handleSubmit}
            className="bg-white border-t border-slate-200 px-3 pt-2.5 pb-2 shrink-0"
          >
            <div className="flex items-end gap-2">
              <textarea
                ref={inputRef}
                rows={1}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={handleInputKeyDown}
                maxLength={CHAT_MAX_MESSAGE_LENGTH}
                disabled={isSending}
                placeholder="Hỏi về giá SJC, chênh lệch thế giới, dự báo..."
                aria-label="Nhập câu hỏi cho trợ lý AI GoldPulse"
                className="flex-1 resize-none rounded-xl border border-slate-300 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 outline-none px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 max-h-24 disabled:bg-slate-50"
              />
              <button
                type="submit"
                disabled={isSending || inputValue.trim().length === 0}
                className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-400 transition-colors disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                aria-label="Gửi câu hỏi"
                title="Gửi câu hỏi (Enter)"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] text-slate-400">
              <span className="truncate">{DEFAULT_DISCLAIMER}</span>
              {remainingChars <= 100 && (
                <span className="font-mono shrink-0">{remainingChars}</span>
              )}
            </div>
          </form>
        </section>
      )}

      {/* Nút Floating mở/đóng Chatbox */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-label={isOpen ? 'Đóng Trợ lý AI GoldPulse' : 'Mở Trợ lý AI GoldPulse'}
        className="group inline-flex items-center gap-2.5 px-4 py-3 rounded-full bg-slate-900 hover:bg-slate-800 text-white border border-slate-700/80 shadow-xl hover:shadow-2xl transition-all"
      >
        <span className="relative flex items-center justify-center w-7 h-7 rounded-full bg-amber-500 text-slate-950">
          {isOpen ? <X className="w-4 h-4" /> : <MessageSquare className="w-4 h-4" />}
          {!isOpen && (
            <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-slate-900 animate-pulse" />
          )}
        </span>
        <span className="text-xs font-bold tracking-tight pr-1">
          {isOpen ? 'Thu gọn' : 'Trợ lý AI'}
        </span>
      </button>
    </div>
  );
}
