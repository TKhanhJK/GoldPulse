'use client';

import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import {
  DEFAULT_LOCALE,
  DEFAULT_THEME,
  LOCALE_STORAGE_KEY,
  THEME_STORAGE_KEY,
  getNextLocale,
  getNextTheme,
  resolveLocale,
  resolveTheme,
  type Locale,
  type ThemeMode,
} from '@/lib/preferences';
import { getTranslations, type Translations } from '@/lib/i18n';

interface PreferencesContextValue {
  theme: ThemeMode;
  isDark: boolean;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  locale: Locale;
  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
  t: Translations;
  mounted: boolean;
}

const PreferencesContext = createContext<PreferencesContextValue>({
  theme: DEFAULT_THEME,
  isDark: false,
  setTheme: () => {},
  toggleTheme: () => {},
  locale: DEFAULT_LOCALE,
  setLocale: () => {},
  toggleLocale: () => {},
  t: getTranslations(DEFAULT_LOCALE),
  mounted: false,
});

function applyThemeToDocument(nextTheme: ThemeMode) {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('dark', nextTheme === 'dark');
}

function applyLocaleToDocument(nextLocale: Locale) {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = nextLocale;
}

export function PreferencesProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>(DEFAULT_THEME);
  const [locale, setLocaleState] = useState<Locale>(DEFAULT_LOCALE);
  const [mounted, setMounted] = useState(false);

  // Hydrate preferences from localStorage / OS media query on client mount
  useEffect(() => {
    try {
      const storedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
      const prefersDark =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-color-scheme: dark)').matches;
      const initialTheme = resolveTheme(storedTheme, prefersDark);
      setThemeState(initialTheme);
      applyThemeToDocument(initialTheme);

      const storedLocale = window.localStorage.getItem(LOCALE_STORAGE_KEY);
      const initialLocale = resolveLocale(storedLocale);
      setLocaleState(initialLocale);
      applyLocaleToDocument(initialLocale);
    } catch {
      // Fallback safely to defaults if storage is unavailable
    } finally {
      setMounted(true);
    }
  }, []);

  // Sync preferences across open browser tabs
  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === THEME_STORAGE_KEY) {
        const nextTheme = resolveTheme(e.newValue);
        setThemeState(nextTheme);
        applyThemeToDocument(nextTheme);
      } else if (e.key === LOCALE_STORAGE_KEY) {
        const nextLocale = resolveLocale(e.newValue);
        setLocaleState(nextLocale);
        applyLocaleToDocument(nextLocale);
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const setTheme = useCallback((nextTheme: ThemeMode) => {
    setThemeState(nextTheme);
    applyThemeToDocument(nextTheme);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const next = getNextTheme(prev);
      applyThemeToDocument(next);
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const setLocale = useCallback((nextLocale: Locale) => {
    setLocaleState(nextLocale);
    applyLocaleToDocument(nextLocale);
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, nextLocale);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const toggleLocale = useCallback(() => {
    setLocaleState((prev) => {
      const next = getNextLocale(prev);
      applyLocaleToDocument(next);
      try {
        window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const t = useMemo(() => getTranslations(locale), [locale]);

  const value = useMemo<PreferencesContextValue>(
    () => ({
      theme,
      isDark: theme === 'dark',
      setTheme,
      toggleTheme,
      locale,
      setLocale,
      toggleLocale,
      t,
      mounted,
    }),
    [theme, setTheme, toggleTheme, locale, setLocale, toggleLocale, t, mounted]
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences(): PreferencesContextValue {
  return useContext(PreferencesContext);
}
