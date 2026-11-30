/** Where everything in the 3D cabin goes. Pure. Nose towards -z, left window at -x. */
import type { AircraftLayout } from '@/contracts/flight';

export const SEAT_WIDTH = 0.5;
const SEAT_GAP = 0.06;
const AISLE = 0.45;
const ROW_UNIT = 0.85; // scene units per 30 inches of pitch
const EXIT_GAP = 0.25;
/** Room in front of the first row and behind the last for galleys and lavatories. */
export const END_SPACE = 1.5;

export interface CabinGeometry {
  /** Seat number -> floor position. */
  seats: Map<string, { x: number; z: number; row: number }>;
  rowZ: Map<number, number>;
  /** Half the inner width of the cabin. */
  halfWidth: number;
  /** z of the cabin ends. */
  front: number;
  rear: number;
}

export function cabinGeometry(layout: AircraftLayout): CabinGeometry {
  const offsets: number[] = [];
  let x = 0;
  for (const column of layout.columns) {
    offsets.push(x + SEAT_WIDTH / 2);
    x += SEAT_WIDTH + (layout.aisleAfter.includes(column) ? AISLE : SEAT_GAP);
  }
  const width = (offsets.at(-1) ?? 0) + SEAT_WIDTH / 2;

  let z = 0;
  const rowZ = new Map<number, number>();
  for (const row of layout.rows) {
    z += (row.pitchInches / 30) * ROW_UNIT + (layout.exitRows.includes(row.row) ? EXIT_GAP : 0);
    rowZ.set(row.row, z);
  }
  const middle = (z + ROW_UNIT) / 2;
  for (const [row, at] of rowZ) rowZ.set(row, at - middle);

  const seats = new Map<string, { x: number; z: number; row: number }>();
  for (const row of layout.rows) {
    for (const column of row.columns) {
      const at = offsets[layout.columns.indexOf(column)] ?? 0;
      seats.set(`${String(row.row)}${column}`, {
        x: at - width / 2,
        z: rowZ.get(row.row) ?? 0,
        row: row.row,
      });
    }
  }
  const first = rowZ.get(1) ?? 0;
  const last = rowZ.get(layout.rows.length) ?? 0;
  return { seats, rowZ, halfWidth: width / 2 + 0.22, front: first - END_SPACE, rear: last + END_SPACE };
}

/** Centre and length along z of a run of rows (wing, propeller or engine rows). */
export function rowSpan(geometry: CabinGeometry, rows: readonly number[]) {
  const zs = rows.flatMap((row) => geometry.rowZ.get(row) ?? []);
  if (zs.length === 0) return null;
  const from = Math.min(...zs);
  const to = Math.max(...zs);
  return { centre: (from + to) / 2, length: to - from + ROW_UNIT };
}

/** Height of the hull's axis above the cabin floor. */
export const HULL_AXIS = 0.3;
/** Nose and tail cone lengths, in hull radii. */
export const NOSE_RADII = 1.9;
export const TAIL_RADII = 2.7;
/** Span of one wing panel, beyond the hull. */
export const WING_SPAN = 6.5;

export const hullRadius = (geometry: CabinGeometry) => geometry.halfWidth + 0.18;

/** The whole aircraft's footprint: nose tip, tail tip and wing tips. */
export function airframeExtent(geometry: CabinGeometry) {
  const radius = hullRadius(geometry);
  const nose = geometry.front - radius * NOSE_RADII;
  const tail = geometry.rear + radius * TAIL_RADII;
  return { nose, tail, centre: (nose + tail) / 2, length: tail - nose, span: 2 * (radius + WING_SPAN) };
}

export const easeInOut =(t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
export const easeOutBack = (t: number) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;
export const unit = (t: number) => Math.min(1, Math.max(0, t));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Intro timeline in seconds. */
export const INTRO = {
  flight: 2.4,
  roofFrom: 0.8,
  roofTo: 2.1,
  seatsFrom: 1.3,
  seatsSpread: 1.2,
  seatPop: 0.4,
  fade: 0.6,
  end: 3,
} as const;
