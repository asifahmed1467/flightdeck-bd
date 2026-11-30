/** Production wiring of the realtime token route. */
import { createBreaker } from '../resilience';
import { redisRateLimitStore } from '../security/rate-limit';
import { createSoftLimit } from '../security/soft-limit';
import { createTokenHandler } from './token';

export const realtimeTokenRoute = createTokenHandler({
  limit: createSoftLimit(redisRateLimitStore, createBreaker()),
});
