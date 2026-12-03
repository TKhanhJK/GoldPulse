'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { usePathname, useRouter } from 'next/navigation';

const AiChatbox = dynamic(
  () => import('./ai-chatbox').then((mod) => mod.AiChatbox),
  { ssr: false }
);

/**
 * Gắn Trợ lý AI GoldPulse toàn cục ở tất cả các trang (/, /coffee, /analytics, /prediction, /alerts, /admin)
 * với lazy-loading phía client và tự nhận diện ngữ cảnh Vàng / Cà phê theo đường dẫn hiện tại.
 */
export function GlobalChatboxMount() {
  const router = useRouter();
  const pathname = usePathname();
  const defaultSymbol = pathname?.startsWith('/coffee') ? 'COFFEE_VN_AVG' : 'SJC_1L';

  return (
    <AiChatbox
      defaultSymbol={defaultSymbol}
      onOpenAlert={() => router.push('/alerts')}
    />
  );
}
