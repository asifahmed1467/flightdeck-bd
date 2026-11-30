/** Production wiring for profiles. */
import { env } from '../../env';
import { getDb } from '../db/client';
import { redisRateLimitStore } from '../security/rate-limit';
import { createProfileHandlers } from './handlers';

export const profileApi = createProfileHandlers({
  db: getDb,
  rateLimit: redisRateLimitStore,
  documentKey: () => env.get('security').DOC_ENCRYPTION_KEY,
});
