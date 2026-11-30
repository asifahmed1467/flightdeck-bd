/** Payment init and status polling, plus the boarding pass of a confirmed booking. */
import { http } from 'msw';

import { BoardingPassResponseSchema } from '@/contracts/boarding-pass';
import {
  InitPaymentRequestSchema,
  InitPaymentResponseSchema,
  PaymentStatusQuerySchema,
  PaymentStatusResponseSchema,
} from '@/contracts/payment';
import { dhakaParts } from '@/lib/time';

import { departureOf, flightSeats, gateOf, hash } from '../data/flights';
import { mockSeatScore } from '../data/seat-score';
import { persist, publishSeatEvent, state } from '../db';
import { json, mock, MockError, readBody, readIdempotencyKey, readQuery } from '../http';
import { requireBooking, seatsOfBooking } from './bookings';
import { requireFlight } from './flights';

const GROUPS = { BIZ: 'PRIORITY', POSH: 'PRIORITY', STD: '1', LITE: '2' } as const;

export const paymentHandlers = [
  http.post(
    '*/api/payments/init',
    mock(async ({ request }) => {
      readIdempotencyKey(request);
      const { pnr } = await readBody(request, InitPaymentRequestSchema);
      const entry = requireBooking(pnr);
      const { booking } = entry;
      if (booking.status === 'EXPIRED') throw new MockError('HOLD_EXPIRED');
      if (booking.status !== 'HELD' && booking.status !== 'PENDING_PAYMENT') {
        throw new MockError('INVALID_STATE');
      }
      entry.booking = { ...booking, status: 'PENDING_PAYMENT' };
      state.payments[pnr] = { status: 'INITIATED', polls: 0 };
      persist();
      return json(InitPaymentResponseSchema, {
        paymentId: crypto.randomUUID(),
        provider: 'sslcommerz',
        // Not a real page: in mock mode the UI goes to /book/result itself.
        redirectUrl: `https://payments.example.invalid/pay?pnr=${pnr}`,
        amountPoisha: booking.price.totalPoisha,
        payBy: booking.payBy ?? new Date().toISOString(),
      });
    }),
  ),
  http.get(
    '*/api/payments/status',
    mock(({ request }) => {
      const { pnr } = readQuery(request, PaymentStatusQuerySchema);
      const entry = requireBooking(pnr);
      const payment = state.payments[pnr];
      // The first poll is still pending; the second one settles.
      if (payment?.status === 'INITIATED' && entry.booking.status === 'PENDING_PAYMENT') {
        payment.polls += 1;
        if (payment.polls >= 2) {
          if (state.scenario.payment === 'fail') {
            payment.status = 'FAILED';
          } else {
            payment.status = 'VALIDATED';
            entry.booking = { ...entry.booking, status: 'CONFIRMED', payBy: null };
            state.holds = state.holds.filter((h) => h.holdId !== entry.holdId);
            const seats = seatsOfBooking(entry.booking);
            publishSeatEvent('seat.booked', entry.booking.flight.id, seats, entry.holdId);
          }
        }
        persist();
      }
      const bookingStatus = entry.booking.status;
      return json(PaymentStatusResponseSchema, {
        pnr,
        bookingStatus,
        paymentStatus: payment?.status ?? null,
        final:
          ['CONFIRMED', 'CANCELLED', 'EXPIRED'].includes(bookingStatus) ||
          ['FAILED', 'CANCELLED', 'REVIEW'].includes(payment?.status ?? ''),
      });
    }),
  ),
  http.get(
    '*/api/boarding-pass/:pnr',
    mock(({ params }) => {
      const { booking } = requireBooking(params['pnr']);
      if (booking.status !== 'CONFIRMED') throw new MockError('INVALID_STATE');
      const flight = requireFlight(booking.flight.id);
      const dep = departureOf(flight);
      const before = (minutes: number) => new Date(dep.getTime() - minutes * 60_000).toISOString();
      const seats = flightSeats(flight);
      return json(BoardingPassResponseSchema, {
        pnr: booking.pnr,
        flight: {
          ...booking.flight,
          boardingAt: before(40),
          gateClosesAt: before(20),
          gate: gateOf(flight.id),
        },
        passengers: booking.passengers.map((p, i) => {
          const seat = seats.find((s) => s.seatNo === p.seatNo);
          return {
            passengerId: p.id,
            fullName: p.fullName,
            type: p.type,
            seatNo: p.seatNo,
            classCode: p.classCode,
            sequence: 1 + (hash(`${booking.pnr}${i}`) % 60),
            boardingGroup: GROUPS[p.classCode],
            seatScore: seat ? mockSeatScore(seat, dhakaParts(dep).hour, flight.route.landmarks) : null,
            firstFlight: false,
            // Shaped like the real token, but unsigned.
            qrToken: `${btoa(`mock:${booking.pnr}:${i}`).replace(/=+$/, '')}.${'m'.repeat(43)}`,
          };
        }),
        issuedAt: new Date().toISOString(),
      });
    }),
  ),
];
