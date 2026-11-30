import { sql } from 'drizzle-orm';
import { check, date, index, integer, jsonb, pgTable, text, unique, uuid } from 'drizzle-orm/pg-core';

import type { PriceLine } from '../../../contracts/flight';
import type { Refund, RefundReason } from '../../../contracts/trips';
import { users } from './auth';
import { createdAt, instant, poisha } from './columns';
import {
  bookingStatusEnum,
  cabinClassEnum,
  docTypeEnum,
  passengerTypeEnum,
  paymentStatusEnum,
} from './enums';
import { flights } from './flights';

export const bookings = pgTable(
  'bookings',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    pnr: text('pnr').notNull().unique(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    flightId: uuid('flight_id')
      .notNull()
      .references(() => flights.id),
    holdId: uuid('hold_id').notNull(),
    status: bookingStatusEnum('status').notNull().default('HELD'),
    totalPoisha: poisha('total_poisha').notNull(),
    currency: text('currency').notNull().default('BDT'),
    priceLines: jsonb('price_lines').$type<PriceLine[]>().notNull(),
    contactEmail: text('contact_email').notNull(),
    contactPhone: text('contact_phone').notNull(),
    /** "<userId>:<Idempotency-Key>", so keys are scoped to their user. */
    idempotencyKey: text('idempotency_key').notNull().unique(),
    /** Fingerprint of the create request, to tell a retry from a reused key. */
    requestHash: text('request_hash').notNull().default(''),
    payBy: instant('pay_by'),
    createdAt: createdAt(),
    updatedAt: instant('updated_at').notNull().defaultNow(),
  },
  (t) => [
    index('bookings_user_idx').on(t.userId, t.createdAt),
    index('bookings_status_idx').on(t.status, t.payBy),
    check('bookings_currency_bdt', sql`${t.currency} = 'BDT'`),
    check('bookings_total_nonnegative', sql`${t.totalPoisha} >= 0`),
  ],
);

const bookingRef = () =>
  uuid('booking_id')
    .notNull()
    .references(() => bookings.id, { onDelete: 'cascade' });

export const passengers = pgTable(
  'passengers',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    bookingId: bookingRef(),
    fullName: text('full_name').notNull(),
    type: passengerTypeEnum('type').notNull(),
    dob: date('dob'),
    docType: docTypeEnum('doc_type'),
    /** AES-256-GCM ciphertext; the plain number is never stored. */
    docNoEncrypted: text('doc_no_encrypted'),
    /**
     * The booked seat, kept after `seat_assignments` rows are removed (expiry, cancel) so the
     * booking still reads correctly and a late payment can claim the same seats. Null: infant.
     */
    seatNo: text('seat_no'),
    classCode: cabinClassEnum('class_code').notNull().default('LITE'),
    /** This passenger's share of the total, for partial refunds. */
    farePoisha: poisha('fare_poisha'),
    /** Order in the booking request. */
    position: integer('position').notNull().default(0),
  },
  (t) => [index('passengers_booking_idx').on(t.bookingId)],
);

export const seatAssignments = pgTable(
  'seat_assignments',
  {
    flightId: uuid('flight_id')
      .notNull()
      .references(() => flights.id),
    seatNo: text('seat_no').notNull(),
    bookingId: bookingRef(),
    passengerId: uuid('passenger_id')
      .notNull()
      .references(() => passengers.id, { onDelete: 'cascade' }),
  },
  (t) => [
    // The final guard against double booking. Never remove it.
    unique('seat_assignments_flight_seat_unique').on(t.flightId, t.seatNo),
    unique('seat_assignments_passenger_unique').on(t.passengerId),
    index('seat_assignments_booking_idx').on(t.bookingId),
  ],
);

export const payments = pgTable(
  'payments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id),
    provider: text('provider').notNull(),
    tranId: text('tran_id').notNull().unique(),
    valId: text('val_id'),
    amountPoisha: poisha('amount_poisha').notNull(),
    status: paymentStatusEnum('status').notNull().default('INITIATED'),
    raw: jsonb('raw').$type<Record<string, unknown>>(),
    createdAt: createdAt(),
  },
  (t) => [
    index('payments_booking_idx').on(t.bookingId),
    check('payments_amount_nonnegative', sql`${t.amountPoisha} >= 0`),
  ],
);

/** Money owed back to the customer. Paid out by staff; nothing is refunded automatically. */
export const refundRequests = pgTable(
  'refund_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id),
    /** The payment to refund against, when known. */
    paymentId: uuid('payment_id').references(() => payments.id),
    amountPoisha: poisha('amount_poisha').notNull(),
    status: text('status').$type<Refund['status']>().notNull().default('MANUAL_REVIEW'),
    reason: text('reason').$type<RefundReason>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index('refund_requests_booking_idx').on(t.bookingId),
    index('refund_requests_status_idx').on(t.status, t.createdAt),
    check('refund_requests_amount_positive', sql`${t.amountPoisha} > 0`),
    check('refund_requests_status_known', sql`${t.status} in ('MANUAL_REVIEW', 'COMPLETED', 'REJECTED')`),
  ],
);

/** Flight changes: applied at once, or waiting for staff when money is due. */
export const bookingChanges = pgTable(
  'booking_changes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    bookingId: bookingRef(),
    /** The hold on the new seats; also makes the request idempotent. */
    holdId: uuid('hold_id').notNull().unique(),
    fromFlightId: uuid('from_flight_id')
      .notNull()
      .references(() => flights.id),
    toFlightId: uuid('to_flight_id')
      .notNull()
      .references(() => flights.id),
    seats: jsonb('seats').$type<{ passengerId: string; seatNo: string }[]>().notNull(),
    feePoisha: poisha('fee_poisha').notNull(),
    duePoisha: poisha('due_poisha').notNull(),
    refundPoisha: poisha('refund_poisha').notNull(),
    status: text('status').$type<'APPLIED' | 'MANUAL_REVIEW' | 'SUPERSEDED'>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index('booking_changes_booking_idx').on(t.bookingId),
    index('booking_changes_status_idx').on(t.status, t.createdAt),
    check('booking_changes_status_known', sql`${t.status} in ('APPLIED', 'MANUAL_REVIEW', 'SUPERSEDED')`),
  ],
);

/** Webhook idempotency: one row per provider event. */
export const paymentEvents = pgTable('payment_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  providerEventId: text('provider_event_id').notNull().unique(),
  payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
  receivedAt: instant('received_at').notNull().defaultNow(),
  processedAt: instant('processed_at'),
});
