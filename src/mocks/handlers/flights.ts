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
} from '@/contracts/search';
import { SeatMapResponseSchema, type Seat, type SeatStatus } from '@/contracts/seat-map';
import { dhakaParts } from '@/lib/time';

import { FARE_CLASSES, HOLIDAYS, SAMPLE_FEES } from '@/config/fares';
import { fareCalendar, searchFlights } from '@/config/search-results';
import {
  addDays,
  aircraftFor,
  departureOf,
  findFlight,
  flightDetail,
  flightSeats,
  flightsOn,
  flightRecord,
  flightSummary,
  inSchedule,
  presetStatus,
  type MockFlight,
} from '../data/flights';
import { AIRPORTS, ROUTES } from '@/config/network';
import { mockSeatScore } from '../data/seat-score';
import { bookedSeats, heldSeats, state } from '../db';
import { json, mock, MockError, readQuery } from '../http';

const unavailable = (flightId: string) => new Set([...heldSeats(flightId), ...bookedSeats(flightId)]);

/** Flights of a day that are inside the schedule. */
function recordsOn(from: string, to: string, date: string, now: Date) {
  if (!inSchedule(date, now)) return [];
  return flightsOn(from, to, date).map((f) => flightRecord(f, now, unavailable(f.id)));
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
  // One price per class, computed once for the whole cabin.
  const { fares } = flightSummary(flight, now, new Set());
  const prices = new Map(fares.map((f) => [f.classCode, f.adult.totalPoisha]));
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
      pricePoisha: prices.get(seat.classCode) ?? 0,
    };
  });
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
      const now = new Date();
      const flights = searchFlights(recordsOn(query.from, query.to, query.date, now), {
        now,
        fees: SAMPLE_FEES,
        holidaySurchargePct: HOLIDAYS[query.date]?.surchargePct ?? 0,
        seatsNeeded: query.adults + query.children,
        cabin: query.cabin,
      });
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
      const dates = Array.from({ length: days }, (_, i) => addDays(start, i));
      const records = dates.flatMap((date) => recordsOn(from, to, date, now));
      return json(FareCalendarResponseSchema, {
        from,
        to,
        days: fareCalendar({ dates, records, now, fees: SAMPLE_FEES, holidays: HOLIDAYS }),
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
