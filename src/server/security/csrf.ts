/**
 * CSRF protection for cookie-authenticated mutations (no token for the client to send): the
 * browser-set `Origin` (and `Sec-Fetch-Site`) headers must show a same-origin request. Session
 * cookies are additionally `SameSite=Lax`.
 */
import { AppError } from '../errors';

const SAFE_METHODS: ReadonlySet<string> = new Set(['GET', 'HEAD', 'OPTIONS']);

function originHost(origin: string): string | null {
  try {
    return new URL(origin).host;
  } catch {
    return null; // includes the literal "null" origin of sandboxed frames
  }
}

/** Throws FORBIDDEN unless a state-changing request comes from this site. */
export function assertSameOrigin(req: Request): void {
  if (SAFE_METHODS.has(req.method)) return;
  const site = req.headers.get('sec-fetch-site');
  const origin = req.headers.get('origin');
  const host = req.headers.get('host') ?? new URL(req.url).host;
  const crossSite = site !== null && site !== 'same-origin' && site !== 'none';
  if (crossSite || origin === null || originHost(origin) !== host) throw new AppError('FORBIDDEN');
}
