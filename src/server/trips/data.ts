/** Reads and records shared by the trips list, cancellation and change. */
import { and, desc, eq } from 'drizzle-orm';

import type { FareRule } from '../../config/fare-rules';
import { type Refund, RefundSchema } from '../../contracts/trips';
import { bookingChanges, fareClasses, payments, refundRequests } from '../db/schema';
import type { Database } from '../db/types';

export async function loadFareRules(db: Database): Promise<FareRule[]> {
  const rows = await db.select().from(fareClasses);
  return rows.map((r) => ({
    code: r.code,
    changeFeePoisha: r.rules.changeFeePoisha,
    refundable: r.rules.refundable,
  }));
}

export const toRefund = (row: typeof refundRequests.$inferSelect): Refund =>
  RefundSchema.parse({ ...row, createdAt: row.createdAt.toISOString() });

type NewRefund = {
  bookingId: string;
  amountPoisha: number;
  reason: Refund['reason'];
  createdAt: Date;
};

/** Records money owed for staff to pay out. Nothing is recorded for a zero amount. */
export async function requestRefund(db: Database, refund: NewRefund): Promise<Refund | null> {
  if (refund.amountPoisha <= 0) return null;
  const [paid] = await db
    .select({ id: payments.id })
    .from(payments)
    .where(and(eq(payments.bookingId, refund.bookingId), eq(payments.status, 'VALIDATED')))
    .orderBy(desc(payments.createdAt))
    .limit(1);
  const [row] = await db
    .insert(refundRequests)
    .values({ ...refund, paymentId: paid?.id ?? null })
    .returning();
  if (!row) throw new Error('Refund request was not inserted');
  return toRefund(row);
}

/** A newer decision replaces any change still waiting for review. */
export async function supersedePendingChanges(db: Database, bookingId: string): Promise<void> {
  await db
    .update(bookingChanges)
    .set({ status: 'SUPERSEDED' })
    .where(and(eq(bookingChanges.bookingId, bookingId), eq(bookingChanges.status, 'MANUAL_REVIEW')));
}
