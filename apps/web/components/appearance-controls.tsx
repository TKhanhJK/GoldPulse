'use client';

import React from 'react';
import { Sun, Moon, Languages } from 'lucide-react';
import { usePreferences } from './preferences-provider';

interface AppearanceControlsProps {
  /** 'surface' cho header sáng/tối bình thường, 'dark-bar' cho header luôn tối (như Admin header) */
  tone?: 'surface' | 'dark-bar';
}

export function AppearanceControls({ tone = 'surface' }: AppearanceControlsProps) {
  const { isDark, toggleTheme, locale, setLocale, t } = usePreferences();

  const isDarkBar = tone === 'dark-bar';

  return (
    <div className="inline-flex items-center gap-1.5 shrink-0">
      {/* Language Switcher: VI / EN */}
      <div
        role="group"
        aria-label={t.common.switchLanguage}
        className={`inline-flex items-center rounded-xl p-0.5 border text-[11px] font-bold transition-colors ${
          isDarkBar
            ? 'bg-slate-800 border-slate-700'
            : 'bg-slate-100 dark:bg-slate-800/90 border-slate-200 dark:border-slate-700'
        }`}
      >
        <Languages
          className={`w-3.5 h-3.5 ml-1.5 mr-1 hidden sm:block shrink-0 ${
            isDarkBar ? 'text-slate-400' : 'text-slate-400 dark:text-slate-400'
          }`}
          aria-hidden="true"
        />
        <button
          type="button"
          onClick={() => setLocale('vi')}
          aria-pressed={locale === 'vi'}
          className={`px-2 py-1 rounded-lg transition-all leading-none ${
            locale === 'vi'
              ? 'bg-amber-500 text-slate-950 shadow-2xs'
              : isDarkBar
              ? 'text-slate-300 hover:text-white'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
          title="Tiếng Việt"
        >
          VI
        </button>
        <button
          type="button"
          onClick={() => setLocale('en')}
          aria-pressed={locale === 'en'}
          className={`px-2 py-1 rounded-lg transition-all leading-none ${
            locale === 'en'
              ? 'bg-amber-500 text-slate-950 shadow-2xs'
              : isDarkBar
              ? 'text-slate-300 hover:text-white'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
          title="English"
        >
          EN
        </button>
      </div>

      {/* Theme Toggle: Light / Dark */}
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={isDark ? t.common.switchToLight : t.common.switchToDark}
        title={isDark ? t.common.switchToLight : t.common.switchToDark}
        className={`inline-flex items-center justify-center w-8 h-8 rounded-xl border transition-all ${
          isDarkBar
            ? 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-amber-400'
            : 'bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-amber-400 shadow-2xs'
        }`}
      >
        {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
      </button>
    </div>
  );
}
