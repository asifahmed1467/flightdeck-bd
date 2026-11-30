/** Production wiring: Neon, Upstash and Ably, each created on first use. */
import { getDb } from '../db/client';
import { createPublisher } from '../realtime/publisher';
import { redisRateLimitStore } from '../security/rate-limit';
import { createReleaseHoldsHandler } from './cron';
import { createHoldHandlers } from './handlers';
import { redisHoldStore } from './store';

const publisher = createPublisher();

export const holdApi = createHoldHandlers({
  db: getDb,
  store: redisHoldStore,
  rateLimit: redisRateLimitStore,
  publisher,
});

export const releaseHoldsCron = createReleaseHoldsHandler({
  db: getDb,
  store: redisHoldStore,
  publisher,
  now: () => new Date(),
});
