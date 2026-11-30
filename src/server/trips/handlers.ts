/** Trips, cancel and change routes (contracts/trips.ts). Owner only. */
import { eq } from 'drizzle-orm';

import {
  CancelBookingRequestSchema,
  CancelQuoteSchema,
  CancelResultSchema,
  ChangeBookingRequestSchema,
  ChangeQuoteRequestSchema,
  ChangeQuoteSchema,
  ChangeResultSchema,
  TripsResponseSchema,
} from '../../contracts/trips';
import { requireUser } from '../auth/session';
import { expireOverdueBookings } from '../bookings/expire';
import type { BookingDeps } from '../bookings/handlers';
import { findOwnBooking, type PnrContext } from '../bookings/lookup';
import { toBookings } from '../bookings/view';
import { onDb } from '../db/guard';
import { bookings } from '../db/schema';
import { guarded } from '../holds/store';
import { readJson } from '../request';
import { enforceRateLimit, type RateRule } from '../security/rate-limit';
import { softLimiter } from '../security/soft-limit';
import { withApi } from '../with-api';
import { cancelConfirmed, quoteCancel } from './cancel';
import { changeBooking, quoteChange } from './change';
import { listTrips } from './list';

export const TRIP_RATE_RULES = {
  list: { name: 'trips-user', limit: 120, windowSeconds: 60 },
  quote: { name: 'trip-quote-user', limit: 30, windowSeconds: 60 },
  write: { name: 'trip-write-user', limit: 10, windowSeconds: 60 },
} as const satisfies Record<string, RateRule>;

const EXPIRE_LIMIT = 50;

const reply = (body: unknown) => Response.json(body, { headers: { 'cache-control': 'no-store' } });

export function createTripHandlers(input: BookingDeps) {
  const deps = { ...input, now: input.now ?? (() => new Date()), store: guarded(input.store) };
  const userFor = (req: Request) => onDb(() => requireUser(deps.db, req, deps.now()));
  // The list stays open without Redis; quotes and writes fail closed.
  const softLimit = softLimiter(deps.rateLimit);

  async function own(req: Request, context: PnrContext, rule: RateRule) {
    const user = await userFor(req);
    await enforceRateLimit(deps.rateLimit, rule, user.id);
    return findOwnBooking(deps, user.id, (await context.params).pnr);
  }

  /** The booking as it is now, after a write. */
  async function current(bookingId: string) {
    const [booking] = await onDb(async () => {
      const rows = await deps.db().select().from(bookings).where(eq(bookings.id, bookingId));
      return toBookings(deps.db(), rows, deps.documentKey);
    });
    return booking;
  }

  return {
    list: withApi(async (req) => {
      const user = await userFor(req);
      await softLimit(TRIP_RATE_RULES.list, user.id);
      await onDb(() => expireOverdueBookings(deps, { userId: user.id }, EXPIRE_LIMIT));
      const trips = await onDb(() => listTrips(deps.db(), user.id, deps.documentKey, deps.now()));
      return reply(TripsResponseSchema.parse(trips));
    }),

    cancelQuote: withApi<PnrContext>(async (req, context) => {
      const row = await own(req, context, TRIP_RATE_RULES.quote);
      return reply(CancelQuoteSchema.parse(await quoteCancel(deps, row)));
    }),

    cancel: withApi<PnrContext>(async (req, context) => {
      const row = await own(req, context, TRIP_RATE_RULES.write);
      const body = CancelBookingRequestSchema.parse(await readJson(req));
      const refund = await cancelConfirmed(deps, { bookingId: row.id, userId: row.userId, ...body });
      return reply(CancelResultSchema.parse({ booking: await current(row.id), refund }));
    }),

    changeQuote: withApi<PnrContext>(async (req, context) => {
      const row = await own(req, context, TRIP_RATE_RULES.quote);
      const body = ChangeQuoteRequestSchema.parse(await readJson(req));
      return reply(ChangeQuoteSchema.parse(await quoteChange(deps, row, body)));
    }),

    change: withApi<PnrContext>(async (req, context) => {
      const row = await own(req, context, TRIP_RATE_RULES.write);
      const body = ChangeBookingRequestSchema.parse(await readJson(req));
      const outcome = await changeBooking(deps, row, body);
      return reply(ChangeResultSchema.parse({ ...outcome, booking: await current(row.id) }));
    }),
  };
}
