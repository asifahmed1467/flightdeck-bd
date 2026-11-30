/** Looking up and consuming the hold that a booking or a flight change is made from. */
import {
  EXPIRY_INDEX,
  findRecord,
  forgetRecord,
  heldSeats,
  type HoldRecord,
  isActive,
  seatNosOf,
} from '../holds/locks';
import type { HoldStore } from '../holds/store';

/** The hold, while it is the user's, unexpired and still owns every seat lock. */
export async function findActiveHold(
  store: HoldStore,
  holdId: string,
  userId: string,
  now: Date,
): Promise<HoldRecord | null> {
  const record = await findRecord(store, holdId);
  if (!record || record.userId !== userId || !isActive(record, now)) return null;
  const seatNos = seatNosOf(record);
  const held = (await heldSeats(store, [{ flightId: record.flightId, seatNos }])).get(record.flightId);
  return seatNos.every((seatNo) => held?.get(seatNo) === record.holdId) ? record : null;
}

/** Best effort: a leftover record is cleared by the hold sweep, which skips sold seats. */
export async function retireHold(store: HoldStore, holdId: string): Promise<void> {
  try {
    await store.unschedule(EXPIRY_INDEX, holdId);
    await forgetRecord(store, holdId);
  } catch (error) {
    console.warn('[bookings] hold not retired', error);
  }
}
