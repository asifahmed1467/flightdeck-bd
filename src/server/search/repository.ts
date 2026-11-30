/** Reads for search. Returns plain JSON-safe snapshots so they can be cached as they are. */
import { and, asc, eq, gte, inArray, lt, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import type { Holiday } from '../../config/fares';
import { seatCapacityByClass } from '../../config/fleet';
import { addDays } from '../../config/schedule';
import type { FlightRecord } from '../../config/search-results';
import { CABIN_CLASSES, IATA_CODES, type CabinClass, type Iata } from '../../contracts/common';
import type {
  Aircraft,
  AircraftType,
  Airport,
  AirportRef,
  FareClass,
  Landmark,
  PriceLine,
} from '../../contracts/flight';
import { dhakaDateKey, dhakaDayStartUtc } from '../../lib/time';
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
  /** Sold seat numbers by flight id. */
  soldSeats: Record<string, string[]>;
};

export type RouteWindow = {
  from: Iata;
  to: Iata;
  /** Dhaka days, inclusive. */
  start: string;
  /** Dhaka days, exclusive. */
  end: string;
};

async function loadCatalogue(db: Database, { start, end }: Pick<RouteWindow, 'start' | 'end'>) {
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

const ref = (a: typeof airports.$inferSelect): AirportRef => ({
  iata: a.iata as Iata,
  name: { en: a.nameEn, bn: a.nameBn },
  city: { en: a.cityEn, bn: a.cityBn },
});

/** Flights matching `where`, with fares, seats sold and the rows they came from. */
async function loadFlights(db: Database, where: SQL | undefined) {
  const origin = alias(airports, 'origin_airport');
  const dest = alias(airports, 'dest_airport');
  const flightRows = await db
    .select({ flight: flights, route: routes, tail: aircraft, type: aircraftTypes, origin, dest })
    .from(flights)
    .innerJoin(routes, eq(flights.routeId, routes.id))
    .innerJoin(origin, eq(routes.origin, origin.iata))
    .innerJoin(dest, eq(routes.dest, dest.iata))
    .innerJoin(aircraft, eq(flights.aircraftTail, aircraft.tail))
    .innerJoin(aircraftTypes, eq(aircraft.typeCode, aircraftTypes.code))
    .where(where)
    .orderBy(asc(flights.depAt));
  if (flightRows.length === 0) return [];

  const fareRows = await db
    .select({ fare: flightFares })
    .from(flightFares)
    .innerJoin(flights, eq(flightFares.flightId, flights.id))
    .innerJoin(routes, eq(flights.routeId, routes.id))
    .where(where);

  const soldRows = await db
    .select({
      flightId: seatAssignments.flightId,
      seatNos: sql<string[]>`array_agg(${seatAssignments.seatNo})`,
    })
    .from(seatAssignments)
    .innerJoin(flights, eq(seatAssignments.flightId, flights.id))
    .innerJoin(routes, eq(flights.routeId, routes.id))
    .where(where)
    .groupBy(seatAssignments.flightId);
  const soldByFlight = new Map(soldRows.map((s) => [s.flightId, s.seatNos]));

  return flightRows.map((row) => {
    const { flight, route, tail, type, origin: o, dest: d } = row;
    const soldSeats = soldByFlight.get(flight.id) ?? [];
    // Capacity is computed from the layout, never stored.
    const capacity = seatCapacityByClass(type.layout);
    const classOfRow = new Map(type.layout.rows.map((r) => [r.row, r.classCode]));
    const sold: Partial<Record<CabinClass, number>> = {};
    for (const seatNo of soldSeats) {
      const code = classOfRow.get(Number.parseInt(seatNo, 10));
      if (code) sold[code] = (sold[code] ?? 0) + 1;
    }
    const total = Object.values(capacity).reduce((sum, n) => sum + n, 0);
    const totalSold = Object.values(sold).reduce((sum, n) => sum + n, 0);
    const record: FlightRecord = {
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
    return { record, soldSeats, row };
  });
}

/** Every flight of one route departing within the Dhaka days, with fares and seats left. */
export async function loadRouteSnapshot(db: Database, window: RouteWindow): Promise<RouteSnapshot> {
  const found = await loadFlights(
    db,
    and(
      eq(routes.origin, window.from),
      eq(routes.dest, window.to),
      gte(flights.depAt, dhakaDayStartUtc(window.start)),
      lt(flights.depAt, dhakaDayStartUtc(window.end)),
    ),
  );
  const catalogue = await loadCatalogue(db, window);
  return {
    records: found.map((f) => f.record),
    soldSeats: Object.fromEntries(found.map((f) => [f.record.id, f.soldSeats])),
    ...catalogue,
  };
}

/** Everything about one flight (JSON-safe, so it can be cached). */
export type FlightData = {
  record: FlightRecord;
  soldSeats: string[];
  fees: PriceLine[];
  holidaySurchargePct: number;
  aircraftType: AircraftType;
  gate: string | null;
  bearingDeg: number;
  distanceKm: number;
  landmarks: Landmark[];
  origin: { lat: number; lng: number };
  destination: { lat: number; lng: number };
};

export async function loadFlight(db: Database, flightId: string): Promise<FlightData | null> {
  const [found] = await loadFlights(db, eq(flights.id, flightId));
  if (!found) return null;
  const { record, soldSeats, row } = found;
  const { flight, route, type, origin, dest } = row;
  const day = dhakaDateKey(flight.depAt);
  const catalogue = await loadCatalogue(db, { start: day, end: addDays(day, 1) });
  return {
    record,
    soldSeats,
    fees: catalogue.fees,
    holidaySurchargePct: catalogue.holidays[day]?.surchargePct ?? 0,
    aircraftType: {
      code: record.aircraft.typeCode,
      name: record.aircraft.typeName,
      description: { en: type.descriptionEn, bn: type.descriptionBn },
      kind: type.kind,
      specs: type.specs,
      layout: type.layout,
    },
    gate: flight.gate,
    bearingDeg: route.bearingDeg,
    distanceKm: route.distanceKm,
    landmarks: route.landmarks,
    origin: { lat: origin.lat, lng: origin.lng },
    destination: { lat: dest.lat, lng: dest.lng },
  };
}

/** Which of these seats are already assigned to a booking: read fresh, never cached. */
export async function loadSoldSeats(db: Database, flightId: string, seatNos: string[]): Promise<string[]> {
  if (seatNos.length === 0) return [];
  const rows = await db
    .select({ seatNo: seatAssignments.seatNo })
    .from(seatAssignments)
    .where(and(eq(seatAssignments.flightId, flightId), inArray(seatAssignments.seatNo, seatNos)));
  return rows.map((r) => r.seatNo);
}
