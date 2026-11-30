/** The user's trips, split into upcoming and past, with what can be done with each. */
import { and, desc, eq, inArray } from 'drizzle-orm';

import { splitTrips, tripOf } from '../../config/trip-view';
import type { TripsResponse } from '../../contracts/trips';
import { toBookings } from '../bookings/view';
import { bookingChanges, bookings, refundRequests } from '../db/schema';
import type { Database } from '../db/types';
import { loadFareRules, toRefund } from './data';

const LIMIT = 100;

export async function listTrips(
  db: Database,
  userId: string,
  documentKey: () => string,
  now: Date,
): Promise<TripsResponse> {
  const rows = await db
    .select()
    .from(bookings)
    .where(eq(bookings.userId, userId))
    .orderBy(desc(bookings.createdAt))
    .limit(LIMIT);
  if (rows.length === 0) return { upcoming: [], past: [] };
  const ids = rows.map((r) => r.id);
  const found = await toBookings(db, rows, documentKey);
  const rules = await loadFareRules(db);
  const refunds = await db.select().from(refundRequests).where(inArray(refundRequests.bookingId, ids));
  const pending = await db
    .select()
    .from(bookingChanges)
    .where(and(inArray(bookingChanges.bookingId, ids), eq(bookingChanges.status, 'MANUAL_REVIEW')));

  const trips = found.map((booking) => {
    const change = pending.find((c) => c.bookingId === booking.id);
    const pendingChange = change
      ? {
          flightId: change.toFlightId,
          duePoisha: change.duePoisha,
          createdAt: change.createdAt.toISOString(),
        }
      : null;
    const owed = refunds.filter((r) => r.bookingId === booking.id).map(toRefund);
    return tripOf(booking, rules, { refunds: owed, pendingChange }, now);
  });
  return splitTrips(trips, now);
}
