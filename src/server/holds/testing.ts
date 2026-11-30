/**
 * Test only: an in-memory HoldStore with Redis semantics (NX, expiry, JSON values). Every call
 * yields to the event loop first, so concurrent requests really interleave between operations.
 */
import type { HoldStore } from './store';

export function createMemoryHoldStore(clock: () => number = Date.now) {
  const entries = new Map<string, { json: string; expiresAt: number }>();
  const indexes = new Map<string, Map<string, number>>();

  const live = (key: string) => {
    const entry = entries.get(key);
    if (entry && entry.expiresAt > clock()) return entry;
    entries.delete(key);
    return undefined;
  };
  const put = (key: string, value: unknown, ttlSeconds: number) => {
    entries.set(key, { json: JSON.stringify(value), expiresAt: clock() + ttlSeconds * 1000 });
  };
  const index = (name: string) => {
    const found = indexes.get(name) ?? new Map<string, number>();
    indexes.set(name, found);
    return found;
  };
  /** Runs the operation atomically, after letting other callers get ahead. */
  const op = <T>(work: () => T) => new Promise<void>((resolve) => setImmediate(resolve)).then(work);

  const store: HoldStore = {
    // Each SET of a pipeline is atomic on its own, as in Redis.
    async setNx(batch) {
      const results: boolean[] = [];
      for (const { key, value, ttlSeconds } of batch) {
        results.push(
          await op(() => {
            if (live(key)) return false;
            put(key, value, ttlSeconds);
            return true;
          }),
        );
      }
      return results;
    },
    set: (key, value, ttlSeconds) =>
      op(() => {
        put(key, value, ttlSeconds);
      }),
    getMany: (keys) =>
      op(() =>
        keys.map((key) => {
          const entry = live(key);
          return entry ? (JSON.parse(entry.json) as unknown) : null;
        }),
      ),
    deleteIfEquals: (key, value) =>
      op(() => live(key)?.json === JSON.stringify(value) && entries.delete(key)),
    delete: (key) =>
      op(() => {
        entries.delete(key);
      }),
    schedule: (name, member, at) =>
      op(() => {
        index(name).set(member, at);
      }),
    due: (name, until, limit) =>
      op(() =>
        [...index(name)]
          .filter(([, at]) => at <= until)
          .sort((a, b) => a[1] - b[1])
          .slice(0, limit)
          .map(([member]) => member),
      ),
    unschedule: (name, member) => op(() => index(name).delete(member)),
  };

  return { store, keys: () => [...entries.keys()].filter((key) => live(key)) };
}
