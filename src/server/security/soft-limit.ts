/**
 * Rate limit for public reads: unlike login and holds, the request goes through when the limiter
 * cannot reach Redis.
 */
import { isAppError } from '../errors';
import { type Breaker, createBreaker, withTimeout } from '../resilience';
import { enforceRateLimit, type RateLimitStore, type RateRule } from './rate-limit';

export type SoftLimit = (rule: RateRule, subject: string) => Promise<void>;

export function createSoftLimit(store: RateLimitStore, breaker: Breaker, timeoutMs = 800): SoftLimit {
  return async (rule, subject) => {
    // Being over the limit is an answer from Redis, not a Redis failure.
    const count = () =>
      enforceRateLimit(store, rule, subject).then(
        () => undefined,
        (error: unknown) => {
          if (isAppError(error) && error.code === 'RATE_LIMITED') return error;
          throw error;
        },
      );
    const limited = await breaker.run(() => withTimeout(count(), timeoutMs)).catch(() => undefined);
    if (limited) throw limited;
  };
}

/** A soft limit with its own breaker, for handlers that do not share one. */
export const softLimiter = (store: RateLimitStore): SoftLimit => createSoftLimit(store, createBreaker());
