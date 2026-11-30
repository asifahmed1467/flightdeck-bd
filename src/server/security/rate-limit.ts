/** Fixed-window rate limiting on Upstash Redis. Fails closed if Redis cannot be reached. */
import { createHash } from 'node:crypto';

import { AppError } from '../errors';
import { getRedis } from '../redis';

export type RateWindow = { count: number; resetInSeconds: number };
export type RateLimitStore = { hit(key: string, windowSeconds: number): Promise<RateWindow> };
export type RateRule = { name: string; limit: number; windowSeconds: number };

export const redisRateLimitStore: RateLimitStore = {
  async hit(key, windowSeconds) {
    // One transaction: create the window with its expiry (if new), count, read what is left.
    const [, count, ttl] = await getRedis()
      .multi()
      .set(key, 0, { nx: true, ex: windowSeconds })
      .incr(key)
      .ttl(key)
      .exec<[unknown, number, number]>();
    return { count, resetInSeconds: ttl > 0 ? ttl : windowSeconds };
  },
};

/**
 * Counts one attempt by `subject` (an IP or email; hashed so no personal data is stored) and
 * throws RATE_LIMITED once the rule's limit is passed.
 */
export async function enforceRateLimit(
  store: RateLimitStore,
  rule: RateRule,
  subject: string,
): Promise<void> {
  const key = `rl:${rule.name}:${createHash('sha256').update(subject).digest('base64url')}`;
  let window: RateWindow;
  try {
    window = await store.hit(key, rule.windowSeconds);
  } catch (cause) {
    throw new AppError('UPSTREAM_UNAVAILABLE', { cause });
  }
  if (window.count <= rule.limit) return;
  const retryAfterSeconds = Math.max(1, window.resetInSeconds);
  throw new AppError('RATE_LIMITED', { retryAfterSeconds, details: { retryAfterSeconds } });
}

/** Client address as set by Vercel's proxy (it overwrites any client-supplied value). */
export function clientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return req.headers.get('x-real-ip') ?? forwarded ?? 'unknown';
}
