/**
 * Seat holds (10 minutes). One hold covers all seats of one booking-in-progress (up to 9);
 * a user may have at most 2 active holds. Requires login.
 *
 * POST   /api/holds          header Idempotency-Key: <uuid>, body CreateHoldRequest
 *        -> 201 Hold | VALIDATION | SEAT_TAKEN (details: SeatTakenDetails) | HOLD_LIMIT_REACHED
 *           | FLIGHT_DEPARTED | UNAUTHORIZED | RATE_LIMITED | IDEMPOTENCY_CONFLICT
 *        Retrying with the same key and body returns the same Hold (200).
 * GET    /api/holds          -> HoldsResponse (current user's active holds)
 * DELETE /api/holds/:holdId  -> 204 (idempotent; releasing an expired hold is fine)
 */
import { z } from 'zod';

import { CabinClassSchema, IdSchema, InstantSchema, PoishaSchema, SeatNoSchema } from './common';
import { issue } from './issues';
import { MAX_PASSENGERS } from './search';

export const HOLD_TTL_SECONDS = 600;
export const MAX_ACTIVE_HOLDS = 2;

export const CreateHoldRequestSchema = z.object({
  flightId: IdSchema,
  seatNos: z
    .array(SeatNoSchema)
    .min(1, issue('hold.seats.min'))
    .max(MAX_PASSENGERS, issue('hold.seats.max'))
    .refine((seats) => new Set(seats).size === seats.length, issue('hold.seats.max')),
});
export type CreateHoldRequest = z.input<typeof CreateHoldRequestSchema>;

export const HoldSchema = z.object({
  holdId: IdSchema,
  flightId: IdSchema,
  seats: z.array(z.object({ seatNo: SeatNoSchema, classCode: CabinClassSchema, pricePoisha: PoishaSchema })),
  /** Server time; drive the countdown from this, not from the client clock at request time. */
  expiresAt: InstantSchema,
  createdAt: InstantSchema,
});
export type Hold = z.infer<typeof HoldSchema>;

export const HoldsResponseSchema = z.object({ holds: z.array(HoldSchema).max(MAX_ACTIVE_HOLDS) });
export type HoldsResponse = z.infer<typeof HoldsResponseSchema>;
