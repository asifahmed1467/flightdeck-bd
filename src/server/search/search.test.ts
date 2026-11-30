/** Search routes against a real schema (PGlite) with an in-memory cache and rate limiter. */
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { HOLIDAYS } from '../../config/fares';
import { getAircraftType, seatCapacityByClass } from '../../config/fleet';
import { ErrorEnvelopeSchema } from '../../contracts/errors';
import { AirportsResponseSchema, type FlightSummary } from '../../contracts/flight';
import { FareCalendarResponseSchema, SearchResponseSchema } from '../../contracts/search';
import { dhakaDateKey } from '../../lib/time';
import type { CacheStore } from '../cache';
import { bookings, fees, flights, holidays, passengers, seatAssignments, users } from '../db/schema';
import { seedDatabase } from '../db/seed';
import { createTestDb } from '../db/testing';
import type { Database } from '../db/types';
import type { RateLimitStore } from '../security/rate-limit';
import { createSearchHandlers, SEARCH_RATE_RULES, type SearchDeps } from './handlers';

// 06:00 Dhaka on 1 December.
const START = new Date('2026-12-01T00:00:00Z');
let test: Awaited<ReturnType<typeof createTestDb>>;

beforeAll(async () => {
  test = await createTestDb();
  await seedDatabase(test.db, { now: START, days: 32 });
}, 120_000);
afterAll(() => test.close());
beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

function memoryCache(): CacheStore {
  const entries = new Map<string, string>();
  return {
    get: (key) => Promise.resolve(JSON.parse(entries.get(key) ?? 'null') as unknown),
    set: (key, value) => {
      entries.set(key, JSON.stringify(value));
      return Promise.resolve();
    },
  };
}

function memoryRateLimit(): RateLimitStore {
  const counts = new Map<string, number>();
  return {
    hit: (key) => {
      const count = (counts.get(key) ?? 0) + 1;
      counts.set(key, count);
      return Promise.resolve({ count, resetInSeconds: 42 });
    },
  };
}

const down = () => Promise.reject(new Error('connection refused'));

function setup(overrides: Partial<SearchDeps> = {}) {
  const clock = { now: START };
  const state = { dbDown: false, dbCalls: 0 };
  const api = createSearchHandlers({
    db: (): Database => {
      state.dbCalls += 1;
      if (state.dbDown) throw new Error('connection refused');
      return test.db;
    },
    cache: memoryCache(),
    rateLimit: memoryRateLimit(),
    now: () => clock.now,
    retry: { sleep: () => Promise.resolve() },
    ...overrides,
  });
  const get = (handler: keyof typeof api, query = '', headers: Record<string, string> = {}) =>
    api[handler](new Request(`http://localhost/api${query}`, { headers }), undefined);
  const search = async (query: string) => {
    const response = await get('search', `?${query}`);
    expect(response.status).toBe(200);
    return SearchResponseSchema.parse(await response.json());
  };
  const calendar = async (query: string) => {
    const response = await get('calendar', `?${query}`);
    expect(response.status).toBe(200);
    return FareCalendarResponseSchema.parse(await response.json());
  };
  return { get, search, calendar, clock, state };
}

const TRUNK = 'from=DAC&to=CXB&date=2026-12-02';

/** Every value of a localised `{ en, bn }` label, wherever it sits. */
function labels(value: unknown): string[] {
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, v]) =>
    (key === 'en' || key === 'bn') && typeof v === 'string' ? [v] : labels(v),
  );
}

const capacityOf = (flight: FlightSummary) =>
  seatCapacityByClass(getAircraftType(flight.aircraft.typeCode).layout);

describe('GET /api/flights/search', () => {
  it('returns the jet with four classes on DAC-CXB, capacity computed from the layout', async () => {
    const result = await setup().search(TRUNK);
    expect(result.flights).toHaveLength(5);
    for (const flight of result.flights) {
      expect(flight.aircraft.typeCode).toBe('JET-189');
      expect(flight.fares.map((f) => f.classCode)).toEqual(['LITE', 'STD', 'POSH', 'BIZ']);
      const seats = Object.fromEntries(flight.fares.map((f) => [f.classCode, f.seatsLeft]));
      expect(seats).toEqual(capacityOf(flight));
      expect(flight.fares.reduce((sum, f) => sum + f.seatsLeft, 0)).toBe(182);
    }
    expect(result.fareClasses.map((c) => c.code)).toEqual(['LITE', 'STD', 'POSH', 'BIZ']);
    const departures = result.flights.map((f) => f.depAt);
    expect(departures).toEqual([...departures].sort());
    // Neither labels nor flight numbers ever show the internal model number.
    expect([...labels(result), ...result.flights.map((f) => f.flightNo)].join(' ')).not.toContain('189');
  });

  it('returns three classes on turboprop routes', async () => {
    const api = setup();
    for (const to of ['ZYL', 'RJH', 'SPD']) {
      const result = await api.search(`from=DAC&to=${to}&date=2026-12-02`);
      expect(result.flights.length).toBeGreaterThan(0);
      for (const flight of result.flights) {
        expect(flight.fares.map((f) => f.classCode)).toEqual(['LITE', 'STD', 'POSH']);
        const total = flight.fares.reduce((sum, f) => sum + f.seatsLeft, 0);
        expect([72, 78]).toContain(total);
      }
      expect(result.fareClasses.map((c) => c.code)).toEqual(['LITE', 'STD', 'POSH']);
    }
  });

  it('computes totals on the server from the fees table, as line items', async () => {
    const result = await setup().search(TRUNK);
    const lite = result.flights[0]?.fares[0]?.adult;
    // 1 day ahead, empty flight, no holiday: 135% of ৳4,999 plus ৳500 tax and ৳230 fee.
    expect(lite?.basePoisha).toBe(674_900);
    expect(lite?.taxes.map((t) => [t.code, t.amountPoisha])).toEqual([
      ['TRAVEL_TAX', 50_000],
      ['AIRPORT_FEE', 23_000],
    ]);
    expect(lite?.totalPoisha).toBe(747_900);

    await test.db.update(fees).set({ active: false }).where(eq(fees.code, 'AIRPORT_FEE'));
    const without = await setup().search(TRUNK);
    expect(without.flights[0]?.fares[0]?.adult.totalPoisha).toBe(724_900);
    await test.db.update(fees).set({ active: true }).where(eq(fees.code, 'AIRPORT_FEE'));
  });

  it('applies the holiday surcharge from the table', async () => {
    const day = 'from=DAC&to=CXB&date=2026-12-16';
    const base = async () => (await setup().search(day)).flights[0]?.fares[0]?.adult.basePoisha;
    expect(await base()).toBe(674_900); // 15 days ahead (105) + Victory Day (30)
    await test.db.update(holidays).set({ active: false }).where(eq(holidays.day, '2026-12-16'));
    expect(await base()).toBe(524_900);
    await test.db.update(holidays).set({ active: true }).where(eq(holidays.day, '2026-12-16'));
  });

  it('never lists departed flights, past days or cancelled flights', async () => {
    const api = setup();
    const today = 'from=DAC&to=CXB&date=2026-12-01';
    expect((await api.search(today)).flights).toHaveLength(5);
    // 14:00 Dhaka: the 07:30 and 10:30 flights have left, even though the cache still holds them.
    api.clock.now = new Date('2026-12-01T08:00:00Z');
    const later = await api.search(today);
    expect(later.flights).toHaveLength(3);
    expect(later.flights.every((f) => Date.parse(f.depAt) > api.clock.now.getTime())).toBe(true);

    const before = api.state.dbCalls;
    const past = await api.search('from=DAC&to=CXB&date=2026-11-30');
    expect(past).toMatchObject({ flights: [], fareClasses: [] });
    expect(api.state.dbCalls).toBe(before);

    const [first] = later.flights;
    await test.db
      .update(flights)
      .set({ status: 'CANCELLED' })
      .where(eq(flights.id, first?.id ?? ''));
    expect((await setup().search(TRUNK.replace('12-02', '12-01'))).flights.map((f) => f.id)).not.toContain(
      first?.id,
    );
    await test.db
      .update(flights)
      .set({ status: 'SCHEDULED' })
      .where(eq(flights.id, first?.id ?? ''));
  });

  it('keeps days on Dhaka boundaries', async () => {
    const api = setup();
    const result = await api.search(TRUNK);
    expect(result.flights.map((f) => dhakaDateKey(f.depAt))).toEqual(Array(5).fill('2026-12-02'));
    // 00:30 Dhaka on 2 December is still 1 December in UTC: 1 December is already past.
    api.clock.now = new Date('2026-12-01T18:30:00Z');
    expect((await api.search('from=DAC&to=CXB&date=2026-12-01')).flights).toEqual([]);
  });

  it('counts sold seats per class and needs room for every seated passenger', async () => {
    const [flight] = (await setup().search('from=DAC&to=CXB&date=2026-12-20')).flights;
    const flightId = flight?.id ?? '';
    const [user] = await test.db
      .insert(users)
      .values({ email: 'sold@example.com', nameEn: 'Test Buyer', passwordHash: 'x' })
      .returning();
    const [booking] = await test.db
      .insert(bookings)
      .values({
        pnr: 'ABC234',
        userId: user?.id ?? '',
        flightId,
        holdId: crypto.randomUUID(),
        totalPoisha: 0,
        priceLines: [],
        contactEmail: 'sold@example.com',
        contactPhone: '+8801712345678',
        idempotencyKey: crypto.randomUUID(),
      })
      .returning();
    // Fill 5 of the 8 Business seats.
    for (const seatNo of ['1A', '1C', '1D', '1F', '2A']) {
      const [passenger] = await test.db
        .insert(passengers)
        .values({ bookingId: booking?.id ?? '', fullName: 'Test Buyer', type: 'ADT' })
        .returning();
      await test.db
        .insert(seatAssignments)
        .values({ flightId, seatNo, bookingId: booking?.id ?? '', passengerId: passenger?.id ?? '' });
    }
    const query = 'from=DAC&to=CXB&date=2026-12-20&cabin=BIZ';
    const three = await setup().search(`${query}&adults=3`);
    const biz = three.flights.find((f) => f.id === flightId)?.fares.find((f) => f.classCode === 'BIZ');
    expect(biz).toMatchObject({ seatsLeft: 3, available: true });
    const four = await setup().search(`${query}&adults=3&children=1`);
    expect(four.flights.map((f) => f.id)).not.toContain(flightId);
    expect(four.flights).toHaveLength(4);
  });

  it('rejects bad input with the error envelope', async () => {
    const response = await setup().get('search', '?from=DAC&to=DAC&date=nope', { 'accept-language': 'bn' });
    expect(response.status).toBe(400);
    const { error } = ErrorEnvelopeSchema.parse(await response.json());
    expect(error.code).toBe('VALIDATION');
    expect(error.message).toMatch(/[ঀ-৿]/);
  });
});

describe('resilience', () => {
  it('serves from cache while fresh, then reads the database again', async () => {
    const api = setup();
    await api.search(TRUNK);
    await api.search(TRUNK);
    expect(api.state.dbCalls).toBe(1);
    api.clock.now = new Date(START.getTime() + 31_000);
    await api.search(TRUNK);
    expect(api.state.dbCalls).toBe(2);
  });

  it('serves the last good copy while the database is down', async () => {
    const api = setup();
    const good = await api.search(TRUNK);
    api.state.dbDown = true;
    api.clock.now = new Date(START.getTime() + 60_000);
    expect(await api.search(TRUNK)).toEqual(good);
    expect(api.state.dbCalls).toBe(5); // the first read, then 1 try + 3 retries
  });

  it('answers UPSTREAM_UNAVAILABLE with nothing cached, and the breaker stops hammering', async () => {
    const api = setup();
    api.state.dbDown = true;
    for (let i = 0; i < 4; i += 1) {
      const response = await api.get('search', `?${TRUNK}`);
      expect(response.status).toBe(503);
      expect(response.headers.get('retry-after')).toBe('10');
      expect(ErrorEnvelopeSchema.parse(await response.json()).error.code).toBe('UPSTREAM_UNAVAILABLE');
    }
    expect(api.state.dbCalls).toBe(12); // 3 failed reads of 4 attempts, then the circuit is open
  });

  it('keeps searching when Redis is down', async () => {
    const api = setup({ cache: { get: down, set: down }, rateLimit: { hit: down } });
    for (let i = 0; i < 3; i += 1) expect((await api.search(TRUNK)).flights).toHaveLength(5);
  });

  it('does not wait on a Redis that hangs', async () => {
    const hang = () => new Promise<never>(() => {});
    const api = setup({ cache: { get: hang, set: hang }, rateLimit: { hit: hang } });
    expect((await api.search(TRUNK)).flights).toHaveLength(5);
  }, 10_000);

  it('rate limits by address', async () => {
    const api = setup();
    for (let i = 0; i < SEARCH_RATE_RULES.search.limit; i += 1) {
      expect((await api.get('search', `?${TRUNK}`)).status).toBe(200);
    }
    const limited = await api.get('search', `?${TRUNK}`);
    expect(limited.status).toBe(429);
    expect(limited.headers.get('retry-after')).toBe('42');
    const other = await api.get('search', `?${TRUNK}`, { 'x-real-ip': '203.0.113.9' });
    expect(other.status).toBe(200);
  }, 60_000);
});

describe('GET /api/flights/calendar', () => {
  it('gives 30 days of lowest fares matching search, with holidays and levels', async () => {
    const api = setup();
    const result = await api.calendar('from=DAC&to=CXB&start=2026-12-02');
    expect(result.days).toHaveLength(30);
    expect(result.days[0]?.date).toBe('2026-12-02');
    expect(result.days.at(-1)?.date).toBe('2026-12-31');
    const search = await api.search(TRUNK);
    expect(result.days[0]).toMatchObject({
      flightCount: 5,
      lowestFarePoisha: Math.min(...search.flights.flatMap((f) => f.lowestFarePoisha ?? [])),
    });
    expect(result.days.find((d) => d.date === '2026-12-16')?.holiday).toEqual(HOLIDAYS['2026-12-16']?.name);
    expect(new Set(result.days.map((d) => d.level))).toContain('low');
    expect(result.days.every((d) => d.level !== 'none')).toBe(true);
  });

  it('marks past days and days without flights as none', async () => {
    const { days } = await setup().calendar('from=DAC&to=CXB&start=2026-11-29&days=4');
    expect(days.map((d) => d.level === 'none')).toEqual([true, true, false, false]);
    expect(days[0]).toMatchObject({ flightCount: 0, lowestFarePoisha: null });
    const far = await setup().calendar('from=DAC&to=CXB&start=2029-01-01&days=2');
    expect(far.days.map((d) => d.level)).toEqual(['none', 'none']);
    const noRoute = await setup().calendar('from=CGP&to=ZYL&start=2026-12-02&days=2');
    expect(noRoute.days.map((d) => d.flightCount)).toEqual([0, 0]);
  });
});

describe('GET /api/airports', () => {
  it('lists the eight airports from the database, Dhaka first', async () => {
    const response = await setup().get('airports');
    const { airports } = AirportsResponseSchema.parse(await response.json());
    expect(airports.map((a) => a.iata)).toEqual(['DAC', 'CGP', 'CXB', 'ZYL', 'JSR', 'RJH', 'SPD', 'BZL']);
  });
});
