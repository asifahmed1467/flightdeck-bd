/** Production wiring for boarding passes. */
import { env } from '../../env';
import { getDb } from '../db/client';
import { redisHoldStore } from '../holds/store';
import { createPublisher } from '../realtime/publisher';
import { redisRateLimitStore } from '../security/rate-limit';
import { createBoardingPassHandlers } from './handlers';

export const boardingPassApi = createBoardingPassHandlers({
  db: getDb,
  store: redisHoldStore,
  publisher: createPublisher(),
  rateLimit: redisRateLimitStore,
  qrSecret: () => env.get('security').QR_SIGNING_SECRET,
});
