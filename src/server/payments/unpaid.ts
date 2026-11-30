/**
 * Records that an attempt failed or was cancelled. Reports of this are not authenticated, so it
 * only touches a still-open attempt, never the booking, and a later validated payment of the same
 * transaction still settles it.
 */
import { and, eq } from 'drizzle-orm';

import { audit } from '../audit';
import { payments } from '../db/schema';
import type { Database } from '../db/types';

export async function markUnpaid(
  db: Database,
  tranId: string,
  status: 'FAILED' | 'CANCELLED',
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(payments)
      .set({ status })
      .where(and(eq(payments.tranId, tranId), eq(payments.status, 'INITIATED')))
      .returning({ id: payments.id });
    if (!row) return false;
    await audit(tx, {
      actor: 'system',
      action: status === 'FAILED' ? 'payment.failed' : 'payment.cancelled',
      entity: 'payment',
      entityId: row.id,
    });
    return true;
  });
}
