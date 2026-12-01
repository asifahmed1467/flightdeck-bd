/** What each cabin on this flight offers right now, front to back. Pure. */
import type { CabinClass } from '@/contracts/common';
import type { Seat } from '@/contracts/seat-map';

export interface ClassSummary {
  classCode: CabinClass;
  /** Seats that can still be chosen. */
  free: number;
  /** The cheapest of them; null when the cabin is full. */
  fromPoisha: number | null;
  rows: number[];
}

export function classSummaries(seats: readonly Seat[]): ClassSummary[] {
  const found = new Map<CabinClass, ClassSummary>();
  for (const seat of [...seats].sort((a, b) => a.row - b.row)) {
    const entry = found.get(seat.classCode) ?? {
      classCode: seat.classCode,
      free: 0,
      fromPoisha: null,
      rows: [],
    };
    if (!entry.rows.includes(seat.row)) entry.rows.push(seat.row);
    if (seat.status === 'available' || seat.status === 'heldByMe') {
      entry.free += 1;
      entry.fromPoisha = Math.min(entry.fromPoisha ?? seat.pricePoisha, seat.pricePoisha);
    }
    found.set(seat.classCode, entry);
  }
  return [...found.values()];
}
