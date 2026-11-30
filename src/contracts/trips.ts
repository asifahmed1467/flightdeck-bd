/**
 * Trips, and cancelling or changing a paid booking. Requires login; owner only.
 *
 * GET   /api/trips                      -> TripsResponse
 * GET   /api/bookings/:pnr/cancel       -> CancelQuote | FLIGHT_DEPARTED | INVALID_STATE
 * POST  /api/bookings/:pnr/cancel       CancelBookingRequest -> CancelResult | INVALID_STATE
 * POST  /api/bookings/:pnr/change-quote ChangeQuoteRequest   -> ChangeQuote | HOLD_EXPIRED | INVALID_STATE
 * PATCH /api/bookings/:pnr              ChangeBookingRequest -> ChangeResult
 *       | HOLD_EXPIRED | SEAT_TAKEN | FLIGHT_DEPARTED | INVALID_STATE | VALIDATION
 *
 * Paid (CONFIRMED) bookings use these; unpaid ones are still cancelled with DELETE.
 * To change flight: hold seats on the new flight (POST /api/holds), quote, then PATCH with the
 * quoted amounts. If they no longer match: INVALID_STATE, details.reason "QUOTE_CHANGED".
 * Money is never moved automatically: refunds, and changes with an amount due, go to manual review.
 */
import { z } from 'zod';

import { BookingPriceSchema, BookingSchema } from './booking';
import { IdSchema, InstantSchema, PnrSchema, PoishaSchema, SeatNoSchema, SignedPoishaSchema } from './common';

export const RefundReasonSchema = z.enum(['CANCELLATION', 'FLIGHT_CANCELLED', 'FARE_DIFFERENCE']);
export type RefundReason = z.infer<typeof RefundReasonSchema>;

export const RefundSchema = z.object({
  id: IdSchema,
  amountPoisha: PoishaSchema,
  status: z.enum(['MANUAL_REVIEW', 'COMPLETED', 'REJECTED']),
  reason: RefundReasonSchema,
  createdAt: InstantSchema,
});
export type Refund = z.infer<typeof RefundSchema>;

export const PendingChangeSchema = z.object({
  flightId: IdSchema,
  duePoisha: PoishaSchema,
  createdAt: InstantSchema,
});

export const TripSchema = z.object({
  booking: BookingSchema,
  /** What the UI may offer right now. */
  actions: z.object({
    pay: z.boolean(),
    cancel: z.boolean(),
    change: z.boolean(),
    boardingPass: z.boolean(),
  }),
  fareRules: z.object({
    /** Every seated passenger's fare is refundable. */
    refundable: z.boolean(),
    /** Total change fee for the booking; null = changes not allowed. */
    changeFeePoisha: PoishaSchema.nullable(),
  }),
  refunds: z.array(RefundSchema),
  /** A change waiting for manual review (amount due); the booking is still unchanged. */
  pendingChange: PendingChangeSchema.nullable(),
});
export type Trip = z.infer<typeof TripSchema>;

export const TripsResponseSchema = z.object({
  /** Not yet arrived and still live; soonest first. */
  upcoming: z.array(TripSchema),
  /** Flown, cancelled or expired; latest first. */
  past: z.array(TripSchema),
});
export type TripsResponse = z.infer<typeof TripsResponseSchema>;

export const CancelQuoteSchema = z.object({
  pnr: PnrSchema,
  refundPoisha: PoishaSchema,
  /** Paid money that will not come back. */
  forfeitedPoisha: PoishaSchema,
  /** True when the airline cancelled the flight: everything is refunded. */
  flightCancelled: z.boolean(),
});
export type CancelQuote = z.infer<typeof CancelQuoteSchema>;

export const CancelBookingRequestSchema = z.object({
  /** From the quote the user accepted. */
  expectedRefundPoisha: PoishaSchema,
});
export type CancelBookingRequest = z.input<typeof CancelBookingRequestSchema>;

export const CancelResultSchema = z.object({ booking: BookingSchema, refund: RefundSchema.nullable() });
export type CancelResult = z.infer<typeof CancelResultSchema>;

export const ChangeQuoteRequestSchema = z.object({
  /** An active hold on the new flight, with one seat per seated passenger. */
  holdId: IdSchema,
  seats: z
    .array(z.object({ passengerId: IdSchema, seatNo: SeatNoSchema }))
    .min(1)
    .max(18),
});
export type ChangeQuoteRequest = z.input<typeof ChangeQuoteRequestSchema>;

export const ChangeOutcomeSchema = z.enum(['APPLIED', 'MANUAL_REVIEW']);

export const ChangeQuoteSchema = z.object({
  pnr: PnrSchema,
  flightId: IdSchema,
  newPrice: BookingPriceSchema,
  feePoisha: PoishaSchema,
  /** New total minus the current total. */
  fareDifferencePoisha: SignedPoishaSchema,
  duePoisha: PoishaSchema,
  refundPoisha: PoishaSchema,
  /** APPLIED: changes at once. MANUAL_REVIEW: money is due, so staff complete it. */
  outcome: ChangeOutcomeSchema,
});
export type ChangeQuote = z.infer<typeof ChangeQuoteSchema>;

export const ChangeBookingRequestSchema = ChangeQuoteRequestSchema.extend({
  expectedDuePoisha: PoishaSchema,
  expectedRefundPoisha: PoishaSchema,
});
export type ChangeBookingRequest = z.input<typeof ChangeBookingRequestSchema>;

export const ChangeResultSchema = z.object({
  status: ChangeOutcomeSchema,
  booking: BookingSchema,
  duePoisha: PoishaSchema,
  refund: RefundSchema.nullable(),
});
export type ChangeResult = z.infer<typeof ChangeResultSchema>;
