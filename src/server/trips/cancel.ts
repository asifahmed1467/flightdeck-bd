/**
 * Cancelling a paid booking under its fare rules. The booking row is locked, the refund amount is
 * recomputed and must equal what the user accepted, the seats are freed, and any money owed is
 * recorded for manual review.
 */
import { eq } from 'drizzle-orm';

import { cancelTerms } from '../../config/fare-rules';
import { isBookable } from '../../config/search-results';
import type { CancelQuote, Refund } from '../../contracts/trips';
import { audit } from '../audit';
import type { BookingSeatDeps } from '../bookings/expire';
import { assertTransition } from '../bookings/state';
import { type BookingRow, loadPassengers } from '../bookings/view';
import { onDb } from '../db/guard';
import { bookings, flights, seatAssignments } from '../db/schema';
import type { Database } from '../db/types';
import { AppError } from '../errors';
import { loadSoldSeats } from '../search/repository';
import { loadFareRules, requestRefund, supersedePendingChanges } from './data';

/** The terms as of now, or the reason this booking cannot be cancelled. */
async function termsOf(db: Database, row: BookingRow, now: Date) {
  if (row.status !== 'CONFIRMED') throw new AppError('INVALID_STATE');
  const [flight] = await db.select().from(flights).where(eq(flights.id, row.flightId));
  if (!flight) throw new AppError('NOT_FOUND');
  const flightCancelled = flight.status === 'CANCELLED';
  const open = isBookable({ depAt: flight.depAt.toISOString(), status: flight.status }, now);
  if (!flightCancelled && !open) throw new AppError('FLIGHT_DEPARTED');
  const travellers = await loadPassengers(db, row.id);
  const terms = cancelTerms({
    rules: await loadFareRules(db),
    travellers,
    totalPoisha: row.totalPoisha,
    flightCancelled,
  });
  if (!terms) throw new AppError('INVALID_STATE', { details: { reason: 'CONTACT_SUPPORT' } });
  return { terms, seatNos: travellers.flatMap((p) => p.seatNo ?? []) };
}

export async function quoteCancel(deps: BookingSeatDeps, row: BookingRow): Promise<CancelQuote> {
  const { terms } = await onDb(() => termsOf(deps.db(), row, deps.now()));
  return { pnr: row.pnr, ...terms };
}

export type CancelRequest = { bookingId: string; userId: string; expectedRefundPoisha: number };

export async function cancelConfirmed(
  deps: BookingSeatDeps,
  { bookingId, userId, expectedRefundPoisha }: CancelRequest,
): Promise<Refund | null> {
  const done = await onDb(() =>
    deps.db().transaction(async (tx) => {
      const now = deps.now();
      const [row] = await tx.select().from(bookings).where(eq(bookings.id, bookingId)).for('update');
      if (!row || row.userId !== userId) throw new AppError('NOT_FOUND');
      const { terms, seatNos } = await termsOf(tx, row, now);
      if (terms.refundPoisha !== expectedRefundPoisha) {
        throw new AppError('INVALID_STATE', { details: { reason: 'QUOTE_CHANGED' } });
      }
      assertTransition(row.status, 'CANCELLED');
      await tx.update(bookings).set({ status: 'CANCELLED', updatedAt: now }).where(eq(bookings.id, row.id));
      await tx.delete(seatAssignments).where(eq(seatAssignments.bookingId, row.id));
      await supersedePendingChanges(tx, row.id);
      const refund = await requestRefund(tx, {
        bookingId: row.id,
        amountPoisha: terms.refundPoisha,
        reason: terms.flightCancelled ? 'FLIGHT_CANCELLED' : 'CANCELLATION',
        createdAt: now,
      });
      await audit(tx, {
        actor: `user:${userId}`,
        action: 'booking.cancelled',
        entity: 'booking',
        entityId: row.id,
        data: { from: 'CONFIRMED', ...terms },
      });
      return { refund, flightId: row.flightId, holdId: row.holdId, seatNos };
    }),
  );
  await announceReleased(deps, done.flightId, done.seatNos, done.holdId);
  return done.refund;
}

/** Best effort: tells open seat maps about seats that really are free. */
export async function announceReleased(
  deps: BookingSeatDeps,
  flightId: string,
  seatNos: string[],
  holdId: string,
): Promise<void> {
  try {
    const sold = new Set(await loadSoldSeats(deps.db(), flightId, seatNos));
    const free = seatNos.filter((seatNo) => !sold.has(seatNo));
    await deps.publisher.publish({ name: 'seat.released', flightId, seatNos: free, holdId });
  } catch (error) {
    console.warn('[trips] release not announced', error);
  }
}
