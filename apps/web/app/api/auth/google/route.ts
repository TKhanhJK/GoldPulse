import { NextResponse } from 'next/server';
import { getUserFromRequest } from '@/lib/auth';
import {
  GOOGLE_OAUTH_COOKIE_NAME,
  GoogleOAuthIntent,
  GoogleOAuthMode,
  buildAppRedirectUrl,
  buildGoogleAuthorizationUrl,
  createOAuthStateToken,
  generatePkcePair,
  generateRandomBase64Url,
  getGoogleOAuthConfig,
  getGoogleOAuthCookieOptions,
  resolveGoogleRedirectUri,
  resolveRequestOrigin,
  sanitizeReturnTo,
} from '@/lib/google-oauth';
import { buildRateLimitHeaders, checkRateLimitAsync, getClientIp } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

const GOOGLE_START_RATE_LIMIT = { limit: 20, windowMs: 15 * 60 * 1000 }; // 20 lượt / 15 phút

export async function GET(request: Request) {
  const origin = resolveRequestOrigin(request);
  const url = new URL(request.url);
  const returnTo = sanitizeReturnTo(url.searchParams.get('returnTo'));
  const mode: GoogleOAuthMode = url.searchParams.get('mode') === 'register' ? 'register' : 'login';
  const intent: GoogleOAuthIntent = url.searchParams.get('intent') === 'link' ? 'link' : 'auth';

  try {
    const clientIp = getClientIp(request);
    const rateCheck = await checkRateLimitAsync(
      `auth:google:start:ip:${clientIp}`,
      GOOGLE_START_RATE_LIMIT
    );
    if (!rateCheck.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: `Quá nhiều yêu cầu xác thực Google. Vui lòng thử lại sau ${rateCheck.retryAfterSeconds} giây.`,
        },
        { status: 429, headers: buildRateLimitHeaders(rateCheck) }
      );
    }

    const config = getGoogleOAuthConfig();
    if (!config) {
      const fallbackUrl = buildAppRedirectUrl(origin, returnTo, {
        authError: 'google_not_configured',
        authMode: intent === 'auth' ? mode : undefined,
        authIntent: intent === 'link' ? 'link' : undefined,
      });
      return NextResponse.redirect(fallbackUrl, {
        status: 302,
        headers: { 'Cache-Control': 'no-store' },
      });
    }

    let linkUserId: string | undefined;
    if (intent === 'link') {
      const currentUser = await getUserFromRequest(request);
      if (!currentUser) {
        const loginRequiredUrl = buildAppRedirectUrl(origin, returnTo, {
          authError: 'oauth_link_requires_login',
          authMode: 'login',
        });
        return NextResponse.redirect(loginRequiredUrl, {
          status: 302,
          headers: { 'Cache-Control': 'no-store' },
        });
      }
      linkUserId = currentUser.id;
    }

    const state = generateRandomBase64Url(32);
    const nonce = generateRandomBase64Url(32);
    const { codeVerifier, codeChallenge } = generatePkcePair();
    const redirectUri = resolveGoogleRedirectUri(request, config);

    const txToken = createOAuthStateToken({
      state,
      nonce,
      codeVerifier,
      redirectUri,
      returnTo,
      mode,
      intent,
      linkUserId,
    });

    const authorizationUrl = buildGoogleAuthorizationUrl({
      clientId: config.clientId,
      redirectUri,
      state,
      nonce,
      codeChallenge,
    });

    const response = NextResponse.redirect(authorizationUrl, {
      status: 302,
      headers: { 'Cache-Control': 'no-store' },
    });

    response.cookies.set(GOOGLE_OAUTH_COOKIE_NAME, txToken, getGoogleOAuthCookieOptions());

    return response;
  } catch (error) {
    console.error('[GOOGLE OAUTH START ERROR]', error);
    const errUrl = buildAppRedirectUrl(origin, returnTo, {
      authError: 'oauth_server_error',
      authMode: intent === 'auth' ? mode : undefined,
    });
    return NextResponse.redirect(errUrl, {
      status: 302,
      headers: { 'Cache-Control': 'no-store' },
    });
  }
}
