import { NextResponse } from 'next/server';
import {
  AUTH_COOKIE_NAME,
  createToken,
  getAuthCookieOptions,
  getUserFromRequest,
} from '@/lib/auth';
import {
  GOOGLE_OAUTH_COOKIE_NAME,
  GoogleOidcVerificationError,
  buildAppRedirectUrl,
  exchangeGoogleAuthCode,
  extractCookieValue,
  getGoogleOAuthConfig,
  getGoogleOAuthCookieOptions,
  linkGoogleAccountToUser,
  resolveOrCreateGoogleUser,
  resolveRequestOrigin,
  safeStringEqual,
  verifyGoogleIdToken,
  verifyOAuthStateToken,
} from '@/lib/google-oauth';
import { buildRateLimitHeaders, checkRateLimitAsync, getClientIp } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

const GOOGLE_CALLBACK_RATE_LIMIT = { limit: 30, windowMs: 15 * 60 * 1000 }; // 30 lượt / 15 phút

function redirectAndClearOAuthCookie(targetUrl: string): NextResponse {
  const response = NextResponse.redirect(targetUrl, {
    status: 302,
    headers: { 'Cache-Control': 'no-store' },
  });
  response.cookies.set(GOOGLE_OAUTH_COOKIE_NAME, '', getGoogleOAuthCookieOptions(0));
  return response;
}

export async function GET(request: Request) {
  const origin = resolveRequestOrigin(request);
  const url = new URL(request.url);

  try {
    const clientIp = getClientIp(request);
    const rateCheck = await checkRateLimitAsync(
      `auth:google:callback:ip:${clientIp}`,
      GOOGLE_CALLBACK_RATE_LIMIT
    );
    if (!rateCheck.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: `Quá nhiều yêu cầu callback Google OAuth. Vui lòng thử lại sau ${rateCheck.retryAfterSeconds} giây.`,
        },
        { status: 429, headers: buildRateLimitHeaders(rateCheck) }
      );
    }

    // 1. Đọc & xác thực HttpOnly cookie chứa state, nonce, PKCE code_verifier
    const rawTxCookie = extractCookieValue(request, GOOGLE_OAUTH_COOKIE_NAME);
    const tx = rawTxCookie ? verifyOAuthStateToken(rawTxCookie) : null;

    if (!tx) {
      return redirectAndClearOAuthCookie(
        buildAppRedirectUrl(origin, '/', {
          authError: 'oauth_state_invalid',
          authMode: 'login',
        })
      );
    }

    const errorModeParam = tx.intent === 'auth' ? tx.mode : undefined;
    const errorIntentParam = tx.intent === 'link' ? 'link' : undefined;

    // 2. Xử lý trường hợp người dùng hủy đăng nhập hoặc Google trả lỗi
    const providerError = url.searchParams.get('error');
    if (providerError) {
      const errorCode =
        providerError === 'access_denied' ? 'oauth_cancelled' : 'oauth_provider_error';
      return redirectAndClearOAuthCookie(
        buildAppRedirectUrl(origin, tx.returnTo, {
          authError: errorCode,
          authMode: errorModeParam,
          authIntent: errorIntentParam,
        })
      );
    }

    // 3. Đối chiếu state theo thời gian hằng (chống CSRF OAuth) và kiểm tra code
    const returnedState = url.searchParams.get('state');
    const code = url.searchParams.get('code');
    if (!returnedState || !safeStringEqual(returnedState, tx.state) || !code) {
      return redirectAndClearOAuthCookie(
        buildAppRedirectUrl(origin, tx.returnTo, {
          authError: 'oauth_state_invalid',
          authMode: errorModeParam,
          authIntent: errorIntentParam,
        })
      );
    }

    const config = getGoogleOAuthConfig();
    if (!config) {
      return redirectAndClearOAuthCookie(
        buildAppRedirectUrl(origin, tx.returnTo, {
          authError: 'google_not_configured',
          authMode: errorModeParam,
          authIntent: errorIntentParam,
        })
      );
    }

    // 4. Đổi Authorization Code + PKCE verifier lấy OIDC id_token
    let idToken: string;
    try {
      const exchanged = await exchangeGoogleAuthCode({
        code,
        codeVerifier: tx.codeVerifier,
        redirectUri: tx.redirectUri,
        clientId: config.clientId,
        clientSecret: config.clientSecret,
      });
      idToken = exchanged.idToken;
    } catch (exchangeError) {
      console.error('[GOOGLE OAUTH TOKEN EXCHANGE ERROR]', exchangeError);
      return redirectAndClearOAuthCookie(
        buildAppRedirectUrl(origin, tx.returnTo, {
          authError: 'oauth_exchange_failed',
          authMode: errorModeParam,
          authIntent: errorIntentParam,
        })
      );
    }

    // 5. Xác thực chữ ký RS256, iss, aud, exp, nonce và email_verified của Google ID Token
    let profile;
    try {
      profile = await verifyGoogleIdToken({
        idToken,
        clientId: config.clientId,
        expectedNonce: tx.nonce,
      });
    } catch (verifyError) {
      console.error('[GOOGLE OIDC VERIFY ERROR]', verifyError);
      const errorCode =
        verifyError instanceof GoogleOidcVerificationError
          ? verifyError.code
          : 'oauth_token_invalid';
      return redirectAndClearOAuthCookie(
        buildAppRedirectUrl(origin, tx.returnTo, {
          authError: errorCode,
          authMode: errorModeParam,
          authIntent: errorIntentParam,
        })
      );
    }

    // 6a. Luồng liên kết Google vào tài khoản đang đăng nhập (Account Settings -> Link Google)
    if (tx.intent === 'link') {
      const currentUser = await getUserFromRequest(request);
      if (!currentUser || !tx.linkUserId || currentUser.id !== tx.linkUserId) {
        return redirectAndClearOAuthCookie(
          buildAppRedirectUrl(origin, tx.returnTo, {
            authError: 'oauth_link_requires_login',
            authMode: 'login',
          })
        );
      }

      const linkResult = await linkGoogleAccountToUser(currentUser.id, profile);
      if (!linkResult.ok) {
        return redirectAndClearOAuthCookie(
          buildAppRedirectUrl(origin, tx.returnTo, {
            authError: linkResult.errorCode,
            authIntent: 'link',
          })
        );
      }

      const nextToken = createToken(linkResult.user);
      const response = redirectAndClearOAuthCookie(
        buildAppRedirectUrl(origin, tx.returnTo, {
          authSuccess: 'google_linked',
        })
      );
      response.cookies.set(AUTH_COOKIE_NAME, nextToken, getAuthCookieOptions());
      return response;
    }

    // 6b. Luồng Đăng nhập / Đăng ký bằng Google OIDC
    const resolved = await resolveOrCreateGoogleUser(profile);
    if (!resolved.ok) {
      return redirectAndClearOAuthCookie(
        buildAppRedirectUrl(origin, tx.returnTo, {
          authError: resolved.errorCode,
          authMode: errorModeParam,
        })
      );
    }

    const sessionToken = createToken(resolved.user);
    const response = redirectAndClearOAuthCookie(
      buildAppRedirectUrl(origin, tx.returnTo)
    );
    response.cookies.set(AUTH_COOKIE_NAME, sessionToken, getAuthCookieOptions());

    return response;
  } catch (error) {
    console.error('[GOOGLE OAUTH CALLBACK ERROR]', error);
    return redirectAndClearOAuthCookie(
      buildAppRedirectUrl(origin, '/', {
        authError: 'oauth_server_error',
        authMode: 'login',
      })
    );
  }
}
