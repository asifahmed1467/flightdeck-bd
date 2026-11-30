import { http } from 'msw';

import { bookingPrice, infantFarePoisha } from '@/config/booking-price';
import { cancelTerms, changeTerms } from '@/config/fare-rules';
import { BASE_POISHA, FARE_CLASSES } from '@/config/fares';
import { isBookable } from '@/config/search-results';
import { splitTrips, tripOf } from '@/config/trip-view';
import { BookingSchema, type Booking } from '@/contracts/booking';
import {
  CancelBookingRequestSchema,
  CancelQuoteSchema,
  CancelResultSchema,
  ChangeBookingRequestSchema,
  ChangeQuoteRequestSchema,
  ChangeQuoteSchema,
  ChangeResultSchema,
  TripsResponseSchema,
  type ChangeQuoteRequest,
  type Refund,
} from '@/contracts/trips';

import { flightSummary, priceFor } from '../data/flights';
import { persist, publishSeatEvent, state } from '../db';
import { invalid, json, mock, MockError, readBody, requireUser } from '../http';
import { requireBooking, seatsOfBooking } from './bookings';
import { requireFlight } from './flights';

/** Mock bookings keep no per-passenger fare: today's price of the class stands in for it. */
function travellersOf(booking: Booking, now: Date) {
  const flight = requireFlight(booking.flight.id);
  return booking.passengers.map((p) => ({
    ...p,
    farePoisha: p.seatNo ? priceFor(flight, p.classCode, now).totalPoisha : null,
  }));
}

function cancelQuote(booking: Booking, now: Date) {
  if (booking.status !== 'CONFIRMED') throw new MockError('INVALID_STATE');
  const flightCancelled = booking.flight.status === 'CANCELLED';
  if (!flightCancelled && !isBookable(booking.flight, now)) throw new MockError('FLIGHT_DEPARTED');
  const terms = cancelTerms({
    rules: FARE_CLASSES,
    travellers: travellersOf(booking, now),
    totalPoisha: booking.price.totalPoisha,
    flightCancelled,
  });
  if (!terms) throw new MockError('INVALID_STATE', { reason: 'CONTACT_SUPPORT' });
  return { pnr: booking.pnr, ...terms };
}

function addRefund(pnr: string, amountPoisha: number, reason: Refund['reason']): Refund | null {
  if (amountPoisha <= 0) return null;
  const refund: Refund = {
    id: crypto.randomUUID(),
    amountPoisha,
    status: 'MANUAL_REVIEW',
    reason,
    createdAt: new Date().toISOString(),
  };
  state.refunds[pnr] = [...(state.refunds[pnr] ?? []), refund];
  return refund;
}

function changePlan(booking: Booking, userId: string, input: ChangeQuoteRequest, now: Date) {
  if (booking.status !== 'CONFIRMED') throw new MockError('INVALID_STATE');
  const hold = state.holds.find((h) => h.holdId === input.holdId && h.userId === userId);
  if (!hold) throw new MockError('HOLD_EXPIRED');
  if (hold.flightId === booking.flight.id) throw invalid('holdId', 'seat.seatNo.invalid');
  const target = requireFlight(hold.flightId);
  const flight = flightSummary(target, now, new Set());
  if (!isBookable(flight, now)) throw new MockError('FLIGHT_DEPARTED');
  const sameRoute =
    flight.origin.iata === booking.flight.origin.iata &&
    flight.destination.iata === booking.flight.destination.iata;
  if (!sameRoute) throw new MockError('INVALID_STATE', { reason: 'DIFFERENT_ROUTE' });

  const chosen = new Map(input.seats.map((s) => [s.passengerId, s.seatNo]));
  const seated = booking.passengers.filter((p) => p.seatNo);
  const matches =
    chosen.size === seated.length &&
    hold.seats.length === seated.length &&
    seated.every((p) => hold.seats.some((s) => s.seatNo === chosen.get(p.id)));
  if (!matches) throw invalid('seats', 'seat.seatNo.invalid');

  const passengers = booking.passengers.map((p) => {
    const seatNo = chosen.get(p.id) ?? null;
    const classCode = hold.seats.find((s) => s.seatNo === seatNo)?.classCode ?? p.classCode;
    return { ...p, seatNo, classCode };
  });
  const priced = passengers.flatMap((p) => (p.seatNo ? [priceFor(target, p.classCode, now)] : []));
  const newPrice = bookingPrice(priced, passengers.length - priced.length, infantFarePoisha(BASE_POISHA.LITE));
  const flightCancelled = booking.flight.status === 'CANCELLED';
  const terms = changeTerms({
    rules: FARE_CLASSES,
    travellers: travellersOf(booking, now),
    oldTotalPoisha: booking.price.totalPoisha,
    newTotalPoisha: newPrice.totalPoisha,
    flightCancelled,
  });
  if (!terms) throw new MockError('INVALID_STATE', { reason: 'NOT_CHANGEABLE' });
  const quote = { pnr: booking.pnr, flightId: hold.flightId, newPrice, ...terms };
  return { quote, hold, flight, passengers, flightCancelled };
}

export const tripHandlers = [
  http.get(
    '*/api/trips',
    mock(() => {
      const { user } = requireUser();
      const now = new Date();
      const trips = state.bookings
        .filter((b) => b.userId === user.id)
        .map(({ booking }) =>
          tripOf(
            booking,
            FARE_CLASSES,
            {
              refunds: state.refunds[booking.pnr] ?? [],
              pendingChange: state.pendingChanges[booking.pnr] ?? null,
            },
            now,
          ),
        );
      return json(TripsResponseSchema, splitTrips(trips, now));
    }),
  ),
  http.get(
    '*/api/bookings/:pnr/cancel',
    mock(({ params }) =>
      json(CancelQuoteSchema, cancelQuote(requireBooking(params['pnr']).booking, new Date())),
    ),
  ),
  http.post(
    '*/api/bookings/:pnr/cancel',
    mock(async ({ request, params }) => {
      const entry = requireBooking(params['pnr']);
      const { expectedRefundPoisha } = await readBody(request, CancelBookingRequestSchema);
      const quote = cancelQuote(entry.booking, new Date());
      if (quote.refundPoisha !== expectedRefundPoisha) {
        throw new MockError('INVALID_STATE', { reason: 'QUOTE_CHANGED' });
      }
      const seats = seatsOfBooking(entry.booking);
      entry.booking = { ...entry.booking, status: 'CANCELLED' };
      const reason = quote.flightCancelled ? 'FLIGHT_CANCELLED' : 'CANCELLATION';
      const refund = addRefund(entry.booking.pnr, quote.refundPoisha, reason);
      state.pendingChanges[entry.booking.pnr] = undefined;
      persist();
      publishSeatEvent('seat.released', entry.booking.flight.id, seats, entry.holdId);
      return json(CancelResultSchema, { booking: entry.booking, refund });
    }),
  ),
  http.post(
    '*/api/bookings/:pnr/change-quote',
    mock(async ({ request, params }) => {
      const { user } = requireUser();
      const entry = requireBooking(params['pnr']);
      const input = await readBody(request, ChangeQuoteRequestSchema);
      return json(ChangeQuoteSchema, changePlan(entry.booking, user.id, input, new Date()).quote);
    }),
  ),
  http.patch(
    '*/api/bookings/:pnr',
    mock(async ({ request, params }) => {
      const { user } = requireUser();
      const entry = requireBooking(params['pnr']);
      const input = await readBody(request, ChangeBookingRequestSchema);
      const now = new Date();
      const { quote, hold, flight, passengers, flightCancelled } = changePlan(
        entry.booking,
        user.id,
        input,
        now,
      );
      if (
        quote.duePoisha !== input.expectedDuePoisha ||
        quote.refundPoisha !== input.expectedRefundPoisha
      ) {
        throw new MockError('INVALID_STATE', { reason: 'QUOTE_CHANGED' });
      }
      const { pnr } = entry.booking;
      let refund: Refund | null = null;
      if (quote.outcome === 'MANUAL_REVIEW') {
        const { flightId, duePoisha } = quote;
        state.pendingChanges[pnr] = { flightId, duePoisha, createdAt: now.toISOString() };
      } else {
        const oldFlightId = entry.booking.flight.id;
        const oldSeats = seatsOfBooking(entry.booking);
        const oldHoldId = entry.holdId;
        entry.booking = BookingSchema.parse({ ...entry.booking, flight, passengers, price: quote.newPrice });
        entry.holdId = hold.holdId;
        state.holds = state.holds.filter((h) => h.holdId !== hold.holdId);
        state.pendingChanges[pnr] = undefined;
        const reason = flightCancelled ? 'FLIGHT_CANCELLED' : 'FARE_DIFFERENCE';
        refund = addRefund(pnr, quote.refundPoisha, reason);
        publishSeatEvent('seat.booked', flight.id, seatsOfBooking(entry.booking), hold.holdId);
        publishSeatEvent('seat.released', oldFlightId, oldSeats, oldHoldId);
      }
      persist();
      return json(ChangeResultSchema, {
        status: quote.outcome,
        booking: entry.booking,
        duePoisha: quote.duePoisha,
        refund,
      });
    }),
  ),
];
