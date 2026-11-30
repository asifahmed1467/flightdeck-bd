/**
 * The few Redis operations seat holds need, as an interface so tests can use an in-memory store
 * with the same semantics. Production is Upstash only: holds must be shared by every instance.
 */
import { AppError } from '../errors';
import { getRedis } from '../redis';
import { withTimeout } from '../resilience';

const STORE_TIMEOUT_MS = 3000;

export type SetNx = { key: string; value: unknown; ttlSeconds: number };

export type HoldStore = {
  /** `SET key value NX EX ttl` for each entry (one round trip); true where the key was created. */
  setNx: (entries: SetNx[]) => Promise<boolean[]>;
  set: (key: string, value: unknown, ttlSeconds: number) => Promise<void>;
  /** `MGET`: null for missing or expired keys. */
  getMany: (keys: string[]) => Promise<unknown[]>;
  /** Atomically deletes the key only while it still holds `value`. */
  deleteIfEquals: (key: string, value: string) => Promise<boolean>;
  delete: (key: string) => Promise<void>;
  /** Sorted-set index of things to act on at a time (epoch ms). */
  schedule: (index: string, member: string, at: number) => Promise<void>;
  due: (index: string, until: number, limit: number) => Promise<string[]>;
  /** True for exactly one caller: the one that removed the member. */
  unschedule: (index: string, member: string) => Promise<boolean>;
};

/** Any store failure becomes "try again": a hold is never assumed. */
export function guarded(store: HoldStore): HoldStore {
  const wrap =
    <A extends unknown[], R>(operation: (...args: A) => Promise<R>) =>
    async (...args: A): Promise<R> => {
      try {
        return await withTimeout(operation(...args), STORE_TIMEOUT_MS);
      } catch (cause) {
        throw new AppError('UPSTREAM_UNAVAILABLE', { cause, retryAfterSeconds: 5 });
      }
    };
  return {
    setNx: wrap(store.setNx),
    set: wrap(store.set),
    getMany: wrap(store.getMany),
    deleteIfEquals: wrap(store.deleteIfEquals),
    delete: wrap(store.delete),
    schedule: wrap(store.schedule),
    due: wrap(store.due),
    unschedule: wrap(store.unschedule),
  };
}

const DELETE_IF_EQUALS = `if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) end return 0`;

export const redisHoldStore: HoldStore = {
  async setNx(entries) {
    if (entries.length === 0) return [];
    const pipeline = getRedis().pipeline();
    for (const { key, value, ttlSeconds } of entries) {
      pipeline.set(key, value, { nx: true, ex: ttlSeconds });
    }
    const results = await pipeline.exec<unknown[]>();
    return results.map((result) => result === 'OK');
  },
  async set(key, value, ttlSeconds) {
    await getRedis().set(key, value, { ex: ttlSeconds });
  },
  async getMany(keys) {
    return keys.length === 0 ? [] : getRedis().mget<unknown[]>(...keys);
  },
  async deleteIfEquals(key, value) {
    return (await getRedis().eval(DELETE_IF_EQUALS, [key], [value])) === 1;
  },
  async delete(key) {
    await getRedis().del(key);
  },
  async schedule(index, member, at) {
    await getRedis().zadd(index, { score: at, member });
  },
  async due(index, until, limit) {
    return getRedis().zrange<string[]>(index, 0, until, { byScore: true, offset: 0, count: limit });
  },
  async unschedule(index, member) {
    return (await getRedis().zrem(index, member)) === 1;
  },
};
