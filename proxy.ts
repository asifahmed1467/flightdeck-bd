/**
 * Sets the page Content-Security-Policy with a per-request nonce. Next.js reads the policy from
 * the request headers and puts the nonce on its own scripts. Static security headers and the
 * API policy live in next.config.ts.
 */
import { type NextRequest, NextResponse } from 'next/server';

import { contentSecurityPolicy } from './src/server/security/headers';

export function proxy(request: NextRequest): NextResponse {
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const policy = contentSecurityPolicy({
    nonce,
    dev: process.env.NODE_ENV === 'development',
    upgradeInsecure: Boolean(process.env.VERCEL_ENV),
    sentryDsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  });
  const headers = new Headers(request.headers);
  headers.set('x-nonce', nonce);
  headers.set('content-security-policy', policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set('content-security-policy', policy);
  return response;
}

export const config = {
  // Pages only: not the API, build output or files with an extension.
  matcher: ['/((?!api/|_next/static|_next/image|.*\\..*).*)'],
};
