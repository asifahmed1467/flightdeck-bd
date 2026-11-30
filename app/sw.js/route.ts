import { serviceWorkerSource } from '@/features/pwa/sw-source';

export const dynamic = 'force-static';

/** Evaluated once per build, so every deployment ships a new worker. */
const VERSION = Date.now().toString(36);

export function GET(): Response {
  return new Response(serviceWorkerSource(VERSION), {
    headers: {
      'content-type': 'text/javascript; charset=utf-8',
      'cache-control': 'no-cache',
      'content-security-policy': "default-src 'none'; connect-src 'self'",
    },
  });
}
