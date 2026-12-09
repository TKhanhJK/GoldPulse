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
 * Danh sách thuộc tính thường bị tiện ích mở rộng trình duyệt (như Bitdefender TrafficLight /
 * Anti-tracker) chèn vào DOM trước khi React kịp hydrate, gây lỗi hydration mismatch trên Next.js.
 */
export const EXTENSION_HYDRATION_ATTRIBUTES = [
  'bis_skin_checked',
  'bis_register',
  'bis_size',
] as const;

/**
 * Đoạn script nhỏ chạy trước khi React hydrate nhằm ngăn hiện tượng chớp sáng/tối (FOUC),
 * đồng bộ thuộc tính lang trên thẻ <html>, và ẩn ngay màn hình Splash nếu phiên đã khởi động xong.
 */
export function getInitPreferencesScript(): string {
  return `(function(){try{var t=localStorage.getItem('${THEME_STORAGE_KEY}');var dark=t==='dark'||(t!=='light'&&window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches);if(dark){document.documentElement.classList.add('dark');}else{document.documentElement.classList.remove('dark');}var l=localStorage.getItem('${LOCALE_STORAGE_KEY}');if(l==='en'||l==='vi'){document.documentElement.lang=l;}if(sessionStorage.getItem('${BOOT_SESSION_STORAGE_KEY}')==='1'){document.documentElement.setAttribute('data-gp-booted','1');}}catch(e){}})();`;
}

/**
 * Đoạn script nhẹ chạy trong <head> trước khi React hydrate nhằm tự động gỡ bỏ các thuộc tính
 * do browser extension chèn vào DOM (ví dụ bis_skin_checked="1") để tránh cảnh báo/lỗi
 * React hydration mismatch, sau đó tự ngắt observer sau khi trang tải xong.
 */
export function getHydrationSanitizerScript(): string {
  const serializedAttrs = JSON.stringify(EXTENSION_HYDRATION_ATTRIBUTES);
  return `(function(){try{var attrs=${serializedAttrs};var sel='['+attrs.join('],[')+']';var active=true;var ops=0;var maxOps=5000;var obs=null;function strip(el){if(!el||el.nodeType!==1)return;for(var i=0;i<attrs.length;i++){if(el.hasAttribute(attrs[i])){el.removeAttribute(attrs[i]);ops++;}}}function sweep(root){if(!root)return;strip(root);if(root.querySelectorAll){var list=root.querySelectorAll(sel);for(var i=0;i<list.length;i++){strip(list[i]);}}}function stop(){if(!active)return;active=false;if(obs){obs.disconnect();obs=null;}}sweep(document.documentElement);if(typeof MutationObserver==='function'){obs=new MutationObserver(function(muts){if(!active)return;for(var i=0;i<muts.length;i++){var m=muts[i];var t=m.target;if(t&&t.nodeType===1&&m.attributeName&&t.hasAttribute(m.attributeName)){t.removeAttribute(m.attributeName);ops++;if(ops>=maxOps){stop();return;}}}});obs.observe(document.documentElement,{attributes:true,attributeFilter:attrs,subtree:true});}if(document.readyState==='loading'){document.addEventListener('DOMContentLoaded',function(){sweep(document.documentElement);},{once:true});}window.addEventListener('load',function(){sweep(document.documentElement);setTimeout(stop,1500);},{once:true});setTimeout(stop,6000);}catch(e){}})();`;
}
