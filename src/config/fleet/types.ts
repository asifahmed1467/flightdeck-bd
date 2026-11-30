/**
 * Aircraft types: the single source of truth for specs and cabin layouts (seed, contracts,
 * mocks, seat map, Fleet page, Seat Score engine). Client-safe: no server imports.
 *
 * Generic models only: no airline or manufacturer names. Codes are internal; display `name`.
 * Capacity is never written down: it is computed from `layout.rows` (see seats.ts).
 */
import type { AircraftTypeCode, CabinClass } from '@/contracts/common';
import type { AircraftType, LayoutRow } from '@/contracts/flight';

type Cabin = { classCode: CabinClass; from: number; to: number; columns: string[]; pitchInches: number };

/** Expands cabin ranges into one row entry per row; `overrides` replaces whole rows (partial rows). */
function buildRows(cabins: Cabin[], overrides: Partial<Record<number, string[]>> = {}): LayoutRow[] {
  return cabins.flatMap((cabin) =>
    Array.from({ length: cabin.to - cabin.from + 1 }, (_, i) => {
      const row = cabin.from + i;
      return {
        row,
        classCode: cabin.classCode,
        columns: overrides[row] ?? cabin.columns,
        pitchInches: cabin.pitchInches,
      };
    }),
  );
}

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

const TWO_TWO = ['A', 'B', 'C', 'D'];
const THREE_THREE = ['A', 'B', 'C', 'D', 'E', 'F'];

/** Long-body regional turboprop, 2-2, all economy. Row 20 is a 2-seat row (C D; the rear door is on the left). */
const TP_78: AircraftType = {
  code: 'TP-78',
  name: { en: 'Long-body turboprop', bn: 'লং-বডি টার্বোপ্রপ' },
  description: {
    en: 'High-wing twin turboprop for short regional hops, 2-2 seating.',
    bn: 'স্বল্প দূরত্বের আঞ্চলিক রুটের জন্য উঁচু ডানার দুই ইঞ্জিনের টার্বোপ্রপ, ২-২ আসন।',
  },
  kind: 'turboprop',
  specs: { lengthM: 32.8, wingspanM: 28.4, cruiseKmh: 660, rangeKm: 2000, engines: 2 },
  layout: {
    columns: TWO_TWO,
    aisleAfter: ['B'],
    rows: buildRows(
      [
        { classCode: 'POSH', from: 1, to: 4, columns: TWO_TWO, pitchInches: 34 },
        { classCode: 'STD', from: 5, to: 13, columns: TWO_TWO, pitchInches: 30 },
        { classCode: 'LITE', from: 14, to: 20, columns: TWO_TWO, pitchInches: 29 },
      ],
      { 20: ['C', 'D'] },
    ),
    wingRows: range(4, 9),
    propRows: range(5, 7),
    engineRows: [],
    exitRows: [1, 19],
    bulkheadRows: [1],
    galleys: [{ position: 'front', nearRow: 1 }],
    lavatories: [{ position: 'rear', nearRow: 20 }],
  },
};

/** Classic regional turboprop, 2-2, all economy, 18 rows. Galley and lavatory at the rear. */
const TP_72: AircraftType = {
  code: 'TP-72',
  name: { en: 'Classic turboprop', bn: 'ক্লাসিক টার্বোপ্রপ' },
  description: {
    en: 'Efficient high-wing twin turboprop for regional routes, 2-2 seating.',
    bn: 'আঞ্চলিক রুটের জন্য সাশ্রয়ী উঁচু ডানার দুই ইঞ্জিনের টার্বোপ্রপ, ২-২ আসন।',
  },
  kind: 'turboprop',
  specs: { lengthM: 27.2, wingspanM: 27.1, cruiseKmh: 510, rangeKm: 1500, engines: 2 },
  layout: {
    columns: TWO_TWO,
    aisleAfter: ['B'],
    rows: buildRows([
      { classCode: 'POSH', from: 1, to: 3, columns: TWO_TWO, pitchInches: 34 },
      { classCode: 'STD', from: 4, to: 11, columns: TWO_TWO, pitchInches: 30 },
      { classCode: 'LITE', from: 12, to: 18, columns: TWO_TWO, pitchInches: 29 },
    ]),
    wingRows: range(3, 8),
    propRows: range(3, 5),
    engineRows: [],
    exitRows: [1, 18],
    bulkheadRows: [1],
    galleys: [{ position: 'rear', nearRow: 18 }],
    lavatories: [{ position: 'rear', nearRow: 18 }],
  },
};

/** Narrowbody twin jet: Business rows 1-2 (2-2), Posh 3-7, Standard 8-20, Lite 21-31 (3-3). */
const JET_189: AircraftType = {
  code: 'JET-189',
  name: { en: 'Narrowbody jet', bn: 'ন্যারোবডি জেট' },
  description: {
    en: 'Low-wing twin jet for trunk routes, with a Business cabin up front.',
    bn: 'প্রধান রুটের জন্য নিচু ডানার দুই ইঞ্জিনের জেট, সামনে বিজনেস কেবিন।',
  },
  kind: 'jet',
  specs: { lengthM: 39.5, wingspanM: 35.8, cruiseKmh: 840, rangeKm: 5400, engines: 2 },
  layout: {
    columns: THREE_THREE,
    aisleAfter: ['C'],
    rows: buildRows([
      { classCode: 'BIZ', from: 1, to: 2, columns: ['A', 'C', 'D', 'F'], pitchInches: 38 },
      { classCode: 'POSH', from: 3, to: 7, columns: THREE_THREE, pitchInches: 34 },
      { classCode: 'STD', from: 8, to: 20, columns: THREE_THREE, pitchInches: 30 },
      { classCode: 'LITE', from: 21, to: 31, columns: THREE_THREE, pitchInches: 29 },
    ]),
    wingRows: range(12, 20),
    propRows: [],
    engineRows: range(11, 14),
    exitRows: [14, 15],
    bulkheadRows: [1, 3],
    galleys: [
      { position: 'front', nearRow: 1 },
      { position: 'rear', nearRow: 31 },
    ],
    lavatories: [
      { position: 'front', nearRow: 1 },
      { position: 'rear', nearRow: 31 },
    ],
  },
};

export const AIRCRAFT_TYPES: readonly AircraftType[] = [TP_78, TP_72, JET_189];

const BY_CODE = new Map(AIRCRAFT_TYPES.map((t) => [t.code, t]));

export function getAircraftType(code: AircraftTypeCode): AircraftType {
  const type = BY_CODE.get(code);
  if (!type) throw new RangeError(`Unknown aircraft type ${code}`);
  return type;
}
