/**
 * Payments via SSLCommerz (bKash, Nagad, Rocket, cards) behind a PaymentProvider interface.
 *
 * POST /api/payments/init  header Idempotency-Key, body InitPaymentRequest
 *      -> 200 InitPaymentResponse (redirect the browser to redirectUrl)
 *       | INVALID_STATE | HOLD_EXPIRED | UPSTREAM_UNAVAILABLE
 * After paying, SSLCommerz returns the user to /book/result?pnr=<pnr>&outcome=success|fail|cancel.
 * The outcome in the URL is a hint only: poll GET /api/payments/status?pnr=<pnr> until `final`.
 *
 * POST /api/payments/ipn   (server-to-server, form-encoded SslcommerzIpn; not for the UI)
 */
import { z } from 'zod';

import { IdSchema, InstantSchema, PnrSchema, PoishaSchema } from './common';
import { BookingStatusSchema } from './booking';

export const PaymentProviderSchema = z.enum(['sslcommerz']);
export const PaymentStatusSchema = z.enum([
  'INITIATED',
  'VALIDATED',
  'FAILED',
  'CANCELLED',
  'REFUNDED',
  'REVIEW',
]);
export type PaymentStatus = z.infer<typeof PaymentStatusSchema>;

export const InitPaymentRequestSchema = z.object({ pnr: PnrSchema });
export type InitPaymentRequest = z.infer<typeof InitPaymentRequestSchema>;

export const InitPaymentResponseSchema = z.object({
  paymentId: IdSchema,
  provider: PaymentProviderSchema,
  /** Provider-hosted payment page. */
  redirectUrl: z.url({ protocol: /^https$/ }),
  amountPoisha: PoishaSchema,
  payBy: InstantSchema,
});
export type InitPaymentResponse = z.infer<typeof InitPaymentResponseSchema>;

export const PaymentResultOutcomeSchema = z.enum(['success', 'fail', 'cancel']);
export const PaymentResultQuerySchema = z.object({ pnr: PnrSchema, outcome: PaymentResultOutcomeSchema });

export const PaymentStatusQuerySchema = z.object({ pnr: PnrSchema });
export const PaymentStatusResponseSchema = z.object({
  pnr: PnrSchema,
  bookingStatus: BookingStatusSchema,
  paymentStatus: PaymentStatusSchema.nullable(),
  /** True when polling can stop (CONFIRMED, FAILED, CANCELLED, EXPIRED, REVIEW). */
  final: z.boolean(),
});
export type PaymentStatusResponse = z.infer<typeof PaymentStatusResponseSchema>;

/**
 * SSLCommerz IPN fields we rely on (form-encoded; other fields are kept raw). The IPN is never
 * trusted on its own: the server re-validates val_id with the provider's validation API.
 */
export const SslcommerzIpnSchema = z.looseObject({
  tran_id: z.string().min(1),
  val_id: z.string().min(1).optional(),
  status: z.enum(['VALID', 'VALIDATED', 'FAILED', 'CANCELLED', 'UNATTEMPTED', 'EXPIRED']),
  amount: z.string().regex(/^\d+(\.\d{1,2})?$/),
  currency: z.string(),
  bank_tran_id: z.string().optional(),
  verify_sign: z.string().optional(),
  verify_key: z.string().optional(),
});
export type SslcommerzIpn = z.infer<typeof SslcommerzIpnSchema>;
