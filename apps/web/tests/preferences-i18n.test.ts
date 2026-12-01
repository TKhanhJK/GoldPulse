import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  DEFAULT_LOCALE,
  DEFAULT_THEME,
  LOCALE_STORAGE_KEY,
  THEME_STORAGE_KEY,
  getInitPreferencesScript,
  getNextLocale,
  getNextTheme,
  resolveLocale,
  resolveTheme,
} from '../lib/preferences';
import { enTranslations, getTranslations, viTranslations } from '../lib/i18n';
import {
  GOLD_SYMBOL_OPTIONS,
  PREDICTION_SYMBOL_OPTIONS,
  getSymbolLabel,
} from '../lib/market-constants';
import { formatDateLocalized, formatDateOnlyLocalized } from '../lib/formatters';
import manifest from '../app/manifest';

const PNG_MAGIC_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function collectLeafPaths(obj: unknown, prefix = ''): string[] {
  if (typeof obj === 'string') {
    return [prefix];
  }
  if (Array.isArray(obj)) {
    return obj.map((_, idx) => `${prefix}[${idx}]`);
  }
  if (obj && typeof obj === 'object') {
    return Object.entries(obj as Record<string, unknown>).flatMap(([key, value]) =>
      collectLeafPaths(value, prefix ? `${prefix}.${key}` : key)
    );
  }
  return [];
}

function getValueByPath(obj: unknown, leafPath: string): unknown {
  const parts = leafPath.replace(/\[(\d+)\]/g, '.$1').split('.');
  let current: unknown = obj;
  for (const part of parts) {
    if (current && typeof current === 'object' && part in (current as Record<string, unknown>)) {
      current = (current as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }
  return current;
}

describe('Theme, Language (VI/EN) & Brand Logo Verification', () => {
  describe('1. Theme & Locale Preferences Logic', () => {
    it('resolveTheme ưu tiên giá trị lưu trữ hợp lệ và fallback về chế độ hệ thống', () => {
      expect(resolveTheme('dark', false)).toBe('dark');
      expect(resolveTheme('light', true)).toBe('light');
      expect(resolveTheme(null, true)).toBe('dark');
      expect(resolveTheme(undefined, false)).toBe(DEFAULT_THEME);
      expect(resolveTheme('invalid-value', true)).toBe('dark');
      expect(resolveTheme('invalid-value', false)).toBe('light');
    });

    it('resolveLocale ưu tiên giá trị lưu trữ hợp lệ và nhận diện trình duyệt', () => {
      expect(resolveLocale('en', 'vi-VN')).toBe('en');
      expect(resolveLocale('vi', 'en-US')).toBe('vi');
      expect(resolveLocale(null, 'en-US')).toBe('en');
      expect(resolveLocale(null, 'vi-VN')).toBe('vi');
      expect(resolveLocale(undefined, undefined)).toBe(DEFAULT_LOCALE);
      expect(resolveLocale('fr', 'vi')).toBe('vi');
    });

    it('getNextTheme và getNextLocale đảo trạng thái chính xác', () => {
      expect(getNextTheme('light')).toBe('dark');
      expect(getNextTheme('dark')).toBe('light');
      expect(getNextLocale('vi')).toBe('en');
      expect(getNextLocale('en')).toBe('vi');
    });

    it('getInitPreferencesScript tạo script anti-FOUC hợp lệ chứa khóa storage và đồng bộ class dark', () => {
      const script = getInitPreferencesScript();
      expect(script).toContain(THEME_STORAGE_KEY);
      expect(script).toContain(LOCALE_STORAGE_KEY);
      expect(script).toContain("classList.add('dark')");
      expect(script).toContain('document.documentElement.lang');
    });
  });

  describe('2. Vietnamese & English i18n Dictionary Parity', () => {
    it('từ điển vi và en có đầy đủ toàn bộ các khóa lồng nhau khớp 100%', () => {
      const viPaths = collectLeafPaths(viTranslations).sort();
      const enPaths = collectLeafPaths(enTranslations).sort();

      expect(viPaths.length).toBeGreaterThan(150);
      expect(enPaths).toEqual(viPaths);
    });

    it('tất cả chuỗi dịch chính đều là chuỗi hợp lệ và bản dịch quan trọng có nội dung phù hợp từng ngôn ngữ', () => {
      const viPaths = collectLeafPaths(viTranslations);
      for (const leaf of viPaths) {
        const viVal = getValueByPath(viTranslations, leaf);
        const enVal = getValueByPath(enTranslations, leaf);
        expect(typeof viVal).toBe('string');
        expect(typeof enVal).toBe('string');
      }

      // Kiểm tra các chuỗi chủ chốt đã được bản địa hóa khác nhau giữa VI và EN
      expect(getTranslations('vi').nav.login).toBe('Đăng nhập');
      expect(getTranslations('en').nav.login).toBe('Sign In');
      expect(getTranslations('vi').hero.title).toContain('Giá Vàng');
      expect(getTranslations('en').hero.title).toContain('Gold Market');
      expect(getTranslations('vi').priceTable.exportCsv).toBe('Xuất CSV');
      expect(getTranslations('en').priceTable.exportCsv).toBe('Export CSV');
    });

    it('getSymbolLabel trả về đúng tên tiếng Việt / tiếng Anh cho mọi mã vàng', () => {
      for (const opt of GOLD_SYMBOL_OPTIONS) {
        expect(getSymbolLabel(opt.symbol, 'vi')).toBe(opt.label);
        expect(getSymbolLabel(opt.symbol, 'en')).toBe(opt.labelEn);
      }
      expect(PREDICTION_SYMBOL_OPTIONS.some((o) => o.symbol === 'XAU_USD')).toBe(true);
      expect(getSymbolLabel('XAU_USD', 'en')).toContain('World Spot Gold');
      expect(getSymbolLabel('UNKNOWN_SYM', 'en', 'Custom Name')).toBe('Custom Name');
      expect(getSymbolLabel('UNKNOWN_SYM', 'vi')).toBe('UNKNOWN_SYM');
    });

    it('formatDateLocalized và formatDateOnlyLocalized định dạng chuẩn cho cả vi và en', () => {
      const sample = new Date('2026-10-15T08:30:00Z');
      const viDate = formatDateLocalized(sample, 'vi');
      const enDate = formatDateLocalized(sample, 'en');
      expect(viDate.length).toBeGreaterThan(5);
      expect(enDate).toContain('2026');
      expect(enDate).toContain('Oct');

      const viOnly = formatDateOnlyLocalized(sample, 'vi');
      const enOnly = formatDateOnlyLocalized(sample, 'en');
      expect(viOnly).toContain('2026');
      expect(enOnly).toContain('2026');
    });
  });

  describe('3. GoldPulse Logo Assets & PWA Manifest Integration', () => {
    const webRoot = path.resolve(__dirname, '..');

    it('tồn tại đầy đủ các file PNG logo hợp lệ (mark, full logo và app icon)', () => {
      const assetPaths = [
        path.join(webRoot, 'public', 'images', 'goldpulse-mark.png'),
        path.join(webRoot, 'public', 'images', 'goldpulse-logo.png'),
        path.join(webRoot, 'app', 'icon.png'),
      ];

      for (const assetPath of assetPaths) {
        expect(fs.existsSync(assetPath)).toBe(true);
        const buf = fs.readFileSync(assetPath);
        expect(buf.length).toBeGreaterThan(1024);
        expect(buf.subarray(0, 8).equals(PNG_MAGIC_BYTES)).toBe(true);
      }
    });

    it('manifest.ts khai báo icon trỏ tới /images/goldpulse-mark.png', () => {
      const pwa = manifest();
      expect(Array.isArray(pwa.icons)).toBe(true);
      expect(pwa.icons?.[0]?.src).toBe('/images/goldpulse-mark.png');
    });
  });
});
