import { redisRateLimitStore } from '../security/rate-limit';
import { createCatalogueHandlers } from './handlers';

export const catalogueApi = createCatalogueHandlers({ rateLimit: redisRateLimitStore });
