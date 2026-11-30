import { sql } from 'drizzle-orm';
import { check, index, integer, jsonb, pgTable, primaryKey, text, unique, uuid } from 'drizzle-orm/pg-core';

import type { SeatFeature } from '../../../contracts/seat-map';
import type { SeatScoreReason } from '../../../contracts/seat-score';
import { aircraft, fareClasses, routes } from './catalogue';
import { instant, poisha } from './columns';
import { cabinClassEnum, flightStatusEnum } from './enums';

export const flights = pgTable(
  'flights',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    flightNo: text('flight_no').notNull(),
    routeId: text('route_id')
      .notNull()
      .references(() => routes.id),
    aircraftTail: text('aircraft_tail')
      .notNull()
      .references(() => aircraft.tail),
    depAt: instant('dep_at').notNull(),
    arrAt: instant('arr_at').notNull(),
    status: flightStatusEnum('status').notNull().default('SCHEDULED'),
    gate: text('gate'),
  },
  (t) => [
    unique('flights_number_departure_unique').on(t.flightNo, t.depAt),
    index('flights_route_departure_idx').on(t.routeId, t.depAt),
    check('flights_arrives_after_departure', sql`${t.arrAt} > ${t.depAt}`),
  ],
);

const flightRef = () =>
  uuid('flight_id')
    .notNull()
    .references(() => flights.id, { onDelete: 'cascade' });

export const flightFares = pgTable(
  'flight_fares',
  {
    flightId: flightRef(),
    classCode: cabinClassEnum('class_code')
      .notNull()
      .references(() => fareClasses.code),
    basePoisha: poisha('base_poisha').notNull(),
    /** Seats on sale in this class (set from the layout when the flight is created). */
    inventory: integer('inventory').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.flightId, t.classCode] }),
    check('flight_fares_nonnegative', sql`${t.basePoisha} >= 0 and ${t.inventory} >= 0`),
  ],
);

/** Per-flight seat data (Seat Score cache); rows are written when first needed. */
export const seats = pgTable(
  'seats',
  {
    flightId: flightRef(),
    seatNo: text('seat_no').notNull(),
    classCode: cabinClassEnum('class_code').notNull(),
    features: text('features').array().$type<SeatFeature[]>().notNull(),
    score: integer('score'),
    scoreReasons: jsonb('score_reasons').$type<SeatScoreReason[]>(),
  },
  (t) => [primaryKey({ columns: [t.flightId, t.seatNo] })],
);
