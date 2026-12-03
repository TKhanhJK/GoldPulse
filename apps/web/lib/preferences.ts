export type ThemeMode = 'light' | 'dark';
export type Locale = 'vi' | 'en';

export const THEME_STORAGE_KEY = 'goldpulse_theme';
export const LOCALE_STORAGE_KEY = 'goldpulse_locale';
export const BOOT_SESSION_STORAGE_KEY = 'goldpulse_boot_done';

export const DEFAULT_THEME: ThemeMode = 'light';
export const DEFAULT_LOCALE: Locale = 'vi';

/**
 * Chuẩn hóa giá trị theme đọc từ storage hoặc tùy chọn hệ thống.
 */
export function resolveTheme(
  stored: string | null | undefined,
  systemPrefersDark = false
): ThemeMode {
  if (stored === 'dark' || stored === 'light') {
    return stored;
  }
  return systemPrefersDark ? 'dark' : DEFAULT_THEME;
}

/**
 * Chuẩn hóa giá trị ngôn ngữ đọc từ storage hoặc trình duyệt.
 */
export function resolveLocale(
  stored: string | null | undefined,
  browserLanguage?: string | null
): Locale {
  if (stored === 'vi' || stored === 'en') {
    return stored;
  }
  if (browserLanguage && browserLanguage.toLowerCase().startsWith('en')) {
    return 'en';
  }
  return DEFAULT_LOCALE;
}

/**
 * Đảo chiều theme sáng / tối.
 */
export function getNextTheme(current: ThemeMode): ThemeMode {
  return current === 'dark' ? 'light' : 'dark';
}

/**
 * Đảo chiều ngôn ngữ Tiếng Việt / Tiếng Anh.
 */
export function getNextLocale(current: Locale): Locale {
  return current === 'vi' ? 'en' : 'vi';
}

/**
 * Đoạn script nhỏ chạy trước khi React hydrate nhằm ngăn hiện tượng chớp sáng/tối (FOUC),
 * đồng bộ thuộc tính lang trên thẻ <html>, và ẩn ngay màn hình Splash nếu phiên đã khởi động xong.
 */
export function getInitPreferencesScript(): string {
  return `(function(){try{var t=localStorage.getItem('${THEME_STORAGE_KEY}');var dark=t==='dark'||(t!=='light'&&window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches);if(dark){document.documentElement.classList.add('dark');}else{document.documentElement.classList.remove('dark');}var l=localStorage.getItem('${LOCALE_STORAGE_KEY}');if(l==='en'||l==='vi'){document.documentElement.lang=l;}if(sessionStorage.getItem('${BOOT_SESSION_STORAGE_KEY}')==='1'){document.documentElement.setAttribute('data-gp-booted','1');}}catch(e){}})();`;
}
