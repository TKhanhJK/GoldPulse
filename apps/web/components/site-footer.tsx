'use client';

import React from 'react';
import { BrandLogo } from './brand-logo';
import { usePreferences } from './preferences-provider';

export function SiteFooter() {
  const { t } = usePreferences();

  return (
    <footer className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 py-8 text-xs text-slate-500 dark:text-slate-400 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
          <BrandLogo variant="footer" />
          <span className="text-slate-400 dark:text-slate-500">—</span>
          <span>{t.common.footerTagline}</span>
        </div>
        <div className="text-slate-400 dark:text-slate-500 text-center sm:text-right">
          {t.common.footerDisclaimer}
        </div>
      </div>
    </footer>
  );
}
