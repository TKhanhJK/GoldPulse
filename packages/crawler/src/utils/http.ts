import axios, { AxiosError, AxiosRequestConfig } from 'axios';

export interface FetchRetryOptions {
  timeoutMs?: number;
  maxRetries?: number;
  retryDelayMs?: number;
  headers?: Record<string, string>;
}

const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

function isRetryableError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return true;
  const axiosErr = error as AxiosError;
  const status = axiosErr.response?.status;
  if (typeof status === 'number') {
    // Chỉ retry cho lỗi quá tải (429) hoặc lỗi phía máy chủ (5xx)
    return status === 429 || status >= 500;
  }
  return true;
}

function sleep(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Tải nội dung HTTP với cơ chế retry và exponential backoff giúp crawler bền bỉ trước lỗi mạng tạm thời.
 */
export async function fetchWithRetry<T = string>(
  url: string,
  options?: FetchRetryOptions
): Promise<T> {
  const timeoutMs = options?.timeoutMs ?? 8000;
  const maxRetries = Math.max(0, options?.maxRetries ?? 2);
  const retryDelayMs = options?.retryDelayMs ?? 300;

  const config: AxiosRequestConfig = {
    timeout: timeoutMs,
    headers: {
      'User-Agent': DEFAULT_USER_AGENT,
      Accept: 'text/html,application/xhtml+xml,application/xml,application/json;q=0.9,*/*;q=0.8',
      'Accept-Language': 'vi-VN,vi;q=0.9,en;q=0.8',
      ...options?.headers,
    },
  };

  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await axios.get<T>(url, config);
      return response.data;
    } catch (error) {
      lastError = error;
      if (attempt >= maxRetries || !isRetryableError(error)) {
        break;
      }
      await sleep(retryDelayMs * Math.pow(2, attempt));
    }
  }

  throw lastError;
}
