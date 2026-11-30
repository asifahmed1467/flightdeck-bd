import { http } from 'msw';

import { AIRCRAFT_TYPES, FLEET, getAircraftType } from '@/config/fleet';
import {
  AirportsResponseSchema,
  FleetResponseSchema,
  FlightDetailSchema,
  RoutesResponseSchema,
} from '@/contracts/flight';
import { flightChannel } from '@/contracts/realtime';
import {
  FareCalendarQuerySchema,
  FareCalendarResponseSchema,
  SearchQuerySchema,
  SearchResponseSchema,
  type FareCalendarDay,
} from '@/contracts/search';
import { SeatMapResponseSchema, type Seat, type SeatStatus } from '@/contracts/seat-map';
import { dhakaParts } from '@/lib/time';

import { FARE_CLASSES, HOLIDAYS } from '@/config/fares';
import {
  addDays,
  aircraftFor,
  departureOf,
  findFlight,
  flightDetail,
  flightSeats,
  flightsOn,
  flightSummary,
  inSchedule,
  presetStatus,
  priceFor,
  type MockFlight,
} from '../data/flights';
import { AIRPORTS, ROUTES } from '@/config/network';
import { mockSeatScore } from '../data/seat-score';
import { bookedSeats, heldSeats, state } from '../db';
import { json, mock, MockError, readQuery } from '../http';

const unavailable = (flightId: string) => new Set([...heldSeats(flightId), ...bookedSeats(flightId)]);

/** Bookable flights of a day: inside the schedule and not yet departed. */
function upcoming(from: string, to: string, date: string, now: Date) {
  if (!inSchedule(date, now)) return [];
  return flightsOn(from, to, date)
    .filter((f) => departureOf(f) > now)
    .map((f) => flightSummary(f, now, unavailable(f.id)));
}

export function requireFlight(id: unknown): MockFlight {
  const flight = typeof id === 'string' ? findFlight(id) : null;
  if (!flight) throw new MockError('NOT_FOUND');
  return flight;
}

export function seatMap(flight: MockFlight, now: Date): Seat[] {
  const userId = state.sessionUserId;
  const mine = new Set(
    state.holds
      .filter((h) => h.flightId === flight.id && h.userId === userId)
      .flatMap((h) => h.seats.map((s) => s.seatNo)),
  );
  const held = new Set(heldSeats(flight.id, userId));
  const booked = new Set(bookedSeats(flight.id));
  const hour = dhakaParts(departureOf(flight)).hour;
  return flightSeats(flight).map((seat) => {
    const preset = presetStatus(flight.id, seat.seatNo);
    let status: SeatStatus = preset;
    if (preset === 'available') {
      if (booked.has(seat.seatNo)) status = 'booked';
      else if (held.has(seat.seatNo)) status = 'held';
      else if (mine.has(seat.seatNo)) status = 'heldByMe';
    }
    return {
      seatNo: seat.seatNo,
      row: seat.row,
      column: seat.column,
      classCode: seat.classCode,
      side: seat.side,
      features: seat.features,
      status,
      score: mockSeatScore(seat, hour, flight.route.landmarks),
      pricePoisha: priceFor(flight, seat.classCode, now).totalPoisha,
    };
  });
}

function calendarLevel(price: number | null, sorted: number[]): FareCalendarDay['level'] {
  if (price === null) return 'none';
  const at = (q: number) => sorted[Math.floor((sorted.length - 1) * q)] ?? 0;
  return price <= at(0.25) ? 'low' : price > at(0.75) ? 'high' : 'normal';
}

export const flightHandlers = [
  http.get(
    '*/api/airports',
    mock(() => json(AirportsResponseSchema, { airports: [...AIRPORTS] })),
  ),
  http.get(
    '*/api/routes',
    mock(() => json(RoutesResponseSchema, { routes: [...ROUTES] })),
  ),
  http.get(
    '*/api/fleet',
    mock(() => json(FleetResponseSchema, { types: [...AIRCRAFT_TYPES], aircraft: [...FLEET] })),
  ),
  // `search` and `calendar` must stay before `:id`.
  http.get(
    '*/api/flights/search',
    mock(({ request }) => {
      const query = readQuery(request, SearchQuerySchema);
      const flights = upcoming(query.from, query.to, query.date, new Date()).filter(
        (f) => !query.cabin || f.fares.some((fare) => fare.classCode === query.cabin && fare.available),
      );
      const shown = new Set(flights.flatMap((f) => f.fares.map((fare) => fare.classCode)));
      return json(SearchResponseSchema, {
        query,
        flights,
        fareClasses: FARE_CLASSES.filter((c) => shown.has(c.code)),
      });
    }),
  ),
  http.get(
    '*/api/flights/calendar',
    mock(({ request }) => {
      const { from, to, start, days } = readQuery(request, FareCalendarQuerySchema);
      const now = new Date();
      const rows = Array.from({ length: days }, (_, i) => {
        const date = addDays(start, i);
        const flights = upcoming(from, to, date, now);
        const prices = flights.flatMap((f) => f.lowestFarePoisha ?? []);
        return {
          date,
          lowestFarePoisha: prices.length > 0 ? Math.min(...prices) : null,
          flightCount: flights.length,
          holiday: HOLIDAYS[date] ?? null,
        };
      });
      const sorted = rows.flatMap((r) => r.lowestFarePoisha ?? []).sort((a, b) => a - b);
      return json(FareCalendarResponseSchema, {
        from,
        to,
        days: rows.map((r) => ({ ...r, level: calendarLevel(r.lowestFarePoisha, sorted) })),
      });
    }),
  ),
  http.get(
    '*/api/flights/:id/seats',
    mock(({ params }) => {
      const flight = requireFlight(params['id']);
      return json(SeatMapResponseSchema, {
        flightId: flight.id,
        aircraft: aircraftFor(flight),
        aircraftType: getAircraftType(flight.route.aircraftTypeCode),
        seats: seatMap(flight, new Date()),
        channel: flightChannel(flight.id),
      });
    }),
  ),
  http.get(
    '*/api/flights/:id',
    mock(({ params }) => {
      const flight = requireFlight(params['id']);
      return json(FlightDetailSchema, flightDetail(flight, new Date(), unavailable(flight.id)));
    }),
  ),
];
