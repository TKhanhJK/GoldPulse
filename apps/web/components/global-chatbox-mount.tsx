'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { usePathname, useRouter } from 'next/navigation';
import type { ChatMarketScope } from '@goldpulse/types';

const AiChatbox = dynamic(
  () => import('./ai-chatbox').then((mod) => mod.AiChatbox),
  { ssr: false }
);

/**
 * Gắn Trợ lý AI GoldPulse toàn cục ở tất cả các trang (/, /coffee, /portfolio, /analytics, /prediction, /alerts, /admin)
 * với lazy-loading phía client và tự nhận diện ngữ cảnh Vàng / Cà phê / Tổng hợp theo đường dẫn hiện tại.
 */
export function GlobalChatboxMount() {
  const router = useRouter();
  const pathname = usePathname();
  const isCoffeeRoute = Boolean(pathname?.startsWith('/coffee'));
  const isGoldHome = pathname === '/';
  const defaultScope: ChatMarketScope = isCoffeeRoute
    ? 'COFFEE'
    : isGoldHome
      ? 'GOLD'
      : 'ALL';
  const defaultSymbol = isCoffeeRoute ? 'COFFEE_VN_AVG' : 'SJC_1L';

  return (
    <AiChatbox
      defaultSymbol={defaultSymbol}
      defaultScope={defaultScope}
      onOpenAlert={() => router.push('/alerts')}
    />
  );
}
