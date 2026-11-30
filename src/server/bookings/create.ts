/**
 * Turns an active hold into a booking. The price is computed here, never taken from the client.
 * One transaction writes the booking, passengers and seat assignments, where
 * UNIQUE(flight_id, seat_no) is the final guard. The Redis seat locks and the user's hold slot
 * stay until payment settles; only the hold record is retired, so nothing announces a release.
 */
import { createHash, randomInt } from 'node:crypto';

import { and, eq } from 'drizzle-orm';

import { bookingPrice, infantFarePoisha } from '../../config/booking-price';
import { isBookable } from '../../config/search-results';
import { audit } from '../audit';
import { onDb, uniqueViolation } from '../db/guard';
import { bookings, passengers, seatAssignments } from '../db/schema';
import { AppError } from '../errors';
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
import { loadFlight, loadSoldSeats } from '../search/repository';
import { encryptText, keyedHash } from '../security/crypto';
import { seatsOf, suggestSeats, summaryOf } from '../seats/view';
import { type BookingSeatDeps, expireOverdueBookings } from './expire';
import { type BookingInput, checkPassengers } from './passenger-rules';
import type { BookingRow } from './view';

/** Matches PnrSchema: no look-alike characters. */
const PNR_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const PNR_ATTEMPTS = 4;

export const makePnr = () =>
  Array.from({ length: 6 }, () => PNR_ALPHABET.charAt(randomInt(PNR_ALPHABET.length))).join('');

export type CreateDeps = BookingSeatDeps & { documentKey: () => string; pnr?: () => string };

export type CreateRequest = { userId: string; idempotencyKey: string; input: BookingInput };

function fingerprint(input: BookingInput, documentKey: () => string): string {
  const canonical = JSON.stringify([
    input.holdId,
    input.contact.email,
    input.contact.phone,
    input.passengers.map((p) => [
      p.type,
      p.fullName,
      p.dob ?? null,
      p.document?.type ?? null,
      p.document?.number ?? null,
      p.seatNo ?? null,
    ]),
  ]);
  // Document numbers are low-entropy: their fingerprint must be keyed.
  return input.passengers.some((p) => p.document)
    ? keyedHash(canonical, documentKey())
    : createHash('sha256').update(canonical).digest('base64url');
}

export async function createBooking(
  deps: CreateDeps,
  { userId, idempotencyKey, input }: CreateRequest,
): Promise<{ row: BookingRow; replayed: boolean }> {
  const { db, store } = deps;
  const scopedKey = `${userId}:${idempotencyKey}`;
  const requestHash = fingerprint(input, deps.documentKey);

  /** The booking an earlier request with this key made, if any. */
  async function replay() {
    const [row] = await onDb(async () =>
      db().select().from(bookings).where(eq(bookings.idempotencyKey, scopedKey)),
    );
    if (!row) return null;
    if (row.requestHash !== requestHash) throw new AppError('IDEMPOTENCY_CONFLICT');
    return { row, replayed: true };
  }

  async function holdAlreadyBooked(): Promise<boolean> {
    const rows = await onDb(async () =>
      db()
        .select({ id: bookings.id })
        .from(bookings)
        .where(and(eq(bookings.holdId, input.holdId), eq(bookings.userId, userId))),
    );
    return rows.length > 0;
  }

  /** The hold, while it is the user's, unexpired and still owns every seat lock. */
  async function activeHold(): Promise<HoldRecord | null> {
    const record = await findRecord(store, input.holdId);
    if (!record || record.userId !== userId || !isActive(record, deps.now())) return null;
    const seatNos = seatNosOf(record);
    const held = (await heldSeats(store, [{ flightId: record.flightId, seatNos }])).get(record.flightId);
    return seatNos.every((seatNo) => held?.get(seatNo) === record.holdId) ? record : null;
  }

  const earlier = await replay();
  if (earlier) return earlier;
  const hold = await activeHold();
  if (!hold) {
    // A concurrent request with the same key may just have consumed the hold.
    const raced = await replay();
    if (raced) return raced;
    throw new AppError((await holdAlreadyBooked()) ? 'INVALID_STATE' : 'HOLD_EXPIRED');
  }

  const { flightId } = hold;
  const seatNos = seatNosOf(hold);
  await onDb(() => expireOverdueBookings(deps, { flightId }, 20));
  const data = await onDb(() => loadFlight(db(), flightId));
  if (!data) throw new AppError('NOT_FOUND');
  const now = deps.now();
  if (data.record.status === 'CANCELLED') throw new AppError('INVALID_STATE');
  if (!isBookable(data.record, now)) throw new AppError('FLIGHT_DEPARTED');
  checkPassengers(input, seatNos, data.record.depAt, now);

  const seats = new Map(seatsOf(data, now).map((s) => [s.seatNo, s]));
  const fares = new Map(summaryOf(data, now).fares.map((f) => [f.classCode, f.adult]));
  const travellers = input.passengers.map((p, position) => {
    const id = crypto.randomUUID();
    const classCode = p.seatNo ? seats.get(p.seatNo)?.classCode : undefined;
    return {
      id,
      position,
      type: p.type,
      fullName: p.fullName,
      dob: p.dob ?? null,
      docType: p.document?.type ?? null,
      docNoEncrypted: p.document ? encryptText(p.document.number, id, deps.documentKey()) : null,
      seatNo: p.seatNo ?? null,
      // Infants have no seat; they are listed in the lowest class.
      classCode: classCode ?? ('LITE' as const),
    };
  });
  const seated = travellers.flatMap((t) => {
    if (!t.seatNo) return [];
    const price = fares.get(t.classCode);
    if (!price) throw new AppError('INTERNAL', { cause: new Error(`No ${t.classCode} fare`) });
    return [price];
  });
  const lowestBase = Math.min(...data.record.classes.map((c) => c.basePoisha));
  const price = bookingPrice(seated, travellers.length - seated.length, infantFarePoisha(lowestBase));

  const insert = (pnr: string) =>
    db().transaction(async (tx) => {
      const [row] = await tx
        .insert(bookings)
        .values({
          pnr,
          userId,
          flightId,
          holdId: hold.holdId,
          status: 'HELD',
          totalPoisha: price.totalPoisha,
          priceLines: price.lines,
          contactEmail: input.contact.email,
          contactPhone: input.contact.phone,
          idempotencyKey: scopedKey,
          requestHash,
          payBy: new Date(hold.expiresAt),
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      if (!row) throw new Error('Booking was not inserted');
      await tx.insert(passengers).values(travellers.map((t) => ({ ...t, bookingId: row.id })));
      await tx
        .insert(seatAssignments)
        .values(
          travellers.flatMap((t) =>
            t.seatNo ? [{ flightId, seatNo: t.seatNo, bookingId: row.id, passengerId: t.id }] : [],
          ),
        );
      await audit(tx, {
        actor: `user:${userId}`,
        action: 'booking.created',
        entity: 'booking',
        entityId: row.id,
        data: { flightId, seatNos, totalPoisha: price.totalPoisha },
      });
      return row;
    });

  async function seatTaken(): Promise<AppError> {
    const sold = await onDb(() => loadSoldSeats(db(), flightId, [...seats.keys()]));
    const lost = seatNos.filter((seatNo) => sold.includes(seatNo));
    const suggestions = suggestSeats([...seats.values()], lost[0] ?? '', new Set(sold));
    return new AppError('SEAT_TAKEN', { details: { seatNos: lost, suggestions } });
  }

  async function write(): Promise<{ row: BookingRow; replayed: boolean }> {
    for (let attempt = 1; ; attempt += 1) {
      try {
        return { row: await insert((deps.pnr ?? makePnr)()), replayed: false };
      } catch (cause) {
        const constraint = uniqueViolation(cause);
        if (constraint === null) {
          throw new AppError('UPSTREAM_UNAVAILABLE', { cause, retryAfterSeconds: 5 });
        }
        if (constraint.includes('pnr') && attempt < PNR_ATTEMPTS) continue;
        const raced = await replay();
        if (raced) return raced;
        if (await holdAlreadyBooked()) throw new AppError('INVALID_STATE');
        if (constraint.includes('seat_assignments')) throw await seatTaken();
        throw new AppError('INTERNAL', { cause });
      }
    }
  }

  const result = await write();
  await retireHold(store, hold.holdId);
  return result;
}

/** Best effort: a leftover record is cleared by the hold sweep, which skips sold seats. */
async function retireHold(store: HoldStore, holdId: string): Promise<void> {
  try {
    await store.unschedule(EXPIRY_INDEX, holdId);
    await forgetRecord(store, holdId);
  } catch (error) {
    console.warn('[bookings] hold not retired', error);
  }
}
