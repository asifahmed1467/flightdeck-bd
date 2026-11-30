import { z } from 'zod';

import { issue } from './issues';

export const LocaleSchema = z.enum(['en', 'bn']);
export type Locale = z.infer<typeof LocaleSchema>;

/** Money: integer poisha (৳1 = 100 poisha). JSON numbers; safe up to ৳90 trillion. */
export const PoishaSchema = z.int().nonnegative();
export const SignedPoishaSchema = z.int();
export const CurrencySchema = z.literal('BDT');

/** Instants are UTC ISO-8601 strings with offset, e.g. "2026-12-01T02:30:00Z". */
export const InstantSchema = z.iso.datetime({ offset: true });
/** A calendar day in Asia/Dhaka, "YYYY-MM-DD". */
export const DateKeySchema = z.iso.date(issue('search.date.invalid'));

export const IATA_CODES = ['DAC', 'CGP', 'CXB', 'ZYL', 'JSR', 'RJH', 'SPD', 'BZL'] as const;
export const IataSchema = z.enum(IATA_CODES, issue('search.airport.invalid'));
export type Iata = z.infer<typeof IataSchema>;

export const CABIN_CLASSES = ['LITE', 'STD', 'POSH', 'BIZ'] as const;
export const CabinClassSchema = z.enum(CABIN_CLASSES);
export type CabinClass = z.infer<typeof CabinClassSchema>;

/** Generic model codes (no manufacturer names). Specs and layouts: src/config/fleet. */
export const AIRCRAFT_TYPE_CODES = ['TP-78', 'TP-72', 'JET-189'] as const;
export const AircraftTypeCodeSchema = z.enum(AIRCRAFT_TYPE_CODES);
export type AircraftTypeCode = z.infer<typeof AircraftTypeCodeSchema>;

/**
 * Livery ids. experience-engineer's src/config/liveries/ owns the textures and its LiveryId type;
 * this list is the contract (until that module exists, import LIVERY_IDS / LiveryId from here).
 */
export const LIVERY_IDS = ['nokshi-lotus', 'nokshi-river', 'nokshi-sunrise'] as const;
export const LiveryIdSchema = z.enum(LIVERY_IDS);
export type LiveryId = z.infer<typeof LiveryIdSchema>;

/** Bangladesh civil registration, e.g. "S2-NKA". */
export const TailSchema = z.string().regex(/^S2-[A-Z]{3}$/);

export const ColumnLetterSchema = z.string().regex(/^[A-K]$/);

/** Seat numbers: row then column letter, e.g. "7F", "21A". */
export const SeatNoSchema = z.string().regex(/^[1-9]\d?[A-K]$/, issue('seat.seatNo.invalid'));
export type SeatNo = z.infer<typeof SeatNoSchema>;

/** PNR: 6 characters from an alphabet without look-alikes (no 0/O, 1/I/L). */
export const PnrSchema = z.string().regex(/^[A-HJKMNP-Z2-9]{6}$/);
export type Pnr = z.infer<typeof PnrSchema>;

export const IdSchema = z.uuid();

/** Bangladesh mobile, normalised to E.164 (+8801XXXXXXXXX). Accepts 01…, 8801…, +8801…. */
export const BdPhoneSchema = (key: 'auth.phone.invalid' | 'contact.phone.invalid') =>
  z
    .string()
    .trim()
    .transform((value) => value.replace(/[\s-]/g, ''))
    .pipe(z.string().regex(/^(?:\+?88)?01[3-9]\d{8}$/, issue(key)))
    .transform((value) => `+880${value.slice(-10)}`);

/** Header carrying a client-generated UUID on holds, bookings and payment init. */
export const IDEMPOTENCY_KEY_HEADER = 'idempotency-key';
export const IdempotencyKeySchema = z.uuid(issue('idempotencyKey.invalid'));

/** Bilingual label for data-driven names (airports, landmarks, holidays, taxes). */
export const LocalizedTextSchema = z.object({ en: z.string().min(1), bn: z.string().min(1) });
export type LocalizedText = z.infer<typeof LocalizedTextSchema>;
