import { and, eq } from 'drizzle-orm';

import { PnrSchema } from '../../contracts/common';
import { onDb } from '../db/guard';
import { bookings } from '../db/schema';
import { AppError } from '../errors';
import { type BookingSeatDeps, expireOverdueBookings } from './expire';
import type { BookingRow } from './view';

export type PnrContext = { params: Promise<{ pnr: string }> };

/**
 * The user's booking by PNR, after expiring it if its payment time is up. Someone else's PNR
 * answers NOT_FOUND, exactly like an unknown one.
 */
export async function findOwnBooking(
  deps: BookingSeatDeps,
  userId: string,
  pnr: unknown,
): Promise<BookingRow> {
  const parsed = PnrSchema.safeParse(pnr);
  if (!parsed.success) throw new AppError('NOT_FOUND');
  const read = () =>
    onDb(async () =>
      deps
        .db()
        .select()
        .from(bookings)
        .where(and(eq(bookings.pnr, parsed.data), eq(bookings.userId, userId))),
    );
  const [row] = await read();
  if (!row) throw new AppError('NOT_FOUND');
  if (!(await onDb(() => expireOverdueBookings(deps, { bookingId: row.id }, 1)))) return row;
  const [expired] = await read();
  return expired ?? row;
}
