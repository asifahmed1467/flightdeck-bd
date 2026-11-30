/** Production wiring: Neon and Upstash, both created on first use. */
import { redisCacheStore } from '../cache';
import { getDb } from '../db/client';
import { redisHoldStore } from '../holds/store';
import { redisRateLimitStore } from '../security/rate-limit';
import { createSearchHandlers } from './handlers';

export const searchApi = createSearchHandlers({
  db: getDb,
  cache: redisCacheStore,
  rateLimit: redisRateLimitStore,
  holds: redisHoldStore,
});
