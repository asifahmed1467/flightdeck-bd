/**
 * Bookings. State machine: HELD -> PENDING_PAYMENT -> CONFIRMED | EXPIRED | CANCELLED.
 * Requires login. The server recomputes every price; client totals are display-only.
 *
 * POST   /api/bookings        header Idempotency-Key, body CreateBookingRequest
 *        -> 201 Booking | VALIDATION | HOLD_EXPIRED | INVALID_STATE | IDEMPOTENCY_CONFLICT
 * GET    /api/bookings        -> BookingsResponse (current user's, newest first)
 * GET    /api/bookings/:pnr   -> Booking | NOT_FOUND
 * DELETE /api/bookings/:pnr   -> Booking (status CANCELLED) | INVALID_STATE
 * (PATCH change rules arrive in Phase 5.)
 */
import { z } from 'zod';

import { findPromo } from '../config/promo';

import {
  BdPhoneSchema,
  CabinClassSchema,
  CurrencySchema,
  DateKeySchema,
  IdSchema,
  InstantSchema,
  PnrSchema,
  PoishaSchema,
  SeatNoSchema,
} from './common';
import { EmailSchema } from './auth';
import { FlightSummarySchema, PriceLineSchema } from './flight';
import { issue } from './issues';
import { MAX_PASSENGERS } from './search';

export const BookingStatusSchema = z.enum(['HELD', 'PENDING_PAYMENT', 'CONFIRMED', 'EXPIRED', 'CANCELLED']);
export type BookingStatus = z.infer<typeof BookingStatusSchema>;

export const PassengerTypeSchema = z.enum(['ADT', 'CHD', 'INF']);
export type PassengerType = z.infer<typeof PassengerTypeSchema>;

export const DocTypeSchema = z.enum(['NID', 'PASSPORT', 'BIRTH_CERT']);

export const PassengerInputSchema = z
  .object({
    type: PassengerTypeSchema,
    fullName: z
      .string(issue('passenger.fullName.required'))
      .trim()
      .min(1, issue('passenger.fullName.required'))
      .max(80, issue('passenger.fullName.tooLong')),
    dob: DateKeySchema.optional(),
    /** Optional on domestic flights; encrypted at rest (AES-GCM) and never returned in full. */
    document: z
      .object({
        type: DocTypeSchema,
        number: z
          .string()
          .trim()
          .regex(/^[A-Za-z0-9]{6,20}$/, issue('passenger.document.invalid')),
      })
      .optional(),
    /** Seat from the hold; infants (INF) have no seat. */
    seatNo: SeatNoSchema.optional(),
  })
  .refine((p) => (p.type === 'INF' ? p.seatNo === undefined : p.seatNo !== undefined), {
    path: ['seatNo'],
    error: 'seat.seatNo.invalid',
  })
  .refine((p) => p.type === 'ADT' || p.dob !== undefined, {
    path: ['dob'],
    error: 'passenger.dob.invalid',
  });
export type PassengerInput = z.input<typeof PassengerInputSchema>;

export const CreateBookingRequestSchema = z.object({
  holdId: IdSchema,
  passengers: z
    .array(PassengerInputSchema)
    .min(1)
    .max(MAX_PASSENGERS * 2, issue('passenger.count.max')),
  contact: z.object({
    email: EmailSchema,
    phone: BdPhoneSchema('contact.phone.invalid'),
  }),
  /** Optional promo code; the server applies its discount. Unknown codes are refused. */
  promoCode: z
    .string()
    .trim()
    .max(20, issue('promo.code.invalid'))
    .refine((code) => findPromo(code) !== null, issue('promo.code.invalid'))
    .optional(),
});
export type CreateBookingRequest = z.input<typeof CreateBookingRequestSchema>;

export const BookedPassengerSchema = z.object({
  id: IdSchema,
  type: PassengerTypeSchema,
  fullName: z.string(),
  seatNo: SeatNoSchema.nullable(),
  classCode: CabinClassSchema,
  /** Masked, e.g. "NID ••••4321"; null when none was given. */
  documentMasked: z.string().nullable(),
});
export type BookedPassenger = z.infer<typeof BookedPassengerSchema>;

export const BookingPriceSchema = z.object({
  lines: z.array(PriceLineSchema),
  totalPoisha: PoishaSchema,
  currency: CurrencySchema,
});

export const BookingSchema = z.object({
  id: IdSchema,
  pnr: PnrSchema,
  status: BookingStatusSchema,
  flight: FlightSummarySchema.omit({ fares: true, lowestFarePoisha: true }),
  passengers: z.array(BookedPassengerSchema),
  price: BookingPriceSchema,
  /** Pay before this instant (hold expiry); null once CONFIRMED / closed. */
  payBy: InstantSchema.nullable(),
  createdAt: InstantSchema,
});
export type Booking = z.infer<typeof BookingSchema>;

export const BookingsResponseSchema = z.object({ bookings: z.array(BookingSchema) });
export type BookingsResponse = z.infer<typeof BookingsResponseSchema>;
