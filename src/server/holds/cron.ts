/**
 * GET /api/cron/release-holds (Vercel Cron, `Authorization: Bearer <CRON_SECRET>`): expires
 * unpaid bookings and clears expired holds.
 */
import { assertCron, type CronSecret, envCronSecret } from '../security/cron-auth';
import { withApi } from '../with-api';
import { type ExpireBookings, type SweepDeps, sweepExpiredHolds } from './sweep';

const BATCH = 100;
const MAX_BATCHES = 20;

export function createReleaseHoldsHandler(
  deps: SweepDeps & { expireBookings?: ExpireBookings },
  cronSecret: CronSecret = envCronSecret,
) {
  return withApi(
    async (req) => {
      assertCron(req, cronSecret);
      // Bookings own their seats: the hold sweep below does not cover them.
      const expiredBookings = await deps.expireBookings?.({}, BATCH * MAX_BATCHES);
      let released = 0;
      for (let batch = 0; batch < MAX_BATCHES; batch += 1) {
        const cleared = await sweepExpiredHolds(deps, BATCH);
        released += cleared;
        if (cleared < BATCH) break;
      }
      const body = { released, ...(expiredBookings === undefined ? {} : { expiredBookings }) };
      return Response.json(body, { headers: { 'cache-control': 'no-store' } });
    },
    // A bearer token, not a cookie, authorises this call.
    { csrf: false },
  );
}
