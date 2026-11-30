/**
 * Seat locks and hold records in Redis.
 *
 *   hold:{flightId}:{seatNo}      holdId   SET NX EX 600   the lock: one holder per seat
 *   hold:slot:{userId}:{0|1}      holdId   SET NX EX 600   at most MAX_ACTIVE_HOLDS per user
 *   hold:record:{holdId}          record   outlives the lock, so its release can be announced
 *   hold:expiring                 sorted set of holdId by expiry, swept by cron and requests
 */
import type { Hold } from '../../contracts/hold';
import { HOLD_TTL_SECONDS, MAX_ACTIVE_HOLDS } from '../../contracts/hold';
import type { HoldStore } from './store';

export type HoldRecord = Hold & { userId: string };

export const EXPIRY_INDEX = 'hold:expiring';
const RECORD_TTL_SECONDS = 24 * 60 * 60;

export const seatKey = (flightId: string, seatNo: string) => `hold:${flightId}:${seatNo}`;
const recordKey = (holdId: string) => `hold:record:${holdId}`;
const slotKeys = (userId: string) =>
  Array.from({ length: MAX_ACTIVE_HOLDS }, (_, i) => `hold:slot:${userId}:${i}`);

export const seatNosOf = (hold: Hold) => hold.seats.map((s) => s.seatNo);
export const isActive = (hold: Hold, now: Date) => Date.parse(hold.expiresAt) > now.getTime();

export type FlightSeats = { flightId: string; seatNos: string[] };

/** For several flights at once (one MGET): flight id -> seat number -> id of the holding hold. */
export async function heldSeats(
  store: HoldStore,
  flights: FlightSeats[],
): Promise<Map<string, Map<string, string>>> {
  const wanted = flights.flatMap(({ flightId, seatNos }) => seatNos.map((seatNo) => ({ flightId, seatNo })));
  const values = await store.getMany(wanted.map((w) => seatKey(w.flightId, w.seatNo)));
  const held = new Map(flights.map((f) => [f.flightId, new Map<string, string>()]));
  wanted.forEach(({ flightId, seatNo }, i) => {
    const holdId = values[i];
    if (typeof holdId === 'string') held.get(flightId)?.set(seatNo, holdId);
  });
  return held;
}

export async function findRecord(store: HoldStore, holdId: string): Promise<HoldRecord | null> {
  const [record] = await store.getMany([recordKey(holdId)]);
  return (record as HoldRecord | null | undefined) ?? null;
}

/** Ids in the user's slots: their holds that have not expired or been released. */
export async function userHoldIds(store: HoldStore, userId: string): Promise<string[]> {
  const values = await store.getMany(slotKeys(userId));
  return values.filter((v): v is string => typeof v === 'string');
}

/** Takes one of the user's hold slots; false when all are in use. */
export async function reserveSlot(store: HoldStore, userId: string, holdId: string): Promise<boolean> {
  for (const key of slotKeys(userId)) {
    const [taken] = await store.setNx([{ key, value: holdId, ttlSeconds: HOLD_TTL_SECONDS }]);
    if (taken) return true;
  }
  return false;
}

export async function freeSlot(store: HoldStore, userId: string, holdId: string): Promise<void> {
  for (const key of slotKeys(userId)) await store.deleteIfEquals(key, holdId);
}

/** Deletes the locks this hold still owns; returns those seat numbers. */
export async function unlockSeats(
  store: HoldStore,
  holdId: string,
  { flightId, seatNos }: FlightSeats,
): Promise<string[]> {
  const freed = await Promise.all(
    seatNos.map((seatNo) => store.deleteIfEquals(seatKey(flightId, seatNo), holdId)),
  );
  return seatNos.filter((_, i) => freed[i]);
}

/** Locks every seat or none. Returns the seats someone else holds (empty on success). */
export async function lockSeats(store: HoldStore, holdId: string, seats: FlightSeats): Promise<string[]> {
  const { flightId, seatNos } = seats;
  const created = await store.setNx(
    seatNos.map((seatNo) => ({
      key: seatKey(flightId, seatNo),
      value: holdId,
      ttlSeconds: HOLD_TTL_SECONDS,
    })),
  );
  let refused = seatNos.filter((_, i) => !created[i]);
  if (refused.length > 0) {
    // A retried request can find its own earlier write: that seat is ours.
    const owners = await store.getMany(refused.map((seatNo) => seatKey(flightId, seatNo)));
    refused = refused.filter((_, i) => owners[i] !== holdId);
  }
  if (refused.length > 0) await unlockSeats(store, holdId, seats);
  return refused;
}

export async function saveRecord(store: HoldStore, record: HoldRecord): Promise<void> {
  await store.set(recordKey(record.holdId), record, RECORD_TTL_SECONDS);
  await store.schedule(EXPIRY_INDEX, record.holdId, Date.parse(record.expiresAt));
}

/** Removes a hold completely; returns the seats that became free. */
export async function releaseRecord(store: HoldStore, record: HoldRecord): Promise<string[]> {
  const freed = await unlockSeats(store, record.holdId, {
    flightId: record.flightId,
    seatNos: seatNosOf(record),
  });
  await freeSlot(store, record.userId, record.holdId);
  await store.delete(recordKey(record.holdId));
  await store.unschedule(EXPIRY_INDEX, record.holdId);
  return freed;
}

export async function forgetRecord(store: HoldStore, holdId: string): Promise<void> {
  await store.delete(recordKey(holdId));
}
