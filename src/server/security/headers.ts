/**
 * Security headers. The static ones are set by next.config.ts; the page Content-Security-Policy
 * needs a fresh nonce per request and is set by proxy.ts. No imports: next.config.ts loads this.
 */
export type Header = { key: string; value: string };

export const SECURITY_HEADERS: Header[] = [
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()',
  },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
];

/** API responses are data: nothing in them may load or be framed. */
export const API_CSP: Header = {
  key: 'Content-Security-Policy',
  value: "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
};

/** Ably's REST and realtime hosts (including fallbacks). */
const ABLY = ['ably.io', 'ably.net', 'ably-realtime.com'].flatMap((host) => [
  `https://*.${host}`,
  `wss://*.${host}`,
]);
const SENTRY = ['https://*.sentry.io'];
const GATEWAY = ['https://sandbox.sslcommerz.com', 'https://securepay.sslcommerz.com'];

function originOf(url: string | undefined): string[] {
  if (!url) return [];
  try {
    return [new URL(url).origin];
  } catch {
    return []; // A bad value must not break the page.
  }
}

export type CspOptions = {
  nonce: string;
  /** `next dev` needs eval and a websocket for hot reload. */
  dev?: boolean;
  /** Only on deployed HTTPS: local `next start` is plain http. */
  upgradeInsecure?: boolean;
  /** Adds a self-hosted Sentry origin to connect-src. */
  sentryDsn?: string | undefined;
};

export function contentSecurityPolicy({ nonce, dev, upgradeInsecure, sentryDsn }: CspOptions): string {
  const directives: Record<string, string[]> = {
    'default-src': ["'self'"],
    // 'wasm-unsafe-eval' lets 3D mesh and texture decoders run.
    'script-src': [
      "'self'",
      `'nonce-${nonce}'`,
      "'strict-dynamic'",
      "'wasm-unsafe-eval'",
      ...(dev ? ["'unsafe-eval'"] : []),
    ],
    // Inline styles: brand colours on <html>, and styles set by React and animation libraries.
    'style-src': ["'self'", "'unsafe-inline'"],
    'img-src': ["'self'", 'data:', 'blob:'],
    'font-src': ["'self'", 'data:'],
    'media-src': ["'self'", 'data:', 'blob:'],
    'connect-src': [
      "'self'",
      'data:',
      'blob:',
      ...ABLY,
      ...SENTRY,
      ...originOf(sentryDsn),
      ...(dev ? ['ws:', 'wss:'] : []),
    ],
    'worker-src': ["'self'", 'blob:'],
    'manifest-src': ["'self'"],
    'frame-src': ["'none'"],
    'frame-ancestors': ["'none'"],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'", ...GATEWAY],
  };
  const policy = Object.entries(directives).map(([name, values]) => `${name} ${values.join(' ')}`);
  if (upgradeInsecure) policy.push('upgrade-insecure-requests');
  return policy.join('; ');
}
