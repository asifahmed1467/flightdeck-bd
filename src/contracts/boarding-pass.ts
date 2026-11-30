/**
 * Boarding pass for a CONFIRMED booking. Requires login (owner only).
 *
 * GET /api/boarding-pass/:pnr -> BoardingPassResponse | NOT_FOUND | INVALID_STATE (not confirmed)
 *
 * The response is safe to cache offline (service worker). `qrToken` is an HMAC-signed,
 * opaque string: encode it in the QR as-is; never parse it on the client.
 */
import { z } from 'zod';

import { AircraftSchema, AirportRefSchema } from './flight';
import { CabinClassSchema, InstantSchema, PnrSchema, SeatNoSchema } from './common';
import { PassengerTypeSchema } from './booking';
import { SeatScoreSchema } from './seat-score';

/** Format: base64url(payload).base64url(hmac-sha256). */
export const QrTokenSchema = z.string().regex(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/);

export const BoardingPassPassengerSchema = z.object({
  passengerId: z.uuid(),
  fullName: z.string(),
  type: PassengerTypeSchema,
  seatNo: SeatNoSchema.nullable(),
  classCode: CabinClassSchema,
  /** Boarding sequence number. */
  sequence: z.int().positive(),
  boardingGroup: z.enum(['PRIORITY', '1', '2', '3']),
  seatScore: SeatScoreSchema.nullable(),
  /** "My first flight" badge. */
  firstFlight: z.boolean(),
  qrToken: QrTokenSchema,
});

export const BoardingPassResponseSchema = z.object({
  pnr: PnrSchema,
  flight: z.object({
    id: z.uuid(),
    flightNo: z.string(),
    origin: AirportRefSchema,
    destination: AirportRefSchema,
    depAt: InstantSchema,
    arrAt: InstantSchema,
    boardingAt: InstantSchema,
    /** Gate closes 20 minutes before departure on domestic flights. */
    gateClosesAt: InstantSchema,
    gate: z.string().nullable(),
    aircraft: AircraftSchema,
  }),
  passengers: z.array(BoardingPassPassengerSchema).min(1),
  issuedAt: InstantSchema,
});
export type BoardingPassResponse = z.infer<typeof BoardingPassResponseSchema>;
