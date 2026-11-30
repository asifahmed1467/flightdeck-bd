/**
 * Read-through cache for search data. Fresh entries are served from Redis; otherwise the database
 * is read (retries with jitter, behind a circuit breaker) and, if that fails, the last good copy
 * is served. Redis being down only costs the cache.
 */
import { EnvError } from '../../env';
import type { CacheStore } from '../cache';
import type { Database } from '../db/types';
import { AppError } from '../errors';
import { captureException } from '../observability';
import { type Breaker, createBreaker, type RetryOptions, withRetry, withTimeout } from '../resilience';

export type LoaderDeps = {
  db: () => Database;
  cache: CacheStore;
  now: () => Date;
  /** Shared with the rate limiter: both talk to Redis. */
  redisBreaker: Breaker;
  retry?: RetryOptions;
};

export type CachePolicy = {
  key: string;
  /** Served without touching the database while younger than this. */
  freshSeconds: number;
};

/** How long the last good copy is kept for database outages. */
export const STALE_SECONDS = 3600;
export const CACHE_TIMEOUT_MS = 800;
const DB_ATTEMPT_TIMEOUT_MS = 4000;
const DB_DEADLINE_MS = 8000;

type Entry<T> = { at: number; data: T };

const isEntry = <T>(value: unknown): value is Entry<T> =>
  typeof value === 'object' && value !== null && 'at' in value && 'data' in value;

export function createLoader(deps: LoaderDeps) {
  const dbBreaker = createBreaker({ clock: () => deps.now().getTime() });
  const cacheCall = <T>(operation: () => Promise<T>) =>
    deps.redisBreaker.run(() => withTimeout(operation(), CACHE_TIMEOUT_MS)).catch(() => undefined);

  return async function load<T>(policy: CachePolicy, read: (db: Database) => Promise<T>): Promise<T> {
    // Bump the version when a cached shape changes.
    const key = `cache:v1:${policy.key}`;
    const hit = await cacheCall(() => deps.cache.get(key));
    const cached = isEntry<T>(hit) ? hit : undefined;
    if (cached && deps.now().getTime() - cached.at < policy.freshSeconds * 1000) return cached.data;

    let data: T;
    try {
      data = await dbBreaker.run(() =>
        withRetry(async () => withTimeout(read(deps.db()), DB_ATTEMPT_TIMEOUT_MS), {
          deadlineMs: DB_DEADLINE_MS,
          // A missing DATABASE_URL will not appear on the next attempt.
          retryable: (error) => !(error instanceof EnvError),
          ...deps.retry,
        }),
      );
    } catch (cause) {
      if (!cached) throw new AppError('UPSTREAM_UNAVAILABLE', { cause, retryAfterSeconds: 10 });
      console.warn(`[search] database unavailable, serving cached ${policy.key}`);
      captureException(cause, { tags: { stale_cache: 'true' } });
      return cached.data;
    }
    await cacheCall(() => deps.cache.set(key, { at: deps.now().getTime(), data }, STALE_SECONDS));
    return data;
  };
}
