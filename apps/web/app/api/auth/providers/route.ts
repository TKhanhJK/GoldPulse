import { NextResponse } from 'next/server';
import { AuthProvidersResponse } from '@goldpulse/types';
import { isGoogleOAuthConfigured } from '@/lib/google-oauth';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json<AuthProvidersResponse>(
    {
      success: true,
      google: {
        enabled: isGoogleOAuthConfigured(),
      },
    },
    {
      headers: {
        'Cache-Control': 'no-store',
      },
    }
  );
}
