import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { prisma } from '@goldpulse/database';
import { UserSession } from '@goldpulse/types';
import { getJwtSecret, toUserSession } from './auth';

export const GOOGLE_AUTHORIZATION_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
export const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
export const GOOGLE_JWKS_URI = 'https://www.googleapis.com/oauth2/v3/certs';
export const GOOGLE_ISSUERS = ['https://accounts.google.com', 'accounts.google.com'] as const;

export const GOOGLE_OAUTH_COOKIE_NAME = 'gp_google_oauth';
export const GOOGLE_OAUTH_COOKIE_TTL_SECONDS = 600; // 10 phút

export type GoogleOAuthMode = 'login' | 'register';
export type GoogleOAuthIntent = 'auth' | 'link';

export type GoogleOAuthErrorCode =
  | 'google_not_configured'
  | 'oauth_cancelled'
  | 'oauth_state_invalid'
  | 'oauth_provider_error'
  | 'oauth_exchange_failed'
  | 'oauth_token_invalid'
  | 'oauth_email_unverified'
  | 'oauth_account_conflict'
  | 'google_already_linked'
  | 'oauth_link_requires_login'
  | 'oauth_server_error';

export interface GoogleOAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri?: string;
}

export interface GoogleOAuthTransaction {
  state: string;
  nonce: string;
  codeVerifier: string;
  redirectUri: string;
  returnTo: string;
  mode: GoogleOAuthMode;
  intent: GoogleOAuthIntent;
  linkUserId?: string;
}

export interface GoogleOidcProfile {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string | null;
  picture: string | null;
}

interface GoogleJwk extends crypto.JsonWebKey {
  kid?: string;
  kty?: string;
  alg?: string;
  use?: string;
}

interface JwksCacheState {
  keys: Map<string, GoogleJwk>;
  expiresAt: number;
}

let jwksCache: JwksCacheState | null = null;

/**
 * Xóa cache JWKS của Google (phục vụ kiểm thử hoặc làm mới khóa thủ công)
 */
export function clearGoogleJwksCache(): void {
  jwksCache = null;
}

/**
 * Đọc cấu hình Google OAuth 2.0 / OIDC từ biến môi trường.
 * Trả về null nếu chưa cấu hình đầy đủ GOOGLE_CLIENT_ID và GOOGLE_CLIENT_SECRET.
 */
export function getGoogleOAuthConfig(): GoogleOAuthConfig | null {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();

  if (!clientId || !clientSecret) {
    return null;
  }

  const redirectUri = process.env.GOOGLE_REDIRECT_URI?.trim() || undefined;
  return {
    clientId,
    clientSecret,
    redirectUri,
  };
}

export function isGoogleOAuthConfigured(): boolean {
  return getGoogleOAuthConfig() !== null;
}

/**
 * Xác định origin hợp lệ của ứng dụng từ request hiện tại (tương thích reverse proxy / Vercel)
 */
export function resolveRequestOrigin(request: Request): string {
  const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();

  if (forwardedHost && !/[\s/@\\]/.test(forwardedHost)) {
    const proto = forwardedProto === 'http' || forwardedProto === 'https' ? forwardedProto : 'https';
    try {
      return new URL(`${proto}://${forwardedHost}`).origin;
    } catch {
      // fallback tiếp
    }
  }

  try {
    const reqUrl = new URL(request.url);
    if (reqUrl.protocol === 'http:' || reqUrl.protocol === 'https:') {
      return reqUrl.origin;
    }
  } catch {
    // fallback tiếp
  }

  const configuredAppUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configuredAppUrl) {
    try {
      const parsed = new URL(configuredAppUrl);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.origin;
      }
    } catch {
      // fallback cuối
    }
  }

  return 'http://localhost:3000';
}

/**
 * Xác định Redirect URI dùng cho Google OAuth 2.0 Callback.
 * Ưu tiên GOOGLE_REDIRECT_URI nếu được khai báo tường minh.
 */
export function resolveGoogleRedirectUri(
  request: Request,
  config?: GoogleOAuthConfig | null
): string {
  const explicit = config?.redirectUri || process.env.GOOGLE_REDIRECT_URI?.trim();
  if (explicit) {
    try {
      const parsed = new URL(explicit);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.toString();
      }
    } catch {
      // Nếu GOOGLE_REDIRECT_URI sai định dạng, tự suy ra từ origin hợp lệ
    }
  }

  return `${resolveRequestOrigin(request)}/api/auth/google/callback`;
}

/**
 * Chuẩn hóa và chặn Open Redirect cho tham số returnTo.
 * Chỉ chấp nhận đường dẫn nội bộ tương đối bắt đầu bằng "/" (không cho "//", "\...", hay URL ngoài).
 */
export function sanitizeReturnTo(raw: string | null | undefined): string {
  if (!raw || typeof raw !== 'string') {
    return '/';
  }

  const trimmed = raw.trim();
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.includes('\\') ||
    /[\u0000-\u001f\u007f]/.test(trimmed)
  ) {
    return '/';
  }

  try {
    const parsed = new URL(trimmed, 'http://goldpulse.local');
    if (parsed.origin !== 'http://goldpulse.local') {
      return '/';
    }

    parsed.searchParams.delete('authError');
    parsed.searchParams.delete('authSuccess');
    parsed.searchParams.delete('authMode');
    parsed.searchParams.delete('authIntent');

    return `${parsed.pathname}${parsed.search}${parsed.hash}` || '/';
  } catch {
    return '/';
  }
}

/**
 * Tạo URL redirect nội bộ an toàn kèm query thông báo lỗi / thành công nếu có
 */
export function buildAppRedirectUrl(
  origin: string,
  returnTo: string,
  params?: Record<string, string | undefined>
): string {
  const safePath = sanitizeReturnTo(returnTo);
  const url = new URL(safePath, origin);

  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value) {
        url.searchParams.set(key, value);
      }
    }
  }

  return url.toString();
}

/**
 * So sánh chuỗi theo thời gian hằng (chống timing attack)
 */
export function safeStringEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

/**
 * Sinh chuỗi ngẫu nhiên an toàn dạng base64url (dùng cho state, nonce, PKCE verifier)
 */
export function generateRandomBase64Url(byteLength = 32): string {
  return crypto.randomBytes(byteLength).toString('base64url');
}

/**
 * Tạo cặp PKCE (RFC 7636) sử dụng phương thức S256
 */
export function createPkceChallenge(codeVerifier: string): string {
  return crypto.createHash('sha256').update(codeVerifier).digest('base64url');
}

export function generatePkcePair(): { codeVerifier: string; codeChallenge: string } {
  const codeVerifier = generateRandomBase64Url(32);
  const codeChallenge = createPkceChallenge(codeVerifier);
  return { codeVerifier, codeChallenge };
}

/**
 * Tùy chọn Cookie tạm thời lưu phiên giao dịch OAuth (state, nonce, PKCE verifier)
 */
export function getGoogleOAuthCookieOptions(maxAge = GOOGLE_OAUTH_COOKIE_TTL_SECONDS) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    path: '/api/auth/google',
    sameSite: 'lax' as const,
    maxAge,
  };
}

/**
 * Ký JWT ngắn hạn (10 phút) cho giao dịch Google OAuth để lưu trong HttpOnly cookie
 */
export function createOAuthStateToken(tx: GoogleOAuthTransaction): string {
  return jwt.sign(tx, getJwtSecret(), {
    expiresIn: GOOGLE_OAUTH_COOKIE_TTL_SECONDS,
    subject: 'google-oauth-tx',
  });
}

/**
 * Xác thực và giải mã giao dịch Google OAuth từ cookie
 */
export function verifyOAuthStateToken(token: string): GoogleOAuthTransaction | null {
  try {
    const decoded = jwt.verify(token, getJwtSecret(), {
      subject: 'google-oauth-tx',
    }) as Partial<GoogleOAuthTransaction>;

    if (
      !decoded ||
      typeof decoded.state !== 'string' ||
      typeof decoded.nonce !== 'string' ||
      typeof decoded.codeVerifier !== 'string' ||
      typeof decoded.redirectUri !== 'string' ||
      typeof decoded.returnTo !== 'string'
    ) {
      return null;
    }

    const mode: GoogleOAuthMode = decoded.mode === 'register' ? 'register' : 'login';
    const intent: GoogleOAuthIntent = decoded.intent === 'link' ? 'link' : 'auth';

    return {
      state: decoded.state,
      nonce: decoded.nonce,
      codeVerifier: decoded.codeVerifier,
      redirectUri: decoded.redirectUri,
      returnTo: sanitizeReturnTo(decoded.returnTo),
      mode,
      intent,
      linkUserId: typeof decoded.linkUserId === 'string' ? decoded.linkUserId : undefined,
    };
  } catch {
    return null;
  }
}

/**
 * Trích xuất giá trị một cookie bất kỳ từ Cookie header của request
 */
export function extractCookieValue(request: Request, cookieName: string): string | null {
  const cookieHeader = request.headers.get('cookie');
  if (!cookieHeader) return null;

  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(`${cookieName}=`)) {
      return decodeURIComponent(trimmed.substring(cookieName.length + 1));
    }
  }
  return null;
}

/**
 * Tạo URL chuyển hướng sang trang xác thực Google OAuth 2.0 / OpenID Connect
 */
export function buildGoogleAuthorizationUrl(params: {
  clientId: string;
  redirectUri: string;
  state: string;
  nonce: string;
  codeChallenge: string;
}): string {
  const url = new URL(GOOGLE_AUTHORIZATION_ENDPOINT);
  url.searchParams.set('client_id', params.clientId);
  url.searchParams.set('redirect_uri', params.redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', 'openid email profile');
  url.searchParams.set('state', params.state);
  url.searchParams.set('nonce', params.nonce);
  url.searchParams.set('code_challenge', params.codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');
  url.searchParams.set('prompt', 'select_account');
  return url.toString();
}

/**
 * Đổi Authorization Code + PKCE code_verifier lấy OIDC id_token từ Google Token Endpoint
 */
export async function exchangeGoogleAuthCode(params: {
  code: string;
  codeVerifier: string;
  redirectUri: string;
  clientId: string;
  clientSecret: string;
}): Promise<{ idToken: string; accessToken?: string }> {
  const body = new URLSearchParams({
    code: params.code,
    client_id: params.clientId,
    client_secret: params.clientSecret,
    redirect_uri: params.redirectUri,
    grant_type: 'authorization_code',
    code_verifier: params.codeVerifier,
  });

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);

  try {
    const response = await fetch(GOOGLE_TOKEN_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: body.toString(),
      cache: 'no-store',
      signal: controller.signal,
    });

    const data = (await response.json().catch(() => null)) as {
      id_token?: string;
      access_token?: string;
      error?: string;
      error_description?: string;
    } | null;

    if (!response.ok || !data?.id_token) {
      throw new Error(
        `Google token exchange failed (${response.status}): ${data?.error || 'missing_id_token'}`
      );
    }

    return {
      idToken: data.id_token,
      accessToken: data.access_token,
    };
  } finally {
    clearTimeout(timeout);
  }
}

function parseCacheControlMaxAge(headerValue: string | null): number {
  if (!headerValue) return 3600;
  const match = headerValue.match(/max-age=(\d+)/i);
  if (!match) return 3600;
  const parsed = Number.parseInt(match[1], 10);
  if (!Number.isFinite(parsed)) return 3600;
  return Math.max(60, Math.min(86400, parsed));
}

async function fetchGoogleJwks(forceRefresh = false): Promise<Map<string, GoogleJwk>> {
  const now = Date.now();
  if (!forceRefresh && jwksCache && jwksCache.expiresAt > now) {
    return jwksCache.keys;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);

  try {
    const response = await fetch(GOOGLE_JWKS_URI, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`Không thể tải Google JWKS (${response.status})`);
    }

    const payload = (await response.json()) as { keys?: GoogleJwk[] };
    if (!Array.isArray(payload.keys) || payload.keys.length === 0) {
      throw new Error('Google JWKS không hợp lệ hoặc rỗng');
    }

    const map = new Map<string, GoogleJwk>();
    for (const jwk of payload.keys) {
      if (jwk && typeof jwk.kid === 'string' && jwk.kty === 'RSA') {
        map.set(jwk.kid, jwk);
      }
    }

    const ttlSeconds = parseCacheControlMaxAge(response.headers.get('cache-control'));
    jwksCache = {
      keys: map,
      expiresAt: now + ttlSeconds * 1000,
    };

    return map;
  } finally {
    clearTimeout(timeout);
  }
}

function isSafeAvatarUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 500) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export class GoogleOidcVerificationError extends Error {
  readonly code: GoogleOAuthErrorCode;

  constructor(code: GoogleOAuthErrorCode, message: string) {
    super(message);
    this.name = 'GoogleOidcVerificationError';
    this.code = code;
  }
}

/**
 * Xác thực chặt chẽ chữ ký RS256 và toàn bộ claims OIDC của Google id_token:
 * - Chữ ký RSA khớp Google JWKS (tự refresh 1 lần khi xoay khóa kid)
 * - iss ∈ { https://accounts.google.com, accounts.google.com }
 * - aud === GOOGLE_CLIENT_ID
 * - exp / nbf hợp lệ
 * - nonce khớp hằng thời gian với giao dịch OAuth ban đầu
 * - email_verified === true
 */
export async function verifyGoogleIdToken(params: {
  idToken: string;
  clientId: string;
  expectedNonce: string;
}): Promise<GoogleOidcProfile> {
  const decodedComplete = jwt.decode(params.idToken, { complete: true });
  if (
    !decodedComplete ||
    typeof decodedComplete === 'string' ||
    decodedComplete.header.alg !== 'RS256' ||
    typeof decodedComplete.header.kid !== 'string' ||
    !decodedComplete.header.kid
  ) {
    throw new GoogleOidcVerificationError('oauth_token_invalid', 'Header của Google ID Token không hợp lệ');
  }

  const kid = decodedComplete.header.kid;
  let jwks = await fetchGoogleJwks(false);
  let jwk = jwks.get(kid);

  // Google xoay khóa định kỳ: nếu không thấy kid trong cache, tải lại JWKS 1 lần
  if (!jwk) {
    jwks = await fetchGoogleJwks(true);
    jwk = jwks.get(kid);
  }

  if (!jwk) {
    throw new GoogleOidcVerificationError('oauth_token_invalid', 'Không tìm thấy khóa công khai Google phù hợp');
  }

  let verifiedPayload: jwt.JwtPayload;
  try {
    const publicKey = crypto.createPublicKey({ key: jwk, format: 'jwk' });
    const verified = jwt.verify(params.idToken, publicKey, {
      algorithms: ['RS256'],
      audience: params.clientId,
      issuer: [...GOOGLE_ISSUERS],
      clockTolerance: 30,
    });

    if (!verified || typeof verified === 'string') {
      throw new Error('Payload không hợp lệ');
    }
    verifiedPayload = verified;
  } catch (err) {
    throw new GoogleOidcVerificationError(
      'oauth_token_invalid',
      `Xác thực chữ ký/claims Google ID Token thất bại: ${(err as Error).message}`
    );
  }

  if (
    typeof verifiedPayload.nonce !== 'string' ||
    !safeStringEqual(verifiedPayload.nonce, params.expectedNonce)
  ) {
    throw new GoogleOidcVerificationError('oauth_state_invalid', 'OIDC nonce không khớp');
  }

  const sub = typeof verifiedPayload.sub === 'string' ? verifiedPayload.sub.trim() : '';
  const email = typeof verifiedPayload.email === 'string' ? verifiedPayload.email.trim().toLowerCase() : '';
  const emailVerified = verifiedPayload.email_verified === true;

  if (!sub || !email) {
    throw new GoogleOidcVerificationError('oauth_token_invalid', 'Google ID Token thiếu sub hoặc email');
  }

  if (!emailVerified) {
    throw new GoogleOidcVerificationError(
      'oauth_email_unverified',
      'Email Google chưa được xác minh (email_verified !== true)'
    );
  }

  const rawName = typeof verifiedPayload.name === 'string' ? verifiedPayload.name.trim() : '';
  const name = rawName ? rawName.slice(0, 80) : null;
  const picture = isSafeAvatarUrl(verifiedPayload.picture) ? verifiedPayload.picture.trim() : null;

  return {
    sub,
    email,
    emailVerified: true,
    name,
    picture,
  };
}

/**
 * Đăng nhập hoặc tự động đăng ký / liên kết an toàn tài khoản GoldPulse từ hồ sơ Google OIDC đã xác thực.
 */
export async function resolveOrCreateGoogleUser(
  profile: GoogleOidcProfile
): Promise<
  | { ok: true; user: UserSession; isNewUser: boolean }
  | { ok: false; errorCode: GoogleOAuthErrorCode }
> {
  if (!profile.emailVerified) {
    return { ok: false, errorCode: 'oauth_email_unverified' };
  }

  const normalizedEmail = profile.email.trim().toLowerCase();

  // 1. Ưu tiên tìm theo Google Subject ID (ổn định vĩnh viễn theo chuẩn OIDC)
  const existingByGoogleId = await prisma.user.findUnique({
    where: { googleId: profile.sub },
  });

  if (existingByGoogleId) {
    const nextProvider = existingByGoogleId.passwordHash ? 'BOTH' : 'GOOGLE';
    const needsUpdate =
      (profile.picture && existingByGoogleId.avatarUrl !== profile.picture) ||
      (!existingByGoogleId.name && Boolean(profile.name)) ||
      existingByGoogleId.authProvider !== nextProvider;

    const finalUser = needsUpdate
      ? await prisma.user.update({
          where: { id: existingByGoogleId.id },
          data: {
            avatarUrl: profile.picture ?? existingByGoogleId.avatarUrl,
            name: existingByGoogleId.name || profile.name,
            authProvider: nextProvider,
          },
        })
      : existingByGoogleId;

    return { ok: true, user: toUserSession(finalUser), isNewUser: false };
  }

  // 2. Tìm tài khoản trùng email đã tồn tại để liên kết tự động (chỉ khi email_verified === true)
  const existingByEmail = await prisma.user.findUnique({
    where: { email: normalizedEmail },
  });

  if (existingByEmail) {
    if (existingByEmail.googleId && existingByEmail.googleId !== profile.sub) {
      return { ok: false, errorCode: 'oauth_account_conflict' };
    }

    const nextProvider = existingByEmail.passwordHash ? 'BOTH' : 'GOOGLE';
    const linked = await prisma.user.update({
      where: { id: existingByEmail.id },
      data: {
        googleId: profile.sub,
        avatarUrl: profile.picture ?? existingByEmail.avatarUrl,
        name: existingByEmail.name || profile.name,
        authProvider: nextProvider,
      },
    });

    return { ok: true, user: toUserSession(linked), isNewUser: false };
  }

  // 3. Tạo mới tài khoản người dùng Google OAuth (không yêu cầu passwordHash)
  const created = await prisma.user.create({
    data: {
      email: normalizedEmail,
      passwordHash: null,
      name: profile.name,
      avatarUrl: profile.picture,
      googleId: profile.sub,
      authProvider: 'GOOGLE',
      role: 'USER',
    },
  });

  return { ok: true, user: toUserSession(created), isNewUser: true };
}

/**
 * Liên kết tài khoản Google OIDC vào tài khoản GoldPulse đang đăng nhập hiện tại (intent = link)
 */
export async function linkGoogleAccountToUser(
  userId: string,
  profile: GoogleOidcProfile
): Promise<{ ok: true; user: UserSession } | { ok: false; errorCode: GoogleOAuthErrorCode }> {
  if (!profile.emailVerified) {
    return { ok: false, errorCode: 'oauth_email_unverified' };
  }

  const targetUser = await prisma.user.findUnique({
    where: { id: userId },
  });

  if (!targetUser) {
    return { ok: false, errorCode: 'oauth_link_requires_login' };
  }

  // Kiểm tra Google sub đã gắn với tài khoản khác chưa
  const existingOwner = await prisma.user.findUnique({
    where: { googleId: profile.sub },
  });

  if (existingOwner && existingOwner.id !== targetUser.id) {
    return { ok: false, errorCode: 'google_already_linked' };
  }

  if (targetUser.googleId && targetUser.googleId !== profile.sub) {
    return { ok: false, errorCode: 'oauth_account_conflict' };
  }

  const nextProvider = targetUser.passwordHash ? 'BOTH' : 'GOOGLE';
  const updated = await prisma.user.update({
    where: { id: targetUser.id },
    data: {
      googleId: profile.sub,
      avatarUrl: profile.picture ?? targetUser.avatarUrl,
      name: targetUser.name || profile.name,
      authProvider: nextProvider,
    },
  });

  return { ok: true, user: toUserSession(updated) };
}
