import * as webpush from 'web-push';
import { prisma } from '@goldpulse/database';

export interface WebPushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  icon?: string;
}

export interface WebPushSubscriptionInput {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

export interface WebPushSenderLike {
  sendNotification(
    subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
    payload: string
  ): Promise<unknown>;
}

export interface WebPushDispatchResult {
  attempted: number;
  sent: number;
  removedExpired: number;
  simulated: boolean;
  errors: string[];
}

let vapidInitializedForKey: string | null = null;

export function getVapidPublicKey(): string | null {
  const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  return key && key.length >= 20 ? key : null;
}

export function isWebPushConfigured(): boolean {
  const pub = getVapidPublicKey();
  const priv = process.env.VAPID_PRIVATE_KEY?.trim();
  return Boolean(pub && priv && priv.length >= 20);
}

function ensureVapidDetails(): boolean {
  if (!isWebPushConfigured()) return false;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!.trim();
  const priv = process.env.VAPID_PRIVATE_KEY!.trim();
  const subject = process.env.VAPID_SUBJECT?.trim() || 'mailto:support@goldpulse.vn';

  if (vapidInitializedForKey !== `${pub}:${priv}:${subject}`) {
    webpush.setVapidDetails(subject, pub, priv);
    vapidInitializedForKey = `${pub}:${priv}:${subject}`;
  }
  return true;
}

export function isValidPushSubscriptionPayload(
  input: unknown
): input is WebPushSubscriptionInput {
  if (!input || typeof input !== 'object') return false;
  const candidate = input as Record<string, unknown>;
  if (typeof candidate.endpoint !== 'string') return false;
  const endpoint = candidate.endpoint.trim();
  if (!endpoint.startsWith('https://') || endpoint.length > 2048) return false;

  const keys = candidate.keys as Record<string, unknown> | undefined;
  if (!keys || typeof keys !== 'object') return false;
  if (typeof keys.p256dh !== 'string' || keys.p256dh.trim().length < 16) return false;
  if (typeof keys.auth !== 'string' || keys.auth.trim().length < 8) return false;

  return true;
}

/**
 * Gửi thông báo đẩy PWA (Web Push) tới tất cả thiết bị đã đăng ký của người dùng.
 * - Tự động chạy ở chế độ Simulator nếu chưa cấu hình VAPID keys (không chặn môi trường dev).
 * - Tự động xóa các subscription hết hạn khi push service trả về 404 hoặc 410 Gone.
 */
export async function sendWebPushToUser(
  userId: string,
  payload: WebPushPayload,
  options?: { sender?: WebPushSenderLike }
): Promise<WebPushDispatchResult> {
  const subscriptions = await prisma.pushSubscription.findMany({
    where: { userId },
    select: {
      id: true,
      endpoint: true,
      p256dh: true,
      auth: true,
    },
  });

  if (subscriptions.length === 0) {
    return {
      attempted: 0,
      sent: 0,
      removedExpired: 0,
      simulated: !isWebPushConfigured(),
      errors: [],
    };
  }

  const serializedPayload = JSON.stringify({
    title: payload.title,
    body: payload.body,
    url: payload.url || '/alerts',
    tag: payload.tag || 'goldpulse-alert',
    icon: payload.icon || '/images/goldpulse-mark.png',
  });

  const hasCustomSender = Boolean(options?.sender);
  const configured = hasCustomSender || ensureVapidDetails();

  if (!configured) {
    console.info(
      `[WEB PUSH SIMULATOR] Gửi tới ${subscriptions.length} thiết bị của user=${userId}: ${payload.title} — ${payload.body}`
    );
    return {
      attempted: subscriptions.length,
      sent: subscriptions.length,
      removedExpired: 0,
      simulated: true,
      errors: [],
    };
  }

  const sender: WebPushSenderLike = options?.sender ?? webpush;
  let sent = 0;
  let removedExpired = 0;
  const errors: string[] = [];

  await Promise.all(
    subscriptions.map(async (sub) => {
      try {
        await sender.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: {
              p256dh: sub.p256dh,
              auth: sub.auth,
            },
          },
          serializedPayload
        );
        sent += 1;
      } catch (err) {
        const statusCode =
          typeof err === 'object' && err !== null && 'statusCode' in err
            ? Number((err as { statusCode?: unknown }).statusCode)
            : 0;

        if (statusCode === 404 || statusCode === 410) {
          await prisma.pushSubscription.delete({ where: { id: sub.id } }).catch(() => {});
          removedExpired += 1;
        } else {
          errors.push(err instanceof Error ? err.message : 'Web Push dispatch failed');
        }
      }
    })
  );

  return {
    attempted: subscriptions.length,
    sent,
    removedExpired,
    simulated: false,
    errors,
  };
}
