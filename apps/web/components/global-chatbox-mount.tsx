'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';

const AiChatbox = dynamic(
  () => import('./ai-chatbox').then((mod) => mod.AiChatbox),
  { ssr: false }
);

/**
 * Gắn Trợ lý AI GoldPulse toàn cục ở tất cả các trang (/, /analytics, /prediction, /alerts, /admin)
 * với lazy-loading phía client để không ảnh hưởng SSR / First Load JS.
 */
export function GlobalChatboxMount() {
  const router = useRouter();

  return (
    <AiChatbox
      defaultSymbol="SJC_1L"
      onOpenAlert={() => router.push('/alerts')}
    />
  );
}
