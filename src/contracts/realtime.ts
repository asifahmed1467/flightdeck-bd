/**
 * Realtime seat events, published by the server on Ably channel `flight:<flightId>`
 * (SeatMapResponse.channel). Clients subscribe only; they never publish.
 * Token auth: GET /api/realtime/token -> Ably TokenRequest (Phase 3).
 */
import { z } from 'zod';

import { IdSchema, InstantSchema, SeatNoSchema } from './common';

export const SEAT_EVENT_NAMES = ['seat.held', 'seat.released', 'seat.booked'] as const;
export const SeatEventNameSchema = z.enum(SEAT_EVENT_NAMES);

export const SeatEventSchema = z.object({
  name: SeatEventNameSchema,
  flightId: IdSchema,
  seatNos: z.array(SeatNoSchema).min(1),
  /** The hold id, so the holder's own tab can ignore its own event. */
  holdId: IdSchema.nullable(),
  at: InstantSchema,
});
export type SeatEvent = z.infer<typeof SeatEventSchema>;

export const flightChannel = (flightId: string) => `flight:${flightId}`;
