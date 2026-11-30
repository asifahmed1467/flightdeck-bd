/** Booking routes (contracts/booking.ts). Every booking is visible to its owner only. */
import { desc, eq } from 'drizzle-orm';

import { BookingSchema, BookingsResponseSchema, CreateBookingRequestSchema } from '../../contracts/booking';
import { IDEMPOTENCY_KEY_HEADER, IdempotencyKeySchema } from '../../contracts/common';
import { requireUser } from '../auth/session';
import { onDb } from '../db/guard';
import { bookings } from '../db/schema';
import { AppError } from '../errors';
import { guarded } from '../holds/store';
import { readJson } from '../request';
import { enforceRateLimit, type RateLimitStore, type RateRule } from '../security/rate-limit';
import { softLimiter } from '../security/soft-limit';
import { withApi } from '../with-api';
import { type CreateDeps, createBooking } from './create';
import { closeBooking, expireOverdueBookings } from './expire';
import { findOwnBooking, type PnrContext } from './lookup';
import { type BookingRow, toBookings } from './view';

export const BOOKING_RATE_RULE: RateRule = { name: 'bookings-user', limit: 10, windowSeconds: 60 };
export const BOOKING_READ_RATE_RULE: RateRule = { name: 'bookings-read-user', limit: 120, windowSeconds: 60 };
export const BOOKING_CANCEL_RATE_RULE: RateRule = {
  name: 'bookings-cancel-user',
  limit: 10,
  windowSeconds: 60,
};
const LIST_LIMIT = 50;

export type BookingDeps = Omit<CreateDeps, 'now'> & { rateLimit: RateLimitStore; now?: () => Date };

const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

export function createBookingHandlers(input: BookingDeps) {
  const deps = { ...input, now: input.now ?? (() => new Date()), store: guarded(input.store) };
  const userFor = (req: Request) => onDb(() => requireUser(deps.db, req, deps.now()));

  // Reads stay open without Redis; writes fail closed.
  const softLimit = softLimiter(deps.rateLimit);

  async function one(row: BookingRow) {
    const [booking] = await onDb(() => toBookings(deps.db(), [row], deps.documentKey));
    return BookingSchema.parse(booking);
  }

  return {
    create: withApi(async (req) => {
      const user = await userFor(req);
      await enforceRateLimit(deps.rateLimit, BOOKING_RATE_RULE, user.id);
      const idempotencyKey = IdempotencyKeySchema.parse(req.headers.get(IDEMPOTENCY_KEY_HEADER) ?? '');
      const body = CreateBookingRequestSchema.parse(await readJson(req));
      const { row, replayed } = await createBooking(deps, { userId: user.id, idempotencyKey, input: body });
      return reply(await one(row), replayed ? 200 : 201);
    }),

    list: withApi(async (req) => {
      const user = await userFor(req);
      await softLimit(BOOKING_READ_RATE_RULE, user.id);
      await onDb(() => expireOverdueBookings(deps, { userId: user.id }, LIST_LIMIT));
      const found = await onDb(async () => {
        const rows = await deps
          .db()
          .select()
          .from(bookings)
          .where(eq(bookings.userId, user.id))
          .orderBy(desc(bookings.createdAt))
          .limit(LIST_LIMIT);
        return toBookings(deps.db(), rows, deps.documentKey);
      });
      return reply(BookingsResponseSchema.parse({ bookings: found }));
    }),

    get: withApi<PnrContext>(async (req, context) => {
      const user = await userFor(req);
      await softLimit(BOOKING_READ_RATE_RULE, user.id);
      return reply(await one(await findOwnBooking(deps, user.id, (await context.params).pnr)));
    }),

    /** Unpaid bookings only; paid ones are cancelled under fare rules (server/trips). */
    cancel: withApi<PnrContext>(async (req, context) => {
      const user = await userFor(req);
      await enforceRateLimit(deps.rateLimit, BOOKING_CANCEL_RATE_RULE, user.id);
      const pnr = (await context.params).pnr;
      const row = await findOwnBooking(deps, user.id, pnr);
      const closed = await onDb(() =>
        closeBooking(deps, { bookingId: row.id, to: 'CANCELLED', actor: `user:${user.id}` }),
      );
      if (!closed) throw new AppError('INVALID_STATE');
      return reply(await one(await findOwnBooking(deps, user.id, pnr)));
    }),
  };
}
