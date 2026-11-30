/**
 * Sentry wrapper for server code. Everything is a no-op until SENTRY_DSN is set, so local
 * development and Phase 0 builds need no Sentry account. Callers never import @sentry/nextjs.
 */
import * as Sentry from '@sentry/nextjs';

import { env } from '@/env';

export type CaptureContext = { requestId?: string; tags?: Record<string, string> };

let initialised = false;

/** Called once from instrumentation.ts register() for the nodejs and edge runtimes. */
export function initServerObservability(): void {
  if (initialised) return;
  initialised = true;
  const SENTRY_DSN = env.find('observability')?.SENTRY_DSN;
  if (!SENTRY_DSN) return;
  Sentry.init({
    dsn: SENTRY_DSN,
    environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV,
    tracesSampleRate: 0.1,
    // Bookings carry passenger names, phone numbers and document numbers: collect no bodies,
    // cookies or user info, and only a few harmless headers.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpBodies: [],
      httpHeaders: { request: { allow: ['user-agent', 'accept-language', 'x-request-id'] }, response: false },
    },
  });
}

export function captureException(error: unknown, context: CaptureContext = {}): void {
  if (!Sentry.isInitialized()) return;
  Sentry.withScope((scope) => {
    if (context.requestId) scope.setTag('request_id', context.requestId);
    for (const [key, value] of Object.entries(context.tags ?? {})) scope.setTag(key, value);
    Sentry.captureException(error);
  });
}

export const captureRequestError: typeof Sentry.captureRequestError = (...args) => {
  if (!Sentry.isInitialized()) return;
  Sentry.captureRequestError(...args);
};
