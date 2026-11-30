/**
 * Opens a payment session for the user's booking. The transaction id is derived from the booking
 * and the Idempotency-Key, so `payments.tran_id UNIQUE` makes retries return the same session.
 */
import { createHash } from 'node:crypto';

import { and, eq } from 'drizzle-orm';

import { brand } from '../../config/brand';
import { isBookable } from '../../config/search-results';
import type { InitPaymentResponse } from '../../contracts/payment';
import { audit } from '../audit';
import type { BookingSeatDeps } from '../bookings/expire';
import { findOwnBooking } from '../bookings/lookup';
import { assertTransition, isOpen } from '../bookings/state';
import { loadPassengers } from '../bookings/view';
import { onDb } from '../db/guard';
import { bookings, flights, payments } from '../db/schema';
import { AppError } from '../errors';
import type { PaymentProvider, Session } from './provider';

/** A first attempt that has not finished after this long is presumed dead. */
const PENDING_MS = 30_000;

export type InitDeps = BookingSeatDeps & { provider: PaymentProvider };

/** 30 characters, the gateway's limit for a transaction id. */
export const tranIdFor = (bookingId: string, key: string) =>
  `NK${createHash('sha256').update(`${bookingId}:${key}`).digest('hex').slice(0, 28).toUpperCase()}`;

export type InitRequest = { userId: string; pnr: string; idempotencyKey: string; baseUrl: string };

const closedError = (status: string) => new AppError(status === 'EXPIRED' ? 'HOLD_EXPIRED' : 'INVALID_STATE');

export async function initPayment(deps: InitDeps, request: InitRequest): Promise<InitPaymentResponse> {
  const { userId, pnr, idempotencyKey, baseUrl } = request;
  const { provider, db } = deps;
  provider.assertConfigured();

  const booking = await findOwnBooking(deps, userId, pnr);
  if (!isOpen(booking.status)) throw closedError(booking.status);
  const { payBy } = booking;
  if (!payBy || payBy <= deps.now()) throw new AppError('HOLD_EXPIRED');
  const [flight] = await onDb(async () =>
    db().select().from(flights).where(eq(flights.id, booking.flightId)),
  );
  if (!flight) throw new AppError('NOT_FOUND');
  if (!isBookable({ depAt: flight.depAt.toISOString(), status: flight.status }, deps.now())) {
    throw new AppError('FLIGHT_DEPARTED');
  }

  const tranId = tranIdFor(booking.id, idempotencyKey);
  const answer = (paymentId: string, redirectUrl: string): InitPaymentResponse => ({
    paymentId,
    provider: provider.name,
    redirectUrl,
    amountPoisha: booking.totalPoisha,
    payBy: payBy.toISOString(),
  });

  const [created] = await onDb(async () =>
    db()
      .insert(payments)
      .values({
        bookingId: booking.id,
        provider: provider.name,
        tranId,
        amountPoisha: booking.totalPoisha,
        status: 'INITIATED',
        raw: {},
        createdAt: deps.now(),
      })
      .onConflictDoNothing({ target: payments.tranId })
      .returning(),
  );
  let payment = created;
  if (!payment) {
    [payment] = await onDb(async () => db().select().from(payments).where(eq(payments.tranId, tranId)));
    // The other request failed and removed its row: the client can retry.
    if (!payment) throw new AppError('UPSTREAM_UNAVAILABLE', { retryAfterSeconds: 1 });
    if (payment.status !== 'INITIATED') throw new AppError('INVALID_STATE');
    const url = payment.raw?.['redirectUrl'];
    if (typeof url === 'string') return answer(payment.id, url);
    if (deps.now().getTime() - payment.createdAt.getTime() < PENDING_MS) {
      throw new AppError('UPSTREAM_UNAVAILABLE', { retryAfterSeconds: 2 });
    }
  }
  const paymentId = payment.id;

  const travellers = await onDb(() => loadPassengers(db(), booking.id));
  const absolute = (path: string) => new URL(path, baseUrl).toString();
  const back = (outcome: string) => absolute(`/api/payments/return?outcome=${outcome}&pnr=${booking.pnr}`);
  let session: Session;
  try {
    session = await provider.createSession({
      tranId,
      amountPoisha: booking.totalPoisha,
      currency: 'BDT',
      successUrl: back('success'),
      failUrl: back('fail'),
      cancelUrl: back('cancel'),
      ipnUrl: absolute('/api/payments/ipn'),
      customer: {
        name: travellers[0]?.fullName ?? booking.pnr,
        email: booking.contactEmail,
        phone: booking.contactPhone,
      },
      productName: `${brand.name.en} ${flight.flightNo} ${booking.pnr}`,
    });
  } catch (error) {
    // Nobody can pay a session that was never handed out: allow the same key to try again.
    await onDb(async () =>
      db()
        .delete(payments)
        .where(and(eq(payments.id, paymentId), eq(payments.status, 'INITIATED'))),
    ).catch(() => undefined);
    throw error;
  }

  await onDb(() =>
    db().transaction(async (tx) => {
      const [row] = await tx.select().from(bookings).where(eq(bookings.id, booking.id)).for('update');
      if (!row) throw new AppError('NOT_FOUND');
      if (!isOpen(row.status)) throw closedError(row.status);
      if (row.status !== 'PENDING_PAYMENT') {
        assertTransition(row.status, 'PENDING_PAYMENT');
        await tx
          .update(bookings)
          .set({ status: 'PENDING_PAYMENT', updatedAt: deps.now() })
          .where(eq(bookings.id, row.id));
      }
      await tx
        .update(payments)
        .set({ raw: { redirectUrl: session.redirectUrl, sessionKey: session.sessionKey } })
        .where(eq(payments.id, paymentId));
      await audit(tx, {
        actor: `user:${userId}`,
        action: 'payment.initiated',
        entity: 'payment',
        entityId: paymentId,
        data: { bookingId: row.id, amountPoisha: booking.totalPoisha },
      });
    }),
  );
  return answer(paymentId, session.redirectUrl);
}
