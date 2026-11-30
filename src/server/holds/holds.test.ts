/**
 * Seat map, flight detail and hold routes against a real schema (PGlite) and an in-memory Redis
 * that honours NX and expiry.
 */
import { and, eq, gte } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { getAircraftType, seatCapacity } from '../../config/fleet';
import { SESSION_COOKIE } from '../../contracts/auth';
import { ErrorEnvelopeSchema, type ErrorCode, SeatTakenDetailsSchema } from '../../contracts/errors';
import { FlightDetailSchema } from '../../contracts/flight';
import { HoldSchema, HoldsResponseSchema } from '../../contracts/hold';
import { SeatMapResponseSchema } from '../../contracts/seat-map';
import { SearchResponseSchema } from '../../contracts/search';
import { createSession } from '../auth/session';
import type { CacheStore } from '../cache';
import { bookings, flights, passengers, seatAssignments, users } from '../db/schema';
import { seedDatabase } from '../db/seed';
import { createTestDb } from '../db/testing';
import type { NewSeatEvent } from '../realtime/publisher';
import { createSearchHandlers } from '../search/handlers';
import type { RateLimitStore } from '../security/rate-limit';
import { createFlightHandlers } from '../seats/handlers';
import { createReleaseHoldsHandler } from './cron';
import { createHoldHandlers, HOLD_RATE_RULE } from './handlers';
import type { HoldStore } from './store';
import { createMemoryHoldStore } from './testing';

// 06:00 Dhaka on 1 December.
const START = new Date('2026-12-01T00:00:00Z');
const SECRET = 's'.repeat(32);
let test: Awaited<ReturnType<typeof createTestDb>>;
/** DAC-CXB flights on 2 December. */
let jets: string[];
let departed: string;
let userCount = 0;

beforeAll(async () => {
  test = await createTestDb();
  await seedDatabase(test.db, { now: START, days: 3 });
  const rows = await test.db.select().from(flights).where(eq(flights.routeId, 'DAC-CXB'));
  rows.sort((a, b) => a.depAt.getTime() - b.depAt.getTime());
  jets = rows.filter((f) => f.depAt.toISOString().startsWith('2026-12-02')).map((f) => f.id);
  const [first] = await test.db.select().from(flights).orderBy(flights.depAt).limit(1);
  departed = first?.id ?? '';
}, 120_000);
afterAll(() => test.close());
beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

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

const noCache = (): CacheStore => ({ get: () => Promise.resolve(null), set: () => Promise.resolve() });

async function newUser() {
  userCount += 1;
  const [user] = await test.db
    .insert(users)
    .values({ email: `holder${userCount}@example.test`, nameEn: 'Test', passwordHash: 'x' })
    .returning();
  if (!user) throw new Error('no user');
  // Sessions are created on the real clock, which may be far from the test clock.
  return createSession(test.db, user.id, START);
}

function setup(overrides: { store?: HoldStore } = {}) {
  // Every setup gets its own flight-time clock and Redis; the database is shared.
  const clock = { now: START };
  const redis = createMemoryHoldStore(() => clock.now.getTime());
  const events: NewSeatEvent[] = [];
  const publisher = {
    publish: (event: NewSeatEvent) => {
      if (event.seatNos.length > 0) events.push(event);
      return Promise.resolve();
    },
  };
  const shared = { db: () => test.db, now: () => clock.now };
  const holds = createHoldHandlers({
    ...shared,
    store: overrides.store ?? redis.store,
    rateLimit: memoryRateLimit(),
    publisher,
    sleep: () => Promise.resolve(),
  });
  const flightApi = createFlightHandlers({
    ...shared,
    cache: noCache(),
    rateLimit: memoryRateLimit(),
    holds: overrides.store ?? redis.store,
  });
  const search = createSearchHandlers({
    ...shared,
    cache: noCache(),
    rateLimit: memoryRateLimit(),
    holds: redis.store,
  });
  const cron = createReleaseHoldsHandler({ ...shared, store: redis.store, publisher }, () => SECRET);

  const headers = (token?: string, extra: Record<string, string> = {}) => ({
    origin: 'http://localhost',
    ...(token ? { cookie: `${SESSION_COOKIE}=${token}` } : {}),
    ...extra,
  });
  const post = (token: string | undefined, body: unknown, key: string = crypto.randomUUID()) =>
    holds.create(
      new Request('http://localhost/api/holds', {
        method: 'POST',
        headers: headers(token, { 'idempotency-key': key }),
        body: JSON.stringify(body),
      }),
      undefined,
    );
  const hold = async (token: string, flightId: string, seatNos: string[]) => {
    const response = await post(token, { flightId, seatNos });
    expect(response.status).toBe(201);
    return HoldSchema.parse(await response.json());
  };
  const list = async (token: string) => {
    const request = new Request('http://localhost/api/holds', { headers: headers(token) });
    return HoldsResponseSchema.parse(await (await holds.list(request, undefined)).json()).holds;
  };
  const release = (token: string, holdId: string) =>
    holds.release(
      new Request(`http://localhost/api/holds/${holdId}`, { method: 'DELETE', headers: headers(token) }),
      { params: Promise.resolve({ holdId }) },
    );
  const params = (id: string) => ({ params: Promise.resolve({ id }) });
  const seatMap = async (flightId: string, token?: string) => {
    const response = await flightApi.seats(
      new Request('http://localhost/api', { headers: headers(token) }),
      params(flightId),
    );
    expect(response.status).toBe(200);
    return SeatMapResponseSchema.parse(await response.json());
  };
  const statusOf = async (flightId: string, seatNo: string, token?: string) =>
    (await seatMap(flightId, token)).seats.find((s) => s.seatNo === seatNo)?.status;
  const detail = (id: string) => flightApi.detail(new Request('http://localhost/api'), params(id));
  const runCron = (authorization: string) =>
    cron(new Request('http://localhost/api', { headers: { authorization } }), undefined);
  const later = (seconds: number) => {
    clock.now = new Date(clock.now.getTime() + seconds * 1000);
  };

  return { post, hold, list, release, seatMap, statusOf, detail, search, runCron, later, events, redis };
}

async function expectError(response: Response, status: number, code: ErrorCode) {
  expect(response.status).toBe(status);
  const { error } = ErrorEnvelopeSchema.parse(await response.json());
  expect(error.code).toBe(code);
  return error;
}

/** Writes a sold seat the way a booking would. */
async function sell(flightId: string, seatNo: string) {
  await newUser();
  const [user] = await test.db.select().from(users).limit(1);
  const [booking] = await test.db
    .insert(bookings)
    .values({
      pnr: crypto.randomUUID().slice(0, 6),
      userId: user?.id ?? '',
      flightId,
      holdId: crypto.randomUUID(),
      totalPoisha: 100,
      priceLines: [],
      contactEmail: 'a@example.test',
      contactPhone: '+8801700000000',
      idempotencyKey: crypto.randomUUID(),
    })
    .returning();
  const bookingId = booking?.id ?? '';
  const [passenger] = await test.db
    .insert(passengers)
    .values({ bookingId, fullName: 'Test', type: 'ADT' })
    .returning();
  await test.db
    .insert(seatAssignments)
    .values({ flightId, seatNo, bookingId, passengerId: passenger?.id ?? '' });
}

const flightAt = (i: number) => jets[i] ?? '';

describe('seat map and flight detail', () => {
  it.each([
    ['DAC-CXB', 182],
    ['DAC-ZYL', 78],
    ['DAC-JSR', 72],
  ])('returns every seat of %s (%i), scored and priced', async (routeId, count) => {
    const [flight] = await test.db
      .select()
      .from(flights)
      .where(and(eq(flights.routeId, routeId), gte(flights.depAt, new Date('2026-12-02T00:00:00Z'))))
      .orderBy(flights.depAt)
      .limit(1);
    const api = setup();
    const map = await api.seatMap(flight?.id ?? '');
    expect(map.seats).toHaveLength(count);
    expect(map.seats).toHaveLength(seatCapacity(getAircraftType(map.aircraft.typeCode).layout));
    expect(map.channel).toBe(`flight:${map.flightId}`);
    expect(map.seats.every((s) => s.status === 'available' && s.pricePoisha > 0)).toBe(true);
    expect(map.seats.some((s) => s.score.reasons.some((r) => r.factor === 'sun'))).toBe(true);
  });

  it('shows held, own and booked seats, and takes them off availability', async () => {
    const api = setup();
    const flightId = flightAt(0);
    const owner = await newUser();
    await api.hold(owner, flightId, ['10A']);
    await sell(flightId, '10B');
    expect(await api.statusOf(flightId, '10A', owner)).toBe('heldByMe');
    expect(await api.statusOf(flightId, '10A', await newUser())).toBe('held');
    expect(await api.statusOf(flightId, '10A')).toBe('held');
    expect(await api.statusOf(flightId, '10B', owner)).toBe('booked');

    const capacity = getAircraftType('JET-189')
      .layout.rows.filter((r) => r.classCode === 'STD')
      .reduce((sum, r) => sum + r.columns.length, 0);
    const detail = FlightDetailSchema.parse(await (await api.detail(flightId)).json());
    expect(detail.fares.find((f) => f.classCode === 'STD')?.seatsLeft).toBe(capacity - 2);
    expect(detail.landmarks).not.toHaveLength(0);

    const response = await api.search.search(
      new Request('http://localhost/api?from=DAC&to=CXB&date=2026-12-02'),
      undefined,
    );
    const found = SearchResponseSchema.parse(await response.json()).flights.find((f) => f.id === flightId);
    expect(found?.fares.find((f) => f.classCode === 'STD')?.seatsLeft).toBe(capacity - 2);
  });

  it('answers NOT_FOUND for unknown ids', async () => {
    const api = setup();
    await expectError(await api.detail(crypto.randomUUID()), 404, 'NOT_FOUND');
    await expectError(await api.detail('nope'), 404, 'NOT_FOUND');
  });
});

describe('holds', () => {
  it('holds seats for 10 minutes at the seat map price and announces them', async () => {
    const api = setup();
    const flightId = flightAt(1);
    const token = await newUser();
    const price = (await api.seatMap(flightId)).seats.find((s) => s.seatNo === '5A')?.pricePoisha;
    const created = await api.hold(token, flightId, ['5A', '5B']);
    expect(Date.parse(created.expiresAt) - Date.parse(created.createdAt)).toBe(600_000);
    expect(created.seats[0]).toEqual({ seatNo: '5A', classCode: 'POSH', pricePoisha: price });
    expect(created).not.toHaveProperty('userId');
    expect(await api.list(token)).toEqual([created]);
    expect(api.events).toEqual([
      { name: 'seat.held', flightId, seatNos: ['5A', '5B'], holdId: created.holdId },
    ]);
  });

  it('is idempotent per key and refuses a reused key with another body', async () => {
    const api = setup();
    const token = await newUser();
    const key = crypto.randomUUID();
    const body = { flightId: flightAt(2), seatNos: ['6A'] };
    const first = HoldSchema.parse(await (await api.post(token, body, key)).json());
    const retry = await api.post(token, body, key);
    expect(retry.status).toBe(200);
    expect(await retry.json()).toEqual(first);
    await expectError(await api.post(token, { ...body, seatNos: ['6B'] }, key), 409, 'IDEMPOTENCY_CONFLICT');
    await api.release(token, first.holdId);
    await expectError(await api.post(token, body, key), 410, 'HOLD_EXPIRED');
  });

  it('creates one hold when the same request is sent twice at once', async () => {
    const api = setup();
    const token = await newUser();
    const key = crypto.randomUUID();
    const body = { flightId: flightAt(2), seatNos: ['7A'] };
    const responses = await Promise.all([api.post(token, body, key), api.post(token, body, key)]);
    expect(responses.map((r) => r.status).filter((s) => s === 201)).toHaveLength(1);
    expect(await api.list(token)).toHaveLength(1);
  });

  it('is all or nothing, and suggests 3 similar seats', async () => {
    const api = setup();
    const flightId = flightAt(3);
    await api.hold(await newUser(), flightId, ['8A']);
    const token = await newUser();
    const error = await expectError(
      await api.post(token, { flightId, seatNos: ['8B', '8A'] }),
      409,
      'SEAT_TAKEN',
    );
    const details = SeatTakenDetailsSchema.parse(error.details);
    expect(details.seatNos).toEqual(['8A']);
    expect(details.suggestions).toHaveLength(3);
    expect(details.suggestions.map((s) => s.seatNo)).not.toContain('8A');
    expect(await api.statusOf(flightId, '8B')).toBe('available');
    // The failed attempt used neither of the two hold slots.
    await api.hold(token, flightId, ['8B']);
    await api.hold(token, flightId, ['8C']);
  });

  it('refuses seats already sold, leaving no lock behind', async () => {
    const api = setup();
    const flightId = flightAt(3);
    await sell(flightId, '9A');
    await expectError(await api.post(await newUser(), { flightId, seatNos: ['9A'] }), 409, 'SEAT_TAKEN');
    expect(api.redis.keys()).not.toContain(`hold:${flightId}:9A`);
  });

  it('allows two active holds, even for simultaneous requests, and frees slots on release', async () => {
    const api = setup();
    const flightId = flightAt(4);
    const token = await newUser();
    const responses = await Promise.all(
      ['11A', '11B', '11C', '11D'].map((seat) => api.post(token, { flightId, seatNos: [seat] })),
    );
    expect(responses.map((r) => r.status).sort()).toEqual([201, 201, 409, 409]);
    await expectError(await api.post(token, { flightId, seatNos: ['12A'] }), 409, 'HOLD_LIMIT_REACHED');
    const [mine] = await api.list(token);
    expect((await api.release(token, mine?.holdId ?? '')).status).toBe(204);
    await api.hold(token, flightId, ['12A']);
  });

  it('only lets the owner release, and release is idempotent', async () => {
    const api = setup();
    const flightId = flightAt(0);
    const owner = await newUser();
    const { holdId } = await api.hold(owner, flightId, ['13A']);
    expect((await api.release(await newUser(), holdId)).status).toBe(204);
    expect(await api.statusOf(flightId, '13A')).toBe('held');
    expect((await api.release(owner, holdId)).status).toBe(204);
    expect((await api.release(owner, holdId)).status).toBe(204);
    expect(await api.statusOf(flightId, '13A')).toBe('available');
    expect(api.events.filter((e) => e.name === 'seat.released')).toHaveLength(1);
  });

  it('expires after 10 minutes and the cron announces it once', async () => {
    const api = setup();
    const flightId = flightAt(1);
    const token = await newUser();
    const { holdId } = await api.hold(token, flightId, ['14A']);
    api.later(601);
    expect(await api.statusOf(flightId, '14A')).toBe('available');
    expect(await api.list(token)).toEqual([]);
    await expectError(await api.runCron('Bearer wrong'), 401, 'UNAUTHORIZED');
    expect(await (await api.runCron(`Bearer ${SECRET}`)).json()).toEqual({ released: 1 });
    expect(await (await api.runCron(`Bearer ${SECRET}`)).json()).toEqual({ released: 0 });
    expect(api.events.filter((e) => e.name === 'seat.released')).toEqual([
      { name: 'seat.released', flightId, seatNos: ['14A'], holdId },
    ]);
  });

  it('does not announce an expired seat that someone else now holds', async () => {
    const api = setup();
    const flightId = flightAt(1);
    await api.hold(await newUser(), flightId, ['15A']);
    api.later(601);
    // Creating the next hold sweeps the expired one.
    await api.hold(await newUser(), flightId, ['15A']);
    expect(api.events.map((e) => e.name)).toEqual(['seat.held', 'seat.held']);
    expect(await api.statusOf(flightId, '15A')).toBe('held');
  });

  it('rejects anonymous, cross-site, invalid and departed requests', async () => {
    const api = setup();
    const token = await newUser();
    const body = { flightId: flightAt(0), seatNos: ['16A'] };
    await expectError(await api.post(undefined, body), 401, 'UNAUTHORIZED');
    await expectError(await api.post(token, body, 'not-a-uuid'), 400, 'VALIDATION');
    await expectError(await api.post(token, { ...body, seatNos: ['99A'] }), 400, 'VALIDATION');
    await expectError(await api.post(token, { ...body, flightId: crypto.randomUUID() }), 404, 'NOT_FOUND');
    api.later(2 * 3600);
    await expectError(await api.post(token, { flightId: departed, seatNos: ['1A'] }), 409, 'FLIGHT_DEPARTED');
  });

  it(`limits a user to ${HOLD_RATE_RULE.limit} attempts a minute`, async () => {
    const api = setup();
    const token = await newUser();
    for (let i = 0; i < HOLD_RATE_RULE.limit; i += 1) await api.post(token, {});
    await expectError(await api.post(token, {}), 429, 'RATE_LIMITED');
  });
});

describe('when Redis is down', () => {
  it('holds nothing, but still shows the seat map', async () => {
    const down = () => Promise.reject(new Error('connection refused'));
    const store: HoldStore = {
      setNx: down,
      set: down,
      getMany: down,
      deleteIfEquals: down,
      delete: down,
      schedule: down,
      due: down,
      unschedule: down,
    };
    const api = setup({ store });
    const flightId = flightAt(0);
    const response = await api.post(await newUser(), { flightId, seatNos: ['22A'] });
    await expectError(response, 503, 'UPSTREAM_UNAVAILABLE');
    expect(await api.statusOf(flightId, '22A')).toBe('available');
  });
});

describe('no double booking', () => {
  it('gives exactly one of 200 simultaneous users the same seat', async () => {
    const api = setup();
    const flightId = flightAt(4);
    const tokens: string[] = [];
    for (let i = 0; i < 200; i += 1) tokens.push(await newUser());

    const responses = await Promise.all(tokens.map((t) => api.post(t, { flightId, seatNos: ['20C'] })));

    const winners = responses.filter((r) => r.status === 201);
    expect(winners).toHaveLength(1);
    const codes = await Promise.all(
      responses
        .filter((r) => r.status !== 201)
        .map(async (r) => ErrorEnvelopeSchema.parse(await r.json()).error.code),
    );
    expect(codes).toHaveLength(199);
    expect(new Set(codes)).toEqual(new Set(['SEAT_TAKEN']));
    const winner = HoldSchema.parse(await winners[0]?.json());
    const locks = api.redis.keys().filter((key) => key === `hold:${flightId}:20C`);
    expect(locks).toHaveLength(1);
    expect((await api.redis.store.getMany(locks))[0]).toBe(winner.holdId);
    // Losers keep no hold slot.
    expect(api.redis.keys().filter((key) => key.startsWith('hold:slot:'))).toHaveLength(1);
  }, 120_000);

  it('has the database unique constraint as the final guard', async () => {
    await sell(flightAt(2), '21A');
    await expect(sell(flightAt(2), '21A')).rejects.toMatchObject({
      cause: { constraint: 'seat_assignments_flight_seat_unique' },
    });
  });
});
