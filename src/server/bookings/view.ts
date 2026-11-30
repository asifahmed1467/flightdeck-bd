/** Database rows -> the `Booking` contract. */
import { asc, eq } from 'drizzle-orm';

import { type Booking, BookingSchema } from '../../contracts/booking';
import { bookings, passengers } from '../db/schema';
import type { Database } from '../db/types';
import { type FlightData, loadFlight } from '../search/repository';
import { decryptText } from '../security/crypto';

export type BookingRow = typeof bookings.$inferSelect;
export type PassengerRow = typeof passengers.$inferSelect;

export const loadPassengers = (db: Database, bookingId: string) =>
  db.select().from(passengers).where(eq(passengers.bookingId, bookingId)).orderBy(asc(passengers.position));

/** "NID ••••4321". Without the key (or with an unreadable value) no digits are shown. */
export function maskDocument(
  passenger: Pick<PassengerRow, 'id' | 'docType' | 'docNoEncrypted'>,
  documentKey: () => string,
): string | null {
  const { id, docType, docNoEncrypted } = passenger;
  if (!docType || !docNoEncrypted) return null;
  try {
    return `${docType} ••••${decryptText(docNoEncrypted, id, documentKey()).slice(-4)}`;
  } catch (error) {
    console.warn('[bookings] document number unreadable', error);
    return `${docType} ••••`;
  }
}

export async function toBookings(
  db: Database,
  rows: BookingRow[],
  documentKey: () => string,
): Promise<Booking[]> {
  const flightCache = new Map<string, FlightData | null>();
  const result: Booking[] = [];
  for (const row of rows) {
    if (!flightCache.has(row.flightId)) flightCache.set(row.flightId, await loadFlight(db, row.flightId));
    const flight = flightCache.get(row.flightId);
    if (!flight) throw new Error(`Booking ${row.id} has no flight`);
    const travellers = await loadPassengers(db, row.id);
    // `parse` drops the pricing-only fields of the flight record.
    result.push(
      BookingSchema.parse({
        id: row.id,
        pnr: row.pnr,
        status: row.status,
        flight: flight.record,
        passengers: travellers.map((p) => ({
          id: p.id,
          type: p.type,
          fullName: p.fullName,
          seatNo: p.seatNo,
          classCode: p.classCode,
          documentMasked: maskDocument(p, documentKey),
        })),
        price: { lines: row.priceLines, totalPoisha: row.totalPoisha, currency: row.currency },
        payBy: row.payBy?.toISOString() ?? null,
        createdAt: row.createdAt.toISOString(),
      }),
    );
  }
  return result;
}
