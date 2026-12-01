'use client';

import React from 'react';
import Image from 'next/image';

interface BrandLogoProps {
  variant?: 'navbar' | 'admin' | 'footer' | 'full';
  showTagline?: boolean;
  className?: string;
}

export function BrandLogo({
  variant = 'navbar',
  showTagline = true,
  className = '',
}: BrandLogoProps) {
  if (variant === 'full') {
    return (
      <div
        className={`relative overflow-hidden rounded-2xl border border-amber-400/30 bg-[#0D1A2D] shadow-md ${className}`}
      >
        <Image
          src="/images/goldpulse-logo.png"
          alt="GoldPulse Fintech Intelligence Vietnam"
          width={536}
          height={410}
          priority
          className="w-full h-auto block object-contain"
        />
      </div>
    );
  }

  if (variant === 'footer') {
    return (
      <div className={`inline-flex items-center gap-2.5 ${className}`}>
        <div className="relative w-7 h-7 rounded-lg overflow-hidden border border-amber-400/40 bg-[#0D1A2D] shadow-2xs shrink-0">
          <Image
            src="/images/goldpulse-mark.png"
            alt="GoldPulse Logo"
            width={28}
            height={28}
            className="w-full h-full object-cover"
          />
        </div>
        <span className="font-extrabold text-slate-800 dark:text-slate-100 tracking-tight">
          Gold<span className="text-amber-600 dark:text-amber-400">Pulse</span>
        </span>
      </div>
    );
  }

  if (variant === 'admin') {
    return (
      <div className={`flex items-center gap-3 shrink-0 ${className}`}>
        <div className="relative w-10 h-10 rounded-xl overflow-hidden border border-amber-400/50 bg-[#0D1A2D] shadow-sm shrink-0">
          <Image
            src="/images/goldpulse-mark.png"
            alt="GoldPulse Admin Logo"
            width={40}
            height={40}
            priority
            className="w-full h-full object-cover"
          />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <span className="font-extrabold text-white text-base tracking-tight">
              Gold<span className="text-amber-400">Pulse</span> Admin
            </span>
            <span className="hidden sm:inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
              Control Center
            </span>
          </div>
        </div>
      </div>
    );
  }

  // Default: navbar
  return (
    <div className={`flex items-center gap-2.5 shrink-0 ${className}`}>
      <div className="relative w-10 h-10 rounded-xl overflow-hidden border border-amber-400/45 bg-[#0D1A2D] shadow-sm shrink-0 ring-1 ring-amber-500/10">
        <Image
          src="/images/goldpulse-mark.png"
          alt="GoldPulse Logo"
          width={40}
          height={40}
          priority
          className="w-full h-full object-cover"
        />
      </div>
      <div className="flex items-center">
        <span className="font-extrabold text-slate-900 dark:text-white text-lg tracking-tight">
          Gold<span className="text-amber-600 dark:text-amber-400">Pulse</span>
        </span>
        {showTagline && (
          <span className="hidden xl:inline-block ml-2 text-[10px] font-semibold tracking-wider uppercase px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
            Fintech Intelligence
          </span>
        )}
      </div>
    </div>
  );
}
