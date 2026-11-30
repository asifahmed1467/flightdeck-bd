/** Sample timetable shared by the seed and the mocks. Client-safe. */
import type { Route } from '../contracts/flight';
import { dhakaDateKey, dhakaDayStartUtc } from '../lib/time';
import { ROUTES } from './network';

/** Flights exist from today up to this many days ahead. */
export const SCHEDULE_DAYS = 60;

/** Departure times, minutes after Dhaka midnight. */
const TRUNK_TIMES = [450, 630, 855, 1020, 1200];
const REGIONAL_TIMES = [525, 945];

/** Small stable hash (FNV-1a) for repeatable sample values. */
export function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h;
}

const pad = (n: number) => String(n).padStart(2, '0');

export const addDays = (dateKey: string, days: number): string =>
  dhakaDateKey(new Date(dhakaDayStartUtc(dateKey).getTime() + days * 86_400_000 + 3_600_000));

export const timesFor = (route: Route): readonly number[] =>
  route.aircraftTypeCode === 'JET-189' ? TRUNK_TIMES : REGIONAL_TIMES;

/**
 * Deterministic flight id; the last UUID group encodes route index, date and departure slot.
 * Only append to ROUTES: reordering would change ids of already seeded flights.
 */
export const flightIdFor = (routeIndex: number, date: string, slot: number): string =>
  `00000000-0000-4000-8000-${pad(routeIndex)}${date.replaceAll('-', '')}${pad(slot)}`;

/** Numbers run from NK201 upwards, one block of ten per route. */
export const flightNumberFor = (route: Route, slot: number): string =>
  `NK${201 + ROUTES.findIndex((r) => r.id === route.id) * 10 + slot}`;

export const gateOf = (flightId: string): string => String(1 + (hash(flightId) % 6));
