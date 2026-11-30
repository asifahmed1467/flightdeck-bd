import { http } from 'msw';

import {
  BookingSchema,
  BookingsResponseSchema,
  CreateBookingRequestSchema,
  type Booking,
} from '@/contracts/booking';

import { adultPrice } from '@/config/fares';
import { flightSummary, priceFor } from '../data/flights';
import { persist, publishSeatEvent, state } from '../db';
import { invalid, json, mock, MockError, readBody, readIdempotencyKey, requireUser } from '../http';
import { requireFlight } from './flights';

const PNR_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const makePnr = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) =>
    PNR_ALPHABET.charAt(b % PNR_ALPHABET.length),
  ).join('');

/** The current user's booking, or UNAUTHORIZED / NOT_FOUND. */
export function requireBooking(pnr: unknown) {
  const { user } = requireUser();
  const entry = state.bookings.find((b) => b.booking.pnr === pnr && b.userId === user.id);
  if (!entry) throw new MockError('NOT_FOUND');
  return entry;
}

export const seatsOfBooking = (booking: Booking) => booking.passengers.flatMap((p) => p.seatNo ?? []);

export const bookingHandlers = [
  http.post(
    '*/api/bookings',
    mock(async ({ request }) => {
      const { user } = requireUser();
      const key = `booking:${user.id}:${readIdempotencyKey(request)}`;
      const input = await readBody(request, CreateBookingRequestSchema);
      const body = JSON.stringify(input);
      const previous = state.idempotency[key];
      if (previous) {
        if (previous.body !== body) throw new MockError('IDEMPOTENCY_CONFLICT');
        return json(BookingSchema, requireBooking(previous.ref).booking);
      }
      const hold = state.holds.find((h) => h.holdId === input.holdId && h.userId === user.id);
      if (!hold) throw new MockError('HOLD_EXPIRED');
      if (state.bookings.some((b) => b.holdId === hold.holdId && b.booking.status !== 'CANCELLED')) {
        throw new MockError('INVALID_STATE');
      }
      const seatNos = input.passengers.flatMap((p) => p.seatNo ?? []);
      const held = hold.seats.map((s) => s.seatNo);
      if (seatNos.length !== held.length || !held.every((s) => seatNos.includes(s))) {
        throw invalid('passengers', 'seat.seatNo.invalid');
      }
      const now = new Date();
      const flight = requireFlight(hold.flightId);
      const seatClass = (seatNo: string | undefined) =>
        hold.seats.find((s) => s.seatNo === seatNo)?.classCode;
      // Infants (no seat) pay 10% of the base Lite fare and no taxes in this mock.
      const prices = input.passengers.map((p) => {
        const classCode = seatClass(p.seatNo);
        return classCode ? priceFor(flight, classCode, now) : { ...adultPrice('LITE', 10), taxes: [] };
      });
      const base = prices.reduce((sum, p) => sum + p.basePoisha, 0);
      const taxes = adultPrice('LITE', 100).taxes.map((tax) => ({
        ...tax,
        amountPoisha: tax.amountPoisha * seatNos.length,
      }));
      const booking: Booking = {
        id: crypto.randomUUID(),
        pnr: makePnr(),
        status: 'HELD',
        flight: flightSummary(flight, now, new Set()),
        passengers: input.passengers.map((p) => ({
          id: crypto.randomUUID(),
          type: p.type,
          fullName: p.fullName,
          seatNo: p.seatNo ?? null,
          classCode: seatClass(p.seatNo) ?? 'LITE',
          documentMasked: p.document ? `${p.document.type} ••••${p.document.number.slice(-4)}` : null,
        })),
        price: {
          lines: [{ code: 'BASE', label: { en: 'Base fare', bn: 'মূল ভাড়া' }, amountPoisha: base }, ...taxes],
          totalPoisha: taxes.reduce((sum, t) => sum + t.amountPoisha, base),
          currency: 'BDT',
        },
        payBy: hold.expiresAt,
        createdAt: now.toISOString(),
      };
      // Parsing strips the fare fields that a booking's flight does not carry.
      const stored = BookingSchema.parse(booking);
      state.bookings.unshift({ userId: user.id, holdId: hold.holdId, booking: stored });
      state.idempotency[key] = { body, ref: stored.pnr };
      persist();
      return json(BookingSchema, stored, 201);
    }),
  ),
  http.get(
    '*/api/bookings',
    mock(() => {
      const { user } = requireUser();
      return json(BookingsResponseSchema, {
        bookings: state.bookings.filter((b) => b.userId === user.id).map((b) => b.booking),
      });
    }),
  ),
  http.get(
    '*/api/bookings/:pnr',
    mock(({ params }) => json(BookingSchema, requireBooking(params['pnr']).booking)),
  ),
  http.delete(
    '*/api/bookings/:pnr',
    mock(({ params }) => {
      const entry = requireBooking(params['pnr']);
      if (['CANCELLED', 'EXPIRED'].includes(entry.booking.status)) throw new MockError('INVALID_STATE');
      entry.booking = { ...entry.booking, status: 'CANCELLED', payBy: null };
      state.holds = state.holds.filter((h) => h.holdId !== entry.holdId);
      persist();
      const seats = seatsOfBooking(entry.booking);
      publishSeatEvent('seat.released', entry.booking.flight.id, seats, entry.holdId);
      return json(BookingSchema, entry.booking);
    }),
  ),
];
