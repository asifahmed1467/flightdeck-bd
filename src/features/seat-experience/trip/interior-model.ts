/**
 * The cabin around one passenger, in metres. The passenger sits at z = 0 facing -z, left
 * window at -x. Row spacing is the real seat pitch, so legroom looks as it measures. Pure.
 */
import type { AircraftLayout, LayoutRow } from '@/contracts/flight';
import type { Seat } from '@/contracts/seat-map';

export const SEAT_W = 0.46;
const GAP = 0.03;
const AISLE_W = 0.48;
const INCH = 0.0254;
const EXIT_EXTRA = 0.2;
const ROWS_AHEAD = 4;
const ROWS_BEHIND = 3;

export interface InteriorSeat {
  x: number;
  z: number;
  classCode: LayoutRow['classCode'];
  selected: boolean;
}

export interface Interior {
  seats: InteriorSeat[];
  rows: { row: number; z: number }[];
  halfWidth: number;
  /** Centres of the aisles. */
  aisles: number[];
  /** The passenger's seat. */
  x: number;
  /** The aisle used to reach it. */
  aisleX: number;
  /** z of a wall in front of the first drawn row, when there is one. */
  bulkheadZ: number | null;
  front: number;
  back: number;
  pitchInches: number;
}

export function interiorFor(layout: AircraftLayout, seat: Pick<Seat, 'row' | 'column'>): Interior {
  const offsets: number[] = [];
  const gaps: number[] = [];
  let x = 0;
  for (const column of layout.columns) {
    offsets.push(x + SEAT_W / 2);
    x += SEAT_W;
    if (layout.aisleAfter.includes(column)) {
      gaps.push(x + AISLE_W / 2);
      x += AISLE_W;
    } else x += GAP;
  }
  const width = (offsets.at(-1) ?? 0) + SEAT_W / 2;
  const across = (column: string) =>
    (offsets[layout.columns.indexOf(column as LayoutRow['columns'][number])] ?? 0) - width / 2;

  const own = layout.rows.find((r) => r.row === seat.row);
  const pitchOf = (r: LayoutRow) => r.pitchInches * INCH + (layout.exitRows.includes(r.row) ? EXIT_EXTRA : 0);
  // A bulkhead hides whatever is in front of it.
  const wallRow = layout.bulkheadRows.filter((r) => r <= seat.row && r >= seat.row - ROWS_AHEAD).at(-1);
  const first = Math.max(1, wallRow ?? seat.row - ROWS_AHEAD);
  const drawn = layout.rows.filter((r) => r.row >= first && r.row <= seat.row + ROWS_BEHIND);

  const z = new Map<number, number>([[seat.row, 0]]);
  for (let i = drawn.findIndex((r) => r.row === seat.row); i > 0; i -= 1) {
    const here = drawn[i];
    const ahead = drawn[i - 1];
    if (here && ahead) z.set(ahead.row, (z.get(here.row) ?? 0) - pitchOf(here));
  }
  for (const r of drawn.filter((row) => row.row > seat.row)) {
    z.set(r.row, (z.get(r.row - 1) ?? 0) + pitchOf(r));
  }

  const firstDrawn = drawn[0];
  const walled = firstDrawn && (firstDrawn.row === 1 || firstDrawn.row === wallRow);
  const bulkheadZ = walled ? (z.get(firstDrawn.row) ?? 0) - pitchOf(firstDrawn) + 0.12 : null;
  const aisles = gaps.map((g) => g - width / 2);
  const seatX = across(seat.column);

  return {
    seats: drawn.flatMap((r) =>
      r.columns.map((column) => ({
        x: across(column),
        z: z.get(r.row) ?? 0,
        classCode: r.classCode,
        selected: r.row === seat.row && column === seat.column,
      })),
    ),
    rows: drawn.map((r) => ({ row: r.row, z: z.get(r.row) ?? 0 })),
    halfWidth: width / 2 + 0.1,
    aisles,
    x: seatX,
    aisleX: [...aisles].sort((a, b) => Math.abs(a - seatX) - Math.abs(b - seatX))[0] ?? 0,
    bulkheadZ,
    front: bulkheadZ ?? (z.get(first) ?? 0) - 2.5,
    back: (z.get(drawn.at(-1)?.row ?? seat.row) ?? 0) + 2.6,
    pitchInches: own?.pitchInches ?? 30,
  };
}
