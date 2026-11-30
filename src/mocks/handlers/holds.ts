import { http } from 'msw';

import {
  CreateHoldRequestSchema,
  HOLD_TTL_SECONDS,
  HoldSchema,
  HoldsResponseSchema,
  MAX_ACTIVE_HOLDS,
} from '@/contracts/hold';

import { departureOf } from '../data/flights';
import { persist, publishSeatEvent, seatNosOf, state } from '../db';
import {
  invalid,
  json,
  mock,
  MockError,
  noContent,
  readBody,
  readIdempotencyKey,
  requireUser,
} from '../http';
import { requireFlight, seatMap } from './flights';

const isBooked = (holdId: string) => state.bookings.some((b) => b.holdId === holdId);

export const holdHandlers = [
  http.post(
    '*/api/holds',
    mock(async ({ request }) => {
      const { user } = requireUser();
      const key = `hold:${user.id}:${readIdempotencyKey(request)}`;
      const input = await readBody(request, CreateHoldRequestSchema);
      const body = JSON.stringify(input);
      const previous = state.idempotency[key];
      if (previous) {
        if (previous.body !== body) throw new MockError('IDEMPOTENCY_CONFLICT');
        const hold = state.holds.find((h) => h.holdId === previous.ref);
        if (!hold) throw new MockError('HOLD_EXPIRED');
        return json(HoldSchema, hold);
      }
      const now = new Date();
      const flight = requireFlight(input.flightId);
      if (departureOf(flight) <= now) throw new MockError('FLIGHT_DEPARTED');
      if (state.holds.filter((h) => h.userId === user.id).length >= MAX_ACTIVE_HOLDS) {
        throw new MockError('HOLD_LIMIT_REACHED');
      }
      const seats = seatMap(flight, now);
      const wanted = input.seatNos.map((seatNo) => {
        const seat = seats.find((s) => s.seatNo === seatNo);
        if (!seat) throw invalid('seatNos', 'seat.seatNo.invalid');
        return seat;
      });
      const taken = wanted.filter((s) => s.status !== 'available');
      if (taken.length > 0) {
        const target = taken[0]?.score.score ?? 0;
        const distance = (score: number) => Math.abs(score - target);
        const suggestions = seats
          .filter((s) => s.status === 'available' && !input.seatNos.includes(s.seatNo))
          .sort((a, b) => distance(a.score.score) - distance(b.score.score))
          .slice(0, 3)
          .map((s) => ({ seatNo: s.seatNo, score: s.score.score }));
        throw new MockError('SEAT_TAKEN', { seatNos: taken.map((s) => s.seatNo), suggestions });
      }
      const hold = {
        holdId: crypto.randomUUID(),
        userId: user.id,
        flightId: flight.id,
        seats: wanted.map(({ seatNo, classCode, pricePoisha }) => ({ seatNo, classCode, pricePoisha })),
        createdAt: now.toISOString(),
        expiresAt: new Date(now.getTime() + HOLD_TTL_SECONDS * 1000).toISOString(),
      };
      state.holds.push(hold);
      state.idempotency[key] = { body, ref: hold.holdId };
      persist();
      publishSeatEvent('seat.held', flight.id, input.seatNos, hold.holdId);
      return json(HoldSchema, hold, 201);
    }),
  ),
  http.get(
    '*/api/holds',
    mock(() => {
      const { user } = requireUser();
      return json(HoldsResponseSchema, {
        holds: state.holds.filter((h) => h.userId === user.id && !isBooked(h.holdId)),
      });
    }),
  ),
  http.delete(
    '*/api/holds/:holdId',
    mock(({ params }) => {
      const { user } = requireUser();
      const hold = state.holds.find((h) => h.holdId === params['holdId'] && h.userId === user.id);
      // A hold that became a booking is released by cancelling the booking.
      if (hold && !isBooked(hold.holdId)) {
        state.holds = state.holds.filter((h) => h !== hold);
        persist();
        publishSeatEvent('seat.released', hold.flightId, seatNosOf(hold), hold.holdId);
      }
      return noContent();
    }),
  ),
];
