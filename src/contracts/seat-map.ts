/**
 * Seat map for one flight.
 *
 * GET /api/flights/:id/seats -> SeatMapResponse | NOT_FOUND
 * Live changes arrive on the realtime channel (src/contracts/realtime.ts).
 */
import { z } from 'zod';

import { CabinClassSchema, ColumnLetterSchema, IdSchema, PoishaSchema, SeatNoSchema } from './common';
import { AircraftSchema, AircraftTypeSchema } from './flight';
import { SeatScoreSchema } from './seat-score';

export const SeatStatusSchema = z.enum([
  'available',
  'held', // someone else holds it right now (pulse)
  'heldByMe', // in one of the current user's holds
  'booked',
  'blocked', // crew / not for sale
]);
export type SeatStatus = z.infer<typeof SeatStatusSchema>;

export const SeatFeatureSchema = z.enum([
  'window',
  'middle',
  'aisle',
  'exit',
  'bulkhead',
  'wing',
  'propeller',
  'engine',
  'nearLavatory',
  'nearGalley',
  'limitedRecline',
]);
export type SeatFeature = z.infer<typeof SeatFeatureSchema>;

export const SeatSchema = z.object({
  seatNo: SeatNoSchema,
  row: z.int().positive(),
  column: ColumnLetterSchema,
  classCode: CabinClassSchema,
  /** Which side of the aircraft, facing forward. */
  side: z.enum(['left', 'right']),
  features: z.array(SeatFeatureSchema),
  status: SeatStatusSchema,
  score: SeatScoreSchema,
  /** Adult total for this seat's class on this flight (seat selection itself is free). */
  pricePoisha: PoishaSchema,
});
export type Seat = z.infer<typeof SeatSchema>;

export const SeatMapResponseSchema = z.object({
  flightId: IdSchema,
  aircraft: AircraftSchema,
  /** Type with full layout (zones) so the 2D/3D map can draw wings, props, exits, galleys. */
  aircraftType: AircraftTypeSchema,
  /** One entry per physical seat in the layout, sorted by row then column. */
  seats: z.array(SeatSchema),
  /** Realtime channel name for this flight, e.g. "flight:<id>". */
  channel: z.string(),
});
export type SeatMapResponse = z.infer<typeof SeatMapResponseSchema>;
