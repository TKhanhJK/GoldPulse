'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ChatAlertDraftAction,
  ChatChartData,
  ChatHistoryTurn,
  ChatMarketScope,
  ChatMessageItem,
  ChatModelTier,
  ChatProviderMode,
  ChatResponsePayload,
  ChatStreamEvent,
  ChatToolCallTrace,
  ScanReceiptResponse,
} from '@goldpulse/types';
import {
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
  Database,
  Clock,
  BarChart3,
  Coffee,
  Coins,
  Layers,
  Wrench,
  CheckCircle2,
  XCircle,
  Cloud,
  ChevronDown,
  ChevronUp,
  ImagePlus,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from 'recharts';
import { CHAT_MAX_MESSAGE_LENGTH } from '@/lib/validators';
import { formatDateLocalized } from '@/lib/formatters';
import { isCoffeeSymbol } from '@/lib/market-constants';
import { usePreferences } from './preferences-provider';

const CHAT_STORAGE_KEY = 'goldpulse_ai_chat_history_v2';
const MAX_STORED_MESSAGES = 30;
const MAX_SENT_HISTORY = 8;

interface AiChatboxProps {
  defaultSymbol?: string;
  defaultScope?: ChatMarketScope;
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
              <strong key={tokenIdx} className="font-semibold text-slate-900 dark:text-white">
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

function formatChartAxisTick(val: number, unit: string): string {
  const normalizedUnit = unit.toLowerCase();
  if (normalizedUnit === '%') {
    return `${val > 0 ? '+' : ''}${val.toFixed(1)}%`;
  }
  if (normalizedUnit.includes('kg') || normalizedUnit.includes('vnd_per_kg')) {
    return `${Math.round(val / 1000)}k`;
  }
  if (normalizedUnit.includes('tấn') || normalizedUnit.includes('ton')) {
    return `$${(val / 1000).toFixed(1)}k`;
  }
  if (normalizedUnit.includes('usc') || normalizedUnit.includes('/lb')) {
    return `${Math.round(val)}c`;
  }
  return val.toFixed(1);
}

function formatChartTooltipVal(val: number, unit: string): string {
  const normalizedUnit = unit.toLowerCase();
  if (normalizedUnit === '%') {
    return `${val > 0 ? '+' : ''}${val.toFixed(2)}%`;
  }
  if (normalizedUnit.includes('kg') || normalizedUnit.includes('vnd_per_kg')) {
    return `${Math.round(val).toLocaleString('vi-VN')} ₫/kg`;
  }
  if (normalizedUnit.includes('tấn') || normalizedUnit.includes('ton')) {
    return `$${Math.round(val).toLocaleString('en-US')}/tấn`;
  }
  if (normalizedUnit.includes('usc') || normalizedUnit.includes('/lb')) {
    return `${val.toFixed(2)} USc/lb`;
  }
  return `${val.toFixed(2)} ${unit}`;
}

function ChatMiniChart({
  chart,
  isDark,
  expanded = false,
}: {
  chart: ChatChartData;
  isDark: boolean;
  expanded?: boolean;
}) {
  if (!chart.data || chart.data.length < 2) return null;

  const isPercentChart = chart.unit === '%' || chart.type === 'cross_asset_comparison';
  const inferredTheme =
    chart.assetTheme ??
    (chart.type === 'cross_asset_comparison'
      ? 'mixed'
      : chart.unit.toLowerCase().includes('kg') ||
          chart.unit.toLowerCase().includes('tấn') ||
          chart.unit.toLowerCase().includes('usc')
        ? 'coffee'
        : 'gold');

  const numericValues = chart.data
    .flatMap((d) => [d.value, d.secondaryValue])
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  const minVal = numericValues.length > 0 ? Math.min(...numericValues) : 0;
  const maxVal = numericValues.length > 0 ? Math.max(...numericValues) : 100;
  const span = maxVal - minVal;
  const pad = isPercentChart
    ? Math.max(0.5, span * 0.18)
    : Math.max(maxVal > 1000 ? 500 : 0.4, span * 0.15);

  const yDomain: [number, number] = isPercentChart
    ? [Math.floor((minVal - pad) * 10) / 10, Math.ceil((maxVal + pad) * 10) / 10]
    : [
        Math.max(0, Math.floor((minVal - pad) * 10) / 10),
        Math.ceil((maxVal + pad) * 10) / 10,
      ];

  const gridColor = isDark ? '#334155' : '#E2E8F0';
  const tickColor = isDark ? '#94A3B8' : '#475569';

  const primaryColor =
    inferredTheme === 'mixed'
      ? '#F59E0B'
      : inferredTheme === 'coffee'
        ? '#10B981'
        : chart.type === 'brand_comparison'
          ? '#F59E0B'
          : isDark
            ? '#F8FAFC'
            : '#0F172A';

  const secondaryColor =
    inferredTheme === 'mixed'
      ? '#10B981'
      : inferredTheme === 'coffee'
        ? '#059669'
        : chart.type === 'brand_comparison'
          ? '#94A3B8'
          : '#F59E0B';

  const iconColorClass =
    inferredTheme === 'coffee'
      ? 'text-emerald-600 dark:text-emerald-400'
      : 'text-amber-600 dark:text-amber-400';

  return (
    <div className="mt-2 w-full max-w-[96%] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 shadow-2xs">
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate">
          <BarChart3 className={`w-3.5 h-3.5 shrink-0 ${iconColorClass}`} />
          <span className="truncate">{chart.title}</span>
        </div>
        <span className="text-[10px] text-slate-400 shrink-0">{chart.unit}</span>
      </div>

      <div className={`${expanded ? 'h-56' : 'h-40'} w-full`}>
        <ResponsiveContainer width="100%" height="100%">
          {chart.type === 'brand_comparison' ? (
            <BarChart data={chart.data} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 10, fill: tickColor }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                width={46}
                domain={yDomain}
                tickFormatter={(v) => formatChartAxisTick(Number(v), chart.unit)}
                tick={{ fontSize: 10, fill: tickColor }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  fontSize: '11px',
                  borderRadius: '10px',
                  backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
                  borderColor: isDark ? '#334155' : '#E2E8F0',
                  color: isDark ? '#F1F5F9' : '#0F172A',
                  boxShadow: '0 4px 12px rgba(15,23,42,0.12)',
                }}
                formatter={(val, name) =>
                  typeof val === 'number'
                    ? [formatChartTooltipVal(val, chart.unit), String(name ?? '')]
                    : ['—', String(name ?? '')]
                }
              />
              {chart.secondaryLabel && (
                <Bar
                  dataKey="secondaryValue"
                  name={chart.secondaryLabel}
                  fill={secondaryColor}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={22}
                />
              )}
              <Bar
                dataKey="value"
                name={chart.primaryLabel}
                fill={primaryColor}
                radius={[4, 4, 0, 0]}
                maxBarSize={22}
              />
            </BarChart>
          ) : (
            <LineChart data={chart.data} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
              {isPercentChart && (
                <ReferenceLine y={0} stroke={tickColor} strokeDasharray="3 3" strokeOpacity={0.6} />
              )}
              <XAxis
                dataKey="label"
                tick={{ fontSize: 10, fill: tickColor }}
                axisLine={false}
                tickLine={false}
                minTickGap={16}
              />
              <YAxis
                width={46}
                domain={yDomain}
                tickFormatter={(v) => formatChartAxisTick(Number(v), chart.unit)}
                tick={{ fontSize: 10, fill: tickColor }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  fontSize: '11px',
                  borderRadius: '10px',
                  backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
                  borderColor: isDark ? '#334155' : '#E2E8F0',
                  color: isDark ? '#F1F5F9' : '#0F172A',
                  boxShadow: '0 4px 12px rgba(15,23,42,0.12)',
                }}
                formatter={(val, name) =>
                  typeof val === 'number'
                    ? [formatChartTooltipVal(val, chart.unit), String(name ?? '')]
                    : ['—', String(name ?? '')]
                }
              />
              <Line
                type="monotone"
                dataKey="value"
                name={chart.primaryLabel}
                stroke={primaryColor}
                strokeWidth={2}
                dot={false}
                connectNulls={false}
              />
              {chart.secondaryLabel && (
                <Line
                  type="monotone"
                  dataKey="secondaryValue"
                  name={chart.secondaryLabel}
                  stroke={secondaryColor}
                  strokeWidth={2}
                  strokeDasharray={chart.type === 'prediction' ? '4 3' : undefined}
                  dot={chart.type === 'prediction' ? { r: 2, fill: secondaryColor } : false}
                  connectNulls={false}
                />
              )}
            </LineChart>
          )}
        </ResponsiveContainer>
      </div>

      <div className="mt-1.5 flex items-center gap-3 text-[10px] text-slate-500 dark:text-slate-400">
        <span className="inline-flex items-center gap-1">
          <span
            className="inline-block w-2.5 h-1.5 rounded-xs"
            style={{ backgroundColor: primaryColor }}
          />
          {chart.primaryLabel}
        </span>
        {chart.secondaryLabel && (
          <span className="inline-flex items-center gap-1">
            <span
              className="inline-block w-2.5 h-1.5 rounded-xs"
              style={{ backgroundColor: secondaryColor }}
            />
            {chart.secondaryLabel}
          </span>
        )}
      </div>
    </div>
  );
}

function ChatToolTraceList({
  toolCalls,
  label,
}: {
  toolCalls: ChatToolCallTrace[];
  label: string;
}) {
  const [expanded, setExpanded] = useState(false);
  if (!toolCalls || toolCalls.length === 0) return null;

  return (
    <div className="mt-1.5 w-full max-w-[94%] rounded-xl border border-indigo-200/80 dark:border-indigo-500/30 bg-indigo-50/60 dark:bg-indigo-950/30 px-2.5 py-1.5 text-[11px]">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="w-full flex items-center justify-between gap-2 text-indigo-800 dark:text-indigo-300 font-semibold"
      >
        <span className="inline-flex items-center gap-1.5 truncate">
          <Wrench className="w-3 h-3 shrink-0" />
          <span className="truncate">
            {label} ({toolCalls.length})
          </span>
        </span>
        {expanded ? (
          <ChevronUp className="w-3.5 h-3.5 shrink-0" />
        ) : (
          <ChevronDown className="w-3.5 h-3.5 shrink-0" />
        )}
      </button>

      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {toolCalls.map((tc) => (
          <span
            key={tc.id}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium border ${
              tc.status === 'running'
                ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-500/30'
                : tc.status === 'failed'
                  ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-indigo-200/70 dark:border-slate-700'
            }`}
          >
            {tc.status === 'running' && <Loader2 className="w-2.5 h-2.5 animate-spin shrink-0" />}
            {tc.status === 'completed' && (
              <CheckCircle2 className="w-2.5 h-2.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            )}
            {tc.status === 'failed' && <XCircle className="w-2.5 h-2.5 text-rose-500 shrink-0" />}
            <span>{tc.label}</span>
            {typeof tc.durationMs === 'number' && (
              <span className="font-mono text-[9px] text-slate-400">{tc.durationMs}ms</span>
            )}
          </span>
        ))}
      </div>

      {expanded && (
        <div className="mt-2 pt-1.5 border-t border-indigo-200/70 dark:border-indigo-500/20 space-y-1.5 text-[10px] text-slate-600 dark:text-slate-300">
          {toolCalls.map((tc) => (
            <div key={`${tc.id}_detail`} className="font-mono leading-snug">
              <div className="font-semibold text-indigo-700 dark:text-indigo-300">
                {tc.name}({JSON.stringify(tc.args)})
              </div>
              {tc.summary && <div className="font-sans text-slate-600 dark:text-slate-400">{tc.summary}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ChatAlertDraftCard({
  draft,
  labels,
  onOpenAlert,
}: {
  draft: ChatAlertDraftAction;
  labels: {
    title: string;
    confirmBtn: string;
    confirmingBtn: string;
    confirmedBadge: string;
    viewAllLink: string;
    loginHint: string;
  };
  onOpenAlert?: (symbol: string) => void;
}) {
  const [status, setStatus] = useState<'idle' | 'submitting' | 'confirmed' | 'error'>('idle');
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const handleConfirm = async () => {
    if (status === 'submitting' || status === 'confirmed') return;
    setStatus('submitting');
    setErrMsg(null);
    try {
      const res = await fetch('/api/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol: draft.symbol,
          assetType: draft.assetType,
          unit: draft.unit,
          condition: draft.condition,
          targetPrice: draft.targetPrice,
          percentThreshold: draft.percentThreshold,
          channel: draft.channel,
        }),
      });
      const json = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        setStatus('error');
        setErrMsg(json.error || 'Không thể tạo cảnh báo giá');
        return;
      }
      setStatus('confirmed');
    } catch {
      setStatus('error');
      setErrMsg('Lỗi kết nối khi tạo cảnh báo giá');
    }
  };

  return (
    <div className="mt-2 w-full max-w-[94%] rounded-xl border border-amber-300/90 dark:border-amber-500/40 bg-amber-50/80 dark:bg-amber-500/10 p-3 shadow-2xs text-xs">
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <span className="inline-flex items-center gap-1.5 font-bold text-amber-900 dark:text-amber-300">
          <Bell className="w-3.5 h-3.5 shrink-0" />
          <span>{labels.title}</span>
        </span>
        <span className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-white/80 dark:bg-slate-900/80 text-slate-700 dark:text-slate-200 border border-amber-200 dark:border-amber-500/30">
          {draft.symbol}
        </span>
      </div>

      <p className="text-[11px] text-slate-700 dark:text-slate-200 leading-snug mb-2.5">
        {draft.summary}
      </p>

      {status === 'confirmed' ? (
        <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 rounded-lg px-2.5 py-1.5">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>{labels.confirmedBadge}</span>
          </span>
          <Link
            href="/alerts"
            className="underline font-bold text-emerald-800 dark:text-emerald-200 shrink-0"
          >
            {labels.viewAllLink}
          </Link>
        </div>
      ) : draft.requiresLogin ? (
        <div className="space-y-2">
          <p className="text-[11px] text-amber-800 dark:text-amber-300">{labels.loginHint}</p>
          {onOpenAlert && (
            <button
              type="button"
              onClick={() => onOpenAlert(draft.symbol)}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-semibold text-[11px] hover:opacity-90 transition-opacity"
            >
              <Bell className="w-3.5 h-3.5" />
              <span>{labels.viewAllLink}</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-1.5">
          <button
            type="button"
            disabled={status === 'submitting'}
            onClick={() => void handleConfirm()}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-amber-500 hover:bg-slate-800 dark:hover:bg-amber-400 text-amber-300 dark:text-slate-950 font-bold text-[11px] transition-colors disabled:opacity-50"
          >
            {status === 'submitting' ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>{labels.confirmingBtn}</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{labels.confirmBtn}</span>
              </>
            )}
          </button>
          {errMsg && (
            <p className="text-[10px] text-rose-600 dark:text-rose-300 font-medium">{errMsg}</p>
          )}
        </div>
      )}
    </div>
  );
}

function loadMessagesFromStorage(): ChatMessageItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CHAT_STORAGE_KEY);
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

function saveMessagesToStorage(messages: ChatMessageItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      CHAT_STORAGE_KEY,
      JSON.stringify(messages.slice(-MAX_STORED_MESSAGES))
    );
  } catch {
    // Bỏ qua lỗi quota của localStorage
  }
}

export function AiChatbox({
  defaultSymbol = 'SJC_1L',
  defaultScope,
  onOpenAlert,
}: AiChatboxProps) {
  const { t, locale, isDark } = usePreferences();
  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeMode, setActiveMode] = useState<ChatProviderMode | null>(null);
  const [activeModel, setActiveModel] = useState<string | null>(null);
  const [modelTier, setModelTier] = useState<ChatModelTier>('deep');
  const [scope, setScope] = useState<ChatMarketScope>(
    defaultScope ?? (isCoffeeSymbol(defaultSymbol) ? 'COFFEE' : 'ALL')
  );
  const [hydrated, setHydrated] = useState(false);
  const [isCloudSynced, setIsCloudSynced] = useState(false);
  const [streamingStatus, setStreamingStatus] = useState<string | null>(null);
  const [streamingReply, setStreamingReply] = useState<string>('');
  const [liveToolCalls, setLiveToolCalls] = useState<ChatToolCallTrace[]>([]);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const receiptFileInputRef = useRef<HTMLInputElement | null>(null);
  const lastInteractionIdRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (defaultScope) {
      setScope(defaultScope);
    }
  }, [defaultScope]);

  useEffect(() => {
    const localMsgs = loadMessagesFromStorage();
    setMessages(localMsgs);
    setHydrated(true);

    let cancelled = false;
    async function syncHistoryFromServer() {
      try {
        const res = await fetch('/api/chat/history', { cache: 'no-store' });
        if (!res.ok || cancelled) return;
        const json = (await res.json()) as {
          success?: boolean;
          authenticated?: boolean;
          messages?: ChatMessageItem[];
        };
        if (cancelled) return;
        if (json.success && json.authenticated) {
          setIsCloudSynced(true);
          if (Array.isArray(json.messages) && json.messages.length > 0) {
            setMessages(json.messages.slice(-MAX_STORED_MESSAGES));
          }
        } else {
          setIsCloudSynced(false);
        }
      } catch {
        // Giữ nguyên dữ liệu localStorage nếu mất mạng
      }
    }
    void syncHistoryFromServer();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    saveMessagesToStorage(messages);
  }, [messages, hydrated]);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isSending, streamingReply, liveToolCalls, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    inputRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isExpanded) {
          setIsExpanded(false);
        } else {
          setIsOpen(false);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isExpanded]);

  const sendMessage = useCallback(
    async (rawText: string) => {
      const trimmed = rawText.trim();
      if (!trimmed || isSending) return;

      if (trimmed.length > CHAT_MAX_MESSAGE_LENGTH) {
        setErrorMessage(
          `${t.chatbox.errMaxLengthPrefix} ${CHAT_MAX_MESSAGE_LENGTH} ${t.chatbox.errMaxLengthSuffix}`
        );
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
      setStreamingStatus(t.chatbox.analyzing);
      setStreamingReply('');
      setLiveToolCalls([]);

      const effectiveSymbol =
        scope === 'COFFEE'
          ? isCoffeeSymbol(defaultSymbol)
            ? defaultSymbol
            : 'COFFEE_VN_AVG'
          : scope === 'GOLD'
            ? isCoffeeSymbol(defaultSymbol)
              ? 'SJC_1L'
              : defaultSymbol
            : defaultSymbol;

      const appendAssistantFromPayload = (data: ChatResponsePayload) => {
        if (!data.success || !data.reply) {
          setErrorMessage(data.error || t.chatbox.errNoReply);
          return;
        }

        if (data.mode) setActiveMode(data.mode);
        if (data.model) setActiveModel(data.model);

        const assistantMsg: ChatMessageItem = {
          id: createMessageId(),
          role: 'assistant',
          content: data.reply,
          createdAt: data.generatedAt || new Date().toISOString(),
          mode: data.mode,
          model: data.model,
          citations: data.citations,
          metrics: data.metrics,
          chart: data.chart,
          dataSources: data.dataSources,
          dataUpdatedAt: data.dataUpdatedAt,
          suggestedQuestions: data.suggestedQuestions,
          toolCalls: data.toolCalls,
          actionDraft: data.actionDraft,
        };

        if (data.interactionId) {
          lastInteractionIdRef.current = data.interactionId;
        }

        setMessages((prev) => [...prev.slice(-(MAX_STORED_MESSAGES - 1)), assistantMsg]);
      };

      try {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'text/event-stream',
          },
          body: JSON.stringify({
            message: trimmed,
            history: historyPayload,
            selectedSymbol: effectiveSymbol,
            modelTier,
            scope,
            stream: true,
            previousInteractionId: lastInteractionIdRef.current,
          }),
        });

        const contentType = res.headers.get('content-type') || '';

        if (res.ok && contentType.includes('text/event-stream') && res.body) {
          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';
          let doneReceived = false;

          const processSseChunk = (rawFrame: string) => {
            const dataLines = rawFrame
              .split('\n')
              .filter((line) => line.startsWith('data:'))
              .map((line) => line.slice(5).trim());
            if (dataLines.length === 0) return;
            try {
              const evt = JSON.parse(dataLines.join('\n')) as ChatStreamEvent;
              if (evt.type === 'status') {
                setStreamingStatus(evt.message);
              } else if (evt.type === 'tool_start') {
                setLiveToolCalls((prev) => [
                  ...prev.filter((item) => item.name !== evt.tool.name || item.status !== 'running'),
                  evt.tool,
                ]);
              } else if (evt.type === 'tool_result') {
                setLiveToolCalls((prev) => {
                  const idx = prev.findIndex(
                    (item) => item.name === evt.tool.name && item.status === 'running'
                  );
                  if (idx >= 0) {
                    const next = [...prev];
                    next[idx] = evt.tool;
                    return next;
                  }
                  return [...prev, evt.tool];
                });
              } else if (evt.type === 'delta') {
                setStreamingReply((prev) => prev + evt.text);
              } else if (evt.type === 'done') {
                doneReceived = true;
                appendAssistantFromPayload(evt.payload);
              } else if (evt.type === 'error') {
                setErrorMessage(evt.error || t.chatbox.errNoReply);
              }
            } catch {
              // Bỏ qua khung SSE không hợp lệ
            }
          };

          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const frames = buffer.split('\n\n');
            buffer = frames.pop() ?? '';
            for (const frame of frames) {
              processSseChunk(frame);
            }
          }
          if (buffer.trim()) {
            processSseChunk(buffer);
          }

          if (!doneReceived) {
            setStreamingReply((accumulated) => {
              if (accumulated.trim()) {
                appendAssistantFromPayload({
                  success: true,
                  reply: accumulated,
                  generatedAt: new Date().toISOString(),
                });
              }
              return '';
            });
          }
        } else {
          const data = (await res.json()) as ChatResponsePayload;
          if (!res.ok) {
            setErrorMessage(data.error || t.chatbox.errNoReply);
            return;
          }
          appendAssistantFromPayload(data);
        }
      } catch {
        setErrorMessage(t.chatbox.errConnection);
      } finally {
        setIsSending(false);
        setStreamingStatus(null);
        setStreamingReply('');
        setLiveToolCalls([]);
      }
    },
    [
      defaultSymbol,
      isSending,
      messages,
      modelTier,
      scope,
      t.chatbox.analyzing,
      t.chatbox.errConnection,
      t.chatbox.errMaxLengthPrefix,
      t.chatbox.errMaxLengthSuffix,
      t.chatbox.errNoReply,
    ]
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

  const handleReceiptImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || isSending) return;

    setErrorMessage(null);
    const userMsg: ChatMessageItem = {
      id: createMessageId(),
      role: 'user',
      content: `📷 [Quét chứng từ] ${file.name}`,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev.slice(-(MAX_STORED_MESSAGES - 1)), userMsg]);
    setIsSending(true);
    setStreamingStatus(t.chatbox.scanningImageStatus);
    setStreamingReply('');
    setLiveToolCalls([]);

    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/portfolio/scan-receipt', {
        method: 'POST',
        body: fd,
      });
      const json = (await res.json()) as ScanReceiptResponse;
      if (!res.ok || !json.success || !json.draft) {
        setErrorMessage(json.error || t.chatbox.errNoReply);
        return;
      }

      const d = json.draft;
      const replyLines = [
        `**Kết quả quét chứng từ AI Vision (${d.confidence}%):**`,
        `• Tài sản: **${d.symbol}** (${d.assetType})`,
        `• Khối lượng: **${d.quantity} ${d.inputUnit}**`,
        `• Đơn giá ghi nhận: **${d.avgBuyPrice.toLocaleString('vi-VN')}** ${d.assetType === 'COFFEE' ? 'VNĐ/kg' : 'triệu VNĐ/lượng'}`,
        `• Ngày giao dịch: **${d.boughtAt}**`,
        `• Bạn có thể mở trang **/portfolio** để kiểm tra và lưu lô tài sản này.`,
      ].join('\n');

      const assistantMsg: ChatMessageItem = {
        id: createMessageId(),
        role: 'assistant',
        content: replyLines,
        createdAt: new Date().toISOString(),
        mode: 'gemini',
        model: d.provider,
        metrics: [
          {
            label: `${d.symbol} (${d.inputUnit})`,
            value: String(d.quantity),
            subtext: `Giá: ${d.avgBuyPrice.toLocaleString('vi-VN')}`,
          },
          {
            label: 'Độ tin cậy OCR',
            value: `${d.confidence}%`,
            subtext: d.boughtAt,
          },
        ],
        dataSources: ['Gemini Vision Receipt OCR'],
      };
      setMessages((prev) => [...prev.slice(-(MAX_STORED_MESSAGES - 1)), assistantMsg]);
    } catch {
      setErrorMessage(t.chatbox.errConnection);
    } finally {
      setIsSending(false);
      setStreamingStatus(null);
      setStreamingReply('');
      setLiveToolCalls([]);
    }
  };

  const handleClearHistory = () => {
    setMessages([]);
    setErrorMessage(null);
    lastInteractionIdRef.current = undefined;
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(CHAT_STORAGE_KEY);
      } catch {
        // Ignore
      }
    }
    if (isCloudSynced) {
      void fetch('/api/chat/history', { method: 'DELETE' }).catch(() => {
        // Không chặn thao tác xóa cục bộ
      });
    }
  };

  const lastMessage = messages[messages.length - 1];
  const remainingChars = CHAT_MAX_MESSAGE_LENGTH - inputValue.length;

  const activeSubtitle =
    scope === 'COFFEE'
      ? t.chatbox.subtitleCoffee
      : scope === 'GOLD'
        ? t.chatbox.subtitleGold
        : t.chatbox.subtitleAll;

  const activeGreetingBody =
    scope === 'COFFEE'
      ? t.chatbox.greetingBodyCoffee
      : scope === 'GOLD'
        ? t.chatbox.greetingBodyGold
        : t.chatbox.greetingBodyAll;

  const activeQuickPrompts =
    scope === 'COFFEE'
      ? t.chatbox.quickPromptsCoffee
      : scope === 'GOLD'
        ? t.chatbox.quickPromptsGold
        : t.chatbox.quickPromptsAll;

  const activePlaceholder =
    scope === 'COFFEE'
      ? t.chatbox.placeholderCoffee
      : scope === 'GOLD'
        ? t.chatbox.placeholderGold
        : t.chatbox.placeholderAll;

  const isCoffeeTheme = scope === 'COFFEE';

  return (
    <>
      {/* Lớp nền mờ khi phóng to Chatbox */}
      {isOpen && isExpanded && (
        <div
          aria-hidden="true"
          onClick={() => setIsExpanded(false)}
          className="fixed inset-0 z-40 bg-slate-950/45 backdrop-blur-[2px] transition-opacity"
        />
      )}

      <div
        className={
          isOpen && isExpanded
            ? 'fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 pointer-events-none'
            : 'fixed bottom-5 right-5 z-50 flex flex-col items-end'
        }
      >
        {/* Cửa sổ Chat Drawer / Expanded Modal */}
        {isOpen && (
          <section
            aria-label={t.chatbox.ariaSection}
            className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl flex flex-col overflow-hidden pointer-events-auto transition-all duration-200 ${
              isExpanded
                ? 'w-[min(94vw,860px)] h-[min(86vh,780px)]'
                : 'mb-3 w-[calc(100vw-2rem)] sm:w-[420px] h-[590px] max-h-[82vh]'
            }`}
          >
          {/* Header */}
          <div className="bg-slate-900 dark:bg-slate-950 text-white px-4 pt-3.5 pb-2.5 shrink-0 border-b border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-9 h-9 rounded-xl overflow-hidden border bg-[#0D1A2D] shadow-sm shrink-0 ${
                    isCoffeeTheme ? 'border-emerald-400/60' : 'border-amber-400/50'
                  }`}
                >
                  <Image
                    src="/images/goldpulse-mark.png"
                    alt="GoldPulse AI"
                    width={36}
                    height={36}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h2 className="text-sm font-bold tracking-tight truncate">{t.chatbox.title}</h2>
                    <span
                      title={
                        activeMode === 'local-fallback'
                          ? locale === 'en'
                            ? 'Running in Local Fallback mode (configure GEMINI_API_KEY in .env to enable Gemini LLM)'
                            : 'Đang chạy chế độ Local (thêm GEMINI_API_KEY vào .env để bật Gemini LLM)'
                          : undefined
                      }
                      className={`inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-full border shrink-0 max-w-[140px] truncate ${
                        activeMode === 'local-fallback'
                          ? 'bg-slate-700/70 text-slate-200 border-slate-600'
                          : isCoffeeTheme
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30'
                            : 'bg-amber-500/20 text-amber-300 border-amber-400/30'
                      }`}
                    >
                      <Sparkles className="w-2.5 h-2.5 shrink-0" />
                      <span className="truncate">
                        {activeMode === 'gemini' && activeModel
                          ? activeModel
                          : activeMode === 'local-fallback'
                            ? locale === 'en'
                              ? 'Local Mode'
                              : 'Chế độ Local'
                            : t.chatbox.liveDataBadge}
                      </span>
                    </span>
                    {isCloudSynced && (
                      <span
                        title={t.chatbox.syncedBadge}
                        className="inline-flex items-center gap-0.5 text-[9px] font-semibold px-1.5 py-0.5 rounded-full bg-sky-500/20 text-sky-300 border border-sky-400/30 shrink-0"
                      >
                        <Cloud className="w-2.5 h-2.5 shrink-0" />
                        <span className="hidden sm:inline">{t.chatbox.syncedBadge}</span>
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-300 truncate">{activeSubtitle}</p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {onOpenAlert && (
                  <button
                    type="button"
                    onClick={() => onOpenAlert(defaultSymbol)}
                    className="p-1.5 rounded-lg text-slate-300 hover:text-amber-300 hover:bg-slate-800 transition-colors"
                    title={t.chatbox.openAlertTitle}
                    aria-label={t.chatbox.openAlertTitle}
                  >
                    <Bell className="w-4 h-4" />
                  </button>
                )}
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearHistory}
                    className="p-1.5 rounded-lg text-slate-300 hover:text-red-300 hover:bg-slate-800 transition-colors"
                    title={t.chatbox.clearHistoryTitle}
                    aria-label={t.chatbox.clearHistoryTitle}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsExpanded((prev) => !prev)}
                  className="p-1.5 rounded-lg text-slate-300 hover:text-amber-300 hover:bg-slate-800 transition-colors"
                  title={
                    isExpanded
                      ? locale === 'en'
                        ? 'Minimize window'
                        : 'Thu nhỏ cửa sổ chat'
                      : locale === 'en'
                        ? 'Expand window'
                        : 'Phóng to cửa sổ chat'
                  }
                  aria-label={
                    isExpanded
                      ? locale === 'en'
                        ? 'Minimize chat window'
                        : 'Thu nhỏ cửa sổ chat'
                      : locale === 'en'
                        ? 'Expand chat window'
                        : 'Phóng to cửa sổ chat'
                  }
                >
                  {isExpanded ? (
                    <Minimize2 className="w-4 h-4" />
                  ) : (
                    <Maximize2 className="w-4 h-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsExpanded(false);
                    setIsOpen(false);
                  }}
                  className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
                  title={t.chatbox.closeTitle}
                  aria-label={t.chatbox.closeAria}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Thanh chọn phạm vi Thị trường (Tất cả | Vàng | Cà phê) + Chế độ Model AI */}
            <div className="mt-2.5 pt-2 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div
                role="group"
                aria-label={t.chatbox.scopeAria}
                className="inline-flex rounded-lg bg-slate-800/90 p-0.5 border border-slate-700/80"
              >
                <button
                  type="button"
                  onClick={() => setScope('ALL')}
                  disabled={isSending}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold transition-all whitespace-nowrap ${
                    scope === 'ALL'
                      ? 'bg-indigo-500 text-white shadow-2xs'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Layers className="w-2.5 h-2.5" />
                  <span>{t.chatbox.scopeAll}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setScope('GOLD')}
                  disabled={isSending}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold transition-all whitespace-nowrap ${
                    scope === 'GOLD'
                      ? 'bg-amber-500 text-slate-950 shadow-2xs'
                      : 'text-slate-300 hover:text-amber-300'
                  }`}
                >
                  <Coins className="w-2.5 h-2.5" />
                  <span>{t.chatbox.scopeGold}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setScope('COFFEE')}
                  disabled={isSending}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold transition-all whitespace-nowrap ${
                    scope === 'COFFEE'
                      ? 'bg-emerald-500 text-slate-950 shadow-2xs'
                      : 'text-slate-300 hover:text-emerald-300'
                  }`}
                >
                  <Coffee className="w-2.5 h-2.5" />
                  <span>{t.chatbox.scopeCoffee}</span>
                </button>
              </div>

              <div
                role="group"
                aria-label={t.chatbox.aiModeAria}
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
                  title={t.chatbox.deepModeTitle}
                >
                  <Brain className="w-3 h-3" />
                  <span>{t.chatbox.deepMode}</span>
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
                  title={t.chatbox.balancedModeTitle}
                >
                  <Zap className="w-3 h-3" />
                  <span>{t.chatbox.balancedMode}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Danh sách tin nhắn */}
          <div className="flex-1 overflow-y-auto bg-slate-50/90 dark:bg-slate-950/60 px-4 py-4 space-y-3.5">
            {messages.length === 0 ? (
              <div className="space-y-4">
                <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 shadow-2xs">
                  <div
                    className={`flex items-center gap-2 text-xs font-bold mb-1.5 ${
                      isCoffeeTheme
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    <Sparkles
                      className={`w-3.5 h-3.5 ${
                        isCoffeeTheme
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    />
                    {t.chatbox.greetingTitle}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {activeGreetingBody}
                  </p>
                </div>

                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                    {t.chatbox.quickPromptsTitle}
                  </p>
                  <div className="grid grid-cols-1 gap-2">
                    {activeQuickPrompts.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        disabled={isSending}
                        onClick={() => void sendMessage(prompt)}
                        className={`text-left text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2.5 transition-all shadow-2xs disabled:opacity-50 ${
                          isCoffeeTheme
                            ? 'hover:bg-emerald-50 dark:hover:bg-emerald-500/15 hover:text-emerald-900 dark:hover:text-emerald-300 hover:border-emerald-300 dark:hover:border-emerald-500/40'
                            : 'hover:bg-amber-50 dark:hover:bg-amber-500/15 hover:text-amber-900 dark:hover:text-amber-300 hover:border-amber-300 dark:hover:border-amber-500/40'
                        }`}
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
                        ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-medium rounded-br-md'
                        : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 rounded-bl-md'
                    }`}
                  >
                    {msg.role === 'user' ? msg.content : renderFormattedContent(msg.content)}
                  </div>

                  {/* Nhật ký công cụ Agentic đã thực thi */}
                  {msg.role === 'assistant' && msg.toolCalls && msg.toolCalls.length > 0 && (
                    <ChatToolTraceList
                      toolCalls={msg.toolCalls}
                      label={t.chatbox.toolsUsedLabel}
                    />
                  )}

                  {/* Thẻ xác nhận tạo Cảnh báo Giá 1 chạm */}
                  {msg.role === 'assistant' && msg.actionDraft && (
                    <ChatAlertDraftCard
                      draft={msg.actionDraft}
                      onOpenAlert={onOpenAlert}
                      labels={{
                        title: t.chatbox.alertDraftTitle,
                        confirmBtn: t.chatbox.alertConfirmBtn,
                        confirmingBtn: t.chatbox.alertConfirmingBtn,
                        confirmedBadge: t.chatbox.alertConfirmedBadge,
                        viewAllLink: t.chatbox.alertViewAllLink,
                        loginHint: t.chatbox.alertLoginHint,
                      }}
                    />
                  )}

                  {/* Thẻ chỉ số nổi bật (Metrics) */}
                  {msg.role === 'assistant' && msg.metrics && msg.metrics.length > 0 && (
                    <div
                      className={`mt-2 grid gap-1.5 w-full ${
                        isExpanded
                          ? 'grid-cols-1 sm:grid-cols-3 max-w-[96%]'
                          : 'grid-cols-1 sm:grid-cols-2 max-w-[94%]'
                      }`}
                    >
                      {msg.metrics.map((metric, idx) => (
                        <div
                          key={`${msg.id}_metric_${idx}`}
                          className="bg-amber-50/70 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/25 rounded-xl px-2.5 py-1.5"
                        >
                          <div className="text-[10px] font-semibold text-amber-800 dark:text-amber-300 truncate">
                            {metric.label}
                          </div>
                          <div className="text-xs font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                            {metric.value}
                          </div>
                          {metric.subtext && (
                            <div className="text-[10px] text-slate-600 dark:text-slate-400 font-mono tabular-nums truncate">
                              {metric.subtext}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Biểu đồ mini trực quan */}
                  {msg.role === 'assistant' && msg.chart && msg.chart.data.length >= 2 && (
                    <ChatMiniChart chart={msg.chart} isDark={isDark} expanded={isExpanded} />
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
                          className="flex items-center justify-between gap-2 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1.5 text-[11px] text-slate-700 dark:text-slate-200 transition-colors group"
                        >
                          <span className="truncate">
                            <span className="font-semibold text-amber-700 dark:text-amber-400 mr-1">
                              [{cite.source}]
                            </span>
                            {cite.title}
                          </span>
                          <ExternalLink className="w-3 h-3 text-slate-400 group-hover:text-amber-600 dark:group-hover:text-amber-400 shrink-0" />
                        </a>
                      ))}
                    </div>
                  )}

                  {/* Nguồn dữ liệu & Thời điểm cập nhật */}
                  {msg.role === 'assistant' &&
                    ((msg.dataSources && msg.dataSources.length > 0) || msg.dataUpdatedAt) && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 max-w-[94%] text-[10px] text-slate-500 dark:text-slate-400">
                        {msg.dataSources &&
                          msg.dataSources.map((src, idx) => (
                            <span
                              key={`${msg.id}_src_${idx}`}
                              className="inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 rounded-md px-1.5 py-0.5 font-medium text-slate-600 dark:text-slate-300"
                            >
                              <Database className="w-2.5 h-2.5 text-amber-600 dark:text-amber-400 shrink-0" />
                              <span className="truncate max-w-[180px]">{src}</span>
                            </span>
                          ))}
                        {msg.dataUpdatedAt && (
                          <span className="inline-flex items-center gap-1 text-slate-400">
                            <Clock className="w-2.5 h-2.5 shrink-0" />
                            <span>
                              {t.chatbox.updatedPrefix}{' '}
                              {formatDateLocalized(msg.dataUpdatedAt, locale)}
                            </span>
                          </span>
                        )}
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
                      className="text-[11px] font-medium bg-white dark:bg-slate-900 hover:bg-amber-50 dark:hover:bg-amber-500/15 text-slate-600 dark:text-slate-300 hover:text-amber-900 dark:hover:text-amber-300 border border-slate-200 dark:border-slate-700 hover:border-amber-300 rounded-full px-2.5 py-1 transition-colors"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              )}

            {/* Trạng thái đang phân tích & Streaming trực tiếp */}
            {isSending && (
              <div className="flex flex-col items-start space-y-2">
                <div className="inline-flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl rounded-bl-md px-3.5 py-2 text-xs text-slate-600 dark:text-slate-300 shadow-2xs">
                  <Loader2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 animate-spin shrink-0" />
                  <span>{streamingStatus || t.chatbox.analyzing}</span>
                </div>

                {liveToolCalls.length > 0 && (
                  <ChatToolTraceList
                    toolCalls={liveToolCalls}
                    label={t.chatbox.toolsUsedLabel}
                  />
                )}

                {streamingReply && (
                  <div className="max-w-[88%] rounded-2xl rounded-bl-md px-3.5 py-2.5 text-xs leading-relaxed bg-white dark:bg-slate-900 border border-amber-200/80 dark:border-amber-500/30 text-slate-700 dark:text-slate-200 shadow-2xs">
                    {renderFormattedContent(streamingReply)}
                    <span className="inline-block w-1.5 h-3.5 ml-0.5 align-middle bg-amber-500 animate-pulse rounded-xs" />
                  </div>
                )}
              </div>
            )}

            {/* Thông báo lỗi */}
            {errorMessage && (
              <div
                role="alert"
                className="flex items-start gap-2 bg-red-50 dark:bg-rose-500/15 border border-red-200 dark:border-rose-500/30 text-red-700 dark:text-rose-300 rounded-xl px-3 py-2 text-xs"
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
            className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-3 pt-2.5 pb-2 shrink-0"
          >
            <div className="flex items-end gap-2">
              <input
                ref={receiptFileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => void handleReceiptImageUpload(e)}
                className="hidden"
              />
              <button
                type="button"
                disabled={isSending}
                onClick={() => receiptFileInputRef.current?.click()}
                className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-purple-50 dark:hover:bg-purple-900/30 text-slate-600 dark:text-slate-300 hover:text-purple-700 dark:hover:text-purple-300 transition-colors disabled:opacity-40 shrink-0"
                title={t.chatbox.scanImageTitle}
                aria-label={t.chatbox.scanImageTitle}
              >
                <ImagePlus className="w-4 h-4" />
              </button>
              <textarea
                ref={inputRef}
                rows={1}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={handleInputKeyDown}
                maxLength={CHAT_MAX_MESSAGE_LENGTH}
                disabled={isSending}
                placeholder={activePlaceholder}
                aria-label={t.chatbox.inputAria}
                className="flex-1 resize-none rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 outline-none px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 max-h-24 disabled:bg-slate-50 dark:disabled:bg-slate-800/50"
              />
              <button
                type="submit"
                disabled={isSending || inputValue.trim().length === 0}
                className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-slate-900 dark:bg-amber-500 hover:bg-slate-800 dark:hover:bg-amber-400 text-amber-400 dark:text-slate-950 transition-colors disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                aria-label={t.chatbox.sendAria}
                title={t.chatbox.sendTitle}
              >
                <Send className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] text-slate-400 dark:text-slate-500">
              <span className="truncate">{t.chatbox.disclaimer}</span>
              {remainingChars <= 100 && (
                <span className="font-mono shrink-0">{remainingChars}</span>
              )}
            </div>
          </form>
        </section>
      )}

      {/* Nút Floating mở/đóng Chatbox */}
      {!isExpanded && (
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          aria-label={isOpen ? t.chatbox.closeAria : t.chatbox.openAria}
          className="group inline-flex items-center gap-2.5 px-4 py-3 rounded-full bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white border border-slate-700/80 dark:border-amber-500/40 shadow-xl hover:shadow-2xl transition-all"
        >
          <span
            className={`relative flex items-center justify-center w-7 h-7 rounded-full text-slate-950 ${
              isCoffeeTheme ? 'bg-emerald-500' : 'bg-amber-500'
            }`}
          >
            {isOpen ? <X className="w-4 h-4" /> : <MessageSquare className="w-4 h-4" />}
            {!isOpen && (
              <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-slate-900 dark:ring-slate-800 animate-pulse" />
            )}
          </span>
          <span className="text-xs font-bold tracking-tight pr-1">
            {isOpen ? t.chatbox.collapseBtn : t.chatbox.openBtn}
          </span>
        </button>
      )}
    </div>
    </>
  );
}
