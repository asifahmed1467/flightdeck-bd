import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { seatCapacity } from '../../config/fleet';
import {
  aircraft,
  aircraftTypes,
  airports,
  bookings,
  fees,
  flightFares,
  flights,
  passengers,
  routes,
  seatAssignments,
  users,
} from './schema';
import { seedDatabase } from './seed';
import { createTestDb } from './testing';

const now = new Date('2026-12-01T00:00:00Z');
const SLOW = 120_000;
let test: Awaited<ReturnType<typeof createTestDb>>;

beforeAll(async () => {
  test = await createTestDb();
  await seedDatabase(test.db, { now });
}, SLOW);
afterAll(() => test.close());

const counts = async () => ({
  airports: await test.db.$count(airports),
  types: await test.db.$count(aircraftTypes),
  aircraft: await test.db.$count(aircraft),
  routes: await test.db.$count(routes),
  flights: await test.db.$count(flights),
  fares: await test.db.$count(flightFares),
});

describe('seed', () => {
  it('creates the catalogue and 60 days of flights', async () => {
    // 4 jet routes x 5 departures + 10 turboprop routes x 2 = 40 flights a day.
    expect(await counts()).toMatchObject({ airports: 8, types: 3, aircraft: 9, routes: 14, flights: 2400 });
    const days = await test.db.execute(
      sql`select count(distinct (dep_at at time zone 'Asia/Dhaka')::date)::int as days from flights`,
    );
    expect(days.rows).toEqual([{ days: 60 }]);
  });

  it(
    'is idempotent and keeps admin edits',
    async () => {
      const before = await counts();
      await test.db.update(fees).set({ amountPoisha: 1 }).where(eq(fees.code, 'AIRPORT_FEE'));
      await seedDatabase(test.db, { now });
      expect(await counts()).toEqual(before);
      const [fee] = await test.db.select().from(fees).where(eq(fees.code, 'AIRPORT_FEE'));
      expect(fee?.amountPoisha).toBe(1);
    },
    SLOW,
  );

  it(
    'extends the schedule when run a day later',
    async () => {
      await seedDatabase(test.db, { now: new Date(now.getTime() + 86_400_000) });
      expect((await counts()).flights).toBe(2440);
    },
    SLOW,
  );

  it('stores layouts with computed capacity 78, 72 and 182, matching fare inventory', async () => {
    const types = await test.db.select().from(aircraftTypes);
    const capacity = Object.fromEntries(types.map((t) => [t.code, seatCapacity(t.layout)]));
    expect(capacity).toEqual({ 'TP-78': 78, 'TP-72': 72, 'JET-189': 182 });
    const inventory = await test.db.execute(sql`
      select distinct a.type_code as code, sum(ff.inventory)::int as seats
      from flight_fares ff
      join flights f on f.id = ff.flight_id
      join aircraft a on a.tail = f.aircraft_tail
      group by f.id, a.type_code`);
    expect(Object.fromEntries(inventory.rows.map((r) => [r['code'], r['seats']]))).toEqual(capacity);
  });

  it('has no capacity column', async () => {
    const result = await test.db.execute(
      sql`select column_name from information_schema.columns where column_name ilike '%capacity%'`,
    );
    expect(result.rows).toEqual([]);
  });

  it('flies the jet only on the trunk routes', async () => {
    const jets = await test.db.select().from(routes).where(eq(routes.aircraftTypeCode, 'JET-189'));
    expect(jets.map((r) => r.id).sort()).toEqual(['CGP-DAC', 'CXB-DAC', 'DAC-CGP', 'DAC-CXB']);
  });

  it('rejects a second assignment of the same seat', async () => {
    const [flight] = await test.db.select().from(flights).limit(1);
    const [user] = await test.db.insert(users).values({ email: 'a@example.com', nameEn: 'A' }).returning();
    if (!flight || !user) throw new Error('setup failed');
    const assign = async (pnr: string) => {
      const [booking] = await test.db
        .insert(bookings)
        .values({
          pnr,
          userId: user.id,
          flightId: flight.id,
          holdId: crypto.randomUUID(),
          totalPoisha: 100,
          priceLines: [],
          contactEmail: user.email,
          contactPhone: '+8801712345678',
          idempotencyKey: pnr,
        })
        .returning();
      if (!booking) throw new Error('setup failed');
      const [passenger] = await test.db
        .insert(passengers)
        .values({ bookingId: booking.id, fullName: 'A', type: 'ADT' })
        .returning();
      if (!passenger) throw new Error('setup failed');
      await test.db
        .insert(seatAssignments)
        .values({ flightId: flight.id, seatNo: '1A', bookingId: booking.id, passengerId: passenger.id });
    };
    await assign('AAAAAA');
    await expect(assign('BBBBBB')).rejects.toMatchObject({
      cause: { constraint: 'seat_assignments_flight_seat_unique' },
    });
  });
});
