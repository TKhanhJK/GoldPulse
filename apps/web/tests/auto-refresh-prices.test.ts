import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CrawlResult } from '@goldpulse/types';
import {
  DEFAULT_AUTO_REFRESH_INTERVAL_MS,
  getAutoRefreshPricesStatus,
  maybeTriggerBackgroundGoldRefresh,
  resetAutoRefreshPricesState,
} from '../lib/auto-refresh-prices';

const MOCK_SUCCESS_RESULT: CrawlResult = {
  success: true,
  totalSaved: 8,
  logs: [],
  timestamp: new Date().toISOString(),
};

describe('Background Gold Price Auto-Refresh (Stale-While-Revalidate 15 phút)', () => {
  afterEach(() => {
    resetAutoRefreshPricesState();
  });

  it('1. Tự động tắt trong môi trường NODE_ENV=test khi không truyền forceEnable', () => {
    const staleDate = new Date(Date.now() - 60 * 60 * 1000);
    const res = maybeTriggerBackgroundGoldRefresh(staleDate);
    expect(res.triggered).toBe(false);
    expect(res.reason).toBe('disabled_in_test');
  });

  it('2. Bỏ qua không cào lại nếu dữ liệu trong DB vẫn còn mới (< 15 phút)', () => {
    const nowMs = 1_700_000_000_000;
    const freshDate = new Date(nowMs - 5 * 60 * 1000);
    const crawlMock = vi.fn().mockResolvedValue(MOCK_SUCCESS_RESULT);

    const res = maybeTriggerBackgroundGoldRefresh(freshDate, {
      forceEnable: true,
      now: () => nowMs,
      crawl: crawlMock,
    });

    expect(res.triggered).toBe(false);
    expect(res.reason).toBe('fresh');
    expect(crawlMock).not.toHaveBeenCalled();
  });

  it('3. Kích hoạt cào ngầm khi dữ liệu >= 15 phút, chống chạy trùng (single-flight) và gọi hook SSE/Cache', async () => {
    const nowMs = 1_700_000_000_000;
    const staleDate = new Date(nowMs - DEFAULT_AUTO_REFRESH_INTERVAL_MS - 1_000);

    let resolveCrawl!: (value: CrawlResult) => void;
    const crawlMock = vi.fn(
      () =>
        new Promise<CrawlResult>((resolve) => {
          resolveCrawl = resolve;
        })
    );
    const onSavedMock = vi.fn().mockResolvedValue(undefined);

    const first = maybeTriggerBackgroundGoldRefresh(staleDate, {
      forceEnable: true,
      now: () => nowMs,
      crawl: crawlMock,
      onSaved: onSavedMock,
    });
    expect(first.triggered).toBe(true);
    expect(first.reason).toBe('triggered');
    expect(getAutoRefreshPricesStatus().inFlight).toBe(true);

    // Gọi đồng thời lần 2 khi lượt 1 chưa xong -> chặn bằng single-flight lock
    const second = maybeTriggerBackgroundGoldRefresh(staleDate, {
      forceEnable: true,
      now: () => nowMs + 100,
      crawl: crawlMock,
      onSaved: onSavedMock,
    });
    expect(second.triggered).toBe(false);
    expect(second.reason).toBe('in_flight');
    expect(crawlMock).toHaveBeenCalledTimes(1);

    resolveCrawl(MOCK_SUCCESS_RESULT);
    await first.promise;

    expect(onSavedMock).toHaveBeenCalledTimes(1);
    expect(getAutoRefreshPricesStatus().inFlight).toBe(false);
    expect(getAutoRefreshPricesStatus().lastSuccessAt).toBe(nowMs);
  });

  it('4. Áp dụng cooldown 5 phút sau khi cào lỗi và tự thử lại khi hết cooldown', async () => {
    let currentNow = 1_700_000_000_000;
    const staleDate = new Date(currentNow - 30 * 60 * 1000);
    const crawlMock = vi
      .fn()
      .mockRejectedValueOnce(new Error('Upstream timeout'))
      .mockResolvedValueOnce(MOCK_SUCCESS_RESULT);
    const onSavedMock = vi.fn().mockResolvedValue(undefined);

    const first = maybeTriggerBackgroundGoldRefresh(staleDate, {
      forceEnable: true,
      now: () => currentNow,
      crawl: crawlMock,
      onSaved: onSavedMock,
    });
    expect(first.triggered).toBe(true);
    await first.promise;
    expect(onSavedMock).not.toHaveBeenCalled();

    // 2 phút sau -> vẫn đang trong cooldown 5 phút
    currentNow += 2 * 60 * 1000;
    const duringCooldown = maybeTriggerBackgroundGoldRefresh(staleDate, {
      forceEnable: true,
      now: () => currentNow,
      crawl: crawlMock,
      onSaved: onSavedMock,
    });
    expect(duringCooldown.triggered).toBe(false);
    expect(duringCooldown.reason).toBe('cooldown');

    // 6 phút sau -> hết cooldown, cho phép thử lại và thành công
    currentNow += 4 * 60 * 1000;
    const retry = maybeTriggerBackgroundGoldRefresh(staleDate, {
      forceEnable: true,
      now: () => currentNow,
      crawl: crawlMock,
      onSaved: onSavedMock,
    });
    expect(retry.triggered).toBe(true);
    await retry.promise;
    expect(crawlMock).toHaveBeenCalledTimes(2);
    expect(onSavedMock).toHaveBeenCalledTimes(1);
  });
});
