/** Production wiring: Neon and Upstash, both created on first use. */
import { getDb } from '../db/client';
import { redisRateLimitStore } from '../security/rate-limit';
import { createAuthHandlers } from './handlers';

export const authApi = createAuthHandlers({ db: getDb, rateLimit: redisRateLimitStore });
