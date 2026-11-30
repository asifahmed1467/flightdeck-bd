/** Reads for search. Returns plain JSON-safe snapshots so they can be cached as they are. */
import { and, asc, eq, gte, lt, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import type { Holiday } from '../../config/fares';
import { seatCapacityByClass } from '../../config/fleet';
import type { FlightRecord } from '../../config/search-results';
import { CABIN_CLASSES, IATA_CODES, type CabinClass, type Iata } from '../../contracts/common';
import type { Aircraft, Airport, AirportRef, FareClass, PriceLine } from '../../contracts/flight';
import { dhakaDayStartUtc } from '../../lib/time';
import {
  aircraft,
  aircraftTypes,
  airports,
  fareClasses,
  fees,
  flightFares,
  flights,
  holidays,
  routes,
  seatAssignments,
} from '../db/schema';
import type { Database } from '../db/types';

export async function loadAirports(db: Database): Promise<Airport[]> {
  const rows = await db.select().from(airports);
  const order = (iata: string) => (IATA_CODES as readonly string[]).indexOf(iata);
  return rows
    .sort((a, b) => order(a.iata) - order(b.iata))
    .map((a) => ({
      iata: a.iata as Iata,
      name: { en: a.nameEn, bn: a.nameBn },
      city: { en: a.cityEn, bn: a.cityBn },
      lat: a.lat,
      lng: a.lng,
      tz: 'Asia/Dhaka',
    }));
}

export type RouteSnapshot = {
  records: FlightRecord[];
  fareClasses: FareClass[];
  fees: PriceLine[];
  holidays: Record<string, Holiday>;
};

export type RouteWindow = {
  from: Iata;
  to: Iata;
  /** Dhaka days, inclusive. */
  start: string;
  /** Dhaka days, exclusive. */
  end: string;
};

async function loadCatalogue(db: Database, { start, end }: RouteWindow) {
  const classRows = await db.select().from(fareClasses);
  const feeRows = await db.select().from(fees).where(eq(fees.active, true));
  const holidayRows = await db
    .select()
    .from(holidays)
    .where(and(eq(holidays.active, true), gte(holidays.day, start), lt(holidays.day, end)));
  const order = (code: CabinClass) => CABIN_CLASSES.indexOf(code);
  return {
    fareClasses: classRows
      .sort((a, b) => order(a.code) - order(b.code))
      .map((c): FareClass => ({
        ...c.rules,
        code: c.code,
        name: { en: c.nameEn, bn: c.nameBn },
        checkedBagKg: c.baggageKg,
      })),
    fees: feeRows.map((f) => ({
      code: f.code,
      label: { en: f.labelEn, bn: f.labelBn },
      amountPoisha: f.amountPoisha,
    })),
    holidays: Object.fromEntries(
      holidayRows.map((h) => [h.day, { name: { en: h.nameEn, bn: h.nameBn }, surchargePct: h.surchargePct }]),
    ),
  };
}

/** Every flight of one route departing within the Dhaka days, with fares and seats left. */
export async function loadRouteSnapshot(db: Database, window: RouteWindow): Promise<RouteSnapshot> {
  const origin = alias(airports, 'origin_airport');
  const dest = alias(airports, 'dest_airport');
  const inWindow = and(
    eq(routes.origin, window.from),
    eq(routes.dest, window.to),
    gte(flights.depAt, dhakaDayStartUtc(window.start)),
    lt(flights.depAt, dhakaDayStartUtc(window.end)),
  );

  const flightRows = await db
    .select({ flight: flights, route: routes, tail: aircraft, type: aircraftTypes, origin, dest })
    .from(flights)
    .innerJoin(routes, eq(flights.routeId, routes.id))
    .innerJoin(origin, eq(routes.origin, origin.iata))
    .innerJoin(dest, eq(routes.dest, dest.iata))
    .innerJoin(aircraft, eq(flights.aircraftTail, aircraft.tail))
    .innerJoin(aircraftTypes, eq(aircraft.typeCode, aircraftTypes.code))
    .where(inWindow)
    .orderBy(asc(flights.depAt));

  const catalogue = await loadCatalogue(db, window);
  if (flightRows.length === 0) return { records: [], ...catalogue };

  const fareRows = await db
    .select({ fare: flightFares })
    .from(flightFares)
    .innerJoin(flights, eq(flightFares.flightId, flights.id))
    .innerJoin(routes, eq(flights.routeId, routes.id))
    .where(inWindow);

  // Seats sold, per flight and row: the layout says which class each row belongs to.
  const rowNo = sql<number>`(substring(${seatAssignments.seatNo} from '^[0-9]+'))::int`;
  const soldRows = await db
    .select({ flightId: seatAssignments.flightId, row: rowNo, sold: sql<number>`count(*)::int` })
    .from(seatAssignments)
    .innerJoin(flights, eq(seatAssignments.flightId, flights.id))
    .innerJoin(routes, eq(flights.routeId, routes.id))
    .where(inWindow)
    .groupBy(seatAssignments.flightId, rowNo);

  const ref = (a: typeof airports.$inferSelect): AirportRef => ({
    iata: a.iata as Iata,
    name: { en: a.nameEn, bn: a.nameBn },
    city: { en: a.cityEn, bn: a.cityBn },
  });

  const records = flightRows.map(({ flight, route, tail, type, origin: o, dest: d }): FlightRecord => {
    // Capacity is computed from the layout, never stored.
    const capacity = seatCapacityByClass(type.layout);
    const classOfRow = new Map(type.layout.rows.map((r) => [r.row, r.classCode]));
    const sold: Partial<Record<CabinClass, number>> = {};
    for (const s of soldRows) {
      const code = s.flightId === flight.id ? classOfRow.get(s.row) : undefined;
      if (code) sold[code] = (sold[code] ?? 0) + s.sold;
    }
    const total = Object.values(capacity).reduce((sum, n) => sum + n, 0);
    const totalSold = Object.values(sold).reduce((sum, n) => sum + n, 0);
    return {
      id: flight.id,
      flightNo: flight.flightNo,
      origin: ref(o),
      destination: ref(d),
      depAt: flight.depAt.toISOString(),
      arrAt: flight.arrAt.toISOString(),
      blockMinutes: route.blockMinutes,
      aircraft: {
        tail: tail.tail,
        typeCode: type.code as Aircraft['typeCode'],
        typeName: { en: type.nameEn, bn: type.nameBn },
        liveryId: tail.liveryId as Aircraft['liveryId'],
      },
      status: flight.status,
      loadFactorPct: total > 0 ? Math.floor((totalSold * 100) / total) : 0,
      classes: fareRows
        .filter(({ fare }) => fare.flightId === flight.id)
        .map(({ fare }) => ({
          classCode: fare.classCode,
          basePoisha: fare.basePoisha,
          seatsLeft: Math.max(
            0,
            Math.min(fare.inventory, capacity[fare.classCode] ?? 0) - (sold[fare.classCode] ?? 0),
          ),
        })),
    };
  });
  return { records, ...catalogue };
}
