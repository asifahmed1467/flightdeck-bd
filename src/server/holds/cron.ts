/**
 * GET /api/cron/release-holds (Vercel Cron, `Authorization: Bearer <CRON_SECRET>`). Without a
 * configured secret nobody is authorised. Expiring unpaid bookings joins this job in Phase 4.
 */
import { createHash, timingSafeEqual } from 'node:crypto';

import { env } from '../../env';
import { AppError } from '../errors';
import { withApi } from '../with-api';
import { type SweepDeps, sweepExpiredHolds } from './sweep';

const BATCH = 100;
const MAX_BATCHES = 20;

const digest = (value: string) => createHash('sha256').update(value).digest();

export function createReleaseHoldsHandler(
  deps: SweepDeps,
  cronSecret: () => string | undefined = () => env.find('cron')?.CRON_SECRET,
) {
  return withApi(
    async (req) => {
      const secret = cronSecret();
      const given = req.headers.get('authorization') ?? '';
      if (!secret || !timingSafeEqual(digest(given), digest(`Bearer ${secret}`))) {
        throw new AppError('UNAUTHORIZED');
      }
      let released = 0;
      for (let batch = 0; batch < MAX_BATCHES; batch += 1) {
        const cleared = await sweepExpiredHolds(deps, BATCH);
        released += cleared;
        if (cleared < BATCH) break;
      }
      return Response.json({ released }, { headers: { 'cache-control': 'no-store' } });
    },
    // A bearer token, not a cookie, authorises this call.
    { csrf: false },
  );
}
