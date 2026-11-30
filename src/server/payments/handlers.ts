/** Payment routes (contracts/payment.ts). */
import { desc, eq } from 'drizzle-orm';

import { IDEMPOTENCY_KEY_HEADER, IdempotencyKeySchema } from '../../contracts/common';
import {
  InitPaymentRequestSchema,
  InitPaymentResponseSchema,
  PaymentResultQuerySchema,
  type PaymentStatus,
  PaymentStatusQuerySchema,
  PaymentStatusResponseSchema,
  SslcommerzIpnSchema,
} from '../../contracts/payment';
import { requireUser } from '../auth/session';
import { findOwnBooking } from '../bookings/lookup';
import { isOpen } from '../bookings/state';
import { onDb } from '../db/guard';
import { payments } from '../db/schema';
import { AppError } from '../errors';
import { guarded } from '../holds/store';
import { readForm, readJson } from '../request';
import { clientIp, enforceRateLimit, type RateLimitStore, type RateRule } from '../security/rate-limit';
import { softLimiter } from '../security/soft-limit';
import { withApi } from '../with-api';
import { initPayment } from './init';
import { type NotificationDeps, processNotification } from './notification';
import { markUnpaid } from './unpaid';

export const PAYMENT_RATE_RULE: RateRule = { name: 'payments-user', limit: 10, windowSeconds: 60 };
/** The result page polls this. */
export const PAYMENT_STATUS_RATE_RULE: RateRule = {
  name: 'payments-status-user',
  limit: 120,
  windowSeconds: 60,
};
// The gateway calls from few addresses: a wide cap, only against floods.
export const PAYMENT_IPN_RATE_RULE: RateRule = { name: 'payments-ipn-ip', limit: 600, windowSeconds: 60 };
export const PAYMENT_RETURN_RATE_RULE: RateRule = {
  name: 'payments-return-ip',
  limit: 60,
  windowSeconds: 60,
};

export type PaymentDeps = Omit<NotificationDeps, 'now'> & {
  rateLimit: RateLimitStore;
  /** The public origin the gateway sends the browser and IPNs back to. */
  baseUrl: (req: Request) => string;
  now?: () => Date;
};

const NO_STORE = { 'cache-control': 'no-store' };
const reply = (body: unknown) => Response.json(body, { headers: NO_STORE });
const redirect = (location: string) =>
  new Response(null, { status: 303, headers: { ...NO_STORE, location } });

export function createPaymentHandlers(input: PaymentDeps) {
  const deps = { ...input, now: input.now ?? (() => new Date()), store: guarded(input.store) };
  const userFor = (req: Request) => onDb(() => requireUser(deps.db, req, deps.now()));

  // These fail open: an unreachable limiter must never stop money being recorded.
  const softLimit = softLimiter(deps.rateLimit);

  return {
    init: withApi(async (req) => {
      const user = await userFor(req);
      await enforceRateLimit(deps.rateLimit, PAYMENT_RATE_RULE, user.id);
      const idempotencyKey = IdempotencyKeySchema.parse(req.headers.get(IDEMPOTENCY_KEY_HEADER) ?? '');
      const { pnr } = InitPaymentRequestSchema.parse(await readJson(req));
      const session = await initPayment(deps, {
        userId: user.id,
        pnr,
        idempotencyKey,
        baseUrl: deps.baseUrl(req),
      });
      return reply(InitPaymentResponseSchema.parse(session));
    }),

    status: withApi(async (req) => {
      const user = await userFor(req);
      await softLimit(PAYMENT_STATUS_RATE_RULE, user.id);
      const { pnr } = PaymentStatusQuerySchema.parse(Object.fromEntries(new URL(req.url).searchParams));
      const booking = await findOwnBooking(deps, user.id, pnr);
      const attempts = await onDb(async () =>
        deps
          .db()
          .select({ status: payments.status })
          .from(payments)
          .where(eq(payments.bookingId, booking.id))
          .orderBy(desc(payments.createdAt)),
      );
      // Money that arrived matters more than a newer attempt.
      const find = (status: PaymentStatus) => attempts.find((a) => a.status === status);
      const paymentStatus = (find('VALIDATED') ?? find('REVIEW') ?? attempts[0])?.status ?? null;
      const final =
        !isOpen(booking.status) || ['FAILED', 'CANCELLED', 'REVIEW'].includes(paymentStatus ?? '');
      return reply(
        PaymentStatusResponseSchema.parse({ pnr, bookingStatus: booking.status, paymentStatus, final }),
      );
    }),

    /** Server to server: no cookies, so no CSRF check; trust comes from the validation API. */
    ipn: withApi(
      async (req) => {
        deps.provider.assertConfigured();
        await softLimit(PAYMENT_IPN_RATE_RULE, clientIp(req));
        const message = SslcommerzIpnSchema.parse(await readForm(req));
        const settlement = await processNotification(deps, message, 'ipn');
        // Recorded and flagged for review; the answer says so. A redelivery then succeeds.
        if (settlement.outcome === 'review' && settlement.reason === 'AMOUNT_MISMATCH') {
          throw new AppError('PAYMENT_AMOUNT_MISMATCH');
        }
        return reply({ received: true });
      },
      { csrf: false },
    ),

    /** The browser comes back from the gateway, usually by a cross-site form POST. */
    return: withApi(
      async (req) => {
        const query = PaymentResultQuerySchema.safeParse(Object.fromEntries(new URL(req.url).searchParams));
        if (!query.success) return redirect('/');
        const { pnr, outcome } = query.data;
        // Whatever goes wrong here, the user lands on the result page, which polls the truth.
        try {
          await softLimit(PAYMENT_RETURN_RATE_RULE, clientIp(req));
          const form = req.method === 'POST' ? await readForm(req) : {};
          const tranId = form['tran_id'];
          if (outcome === 'success') {
            const message = SslcommerzIpnSchema.safeParse(form);
            if (message.success) await processNotification(deps, message.data, 'return');
          } else if (tranId) {
            await markUnpaid(deps.db(), tranId, outcome === 'cancel' ? 'CANCELLED' : 'FAILED');
          }
        } catch (error) {
          console.warn('[payments] return not processed', error);
        }
        return redirect(`/book/result?pnr=${pnr}&outcome=${outcome}`);
      },
      { csrf: false },
    ),
  };
}
