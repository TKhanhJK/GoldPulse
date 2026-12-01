'use client';

import Link from 'next/link';
import { Compass, Home } from 'lucide-react';
import { BrandLogo } from '@/components/brand-logo';
import { usePreferences } from '@/components/preferences-provider';

export default function NotFound() {
  const { t } = usePreferences();

  return (
    <div className="flex-1 flex items-center justify-center px-4 py-20">
      <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center shadow-xs">
        <div className="w-40 mx-auto mb-5">
          <BrandLogo variant="full" />
        </div>
        <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto mb-4">
          <Compass className="w-6 h-6" />
        </div>
        <p className="text-xs font-mono font-bold uppercase tracking-widest text-amber-600 dark:text-amber-400">
          {t.notFound.code}
        </p>
        <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
          {t.notFound.title}
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
          {t.notFound.desc}
        </p>
        <div className="mt-6">
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-slate-900 dark:bg-amber-500 hover:bg-slate-800 dark:hover:bg-amber-400 text-white dark:text-slate-950 transition-colors"
          >
            <Home className="w-4 h-4 text-amber-400 dark:text-slate-950" />
            <span>{t.notFound.backHome}</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
