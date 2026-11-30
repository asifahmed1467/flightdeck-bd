/**
 * Moving a paid booking to another flight on the same route, onto seats the user holds there.
 * With nothing to pay the change applies at once, in one transaction where
 * UNIQUE(flight_id, seat_no) stays the final guard. With money due, it is only recorded for
 * manual review and the booking stays as it was. `holdId` makes the request idempotent.
 */
import { and, eq } from 'drizzle-orm';
import type { z } from 'zod';

import { changeTerms } from '../../config/fare-rules';
import { applyPromo, promoCodeOf } from '../../config/promo';
import { isBookable } from '../../config/search-results';
import type {
  ChangeBookingRequestSchema,
  ChangeQuote,
  ChangeQuoteRequestSchema,
  Refund,
} from '../../contracts/trips';
import { audit } from '../audit';
import { findActiveHold, retireHold } from '../bookings/active-hold';
import { type BookingSeatDeps, expireOverdueBookings } from '../bookings/expire';
import { priceTravellers } from '../bookings/price';
import { type BookingRow, loadPassengers } from '../bookings/view';
import { onDb, uniqueViolation } from '../db/guard';
import { bookingChanges, bookings, passengers, seatAssignments } from '../db/schema';
import { AppError, isAppError } from '../errors';
import { freeSlot, seatNosOf, unlockSeats } from '../holds/locks';
import { loadFlight, loadSoldSeats } from '../search/repository';
import { seatsOf } from '../seats/view';
import { announceReleased } from './cancel';
import { loadFareRules, requestRefund, supersedePendingChanges } from './data';

type QuoteInput = z.output<typeof ChangeQuoteRequestSchema>;
type ChangeInput = z.output<typeof ChangeBookingRequestSchema>;

const invalid = (path: string) =>
  new AppError('VALIDATION', {
    details: { issues: [{ path, code: 'custom', rule: 'seat.seatNo.invalid' }] },
  });

/** Everything about the proposed change, priced by the server. Changes nothing of this booking. */
async function plan(deps: BookingSeatDeps, row: BookingRow, input: QuoteInput) {
  if (row.status !== 'CONFIRMED') throw new AppError('INVALID_STATE');
  const now = deps.now();
  const hold = await findActiveHold(deps.store, input.holdId, row.userId, now);
  if (!hold) throw new AppError('HOLD_EXPIRED');
  if (hold.flightId === row.flightId) throw invalid('holdId');

  await onDb(() => expireOverdueBookings(deps, { flightId: hold.flightId }, 20));
  const [from, to, travellers, rules] = await onDb(() =>
    Promise.all([
      loadFlight(deps.db(), row.flightId),
      loadFlight(deps.db(), hold.flightId),
      loadPassengers(deps.db(), row.id),
      loadFareRules(deps.db()),
    ]),
  );
  if (!from || !to) throw new AppError('NOT_FOUND');
  const flightCancelled = from.record.status === 'CANCELLED';
  if (!flightCancelled && !isBookable(from.record, now)) throw new AppError('FLIGHT_DEPARTED');
  if (to.record.status === 'CANCELLED') throw new AppError('INVALID_STATE');
  if (!isBookable(to.record, now)) throw new AppError('FLIGHT_DEPARTED');
  const sameRoute =
    from.record.origin.iata === to.record.origin.iata &&
    from.record.destination.iata === to.record.destination.iata;
  if (!sameRoute) throw new AppError('INVALID_STATE', { details: { reason: 'DIFFERENT_ROUTE' } });

  // Seated passengers take exactly the held seats, one each; lap infants take none.
  const seated = travellers.filter((p) => p.seatNo);
  const chosen = new Map(input.seats.map((s) => [s.passengerId, s.seatNo]));
  const held = new Set(seatNosOf(hold));
  const matches =
    input.seats.length === seated.length &&
    chosen.size === seated.length &&
    held.size === seated.length &&
    new Set(chosen.values()).size === seated.length &&
    seated.every((p) => held.has(chosen.get(p.id) ?? ''));
  if (!matches) throw invalid('seats');

  const classes = new Map(seatsOf(to, now).map((s) => [s.seatNo, s.classCode]));
  const moved = travellers.map((p) => {
    const seatNo = chosen.get(p.id) ?? null;
    return { id: p.id, seatNo, classCode: (seatNo ? classes.get(seatNo) : undefined) ?? p.classCode };
  });
  const priced = priceTravellers(to, now, moved);
  const { fares } = priced;
  // A promo used at booking still applies to the new flight's price.
  const price = applyPromo(priced.price, promoCodeOf(row.priceLines));
  const terms = changeTerms({
    rules,
    travellers,
    oldTotalPoisha: row.totalPoisha,
    newTotalPoisha: price.totalPoisha,
    flightCancelled,
  });
  if (!terms) throw new AppError('INVALID_STATE', { details: { reason: 'NOT_CHANGEABLE' } });

  const quote: ChangeQuote = { pnr: row.pnr, flightId: hold.flightId, newPrice: price, ...terms };
  return {
    quote,
    hold,
    travellers: moved.map((p, i) => ({ ...p, farePoisha: fares[i] ?? null })),
    oldSeatNos: seated.flatMap((p) => p.seatNo ?? []),
    flightCancelled,
  };
}

export async function quoteChange(deps: BookingSeatDeps, row: BookingRow, input: QuoteInput) {
  return (await plan(deps, row, input)).quote;
}

export type ChangeOutcome = { status: 'APPLIED' | 'MANUAL_REVIEW'; duePoisha: number; refund: Refund | null };

export async function changeBooking(
  deps: BookingSeatDeps,
  row: BookingRow,
  input: ChangeInput,
): Promise<ChangeOutcome> {
  /** What an earlier request with this hold did, if anything. */
  async function replay(): Promise<ChangeOutcome | null> {
    const [earlier] = await onDb(async () =>
      deps
        .db()
        .select()
        .from(bookingChanges)
        .where(and(eq(bookingChanges.holdId, input.holdId), eq(bookingChanges.bookingId, row.id))),
    );
    if (!earlier) return null;
    if (earlier.status === 'SUPERSEDED') throw new AppError('INVALID_STATE');
    return { status: earlier.status, duePoisha: earlier.duePoisha, refund: null };
  }

  const earlier = await replay();
  if (earlier) return earlier;
  const { quote, hold, travellers, oldSeatNos, flightCancelled } = await plan(deps, row, input);
  if (quote.duePoisha !== input.expectedDuePoisha || quote.refundPoisha !== input.expectedRefundPoisha) {
    throw new AppError('INVALID_STATE', { details: { reason: 'QUOTE_CHANGED' } });
  }
  const { flightId } = hold;
  const newSeats = travellers.flatMap((t) => (t.seatNo ? [{ passengerId: t.id, seatNo: t.seatNo }] : []));
  const newSeatNos = newSeats.map((s) => s.seatNo);

  const write = () =>
    deps.db().transaction(async (tx): Promise<ChangeOutcome> => {
      const now = deps.now();
      const [locked] = await tx.select().from(bookings).where(eq(bookings.id, row.id)).for('update');
      // Cancelled or changed meanwhile: the quote no longer describes this booking.
      if (!locked || locked.status !== 'CONFIRMED' || locked.holdId !== row.holdId) {
        throw new AppError('INVALID_STATE');
      }
      await supersedePendingChanges(tx, row.id);
      await tx.insert(bookingChanges).values({
        bookingId: row.id,
        holdId: hold.holdId,
        fromFlightId: row.flightId,
        toFlightId: flightId,
        seats: newSeats,
        feePoisha: quote.feePoisha,
        duePoisha: quote.duePoisha,
        refundPoisha: quote.refundPoisha,
        status: quote.outcome,
        createdAt: now,
      });
      const entry = { actor: `user:${row.userId}`, entity: 'booking', entityId: row.id };
      const data = {
        fromFlightId: row.flightId,
        toFlightId: flightId,
        seatNos: newSeatNos,
        duePoisha: quote.duePoisha,
        refundPoisha: quote.refundPoisha,
      };
      if (quote.outcome === 'MANUAL_REVIEW') {
        await audit(tx, { ...entry, action: 'booking.change_requested', data });
        return { status: 'MANUAL_REVIEW', duePoisha: quote.duePoisha, refund: null };
      }
      await tx.delete(seatAssignments).where(eq(seatAssignments.bookingId, row.id));
      await tx.insert(seatAssignments).values(newSeats.map((s) => ({ ...s, bookingId: row.id, flightId })));
      for (const t of travellers) {
        await tx
          .update(passengers)
          .set({ seatNo: t.seatNo, classCode: t.classCode, farePoisha: t.farePoisha })
          .where(eq(passengers.id, t.id));
      }
      await tx
        .update(bookings)
        .set({
          flightId,
          holdId: hold.holdId,
          totalPoisha: quote.newPrice.totalPoisha,
          priceLines: quote.newPrice.lines,
          updatedAt: now,
        })
        .where(eq(bookings.id, row.id));
      const refund = await requestRefund(tx, {
        bookingId: row.id,
        amountPoisha: quote.refundPoisha,
        reason: flightCancelled ? 'FLIGHT_CANCELLED' : 'FARE_DIFFERENCE',
        createdAt: now,
      });
      await audit(tx, { ...entry, action: 'booking.changed', data });
      return { status: 'APPLIED', duePoisha: 0, refund };
    });

  let outcome: ChangeOutcome;
  try {
    outcome = await write();
  } catch (cause) {
    if (isAppError(cause)) throw cause;
    const constraint = uniqueViolation(cause);
    if (constraint === null) throw new AppError('UPSTREAM_UNAVAILABLE', { cause, retryAfterSeconds: 5 });
    const raced = await replay();
    if (raced) return raced;
    if (!constraint.includes('seat_assignments')) throw new AppError('INTERNAL', { cause });
    const sold = await onDb(() => loadSoldSeats(deps.db(), flightId, newSeatNos));
    throw new AppError('SEAT_TAKEN', { details: { seatNos: sold, suggestions: [] } });
  }

  if (outcome.status === 'APPLIED') {
    // The database guards the new seats now: drop their locks and announce both flights.
    await retireHold(deps.store, hold.holdId);
    try {
      await unlockSeats(deps.store, hold.holdId, { flightId, seatNos: newSeatNos });
      await freeSlot(deps.store, row.userId, hold.holdId);
    } catch (error) {
      console.warn('[trips] seat locks not released; they expire by TTL', error);
    }
    await deps.publisher.publish({ name: 'seat.booked', flightId, seatNos: newSeatNos, holdId: hold.holdId });
    await announceReleased(deps, row.flightId, oldSeatNos, row.holdId);
  }
  return outcome;
}
