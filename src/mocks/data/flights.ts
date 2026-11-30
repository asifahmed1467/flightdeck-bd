/** Deterministic flights for any date: the same id always describes the same flight. */
import { aircraftOfType, getAircraftType, layoutSeats, type LayoutSeat } from '@/config/fleet';
import { CABIN_CLASSES, type CabinClass } from '@/contracts/common';
import type { Aircraft, FlightDetail, FlightSummary, Route } from '@/contracts/flight';
import { adultPrice, HOLIDAYS } from '@/config/fares';
import { ROUTES } from '@/config/network';
import {
  addDays,
  flightIdFor,
  flightNumberFor,
  gateOf,
  hash,
  SCHEDULE_DAYS,
  timesFor,
} from '@/config/schedule';
import { dhakaDateKey, dhakaDayStartUtc, dhakaParts } from '@/lib/time';

export { addDays, gateOf, hash };

export type MockFlight = { id: string; route: Route; date: string; slot: number };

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

function demandPct(flight: MockFlight, now: Date): number {
  const dep = departureOf(flight);
  const daysOut = (dep.getTime() - now.getTime()) / 86_400_000;
  const early = daysOut < 3 ? 35 : daysOut < 7 ? 20 : daysOut < 21 ? 5 : 0;
  const weekend = [4, 5, 6].includes(dhakaParts(dep).weekday) ? 10 : 0;
  const holiday = HOLIDAYS[flight.date] ? 30 : 0;
  return 90 + early + weekend + holiday + (hash(flight.id) % 4) * 5;
}

export const priceFor = (flight: MockFlight, classCode: CabinClass, now: Date) =>
  adultPrice(classCode, demandPct(flight, now));

/** `unavailable` lists seats taken by holds and bookings made during this mock session. */
export function flightSummary(
  flight: MockFlight,
  now: Date,
  unavailable: ReadonlySet<string>,
): FlightSummary {
  const depAt = departureOf(flight);
  const arrAt = new Date(depAt.getTime() + flight.route.blockMinutes * 60_000);
  const seats = flightSeats(flight);
  const open = depAt > now;
  const fares = CABIN_CLASSES.filter((c) => seats.some((s) => s.classCode === c)).map((classCode) => {
    const seatsLeft = seats.filter(
      (s) =>
        s.classCode === classCode &&
        !unavailable.has(s.seatNo) &&
        presetStatus(flight.id, s.seatNo) === 'available',
    ).length;
    return {
      classCode,
      available: open && seatsLeft > 0,
      seatsLeft,
      adult: priceFor(flight, classCode, now),
    };
  });
  const prices = fares.filter((f) => f.available).map((f) => f.adult.totalPoisha);
  return {
    id: flight.id,
    flightNo: flightNumberFor(flight.route, flight.slot),
    origin: flight.route.origin,
    destination: flight.route.destination,
    depAt: depAt.toISOString(),
    arrAt: arrAt.toISOString(),
    blockMinutes: flight.route.blockMinutes,
    aircraft: aircraftFor(flight),
    status: open ? 'SCHEDULED' : arrAt > now ? 'DEPARTED' : 'ARRIVED',
    fares,
    lowestFarePoisha: prices.length > 0 ? Math.min(...prices) : null,
  };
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
