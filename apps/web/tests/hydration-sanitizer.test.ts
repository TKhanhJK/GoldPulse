import fs from 'fs';
import path from 'path';
import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  EXTENSION_HYDRATION_ATTRIBUTES,
  getHydrationSanitizerScript,
} from '../lib/preferences';

class FakeElement {
  nodeType = 1;
  attrs = new Map<string, string>();
  children: FakeElement[] = [];

  constructor(initialAttrs: Record<string, string> = {}) {
    for (const [k, v] of Object.entries(initialAttrs)) {
      this.attrs.set(k, v);
    }
  }

  hasAttribute(name: string): boolean {
    return this.attrs.has(name);
  }

  getAttribute(name: string): string | null {
    return this.attrs.get(name) ?? null;
  }

  setAttribute(name: string, value: string): void {
    this.attrs.set(name, value);
  }

  removeAttribute(name: string): void {
    this.attrs.delete(name);
  }

  querySelectorAll(selector: string): FakeElement[] {
    const attrNames = Array.from(selector.matchAll(/\[([^\]]+)\]/g)).map((m) => m[1]);
    const matched: FakeElement[] = [];
    const walk = (el: FakeElement) => {
      for (const child of el.children) {
        if (attrNames.some((attr) => child.hasAttribute(attr))) {
          matched.push(child);
        }
        walk(child);
      }
    };
    walk(this);
    return matched;
  }
}

describe('Browser Extension Hydration Sanitizer', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('khai báo đầy đủ các thuộc tính extension phổ biến gây lỗi hydration (bis_skin_checked, bis_register, bis_size)', () => {
    expect(EXTENSION_HYDRATION_ATTRIBUTES).toContain('bis_skin_checked');
    expect(EXTENSION_HYDRATION_ATTRIBUTES).toContain('bis_register');
    expect(EXTENSION_HYDRATION_ATTRIBUTES).toContain('bis_size');
  });

  it('gỡ bỏ bis_skin_checked có sẵn, chặn thuộc tính mới chèn qua MutationObserver và tự disconnect sau khi load', () => {
    vi.useFakeTimers();

    const hiddenNextDiv = new FakeElement({ hidden: 'true', bis_skin_checked: '1' });
    const dashboardDiv = new FakeElement({
      class: 'flex flex-col min-h-screen',
      bis_skin_checked: '1',
    });
    const tickerItemDiv = new FakeElement({ bis_register: 'W3sidHlwZSI6InN1Ym1pdCJ9XQ==' });
    dashboardDiv.children.push(tickerItemDiv);

    const documentElement = new FakeElement();
    documentElement.children.push(hiddenNextDiv, dashboardDiv);

    const docListeners: Record<string, Array<() => void>> = {};
    const winListeners: Record<string, Array<() => void>> = {};

    const fakeDocument = {
      documentElement,
      readyState: 'loading',
      addEventListener: (event: string, cb: () => void) => {
        docListeners[event] = docListeners[event] || [];
        docListeners[event].push(cb);
      },
    };

    const fakeWindow = {
      addEventListener: (event: string, cb: () => void) => {
        winListeners[event] = winListeners[event] || [];
        winListeners[event].push(cb);
      },
    };

    type MutationCallback = (mutations: Array<{ target: FakeElement; attributeName: string }>) => void;
    const observerState: {
      callback: MutationCallback | null;
      options: Record<string, unknown> | null;
    } = { callback: null, options: null };
    const disconnectSpy = vi.fn();

    class FakeMutationObserver {
      constructor(cb: MutationCallback) {
        observerState.callback = cb;
      }
      observe(_target: unknown, options: Record<string, unknown>) {
        observerState.options = options;
      }
      disconnect() {
        disconnectSpy();
      }
    }

    const script = getHydrationSanitizerScript();
    const runner = new Function('document', 'window', 'MutationObserver', 'setTimeout', script);
    runner(fakeDocument, fakeWindow, FakeMutationObserver, setTimeout);

    // 1. Sweep ngay lập tức gỡ các thuộc tính có sẵn trên DOM
    expect(hiddenNextDiv.hasAttribute('bis_skin_checked')).toBe(false);
    expect(hiddenNextDiv.hasAttribute('hidden')).toBe(true);
    expect(dashboardDiv.hasAttribute('bis_skin_checked')).toBe(false);
    expect(dashboardDiv.hasAttribute('class')).toBe(true);
    expect(tickerItemDiv.hasAttribute('bis_register')).toBe(false);

    // 2. MutationObserver chỉ theo dõi đúng attributeFilter của extension
    expect(observerState.options).toEqual({
      attributes: true,
      attributeFilter: [...EXTENSION_HYDRATION_ATTRIBUTES],
      subtree: true,
    });

    // 3. Nếu extension chèn lại bis_skin_checked trước khi hydrate, observer gỡ ngay lập tức
    dashboardDiv.setAttribute('bis_skin_checked', '1');
    expect(observerState.callback).not.toBeNull();
    observerState.callback?.([{ target: dashboardDiv, attributeName: 'bis_skin_checked' }]);
    expect(dashboardDiv.hasAttribute('bis_skin_checked')).toBe(false);

    // 4. Khi DOMContentLoaded và load kích hoạt, sweep lại và disconnect sau 1500ms
    hiddenNextDiv.setAttribute('bis_skin_checked', '1');
    for (const cb of docListeners.DOMContentLoaded || []) cb();
    expect(hiddenNextDiv.hasAttribute('bis_skin_checked')).toBe(false);

    for (const cb of winListeners.load || []) cb();
    expect(disconnectSpy).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1500);
    expect(disconnectSpy).toHaveBeenCalledTimes(1);
  });

  it('layout.tsx gắn getHydrationSanitizerScript trong <head> và bật suppressHydrationWarning trên <html> và <body>', () => {
    const layoutPath = path.resolve(__dirname, '..', 'app', 'layout.tsx');
    const layoutSource = fs.readFileSync(layoutPath, 'utf8');

    expect(layoutSource).toContain('getHydrationSanitizerScript');
    expect(layoutSource).toMatch(/<html[\s\S]*?suppressHydrationWarning/);
    expect(layoutSource).toMatch(/<body[\s\S]*?suppressHydrationWarning/);
  });
});
