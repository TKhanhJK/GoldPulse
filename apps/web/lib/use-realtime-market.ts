'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  GoldPriceItem,
  PriceChangeDirection,
  RealtimeConnectionMode,
  RealtimeMarketSnapshot,
  WorldGoldConversion,
} from '@goldpulse/types';
import { detectPriceChanges } from './realtime-utils';

export interface UseRealtimeMarketOptions {
  initialPrices: GoldPriceItem[];
  initialUpdatedAt: string;
  pollingIntervalMs?: number;
  highlightDurationMs?: number;
}

export interface UseRealtimeMarketResult {
  prices: GoldPriceItem[];
  worldGold: WorldGoldConversion | null;
  updatedAt: string;
  lastSyncedAt: string;
  connectionMode: RealtimeConnectionMode;
  autoUpdateEnabled: boolean;
  isRefreshing: boolean;
  changedSymbols: Record<string, PriceChangeDirection>;
  refreshNow: () => Promise<void>;
  toggleAutoUpdate: () => void;
}

const DEFAULT_POLLING_INTERVAL_MS = 30_000;
const DEFAULT_HIGHLIGHT_DURATION_MS = 4_000;
const MAX_SSE_ERRORS_BEFORE_POLLING = 2;

export function useRealtimeMarket({
  initialPrices,
  initialUpdatedAt,
  pollingIntervalMs = DEFAULT_POLLING_INTERVAL_MS,
  highlightDurationMs = DEFAULT_HIGHLIGHT_DURATION_MS,
}: UseRealtimeMarketOptions): UseRealtimeMarketResult {
  const [prices, setPrices] = useState<GoldPriceItem[]>(initialPrices);
  const [worldGold, setWorldGold] = useState<WorldGoldConversion | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string>(initialUpdatedAt);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>(initialUpdatedAt);
  const [connectionMode, setConnectionMode] = useState<RealtimeConnectionMode>('reconnecting');
  const [autoUpdateEnabled, setAutoUpdateEnabled] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [changedSymbols, setChangedSymbols] = useState<Record<string, PriceChangeDirection>>({});

  const pricesRef = useRef<GoldPriceItem[]>(initialPrices);
  const updatedAtRef = useRef<string>(initialUpdatedAt);
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMountedRef = useRef<boolean>(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (highlightTimerRef.current) {
        clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  const applyMarketData = useCallback(
    (
      nextPrices: GoldPriceItem[],
      nextUpdatedAt: string,
      nextWorldGold?: WorldGoldConversion | null
    ) => {
      if (!isMountedRef.current) return;

      const changes = detectPriceChanges(pricesRef.current, nextPrices);
      if (Object.keys(changes).length > 0) {
        setChangedSymbols(changes);
        if (highlightTimerRef.current) {
          clearTimeout(highlightTimerRef.current);
        }
        highlightTimerRef.current = setTimeout(() => {
          if (isMountedRef.current) {
            setChangedSymbols({});
          }
        }, highlightDurationMs);
      }

      pricesRef.current = nextPrices;
      updatedAtRef.current = nextUpdatedAt;
      setPrices(nextPrices);
      setUpdatedAt(nextUpdatedAt);
      setLastSyncedAt(new Date().toISOString());

      if (nextWorldGold !== undefined) {
        setWorldGold(nextWorldGold);
      }
    },
    [highlightDurationMs]
  );

  const fetchViaHttp = useCallback(
    async (preferFreshWorld = false) => {
      try {
        const worldUrl = preferFreshWorld ? '/api/prices/world?fresh=1' : '/api/prices/world';
        const [latestRes, worldRes] = await Promise.all([
          fetch('/api/prices/latest', { cache: 'no-store' }),
          fetch(worldUrl, { cache: 'no-store' }),
        ]);

        const latestJson = latestRes.ok ? await latestRes.json() : null;
        const worldJson = worldRes.ok ? await worldRes.json() : null;

        if (!isMountedRef.current) return;

        const nextPrices =
          latestJson?.success && Array.isArray(latestJson.data)
            ? (latestJson.data as GoldPriceItem[])
            : pricesRef.current;
        const nextUpdatedAt =
          latestJson?.success && typeof latestJson.updatedAt === 'string'
            ? latestJson.updatedAt
            : updatedAtRef.current;
        const nextWorld =
          worldJson?.success && worldJson.data
            ? (worldJson.data as WorldGoldConversion)
            : undefined;

        applyMarketData(nextPrices, nextUpdatedAt, nextWorld);
      } catch (err) {
        console.error('[REALTIME POLLING ERROR] Không thể đồng bộ dữ liệu thị trường:', err);
      }
    },
    [applyMarketData]
  );

  const refreshNow = useCallback(async () => {
    setIsRefreshing(true);
    try {
      await fetchViaHttp(true);
    } finally {
      if (isMountedRef.current) {
        setIsRefreshing(false);
      }
    }
  }, [fetchViaHttp]);

  const toggleAutoUpdate = useCallback(() => {
    setAutoUpdateEnabled((prev) => {
      const next = !prev;
      if (!next) {
        setConnectionMode('paused');
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (!autoUpdateEnabled) {
      setConnectionMode('paused');
      return;
    }

    let eventSource: EventSource | null = null;
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let sseRetryTimer: ReturnType<typeof setTimeout> | null = null;
    let sseConsecutiveErrors = 0;
    let stopped = false;

    const stopPolling = () => {
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
    };

    const stopSse = () => {
      if (eventSource) {
        eventSource.close();
        eventSource = null;
      }
    };

    const stopRetryTimer = () => {
      if (sseRetryTimer) {
        clearTimeout(sseRetryTimer);
        sseRetryTimer = null;
      }
    };

    const startPollingFallback = () => {
      if (stopped) return;
      stopSse();
      stopPolling();
      setConnectionMode('polling');
      void fetchViaHttp(false);

      pollTimer = setInterval(() => {
        if (!stopped && document.visibilityState === 'visible') {
          void fetchViaHttp(false);
        }
      }, pollingIntervalMs);

      // Thử nâng cấp lại về SSE sau 2 chu kỳ polling
      stopRetryTimer();
      sseRetryTimer = setTimeout(() => {
        if (!stopped && document.visibilityState === 'visible') {
          sseConsecutiveErrors = 0;
          startSse();
        }
      }, pollingIntervalMs * 2);
    };

    const startSse = () => {
      if (stopped) return;
      if (typeof EventSource === 'undefined') {
        startPollingFallback();
        return;
      }

      stopPolling();
      stopRetryTimer();
      stopSse();
      setConnectionMode('reconnecting');

      const es = new EventSource('/api/prices/stream');
      eventSource = es;

      es.onopen = () => {
        if (stopped) return;
        sseConsecutiveErrors = 0;
        setConnectionMode('sse');
      };

      es.addEventListener('snapshot', (event: MessageEvent) => {
        if (stopped) return;
        try {
          const snapshot = JSON.parse(event.data) as RealtimeMarketSnapshot;
          sseConsecutiveErrors = 0;
          setConnectionMode('sse');
          if (Array.isArray(snapshot.prices)) {
            applyMarketData(snapshot.prices, snapshot.updatedAt, snapshot.worldGold);
          }
        } catch (err) {
          console.error('[REALTIME SSE PARSE ERROR]', err);
        }
      });

      es.onerror = () => {
        if (stopped) return;
        sseConsecutiveErrors += 1;
        if (sseConsecutiveErrors >= MAX_SSE_ERRORS_BEFORE_POLLING) {
          startPollingFallback();
        } else {
          setConnectionMode('reconnecting');
        }
      };
    };

    const handleVisibilityChange = () => {
      if (stopped) return;
      if (document.visibilityState === 'hidden') {
        stopSse();
        stopPolling();
        stopRetryTimer();
      } else {
        sseConsecutiveErrors = 0;
        startSse();
      }
    };

    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      setConnectionMode('paused');
    } else {
      startSse();
    }

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    return () => {
      stopped = true;
      stopSse();
      stopPolling();
      stopRetryTimer();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
    };
  }, [autoUpdateEnabled, applyMarketData, fetchViaHttp, pollingIntervalMs]);

  return {
    prices,
    worldGold,
    updatedAt,
    lastSyncedAt,
    connectionMode,
    autoUpdateEnabled,
    isRefreshing,
    changedSymbols,
    refreshNow,
    toggleAutoUpdate,
  };
}
