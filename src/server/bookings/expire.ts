/**
 * Closes unpaid bookings (expiry or cancel): the database row first, which frees the seats for
 * good, then the Redis locks and the `seat.released` announcement (best effort: they also end
 * with their TTL). Run by the cron and lazily wherever stale seats would matter, because Vercel
 * Cron may run only once a day.
 */
import { and, asc, eq, inArray, lte, type SQL } from 'drizzle-orm';

import { audit } from '../audit';
import { bookings, passengers, seatAssignments } from '../db/schema';
import type { Database } from '../db/types';
import { freeSlot, heldSeats, unlockSeats } from '../holds/locks';
import type { HoldStore } from '../holds/store';
import type { RealtimePublisher } from '../realtime/publisher';
import { loadSoldSeats } from '../search/repository';
import { isOpen, OPEN_STATUSES } from './state';

export type BookingSeatDeps = {
  db: () => Database;
  store: HoldStore;
  publisher: RealtimePublisher;
  now: () => Date;
};

type Closing = {
  bookingId: string;
  to: 'EXPIRED' | 'CANCELLED';
  actor: string;
  /** Only close if payment time has run out by now. */
  overdueAt?: Date;
};

type Closed = { holdId: string; userId: string; flightId: string; seatNos: string[] };

/** The database half. Null when the booking was no longer open (or not yet overdue). */
async function closeRow(db: Database, closing: Closing, now: Date): Promise<Closed | null> {
  const { bookingId, to, actor, overdueAt } = closing;
  return db.transaction(async (tx) => {
    const [row] = await tx.select().from(bookings).where(eq(bookings.id, bookingId)).for('update');
    if (!row || !isOpen(row.status)) return null;
    if (overdueAt && (!row.payBy || row.payBy > overdueAt)) return null;
    await tx.update(bookings).set({ status: to, payBy: null, updatedAt: now }).where(eq(bookings.id, row.id));
    await tx.delete(seatAssignments).where(eq(seatAssignments.bookingId, row.id));
    const travellers = await tx
      .select({ seatNo: passengers.seatNo })
      .from(passengers)
      .where(eq(passengers.bookingId, row.id));
    await audit(tx, {
      actor,
      action: to === 'EXPIRED' ? 'booking.expired' : 'booking.cancelled',
      entity: 'booking',
      entityId: row.id,
      data: { from: row.status },
    });
    const seatNos = travellers.flatMap((p) => p.seatNo ?? []);
    return { holdId: row.holdId, userId: row.userId, flightId: row.flightId, seatNos };
  });
}

/** Frees the locks and the user's hold slot, and announces the seats that really are free. */
async function releaseSeats(deps: BookingSeatDeps, closed: Closed): Promise<void> {
  const { store, publisher } = deps;
  const { holdId, userId, flightId, seatNos } = closed;
  try {
    await unlockSeats(store, holdId, { flightId, seatNos });
    await freeSlot(store, userId, holdId);
    const sold = new Set(await loadSoldSeats(deps.db(), flightId, seatNos));
    const held = (await heldSeats(store, [{ flightId, seatNos }])).get(flightId);
    const free = seatNos.filter((seatNo) => !sold.has(seatNo) && !held?.has(seatNo));
    await publisher.publish({ name: 'seat.released', flightId, seatNos: free, holdId });
  } catch (error) {
    console.warn('[bookings] seat locks not released; they expire by TTL', error);
  }
}

export async function closeBooking(deps: BookingSeatDeps, closing: Closing): Promise<boolean> {
  const closed = await closeRow(deps.db(), closing, deps.now());
  if (closed) await releaseSeats(deps, closed);
  return closed !== null;
}

export type OverdueFilter = { flightId?: string; userId?: string; bookingId?: string };

/** Returns how many bookings were expired. */
export async function expireOverdueBookings(
  deps: BookingSeatDeps,
  filter: OverdueFilter,
  limit: number,
): Promise<number> {
  const now = deps.now();
  const conditions: SQL[] = [inArray(bookings.status, [...OPEN_STATUSES]), lte(bookings.payBy, now)];
  if (filter.flightId) conditions.push(eq(bookings.flightId, filter.flightId));
  if (filter.userId) conditions.push(eq(bookings.userId, filter.userId));
  if (filter.bookingId) conditions.push(eq(bookings.id, filter.bookingId));
  const due = await deps
    .db()
    .select({ id: bookings.id })
    .from(bookings)
    .where(and(...conditions))
    .orderBy(asc(bookings.payBy))
    .limit(limit);
  let expired = 0;
  for (const { id } of due) {
    const closing: Closing = { bookingId: id, to: 'EXPIRED', actor: 'system', overdueAt: now };
    if (await closeBooking(deps, closing)) expired += 1;
  }
  return expired;
}
