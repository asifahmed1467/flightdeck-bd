import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  text,
  unique,
} from 'drizzle-orm/pg-core';

import type { AircraftLayout, AircraftType, FareClass, Landmark } from '../../../contracts/flight';
import { poisha } from './columns';
import { cabinClassEnum } from './enums';

export const airports = pgTable('airports', {
  iata: text('iata').primaryKey(),
  nameEn: text('name_en').notNull(),
  nameBn: text('name_bn').notNull(),
  cityEn: text('city_en').notNull(),
  cityBn: text('city_bn').notNull(),
  lat: doublePrecision('lat').notNull(),
  lng: doublePrecision('lng').notNull(),
  tz: text('tz').notNull().default('Asia/Dhaka'),
});

/** No capacity column anywhere: capacity is computed from `layout.rows`. */
export const aircraftTypes = pgTable('aircraft_types', {
  /** Internal code, never displayed. */
  code: text('code').primaryKey(),
  nameEn: text('name_en').notNull(),
  nameBn: text('name_bn').notNull(),
  descriptionEn: text('description_en').notNull(),
  descriptionBn: text('description_bn').notNull(),
  kind: text('kind').$type<AircraftType['kind']>().notNull(),
  specs: jsonb('specs').$type<AircraftType['specs']>().notNull(),
  layout: jsonb('layout').$type<AircraftLayout>().notNull(),
});

export const aircraft = pgTable('aircraft', {
  tail: text('tail').primaryKey(),
  typeCode: text('type_code')
    .notNull()
    .references(() => aircraftTypes.code),
  /** A livery id from src/config/liveries. */
  liveryId: text('livery_id').notNull(),
});

export const routes = pgTable(
  'routes',
  {
    /** "DAC-CXB" */
    id: text('id').primaryKey(),
    origin: text('origin')
      .notNull()
      .references(() => airports.iata),
    dest: text('dest')
      .notNull()
      .references(() => airports.iata),
    distanceKm: integer('distance_km').notNull(),
    bearingDeg: integer('bearing_deg').notNull(),
    blockMinutes: integer('block_minutes').notNull(),
    aircraftTypeCode: text('aircraft_type_code')
      .notNull()
      .references(() => aircraftTypes.code),
    landmarks: jsonb('landmarks').$type<Landmark[]>().notNull(),
  },
  (t) => [
    unique('routes_origin_dest_unique').on(t.origin, t.dest),
    check('routes_distinct_airports', sql`${t.origin} <> ${t.dest}`),
    check('routes_bearing_range', sql`${t.bearingDeg} >= 0 and ${t.bearingDeg} < 360`),
  ],
);

export const fareClasses = pgTable('fare_classes', {
  code: cabinClassEnum('code').primaryKey(),
  nameEn: text('name_en').notNull(),
  nameBn: text('name_bn').notNull(),
  baggageKg: integer('baggage_kg').notNull(),
  rules: jsonb('rules').$type<Omit<FareClass, 'code' | 'name' | 'checkedBagKg'>>().notNull(),
});

/** Taxes and fees per seated passenger, edited by an admin; never hard-coded in the app. */
export const fees = pgTable(
  'fees',
  {
    code: text('code').primaryKey(),
    labelEn: text('label_en').notNull(),
    labelBn: text('label_bn').notNull(),
    amountPoisha: poisha('amount_poisha').notNull(),
    active: boolean('active').notNull().default(true),
  },
  (t) => [check('fees_amount_nonnegative', sql`${t.amountPoisha} >= 0`)],
);

/** Holiday and Eid rush calendar used by dynamic pricing, edited by an admin. */
export const holidays = pgTable(
  'holidays',
  {
    /** Asia/Dhaka calendar day, "YYYY-MM-DD". */
    day: date('day', { mode: 'string' }).primaryKey(),
    nameEn: text('name_en').notNull(),
    nameBn: text('name_bn').notNull(),
    /** Percentage points added to the demand multiplier. */
    surchargePct: integer('surcharge_pct').notNull(),
    active: boolean('active').notNull().default(true),
  },
  (t) => [check('holidays_surcharge_range', sql`${t.surchargePct} >= 0 and ${t.surchargePct} <= 120`)],
);
