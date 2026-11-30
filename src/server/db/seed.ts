/**
 * Seeds the catalogue and the next 60 days of flights. Safe to run repeatedly (and daily, to
 * extend the schedule): catalogue rows are updated, while admin-editable data (fares, fees, fare
 * rules) and existing flights are never overwritten.
 */
import { getTableColumns, sql, type SQL } from 'drizzle-orm';
import type { PgTable } from 'drizzle-orm/pg-core';

import { BASE_POISHA, FARE_CLASSES, HOLIDAYS, SAMPLE_FEES } from '../../config/fares';
import {
  AIRCRAFT_TYPES,
  aircraftOfType,
  FLEET,
  getAircraftType,
  seatCapacityByClass,
} from '../../config/fleet';
import { AIRPORTS, ROUTES } from '../../config/network';
import {
  addDays,
  flightIdFor,
  flightNumberFor,
  gateOf,
  hash,
  SCHEDULE_DAYS,
  timesFor,
} from '../../config/schedule';
import { CABIN_CLASSES } from '../../contracts/common';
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
} from './schema';
import type { Database } from './types';

const BATCH = 500;

function chunks<T>(rows: T[]): T[][] {
  return Array.from({ length: Math.ceil(rows.length / BATCH) }, (_, i) =>
    rows.slice(i * BATCH, (i + 1) * BATCH),
  );
}

/** `ON CONFLICT DO UPDATE SET col = excluded.col` for every column except the key. */
function overwrite(table: PgTable, key: string): Record<string, SQL> {
  return Object.fromEntries(
    Object.entries(getTableColumns(table))
      .filter(([name]) => name !== key)
      .map(([name, column]) => [name, sql.raw(`excluded."${column.name}"`)]),
  );
}

function buildSchedule(now: Date, days: number) {
  const today = dhakaDateKey(now);
  const flightRows: (typeof flights.$inferInsert)[] = [];
  const fareRows: (typeof flightFares.$inferInsert)[] = [];
  for (let day = 0; day < days; day += 1) {
    const date = addDays(today, day);
    const midnight = dhakaDayStartUtc(date).getTime();
    ROUTES.forEach((route, routeIndex) => {
      const tails = aircraftOfType(route.aircraftTypeCode);
      const capacity = seatCapacityByClass(getAircraftType(route.aircraftTypeCode).layout);
      timesFor(route).forEach((minutes, slot) => {
        const id = flightIdFor(routeIndex, date, slot);
        const aircraftOnDuty = tails[hash(id) % tails.length];
        if (!aircraftOnDuty) throw new RangeError(`No aircraft for ${route.id}`);
        const depAt = new Date(midnight + minutes * 60_000);
        flightRows.push({
          id,
          flightNo: flightNumberFor(route, slot),
          routeId: route.id,
          aircraftTail: aircraftOnDuty.tail,
          depAt,
          arrAt: new Date(depAt.getTime() + route.blockMinutes * 60_000),
          gate: gateOf(id),
        });
        for (const classCode of CABIN_CLASSES) {
          const inventory = capacity[classCode];
          if (!inventory) continue;
          fareRows.push({ flightId: id, classCode, basePoisha: BASE_POISHA[classCode], inventory });
        }
      });
    });
  }
  return { flightRows, fareRows };
}

export async function seedDatabase(db: Database, { now = new Date(), days = SCHEDULE_DAYS } = {}) {
  const { flightRows, fareRows } = buildSchedule(now, days);
  await db.transaction(async (tx) => {
    const airportRows = AIRPORTS.map(({ name, city, ...a }) => ({
      ...a,
      nameEn: name.en,
      nameBn: name.bn,
      cityEn: city.en,
      cityBn: city.bn,
    }));
    await tx
      .insert(airports)
      .values(airportRows)
      .onConflictDoUpdate({ target: airports.iata, set: overwrite(airports, 'iata') });

    const typeRows = AIRCRAFT_TYPES.map(({ name, description, ...t }) => ({
      ...t,
      nameEn: name.en,
      nameBn: name.bn,
      descriptionEn: description.en,
      descriptionBn: description.bn,
    }));
    await tx
      .insert(aircraftTypes)
      .values(typeRows)
      .onConflictDoUpdate({ target: aircraftTypes.code, set: overwrite(aircraftTypes, 'code') });

    await tx
      .insert(aircraft)
      .values(FLEET.map(({ tail, typeCode, liveryId }) => ({ tail, typeCode, liveryId })))
      .onConflictDoUpdate({ target: aircraft.tail, set: overwrite(aircraft, 'tail') });

    const routeRows = ROUTES.map(({ origin, destination, ...r }) => ({
      ...r,
      origin: origin.iata,
      dest: destination.iata,
    }));
    await tx
      .insert(routes)
      .values(routeRows)
      .onConflictDoUpdate({ target: routes.id, set: overwrite(routes, 'id') });

    const classRows = FARE_CLASSES.map(({ code, name, checkedBagKg, ...rules }) => ({
      code,
      nameEn: name.en,
      nameBn: name.bn,
      baggageKg: checkedBagKg,
      rules,
    }));
    await tx.insert(fareClasses).values(classRows).onConflictDoNothing();

    const feeRows = SAMPLE_FEES.map(({ code, label, amountPoisha }) => ({
      code,
      labelEn: label.en,
      labelBn: label.bn,
      amountPoisha,
    }));
    await tx.insert(fees).values(feeRows).onConflictDoNothing();

    const holidayRows = Object.entries(HOLIDAYS).flatMap(([day, h]) =>
      h ? [{ day, nameEn: h.name.en, nameBn: h.name.bn, surchargePct: h.surchargePct }] : [],
    );
    await tx.insert(holidays).values(holidayRows).onConflictDoNothing();

    for (const batch of chunks(flightRows)) await tx.insert(flights).values(batch).onConflictDoNothing();
    for (const batch of chunks(fareRows)) await tx.insert(flightFares).values(batch).onConflictDoNothing();
  });
  return { flights: flightRows.length, fares: fareRows.length };
}
