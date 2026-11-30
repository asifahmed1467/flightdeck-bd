/**
 * Airports, aircraft layouts, fares and flights.
 *
 * GET /api/airports            -> AirportsResponse
 * GET /api/flights/:id         -> FlightDetail | NOT_FOUND
 */
import { z } from 'zod';

import {
  AircraftTypeCodeSchema,
  CabinClassSchema,
  ColumnLetterSchema,
  IataSchema,
  IdSchema,
  InstantSchema,
  LiveryIdSchema,
  LocalizedTextSchema,
  PoishaSchema,
  SignedPoishaSchema,
  TailSchema,
} from './common';

export const AirportSchema = z.object({
  iata: IataSchema,
  name: LocalizedTextSchema,
  city: LocalizedTextSchema,
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  tz: z.literal('Asia/Dhaka'),
});
export type Airport = z.infer<typeof AirportSchema>;

export const AirportsResponseSchema = z.object({ airports: z.array(AirportSchema) });
export type AirportsResponse = z.infer<typeof AirportsResponseSchema>;

/** Short airport reference embedded in flights, bookings and passes. */
export const AirportRefSchema = AirportSchema.pick({ iata: true, name: true, city: true });
export type AirportRef = z.infer<typeof AirportRefSchema>;

const ColumnSchema = ColumnLetterSchema;
const RowNoSchema = z.int().positive().max(99);

export const LayoutRowSchema = z.object({
  row: RowNoSchema,
  classCode: CabinClassSchema,
  /** Seats present in this row, left to right. Partial rows list fewer columns. */
  columns: z.array(ColumnSchema).min(1),
  pitchInches: z.int().min(26).max(60),
});
export type LayoutRow = z.infer<typeof LayoutRowSchema>;

const FacilitySchema = z.object({ position: z.enum(['front', 'mid', 'rear']), nearRow: RowNoSchema });

/**
 * Cabin layout of an aircraft type: one entry per row, so partial rows and mixed cabins (2-2
 * business on a 3-3 fuselage) are explicit. Seat capacity is always computed from `rows`
 * (src/config/fleet `seatCapacity()`); there is no capacity field anywhere.
 */
export const AircraftLayoutSchema = z
  .object({
    /** All column letters on the widest row, left (A) to right. */
    columns: z.array(ColumnSchema).min(2),
    /** An aisle follows each listed column. */
    aisleAfter: z.array(ColumnSchema).min(1),
    rows: z.array(LayoutRowSchema).min(1),
    /** Rows whose windows look onto the wing (view partly blocked). */
    wingRows: z.array(RowNoSchema),
    /** Turboprops: rows in the propeller plane (loudest, blade in view). Empty for jets. */
    propRows: z.array(RowNoSchema),
    /** Jets: rows closest to the engines (most engine noise). Empty for turboprops. */
    engineRows: z.array(RowNoSchema),
    /** Emergency exit rows (extra legroom; no infants or children). */
    exitRows: z.array(RowNoSchema),
    /** Rows facing a wall or divider (legroom varies, no under-seat storage in front). */
    bulkheadRows: z.array(RowNoSchema),
    galleys: z.array(FacilitySchema),
    lavatories: z.array(FacilitySchema),
  })
  .superRefine((layout, ctx) => {
    const known = new Set(layout.columns);
    layout.rows.forEach((r, i) => {
      if (r.row !== i + 1)
        ctx.addIssue({ code: 'custom', path: ['rows', i, 'row'], message: 'rows must be 1..n' });
      if (!r.columns.every((c) => known.has(c))) {
        ctx.addIssue({ code: 'custom', path: ['rows', i, 'columns'], message: 'unknown column' });
      }
    });
    const max = layout.rows.length;
    for (const key of ['wingRows', 'propRows', 'engineRows', 'exitRows', 'bulkheadRows'] as const) {
      if (layout[key].some((row) => row > max)) {
        ctx.addIssue({ code: 'custom', path: [key], message: 'row out of range' });
      }
    }
  });
export type AircraftLayout = z.infer<typeof AircraftLayoutSchema>;

export const AircraftKindSchema = z.enum(['turboprop', 'jet']);

export const AircraftTypeSchema = z.object({
  /** Internal model code: never display it (show `name`). */
  code: AircraftTypeCodeSchema,
  /** Display name, e.g. "Regional turboprop". No manufacturer names, no model numbers. */
  name: LocalizedTextSchema,
  /** One-line generic description for the Fleet page. */
  description: LocalizedTextSchema,
  kind: AircraftKindSchema,
  /** Approximate public-class specs for the Fleet page. */
  specs: z.object({
    lengthM: z.number().positive(),
    wingspanM: z.number().positive(),
    cruiseKmh: z.int().positive(),
    rangeKm: z.int().positive(),
    engines: z.int().positive(),
  }),
  layout: AircraftLayoutSchema,
});
export type AircraftType = z.infer<typeof AircraftTypeSchema>;

/** A physical aircraft (tail) with its livery. */
export const AircraftSchema = z.object({
  tail: TailSchema,
  /** Internal code for lookups (src/config/fleet `getAircraftType`); never display it. */
  typeCode: AircraftTypeCodeSchema,
  /** Display name of the type (same as AircraftType.name). */
  typeName: LocalizedTextSchema,
  liveryId: LiveryIdSchema,
});
export type Aircraft = z.infer<typeof AircraftSchema>;

/** GET /api/fleet -> FleetResponse (static data, also importable from src/config/fleet). */
export const FleetResponseSchema = z.object({
  types: z.array(AircraftTypeSchema),
  aircraft: z.array(AircraftSchema),
});
export type FleetResponse = z.infer<typeof FleetResponseSchema>;

export const FareClassSchema = z.object({
  code: CabinClassSchema,
  name: LocalizedTextSchema,
  cabinBagKg: z.int().nonnegative(),
  checkedBagKg: z.int().nonnegative(),
  /** null = changes not allowed; 0 = free change. */
  changeFeePoisha: PoishaSchema.nullable(),
  refundable: z.boolean(),
  priorityBoarding: z.boolean(),
  meal: z.enum(['none', 'snack', 'meal']),
  lounge: z.boolean(),
});
export type FareClass = z.infer<typeof FareClassSchema>;

/**
 * One price line. Taxes and fees are configured by admin, never hard-coded in the UI.
 * Discounts (code PROMO_*) are the only lines with a negative amount.
 */
export const PriceLineSchema = z.object({
  code: z.string().regex(/^[A-Z0-9_]{2,24}$/), // e.g. BASE, TRAVEL_TAX, AIRPORT_FEE, PROMO_ASIF
  label: LocalizedTextSchema,
  amountPoisha: SignedPoishaSchema,
});
export type PriceLine = z.infer<typeof PriceLineSchema>;

export const PriceBreakdownSchema = z
  .object({
    basePoisha: PoishaSchema,
    taxes: z.array(PriceLineSchema),
    totalPoisha: PoishaSchema,
  })
  .refine((p) => p.basePoisha + p.taxes.reduce((sum, t) => sum + t.amountPoisha, 0) === p.totalPoisha, {
    error: 'totalPoisha must equal basePoisha + taxes',
  });
export type PriceBreakdown = z.infer<typeof PriceBreakdownSchema>;

export const FareOfferSchema = z.object({
  classCode: CabinClassSchema,
  available: z.boolean(),
  /** Seats left in this class; the UI may show "3 left" when low. */
  seatsLeft: z.int().nonnegative(),
  /** Price for one adult, including the demand multiplier. */
  adult: PriceBreakdownSchema,
});
export type FareOffer = z.infer<typeof FareOfferSchema>;

export const FlightStatusSchema = z.enum([
  'SCHEDULED',
  'BOARDING',
  'DEPARTED',
  'ARRIVED',
  'DELAYED',
  'CANCELLED',
]);
export type FlightStatus = z.infer<typeof FlightStatusSchema>;

export const FlightSummarySchema = z.object({
  id: IdSchema,
  /** Brand code + number, e.g. "NK141". */
  flightNo: z.string().regex(/^[A-Z0-9]{2}\d{1,4}$/),
  origin: AirportRefSchema,
  destination: AirportRefSchema,
  depAt: InstantSchema,
  arrAt: InstantSchema,
  blockMinutes: z.int().positive(),
  aircraft: AircraftSchema,
  status: FlightStatusSchema,
  fares: z.array(FareOfferSchema),
  /** Lowest available adult total across classes; null when sold out. */
  lowestFarePoisha: PoishaSchema.nullable(),
});
export type FlightSummary = z.infer<typeof FlightSummarySchema>;

export const LandmarkSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: LocalizedTextSchema,
  /** Side of the aircraft, facing forward. */
  side: z.enum(['left', 'right']),
  phase: z.enum(['climb', 'cruise', 'descent']),
  /** Months (1-12) when it is usually visible, e.g. Kanchenjunga Oct-Feb. Empty = all year. */
  months: z.array(z.int().min(1).max(12)),
});
export type Landmark = z.infer<typeof LandmarkSchema>;

/** GET /api/routes -> RoutesResponse (Routes tab map). */
export const RouteSchema = z.object({
  id: z.string().regex(/^[A-Z]{3}-[A-Z]{3}$/), // "DAC-CXB"
  origin: AirportRefSchema,
  destination: AirportRefSchema,
  distanceKm: z.int().positive(),
  /** Initial great-circle bearing origin -> destination, degrees from true north. */
  bearingDeg: z.number().min(0).lt(360),
  blockMinutes: z.int().positive(),
  aircraftTypeCode: AircraftTypeCodeSchema,
  landmarks: z.array(LandmarkSchema),
});
export type Route = z.infer<typeof RouteSchema>;
export const RoutesResponseSchema = z.object({ routes: z.array(RouteSchema) });
export type RoutesResponse = z.infer<typeof RoutesResponseSchema>;

export const FlightDetailSchema = FlightSummarySchema.extend({
  gate: z.string().nullable(),
  routeBearingDeg: z.number().min(0).lt(360),
  distanceKm: z.int().positive(),
  /** Best-effort: the actual flight path can vary. */
  landmarks: z.array(LandmarkSchema),
});
export type FlightDetail = z.infer<typeof FlightDetailSchema>;
