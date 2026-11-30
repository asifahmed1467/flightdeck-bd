import { z } from 'zod';

import { SeatNoSchema } from './common';
import { ISSUE_KEYS } from './issues';

/**
 * Every error code the API returns. `src/server/errors.ts` must define a status and EN/BN safe
 * message for each (enforced by the type system). The UI may also key its own copy off `code`.
 */
export const ERROR_CODES = [
  // PLAN.md §5
  'SEAT_TAKEN',
  'HOLD_EXPIRED',
  'PAYMENT_FAILED',
  'PAYMENT_AMOUNT_MISMATCH',
  'FLIGHT_DEPARTED',
  'VALIDATION',
  'RATE_LIMITED',
  'UNAUTHORIZED',
  'NOT_FOUND',
  'UPSTREAM_UNAVAILABLE',
  'INTERNAL',
  // Added in Phase 1 contracts
  'FORBIDDEN', // CSRF / origin check failed, or resource belongs to someone else
  'EMAIL_TAKEN', // signup with an email that already has an account
  'INVALID_CREDENTIALS', // login: unknown email or wrong password (indistinguishable by design)
  'HOLD_LIMIT_REACHED', // more than 2 active holds per user
  'IDEMPOTENCY_CONFLICT', // same Idempotency-Key reused with a different request body
  'INVALID_STATE', // illegal booking/payment state transition (e.g. paying a cancelled booking)
] as const;

export const ErrorCodeSchema = z.enum(ERROR_CODES);
export type ErrorCode = z.infer<typeof ErrorCodeSchema>;

export const ValidationIssueSchema = z.object({
  /** Dot path of the field, e.g. "passengers.0.fullName"; "" for the whole body. */
  path: z.string(),
  /** Zod issue code, e.g. "too_small". */
  code: z.string(),
  /** Stable dictionary key when the contract defines one; prefer it over `code`. */
  rule: z.enum(ISSUE_KEYS).optional(),
});
export type ValidationIssue = z.infer<typeof ValidationIssueSchema>;

/** Known `details` shapes, by code. Other codes have no details. */
export const ValidationDetailsSchema = z.object({ issues: z.array(ValidationIssueSchema) });
export const SeatTakenDetailsSchema = z.object({
  seatNos: z.array(SeatNoSchema),
  /** Up to 3 free seats nearby with a similar Seat Score. */
  suggestions: z.array(z.object({ seatNo: SeatNoSchema, score: z.int().min(0).max(100) })).max(3),
});
export const RateLimitedDetailsSchema = z.object({ retryAfterSeconds: z.int().positive() });

export const ErrorEnvelopeSchema = z.object({
  error: z.object({
    code: ErrorCodeSchema,
    /** Safe, already localised message (from the request locale). Fine as a fallback. */
    message: z.string(),
    requestId: z.string(),
    details: z.record(z.string(), z.unknown()).optional(),
  }),
});
export type ErrorEnvelope = z.infer<typeof ErrorEnvelopeSchema>;

/** Response header with the request id (also in every error envelope). */
export const REQUEST_ID_HEADER = 'x-request-id';
