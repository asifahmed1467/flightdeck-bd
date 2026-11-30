/** Short-lived read cache. Callers treat every failure as a miss: the cache is never required. */
import { getRedis } from './redis';

export type CacheStore = {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown, ttlSeconds: number): Promise<void>;
};

export const redisCacheStore: CacheStore = {
  async get(key) {
    return getRedis().get(key);
  },
  async set(key, value, ttlSeconds) {
    await getRedis().set(key, value, { ex: ttlSeconds });
  },
};
