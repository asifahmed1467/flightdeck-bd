/** Production wiring for trips: the same services as bookings. */
import { env } from '../../env';
import { getDb } from '../db/client';
import { redisHoldStore } from '../holds/store';
import { createPublisher } from '../realtime/publisher';
import { redisRateLimitStore } from '../security/rate-limit';
import { createTripHandlers } from './handlers';

export const tripApi = createTripHandlers({
  db: getDb,
  store: redisHoldStore,
  publisher: createPublisher(),
  rateLimit: redisRateLimitStore,
  documentKey: () => env.get('security').DOC_ENCRYPTION_KEY,
});
