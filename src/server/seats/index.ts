/** Production wiring: Neon and Upstash, both created on first use. */
import { expireOverdue } from '../bookings/production';
import { redisCacheStore } from '../cache';
import { getDb } from '../db/client';
import { redisHoldStore } from '../holds/store';
import { redisRateLimitStore } from '../security/rate-limit';
import { createFlightHandlers } from './handlers';

export const flightApi = createFlightHandlers({
  db: getDb,
  cache: redisCacheStore,
  rateLimit: redisRateLimitStore,
  holds: redisHoldStore,
  expireBookings: expireOverdue,
});
