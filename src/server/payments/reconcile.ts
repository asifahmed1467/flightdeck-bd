/**
 * GET /api/cron/reconcile-payments: asks the gateway about attempts older than 15 minutes that
 * never settled (closed tab, lost IPN), including recently "failed" ones, because failure reports
 * are not authenticated. Then expires unpaid bookings.
 */
import { and, asc, eq, gte, inArray, lte, type SQL } from 'drizzle-orm';

import { expireOverdueBookings } from '../bookings/expire';
import { onDb } from '../db/guard';
import { payments } from '../db/schema';
import { captureException } from '../observability';
import { assertCron, type CronSecret, envCronSecret } from '../security/cron-auth';
import { withApi } from '../with-api';
import type { NotificationDeps } from './notification';
import { settlePayment } from './settle';
import { markUnpaid } from './unpaid';

export const STALE_AFTER_MS = 15 * 60_000;
/** An attempt the gateway still knows nothing final about after this long has failed. */
export const GIVE_UP_AFTER_MS = 24 * 60 * 60_000;
const BATCH = 50;
/** No new gateway call starts after this, to finish within the function's time limit. */
const BUDGET_MS = 40_000;

type Attempt = typeof payments.$inferSelect;

async function reconcileOne(deps: NotificationDeps, attempt: Attempt): Promise<string> {
  const found = await deps.provider.findByTranId(attempt.tranId);
  const paid = found.find((t) => t.status === 'VALID' && t.valId);
  if (paid?.valId) {
    const verified = await deps.provider.validate(paid.valId);
    if (verified.tranId !== attempt.tranId) return 'unchanged';
    return (await settlePayment(deps, { ...verified, valId: paid.valId })).outcome;
  }
  if (attempt.status !== 'INITIATED') return 'unchanged';
  const cancelled = found.some((t) => t.status === 'CANCELLED');
  const failed = found.some((t) => t.status === 'FAILED');
  const abandoned = deps.now().getTime() - attempt.createdAt.getTime() >= GIVE_UP_AFTER_MS;
  if (!cancelled && !failed && !abandoned) return 'unchanged';
  await markUnpaid(deps.db(), attempt.tranId, cancelled ? 'CANCELLED' : 'FAILED');
  return 'unpaid';
}

export function createReconcileHandler(deps: NotificationDeps, cronSecret: CronSecret = envCronSecret) {
  return withApi(
    async (req) => {
      assertCron(req, cronSecret);
      const now = deps.now().getTime();
      const stale = new Date(now - STALE_AFTER_MS);
      const select = (where: SQL | undefined) =>
        onDb(async () =>
          deps.db().select().from(payments).where(where).orderBy(asc(payments.createdAt)).limit(BATCH),
        );
      const open = await select(and(eq(payments.status, 'INITIATED'), lte(payments.createdAt, stale)));
      const closed = await select(
        and(
          inArray(payments.status, ['FAILED', 'CANCELLED']),
          lte(payments.createdAt, stale),
          gte(payments.createdAt, new Date(now - GIVE_UP_AFTER_MS)),
        ),
      );

      const counts: Record<string, number> = {};
      const started = Date.now();
      for (const attempt of [...open, ...closed]) {
        if (Date.now() - started > BUDGET_MS) break;
        const outcome = await reconcileOne(deps, attempt).catch((error: unknown) => {
          console.error(`[reconcile] payment ${attempt.id} failed`, error);
          captureException(error, { tags: { cron: 'reconcile-payments' } });
          return 'error';
        });
        counts[outcome] = (counts[outcome] ?? 0) + 1;
      }
      const expiredBookings = await onDb(() => expireOverdueBookings(deps, {}, 200));
      return Response.json({ counts, expiredBookings }, { headers: { 'cache-control': 'no-store' } });
    },
    // A bearer token, not a cookie, authorises this call.
    { csrf: false },
  );
}
