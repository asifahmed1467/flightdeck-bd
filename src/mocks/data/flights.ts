/** Deterministic flights for any date: the same id always describes the same flight. */
import { aircraftOfType, getAircraftType, layoutSeats, type LayoutSeat } from '@/config/fleet';
import { CABIN_CLASSES, type CabinClass } from '@/contracts/common';
import type { Aircraft, FlightDetail, FlightSummary, Route } from '@/contracts/flight';
import { BASE_POISHA, HOLIDAYS, SAMPLE_FEES } from '@/config/fares';
import { AIRPORTS, ROUTES } from '@/config/network';
import { buildFlightSummary, type FlightRecord } from '@/config/search-results';
import {
  addDays,
  flightIdFor,
  flightNumberFor,
  gateOf,
  hash,
  SCHEDULE_DAYS,
  timesFor,
} from '@/config/schedule';
import { createSeatScorer, midpointOf } from '@/config/seat-score';
import { dhakaDateKey, dhakaDayStartUtc } from '@/lib/time';

export { addDays, gateOf, hash };

export type MockFlight = { id: string; route: Route; date: string; slot: number };

/** The same Seat Score engine the server uses. */
export function seatScorer(flight: MockFlight) {
  const { origin, destination, bearingDeg, blockMinutes, landmarks, aircraftTypeCode } = flight.route;
  const at = (iata: string) => {
    const airport = AIRPORTS.find((a) => a.iata === iata);
    if (!airport) throw new RangeError(`Unknown airport ${iata}`);
    return airport;
  };
  return createSeatScorer({
    layout: getAircraftType(aircraftTypeCode).layout,
    bearingDeg,
    depAt: departureOf(flight),
    blockMinutes,
    midpoint: midpointOf(at(origin.iata), at(destination.iata)),
    landmarks,
  });
}

export function inSchedule(date: string, now: Date): boolean {
  const today = dhakaDateKey(now);
  return date >= today && date <= addDays(today, SCHEDULE_DAYS - 1);
}

export function flightsOn(from: string, to: string, date: string): MockFlight[] {
  const index = ROUTES.findIndex((r) => r.id === `${from}-${to}`);
  const route = ROUTES[index];
  if (!route) return [];
  return timesFor(route).map((_, slot) => ({ id: flightIdFor(index, date, slot), route, date, slot }));
}

export function findFlight(id: string): MockFlight | null {
  const match = /^00000000-0000-4000-8000-(\d{2})(\d{4})(\d{2})(\d{2})(\d{2})$/.exec(id);
  if (!match) return null;
  const [, r = '', y = '', m = '', d = '', s = ''] = match;
  const route = ROUTES[Number(r)];
  const date = `${y}-${m}-${d}`;
  const slot = Number(s);
  if (!route || slot >= timesFor(route).length || Number.isNaN(Date.parse(date))) return null;
  return { id, route, date, slot };
}

export function departureOf(flight: MockFlight): Date {
  const minutes = timesFor(flight.route)[flight.slot] ?? 0;
  return new Date(dhakaDayStartUtc(flight.date).getTime() + minutes * 60_000);
}

export function aircraftFor(flight: MockFlight): Aircraft {
  const options = aircraftOfType(flight.route.aircraftTypeCode);
  const aircraft = options[hash(flight.id) % options.length];
  if (!aircraft) throw new RangeError(`No aircraft for ${flight.route.id}`);
  return aircraft;
}

export const flightSeats = (flight: MockFlight): LayoutSeat[] =>
  layoutSeats(getAircraftType(flight.route.aircraftTypeCode).layout);

/** Seats sold or blocked before this mock session started (about a third of the cabin). */
export function presetStatus(id: string, seatNo: string): 'available' | 'booked' | 'blocked' {
  const roll = hash(`${id}:${seatNo}`) % 100;
  return roll < 32 ? 'booked' : roll < 33 ? 'blocked' : 'available';
}

/** The flight as the pricing engine sees it. `unavailable` seats lower availability only. */
export function flightRecord(
  flight: MockFlight,
  now: Date,
  unavailable: ReadonlySet<string> = new Set(),
): FlightRecord {
  const depAt = departureOf(flight);
  const arrAt = new Date(depAt.getTime() + flight.route.blockMinutes * 60_000);
  const seats = flightSeats(flight);
  const free = seats.filter((s) => presetStatus(flight.id, s.seatNo) === 'available');
  return {
    id: flight.id,
    flightNo: flightNumberFor(flight.route, flight.slot),
    origin: flight.route.origin,
    destination: flight.route.destination,
    depAt: depAt.toISOString(),
    arrAt: arrAt.toISOString(),
    blockMinutes: flight.route.blockMinutes,
    aircraft: aircraftFor(flight),
    status: depAt > now ? 'SCHEDULED' : arrAt > now ? 'DEPARTED' : 'ARRIVED',
    // Preset sales only, so holds made during a mock session never move the price.
    loadFactorPct: Math.floor(((seats.length - free.length) * 100) / seats.length),
    classes: CABIN_CLASSES.filter((c) => seats.some((s) => s.classCode === c)).map((classCode) => ({
      classCode,
      basePoisha: BASE_POISHA[classCode],
      seatsLeft: free.filter((s) => s.classCode === classCode && !unavailable.has(s.seatNo)).length,
    })),
  };
}

/** `unavailable` lists seats taken by holds and bookings made during this mock session. */
export function flightSummary(
  flight: MockFlight,
  now: Date,
  unavailable: ReadonlySet<string>,
): FlightSummary {
  return buildFlightSummary(flightRecord(flight, now, unavailable), {
    now,
    fees: SAMPLE_FEES,
    holidaySurchargePct: HOLIDAYS[flight.date]?.surchargePct ?? 0,
    seatsNeeded: 1,
  });
}

export function priceFor(flight: MockFlight, classCode: CabinClass, now: Date) {
  const fare = flightSummary(flight, now, new Set()).fares.find((f) => f.classCode === classCode);
  if (!fare) throw new RangeError(`No ${classCode} fare on ${flight.route.id}`);
  return fare.adult;
}

export function flightDetail(flight: MockFlight, now: Date, unavailable: ReadonlySet<string>): FlightDetail {
  return {
    ...flightSummary(flight, now, unavailable),
    gate: gateOf(flight.id),
    routeBearingDeg: flight.route.bearingDeg,
    distanceKm: flight.route.distanceKm,
    landmarks: flight.route.landmarks,
  };
}
