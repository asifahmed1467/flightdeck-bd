/** Production wiring for bookings: Neon, Upstash and Ably, each created on first use. */
import { env } from '../../env';
import { getDb } from '../db/client';
import { redisHoldStore } from '../holds/store';
import { createPublisher } from '../realtime/publisher';
import { redisRateLimitStore } from '../security/rate-limit';
import { createBookingHandlers } from './handlers';

export const bookingApi = createBookingHandlers({
  db: getDb,
  store: redisHoldStore,
  publisher: createPublisher(),
  rateLimit: redisRateLimitStore,
  documentKey: () => env.get('security').DOC_ENCRYPTION_KEY,
});
