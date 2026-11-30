/**
 * The only way money confirms a booking. Callers pass a transaction fetched from the gateway
 * itself. One database transaction, with the booking row locked, either confirms the booking or
 * flags the payment for review (refund). Safe to call any number of times.
 */
import { eq } from 'drizzle-orm';

import { isBookable } from '../../config/search-results';
import { audit } from '../audit';
import { type BookingSeatDeps, expireOverdueBookings } from '../bookings/expire';
import { assertTransition } from '../bookings/state';
import { uniqueViolation } from '../db/guard';
import { bookings, flights, passengers, payments, seatAssignments } from '../db/schema';
import { freeSlot, lockSeats, unlockSeats } from '../holds/locks';
import type { GatewayTransaction } from './provider';

export type ReviewReason =
  | 'AMOUNT_MISMATCH'
  /** The gateway marked it risky. */
  | 'RISK'
  /** The booking was already paid by another transaction: refund this one. */
  | 'DUPLICATE_PAYMENT'
  /** Paid too late to deliver (cancelled, departed, or the seats are gone): refund. */
  | 'REFUND_REQUIRED';

export type Settlement =
  | { outcome: 'confirmed' }
  | { outcome: 'review'; reason: ReviewReason }
  /** Already settled, or nothing to settle. */
  | { outcome: 'duplicate' }
  | { outcome: 'ignored' };

export type SettleDeps = BookingSeatDeps & {
  /** Sends the confirmation; must not throw. */
  notify: (bookingId: string) => Promise<void>;
};

const SETTLED: ReadonlySet<string> = new Set(['VALIDATED', 'REVIEW', 'REFUNDED']);

type Confirmed = { bookingId: string; holdId: string; userId: string; flightId: string; seatNos: string[] };
type SeatClaim = { holdId: string; flightId: string; seatNos: string[] };
type Result = { settlement: Settlement; confirmed?: Confirmed };

export async function settlePayment(deps: SettleDeps, txn: GatewayTransaction): Promise<Settlement> {
  const { tranId } = txn;
  if (txn.status !== 'VALID' || !tranId) return { outcome: 'ignored' };
  const [found] = await deps
    .db()
    .select({ paymentId: payments.id, bookingId: payments.bookingId, flightId: bookings.flightId })
    .from(payments)
    .innerJoin(bookings, eq(payments.bookingId, bookings.id))
    .where(eq(payments.tranId, tranId));
  if (!found) return { outcome: 'ignored' };
  // Stale bookings must not keep a late payer's seats occupied.
  await expireOverdueBookings(deps, { flightId: found.flightId }, 20);

  /** Seats locked to revive an expired booking: unlocked if that does not go through. */
  let claimed: SeatClaim | undefined;

  const run = (forced?: ReviewReason) =>
    deps.db().transaction(async (tx): Promise<Result> => {
      const now = deps.now();
      const [booking] = await tx
        .select()
        .from(bookings)
        .where(eq(bookings.id, found.bookingId))
        .for('update');
      const [payment] = await tx
        .select()
        .from(payments)
        .where(eq(payments.id, found.paymentId))
        .for('update');
      if (!booking || !payment) return { settlement: { outcome: 'ignored' } };
      if (SETTLED.has(payment.status)) return { settlement: { outcome: 'duplicate' } };
      const [flight] = await tx.select().from(flights).where(eq(flights.id, booking.flightId));
      const travellers = await tx.select().from(passengers).where(eq(passengers.bookingId, booking.id));
      const seated = travellers.flatMap((p) => (p.seatNo ? [{ passengerId: p.id, seatNo: p.seatNo }] : []));
      const seatNos = seated.map((s) => s.seatNo);

      const gateway = {
        ...payment.raw,
        bankTranId: txn.bankTranId,
        paidPoisha: txn.amountPoisha,
        paidCurrency: txn.currency,
      };
      const review = async (reason: ReviewReason): Promise<Result> => {
        await tx
          .update(payments)
          .set({ status: 'REVIEW', valId: txn.valId, raw: { ...gateway, reason } })
          .where(eq(payments.id, payment.id));
        await audit(tx, {
          actor: 'system',
          action: 'payment.review',
          entity: 'payment',
          entityId: payment.id,
          data: { reason, bookingId: booking.id, bookingStatus: booking.status },
        });
        return { settlement: { outcome: 'review', reason } };
      };

      const exact =
        txn.currency === 'BDT' &&
        txn.amountPoisha === payment.amountPoisha &&
        txn.amountPoisha === booking.totalPoisha;
      if (!exact) return review('AMOUNT_MISMATCH');
      if (forced) return review(forced);
      if (txn.risky) return review('RISK');
      if (booking.status === 'CONFIRMED') return review('DUPLICATE_PAYMENT');
      if (booking.status === 'CANCELLED') return review('REFUND_REQUIRED');
      const sellable =
        flight && isBookable({ depAt: flight.depAt.toISOString(), status: flight.status }, now);
      if (!sellable) return review('REFUND_REQUIRED');

      let status = booking.status;
      const latePayment = status === 'EXPIRED';
      if (latePayment) {
        // Hold the seats again, then take them in the database.
        claimed = { holdId: booking.holdId, flightId: booking.flightId, seatNos };
        const refused = await lockSeats(deps.store, booking.holdId, claimed);
        if (refused.length > 0) return review('REFUND_REQUIRED');
        await tx
          .insert(seatAssignments)
          .values(seated.map((s) => ({ ...s, bookingId: booking.id, flightId: booking.flightId })));
      }
      if (status !== 'PENDING_PAYMENT') {
        assertTransition(status, 'PENDING_PAYMENT', { latePayment });
        status = 'PENDING_PAYMENT';
      }
      assertTransition(status, 'CONFIRMED');
      await tx
        .update(bookings)
        .set({ status: 'CONFIRMED', payBy: null, updatedAt: now })
        .where(eq(bookings.id, booking.id));
      await tx
        .update(payments)
        .set({ status: 'VALIDATED', valId: txn.valId, raw: gateway })
        .where(eq(payments.id, payment.id));
      await audit(tx, {
        actor: 'system',
        action: 'booking.confirmed',
        entity: 'booking',
        entityId: booking.id,
        data: { paymentId: payment.id, latePayment },
      });
      const { id: bookingId, holdId, userId, flightId } = booking;
      return {
        settlement: { outcome: 'confirmed' },
        confirmed: { bookingId, holdId, userId, flightId, seatNos },
      };
    });

  let result: Result;
  try {
    result = await run();
  } catch (error) {
    // UNIQUE(flight_id, seat_no): someone else owns a seat now.
    if (!uniqueViolation(error)?.includes('seat_assignments')) throw error;
    result = await run('REFUND_REQUIRED');
  }

  if (result.confirmed) await afterConfirmation(deps, result.confirmed);
  else if (claimed) await unlockSeats(deps.store, claimed.holdId, claimed).catch(() => undefined);
  return result.settlement;
}

/** The database guards the seats now: drop the locks, announce the sale, send the email. */
async function afterConfirmation(deps: SettleDeps, done: Confirmed): Promise<void> {
  const { holdId, flightId, seatNos, userId, bookingId } = done;
  try {
    await unlockSeats(deps.store, holdId, { flightId, seatNos });
    await freeSlot(deps.store, userId, holdId);
  } catch (error) {
    console.warn('[payments] seat locks not released; they expire by TTL', error);
  }
  await deps.publisher.publish({ name: 'seat.booked', flightId, seatNos, holdId });
  await deps.notify(bookingId);
}
