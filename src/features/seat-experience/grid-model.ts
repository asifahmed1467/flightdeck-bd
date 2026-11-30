/**
 * Pure geometry of the 2D seat grid. Rows and columns come from the layout, so
 * partial rows keep their column alignment and counts are never written down.
 */
import type { AircraftLayout, LayoutRow } from '@/contracts/flight';
import type { Seat } from '@/contracts/seat-map';

export interface GridRow {
  row: number;
  classCode: LayoutRow['classCode'];
  /** One entry per layout column, left to right; null where the row has no seat. */
  cells: (Seat | null)[];
}

export function gridRows(layout: AircraftLayout, seats: readonly Seat[]): GridRow[] {
  const byNo = new Map(seats.map((seat) => [seat.seatNo, seat]));
  return layout.rows.map(({ row, classCode }) => ({
    row,
    classCode,
    cells: layout.columns.map((column) => byNo.get(`${row}${column}`) ?? null),
  }));
}

/**
 * CSS grid placement: track 1 is the row number, then one track per column with
 * an extra narrow track after each aisle column.
 */
export function gridTracks(layout: AircraftLayout): { template: string; column: number[] } {
  const tracks = ['1.75rem'];
  const column = layout.columns.map((letter) => {
    tracks.push('minmax(2.75rem, 3.25rem)');
    const index = tracks.length;
    if (layout.aisleAfter.includes(letter)) tracks.push('1rem');
    return index;
  });
  return { template: tracks.join(' '), column };
}

const PAGE_ROWS = 5;

/** The seat in `row` closest to a column index (ties go left). */
function nearest(row: GridRow, index: number): Seat | undefined {
  for (let distance = 0; distance < row.cells.length; distance += 1) {
    const seat = row.cells[index - distance] ?? row.cells[index + distance];
    if (seat) return seat;
  }
  return undefined;
}

const seatsIn = (row: GridRow | undefined) => row?.cells.filter((cell) => cell !== null) ?? [];

/** Seat number that keyboard focus moves to, or null if the key is not a grid key. */
export function nextFocus(rows: GridRow[], from: string, key: string, ctrl: boolean): string | null {
  const r = rows.findIndex((row) => row.cells.some((cell) => cell?.seatNo === from));
  const current = rows[r];
  if (!current) return null;
  const c = current.cells.findIndex((cell) => cell?.seatNo === from);
  const inRow = seatsIn(current);
  const position = inRow.findIndex((seat) => seat.seatNo === from);
  const vertical = (step: number) => {
    const target = rows[Math.min(rows.length - 1, Math.max(0, r + step))];
    return (target && nearest(target, c)?.seatNo) ?? from;
  };

  switch (key) {
    case 'ArrowLeft':
      return inRow[position - 1]?.seatNo ?? from;
    case 'ArrowRight':
      return inRow[position + 1]?.seatNo ?? from;
    case 'ArrowUp':
      return vertical(-1);
    case 'ArrowDown':
      return vertical(1);
    case 'PageUp':
      return vertical(-PAGE_ROWS);
    case 'PageDown':
      return vertical(PAGE_ROWS);
    case 'Home':
      return (ctrl ? seatsIn(rows[0])[0] : inRow[0])?.seatNo ?? from;
    case 'End':
      return (ctrl ? seatsIn(rows.at(-1)).at(-1) : inRow.at(-1))?.seatNo ?? from;
    default:
      return null;
  }
}
