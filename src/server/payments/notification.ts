/**
 * Handles a gateway notification (IPN, or the success return). The message is only a pointer:
 * success is believed only after the validation API confirms it. `payment_events` makes
 * redelivery harmless; an event is marked processed only once it was handled to the end.
 */
import { eq } from 'drizzle-orm';

import type { SslcommerzIpn } from '../../contracts/payment';
import { onDb } from '../db/guard';
import { paymentEvents, payments } from '../db/schema';
import { AppError } from '../errors';
import type { PaymentProvider } from './provider';
import { type SettleDeps, type Settlement, settlePayment } from './settle';
import { markUnpaid } from './unpaid';

export type NotificationDeps = SettleDeps & { provider: PaymentProvider };

export async function processNotification(
  deps: NotificationDeps,
  message: SslcommerzIpn,
  source: 'ipn' | 'return',
): Promise<Settlement> {
  const { tran_id: tranId, val_id: valId, status } = message;
  const [payment] = await onDb(async () =>
    deps.db().select({ id: payments.id }).from(payments).where(eq(payments.tranId, tranId)),
  );
  // Unknown transactions never reach the gateway API.
  if (!payment) throw new AppError('NOT_FOUND');

  const eventId = `sslcommerz:${tranId}:${valId ?? '-'}:${status}`;
  const processed = await onDb(async () => {
    // Card details and signatures are not kept.
    const { amount, currency, bank_tran_id: bankTranId } = message;
    const payload = { source, tranId, valId, status, amount, currency, bankTranId };
    await deps
      .db()
      .insert(paymentEvents)
      .values({ providerEventId: eventId, payload, receivedAt: deps.now() })
      .onConflictDoNothing();
    const [event] = await deps
      .db()
      .select({ processedAt: paymentEvents.processedAt })
      .from(paymentEvents)
      .where(eq(paymentEvents.providerEventId, eventId));
    return Boolean(event?.processedAt);
  });
  if (processed) return { outcome: 'duplicate' };

  let settlement: Settlement = { outcome: 'ignored' };
  if (status === 'VALID' || status === 'VALIDATED') {
    if (!valId) throw new AppError('PAYMENT_FAILED');
    const verified = await deps.provider.validate(valId);
    if (verified.status !== 'VALID' || verified.tranId !== tranId) throw new AppError('PAYMENT_FAILED');
    settlement = await onDb(() => settlePayment(deps, { ...verified, valId }));
  } else {
    await onDb(() => markUnpaid(deps.db(), tranId, status === 'CANCELLED' ? 'CANCELLED' : 'FAILED'));
  }

  await onDb(async () =>
    deps
      .db()
      .update(paymentEvents)
      .set({ processedAt: deps.now() })
      .where(eq(paymentEvents.providerEventId, eventId)),
  );
  return settlement;
}
