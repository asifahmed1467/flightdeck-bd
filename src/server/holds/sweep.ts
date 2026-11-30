/**
 * Announces holds whose time ran out. The locks expire by themselves (TTL); this frees whatever
 * is left and publishes `seat.released`. Run by the cron route and, in small batches, after holds
 * are created. Safe to run concurrently: only the caller that unschedules a hold announces it.
 */
import type { Database } from '../db/types';
import type { RealtimePublisher } from '../realtime/publisher';
import { loadSoldSeats } from '../search/repository';
import { EXPIRY_INDEX, findRecord, forgetRecord, freeSlot, heldSeats, seatNosOf, unlockSeats } from './locks';
import type { HoldStore } from './store';

export type SweepDeps = {
  db: () => Database;
  store: HoldStore;
  publisher: RealtimePublisher;
  now: () => Date;
};

export type ExpireBookings = (filter: { flightId?: string }, limit: number) => Promise<number>;

/** Returns how many expired holds were cleared. */
export async function sweepExpiredHolds(deps: SweepDeps, limit: number): Promise<number> {
  const { store, publisher } = deps;
  const due = await store.due(EXPIRY_INDEX, deps.now().getTime(), limit);
  let cleared = 0;
  for (const holdId of due) {
    const record = await findRecord(store, holdId);
    if (!record) {
      await store.unschedule(EXPIRY_INDEX, holdId);
      continue;
    }
    const { flightId } = record;
    const seatNos = seatNosOf(record);
    // Read before claiming the hold, so a database failure leaves it for the next run.
    const sold = new Set(await loadSoldSeats(deps.db(), flightId, seatNos));
    if (!(await store.unschedule(EXPIRY_INDEX, holdId))) continue;
    await unlockSeats(store, holdId, { flightId, seatNos });
    await freeSlot(store, record.userId, holdId);
    // Seats since sold or held again by someone else are not free.
    const held = (await heldSeats(store, [{ flightId, seatNos }])).get(flightId);
    const free = seatNos.filter((seatNo) => !sold.has(seatNo) && !held?.has(seatNo));
    await publisher.publish({ name: 'seat.released', flightId, seatNos: free, holdId });
    await forgetRecord(store, holdId);
    cleared += 1;
  }
  return cleared;
}
