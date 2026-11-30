/** Production wiring: Neon, Upstash, Ably, SSLCommerz and Resend, each created on first use. */
import { getDb } from '../db/client';
import { sendConfirmation } from '../email/confirmation';
import { createResendMailer } from '../email/mailer';
import { redisHoldStore } from '../holds/store';
import { createPublisher } from '../realtime/publisher';
import { redisRateLimitStore } from '../security/rate-limit';
import { publicBaseUrl } from './base-url';
import { createPaymentHandlers } from './handlers';
import { createReconcileHandler } from './reconcile';
import { createSslcommerz } from './sslcommerz';

const mailer = createResendMailer();

const shared = {
  db: getDb,
  store: redisHoldStore,
  publisher: createPublisher(),
  provider: createSslcommerz(),
  notify: (bookingId: string) => sendConfirmation(getDb, mailer, bookingId),
};

export const paymentApi = createPaymentHandlers({
  ...shared,
  rateLimit: redisRateLimitStore,
  baseUrl: publicBaseUrl,
});

export const reconcilePaymentsCron = createReconcileHandler({ ...shared, now: () => new Date() });
