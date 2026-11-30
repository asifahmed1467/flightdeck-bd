/**
 * Seats derived from a layout. The only place seat counts come from: never store or hard-code
 * a capacity. Pure and client-safe.
 */
import type { CabinClass } from '@/contracts/common';
import type { AircraftLayout } from '@/contracts/flight';
import type { SeatFeature } from '@/contracts/seat-map';

export type SeatPosition = 'window' | 'middle' | 'aisle';

export type LayoutSeat = {
  seatNo: string;
  row: number;
  column: string;
  classCode: CabinClass;
  side: 'left' | 'right';
  position: SeatPosition;
  /** Static, layout-derived features (the seat map adds live status). */
  features: SeatFeature[];
};

/** Total seats, computed from the rows. */
export function seatCapacity(layout: AircraftLayout): number {
  return layout.rows.reduce((sum, row) => sum + row.columns.length, 0);
}

/** Seats per cabin class, computed from the rows. */
export function seatCapacityByClass(layout: AircraftLayout): Partial<Record<CabinClass, number>> {
  const counts: Partial<Record<CabinClass, number>> = {};
  for (const row of layout.rows) counts[row.classCode] = (counts[row.classCode] ?? 0) + row.columns.length;
  return counts;
}

function positionOf(layout: AircraftLayout, column: string): SeatPosition {
  const index = layout.columns.indexOf(column);
  if (index === 0 || index === layout.columns.length - 1) return 'window';
  const before = layout.columns[index - 1];
  if (layout.aisleAfter.includes(column) || (before !== undefined && layout.aisleAfter.includes(before))) {
    return 'aisle';
  }
  return 'middle';
}

function sideOf(layout: AircraftLayout, column: string): 'left' | 'right' {
  const firstAisle = layout.aisleAfter[0] ?? layout.columns[0] ?? 'A';
  return layout.columns.indexOf(column) <= layout.columns.indexOf(firstAisle) ? 'left' : 'right';
}

const near = (row: number, facilities: AircraftLayout['galleys']) =>
  facilities.some((f) => Math.abs(f.nearRow - row) <= 1);

/** Every physical seat, sorted by row then column, with layout-derived features. */
export function layoutSeats(layout: AircraftLayout): LayoutSeat[] {
  const lastRow = layout.rows.length;
  return layout.rows.flatMap(({ row, columns, classCode }) =>
    columns.map((column) => {
      const position = positionOf(layout, column);
      const features: SeatFeature[] = [position];
      if (layout.exitRows.includes(row)) features.push('exit');
      if (layout.bulkheadRows.includes(row)) features.push('bulkhead');
      if (position === 'window' && layout.wingRows.includes(row)) features.push('wing');
      if (layout.propRows.includes(row)) features.push('propeller');
      if (layout.engineRows.includes(row)) features.push('engine');
      if (near(row, layout.lavatories)) features.push('nearLavatory');
      if (near(row, layout.galleys)) features.push('nearGalley');
      // Seats in front of an exit row, and the last row (against the rear wall), recline less.
      const beforeExit = layout.exitRows.includes(row + 1) && !layout.exitRows.includes(row);
      if (beforeExit || row === lastRow) features.push('limitedRecline');
      return {
        seatNo: `${row}${column}`,
        row,
        column,
        classCode,
        side: sideOf(layout, column),
        position,
        features,
      };
    }),
  );
}
