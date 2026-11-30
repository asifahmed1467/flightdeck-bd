/**
 * GET /api/fleet and /api/routes (contracts/flight.ts). Static catalogue from src/config, so the
 * Fleet and Routes tabs work without a database.
 */
import { AIRCRAFT_TYPES, FLEET } from '../../config/fleet';
import { ROUTES } from '../../config/network';
import { FleetResponseSchema, RoutesResponseSchema } from '../../contracts/flight';
import { clientIp, type RateLimitStore, type RateRule } from '../security/rate-limit';
import { softLimiter } from '../security/soft-limit';
import { withApi } from '../with-api';

export const CATALOGUE_RATE_RULE: RateRule = { name: 'catalogue-ip', limit: 120, windowSeconds: 60 };

/** Changes only with a deployment. */
const CACHE = { 'cache-control': 'public, max-age=300, stale-while-revalidate=3600' };

export function createCatalogueHandlers({ rateLimit }: { rateLimit: RateLimitStore }) {
  const limit = softLimiter(rateLimit);
  const serve = (body: () => unknown) =>
    withApi(async (req) => {
      await limit(CATALOGUE_RATE_RULE, clientIp(req));
      return Response.json(body(), { headers: CACHE });
    });
  return {
    fleet: serve(() => FleetResponseSchema.parse({ types: AIRCRAFT_TYPES, aircraft: FLEET })),
    routes: serve(() => RoutesResponseSchema.parse({ routes: ROUTES })),
  };
}
