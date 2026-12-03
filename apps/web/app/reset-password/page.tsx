'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  Loader2,
  Lock,
} from 'lucide-react';
import { BrandLogo } from '@/components/brand-logo';
import { AppearanceControls } from '@/components/appearance-controls';
import { usePreferences } from '@/components/preferences-provider';

function ResetPasswordContent() {
  const { t } = usePreferences();
  const searchParams = useSearchParams();
  const token = searchParams?.get('token') || '';

  const [verifying, setVerifying] = useState(true);
  const [tokenValid, setTokenValid] = useState(false);
  const [emailMasked, setEmailMasked] = useState<string | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!token) {
      setVerifying(false);
      setTokenValid(false);
      setVerifyError(t.resetPassword.invalidTitle);
      return;
    }

    const controller = new AbortController();
    fetch(`/api/auth/reset-password?token=${encodeURIComponent(token)}`, {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then((res) => res.json())
      .then((json) => {
        if (controller.signal.aborted) return;
        if (json?.valid) {
          setTokenValid(true);
          setEmailMasked(json.emailMasked || null);
        } else {
          setTokenValid(false);
          setVerifyError(json?.error || t.resetPassword.invalidTitle);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setTokenValid(false);
          setVerifyError(t.resetPassword.errFailed);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setVerifying(false);
      });

    return () => controller.abort();
  }, [token, t.resetPassword.errFailed, t.resetPassword.invalidTitle]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (newPassword.length < 6) {
      setSubmitError(t.resetPassword.errShortPassword);
      return;
    }
    if (newPassword !== confirmPassword) {
      setSubmitError(t.resetPassword.errMismatch);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, newPassword }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || t.resetPassword.errFailed);
      }
      setDone(true);
    } catch (err: unknown) {
      setSubmitError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main
      id="main-content"
      className="min-h-[82vh] flex flex-col items-center justify-center px-4 py-12 bg-slate-50 dark:bg-slate-950"
    >
      <div className="mb-4">
        <AppearanceControls />
      </div>

      <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-lg overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex flex-col items-center text-center">
          <BrandLogo variant="navbar" />
          <h1 className="mt-4 text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            {t.resetPassword.pageTitle}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {t.resetPassword.pageSubtitle}
          </p>
        </div>

        <div className="p-6">
          {verifying ? (
            <div className="py-10 flex flex-col items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin text-amber-500" />
              <span>{t.resetPassword.verifyingToken}</span>
            </div>
          ) : done ? (
            <div className="py-4 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl mx-auto bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  {t.resetPassword.successTitle}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                  {t.resetPassword.successDesc}
                </p>
              </div>
              <Link
                href="/"
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-sm transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{t.resetPassword.backToDashboard}</span>
              </Link>
            </div>
          ) : !tokenValid ? (
            <div className="py-4 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl mx-auto bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 flex items-center justify-center text-rose-600 dark:text-rose-400">
                <AlertCircle className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  {t.resetPassword.invalidTitle}
                </h2>
                {verifyError && (
                  <p className="text-xs text-rose-600 dark:text-rose-300 mt-1.5">{verifyError}</p>
                )}
              </div>
              <Link
                href="/"
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-bold text-sm transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{t.resetPassword.backToDashboard}</span>
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {emailMasked && (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <KeyRound className="w-4 h-4 text-amber-500 shrink-0" />
                  <span>
                    {t.resetPassword.accountPrefix}{' '}
                    <strong className="font-mono text-slate-900 dark:text-white">{emailMasked}</strong>
                  </span>
                </div>
              )}

              {submitError && (
                <div className="p-3 rounded-lg bg-red-50 dark:bg-rose-500/15 border border-red-200 dark:border-rose-500/30 flex items-start gap-2 text-xs text-red-700 dark:text-rose-300">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{submitError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                  {t.resetPassword.newPasswordLabel}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder={t.accountModal.newPasswordPlaceholder}
                    className="w-full pl-9 pr-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                  {t.resetPassword.confirmPasswordLabel}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder={t.accountModal.confirmPasswordPlaceholder}
                    className="w-full pl-9 pr-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-sm rounded-xl shadow-sm transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{t.resetPassword.submitting}</span>
                  </>
                ) : (
                  <span>{t.resetPassword.submitBtn}</span>
                )}
              </button>

              <Link
                href="/"
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{t.resetPassword.backToDashboard}</span>
              </Link>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[82vh] flex items-center justify-center bg-slate-50 dark:bg-slate-950">
          <Loader2 className="w-6 h-6 animate-spin text-amber-500" />
        </div>
      }
    >
      <ResetPasswordContent />
    </Suspense>
  );
}
