/** Pure seat choosing: taps, similar alternatives and "Best seat for me". */
import type { CabinClass } from '@/contracts/common';
import type { Seat } from '@/contracts/seat-map';
import type { SeatPreferences } from './preferences';

export const isFree = (seat: Seat) => seat.status === 'available' || seat.status === 'heldByMe';

export type PickOutcome = 'chosen' | 'removed' | 'unavailable' | 'maxReached';

/** Same rules as the 2D grid: one seat replaces, several fill up to the maximum. */
export function toggleSeat(
  selected: readonly string[],
  seat: Seat,
  max: number,
): { selected: string[]; outcome: PickOutcome } {
  if (selected.includes(seat.seatNo)) {
    return { selected: selected.filter((no) => no !== seat.seatNo), outcome: 'removed' };
  }
  if (!isFree(seat)) return { selected: [...selected], outcome: 'unavailable' };
  if (max > 1 && selected.length >= max) return { selected: [...selected], outcome: 'maxReached' };
  return { selected: max === 1 ? [seat.seatNo] : [...selected, seat.seatNo], outcome: 'chosen' };
}

/** Rows weigh more than columns: neighbours in a row feel closest. */
const distance = (a: Seat, b: Seat) =>
  Math.abs(a.row - b.row) * 3 + Math.abs(a.column.charCodeAt(0) - b.column.charCodeAt(0));

export const ALTERNATIVES = 3;

/**
 * Up to 3 free seats like the one that went: the server's suggestions first,
 * topped up with the same class, a similar score and a nearby row.
 */
export function alternativesFor(
  seats: readonly Seat[],
  takenNo: string,
  exclude: readonly string[],
  suggested: readonly string[] = [],
): Seat[] {
  const taken = seats.find((s) => s.seatNo === takenNo);
  const open = seats.filter(
    (s) => s.status === 'available' && s.seatNo !== takenNo && !exclude.includes(s.seatNo),
  );
  if (!taken) return [];
  const cost = (s: Seat) =>
    (s.classCode === taken.classCode ? 0 : 1000) +
    Math.abs(s.score.score - taken.score.score) * 2 +
    distance(s, taken);
  const first = suggested.flatMap((no) => open.find((s) => s.seatNo === no) ?? []);
  const rest = open.filter((s) => !first.includes(s)).sort((a, b) => cost(a) - cost(b));
  return [...first, ...rest].slice(0, ALTERNATIVES);
}

function preferenceScore(seat: Seat, prefs: SeatPreferences, lastRow: number): number {
  let total = seat.score.score;
  const third = Math.min(2, Math.floor(((seat.row - 1) * 3) / lastRow));
  if (prefs.zone === (['front', 'middle', 'rear'] as const)[third]) total += 25;
  if (prefs.position !== 'any' && seat.features.includes(prefs.position)) total += 30;
  for (const reason of seat.score.reasons) {
    if (prefs.quiet && reason.factor === 'noise') total += reason.points * 2;
    if (prefs.legroom && reason.factor === 'legroom') total += reason.points * 2;
    if (prefs.view && reason.factor === 'landmark') total += 15;
    if (prefs.sun === 'shade' && reason.key === 'seatScore.sun.shade') total += 15;
    if (prefs.sun === 'shade' && reason.key === 'seatScore.sun.inSun') total -= 15;
    if (prefs.sun === 'sun' && reason.key === 'seatScore.sun.inSun') total += 20;
  }
  return total;
}

export interface BestSeatOptions {
  count: number;
  prefs: SeatPreferences;
  /** The class chosen in the search results, if any. */
  classCode: CabinClass | null;
  /** Children or infants travel: exit rows are not allowed. */
  minors: boolean;
}

/**
 * The best group of `count` free seats: each possible first seat gathers its
 * closest good neighbours, and the highest total wins. Null if too few are free.
 */
export function bestSeats(seats: readonly Seat[], options: BestSeatOptions): string[] | null {
  const { count, prefs, classCode, minors } = options;
  const free = seats.filter((s) => isFree(s) && !(minors && s.features.includes('exit')));
  const inClass = prefs.sameClass && classCode ? free.filter((s) => s.classCode === classCode) : free;
  const pool = inClass.length >= count ? inClass : free;
  if (pool.length < count) return null;
  const lastRow = Math.max(...seats.map((s) => s.row));
  const ranked = new Map(pool.map((s) => [s.seatNo, preferenceScore(s, prefs, lastRow)]));
  const value = (s: Seat) => ranked.get(s.seatNo) ?? 0;

  let best: { total: number; group: Seat[] } | null = null;
  for (const anchor of pool) {
    const near = (s: Seat) => value(s) - distance(s, anchor) * 8;
    const others = pool
      .filter((s) => s !== anchor)
      .sort((a, b) => near(b) - near(a))
      .slice(0, count - 1);
    const total = others.reduce((sum, s) => sum + near(s), value(anchor));
    if (!best || total > best.total) best = { total, group: [anchor, ...others] };
  }
  return best?.group.map((s) => s.seatNo) ?? null;
}

export const sameSeats = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((no) => b.includes(no));
