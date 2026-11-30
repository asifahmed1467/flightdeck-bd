import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { z } from 'zod';

import { getAircraftType, seatCapacity } from '@/config/fleet';
import { liveryIds } from '@/config/liveries';
import { AuthResponseSchema, MeResponseSchema } from '@/contracts/auth';
import { BoardingPassResponseSchema } from '@/contracts/boarding-pass';
import { BookingSchema, BookingsResponseSchema } from '@/contracts/booking';
import { LIVERY_IDS } from '@/contracts/common';
import {
  ErrorEnvelopeSchema,
  SeatTakenDetailsSchema,
  ValidationDetailsSchema,
  type ErrorCode,
} from '@/contracts/errors';
import {
  AirportsResponseSchema,
  FleetResponseSchema,
  FlightDetailSchema,
  RoutesResponseSchema,
} from '@/contracts/flight';
import { HoldSchema, HoldsResponseSchema } from '@/contracts/hold';
import { InitPaymentResponseSchema, PaymentStatusResponseSchema } from '@/contracts/payment';
import { FareCalendarResponseSchema, SearchResponseSchema } from '@/contracts/search';
import { SeatMapResponseSchema } from '@/contracts/seat-map';
import { dhakaDateKey } from '@/lib/time';

import { addDays } from './data/flights';
import { DEMO_USER, LOGIN_ATTEMPT_LIMIT, mockControls, RATE_LIMITED_EMAIL, server } from './node';

const BASE = 'http://localhost';
const tomorrow = addDays(dhakaDateKey(new Date()), 1);

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
});
beforeEach(() => {
  mockControls.reset();
});
afterAll(() => {
  server.close();
});

/** Keys holding internal codes, ids, tokens or instants, none of which are displayed as text. */
const HIDDEN = new Set(
  (
    'typeCode aircraftTypeCode id flightId holdId passengerId paymentId requestId channel qrToken ' +
    'depAt arrAt createdAt expiresAt payBy boardingAt gateClosesAt issuedAt'
  ).split(' '),
);
/** Every user-facing string the mocks returned during this file. */
const shown: string[] = [];

function collect(value: unknown, key = ''): void {
  if (HIDDEN.has(key)) return;
  if (typeof value === 'string') {
    // `AircraftType.code` is internal as well.
    if (!(key === 'code' && value.startsWith('JET-'))) shown.push(value);
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) collect(v, Array.isArray(value) ? key : k);
  }
}

type Init = { body?: unknown; headers?: Record<string, string>; method?: string };

async function call(path: string, { body, headers = {}, method }: Init = {}) {
  const response = await fetch(`${BASE}${path}`, {
    method: method ?? (body === undefined ? 'GET' : 'POST'),
    headers: { 'content-type': 'application/json', ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const data: unknown = response.status === 204 ? null : await response.json();
  collect(data);
  return { status: response.status, headers: response.headers, data };
}

async function ok<S extends z.ZodType>(schema: S, path: string, init?: Init, status = 200) {
  const result = await call(path, init);
  expect(result.status).toBe(status);
  return schema.parse(result.data);
}

async function fails(code: ErrorCode, path: string, init?: Init) {
  const result = await call(path, init);
  const { error } = ErrorEnvelopeSchema.parse(result.data);
  expect(error.code).toBe(code);
  return { ...result, error };
}

const login = () => call('/api/auth/login', { body: DEMO_USER });
const key = () => ({ 'idempotency-key': crypto.randomUUID() });
const signup = { email: 'new@example.com', password: 'long-enough-1', nameEn: 'Rafi Ahmed' };
const searchUrl = (to: string) => `/api/flights/search?from=DAC&to=${to}&date=${tomorrow}`;

describe('auth mocks', () => {
  it('signs up, reports the current user, logs out and logs back in', async () => {
    expect((await ok(MeResponseSchema, '/api/auth/me')).user).toBeNull();
    await ok(AuthResponseSchema, '/api/auth/signup', { body: signup }, 201);
    expect((await ok(MeResponseSchema, '/api/auth/me')).user?.email).toBe(signup.email);
    expect((await call('/api/auth/logout', { method: 'POST' })).status).toBe(204);
    expect((await ok(MeResponseSchema, '/api/auth/me')).user).toBeNull();
    await ok(AuthResponseSchema, '/api/auth/login', { body: signup });
    await ok(AuthResponseSchema, '/api/auth/login', { body: DEMO_USER });
  });

  it('rejects a duplicate email, ignoring case', async () => {
    await fails('EMAIL_TAKEN', '/api/auth/signup', { body: { ...signup, email: 'Demo@Example.com' } });
  });

  it('returns validation errors with stable issue keys and localised messages', async () => {
    const { status, error } = await fails('VALIDATION', '/api/auth/signup', {
      body: { email: 'nope', password: 'short', nameEn: '' },
      headers: { 'accept-language': 'bn' },
    });
    expect(status).toBe(400);
    expect(error.message).toMatch(/[ঀ-৿]/);
    const rules = ValidationDetailsSchema.parse(error.details).issues.map((i) => i.rule);
    expect(rules).toEqual(
      expect.arrayContaining(['auth.email.invalid', 'auth.password.tooShort', 'auth.name.required']),
    );
  });

  it('answers unknown email and wrong password alike, then rate limits', async () => {
    const unknown = { email: 'nobody@example.com', password: 'wrong' };
    await fails('INVALID_CREDENTIALS', '/api/auth/login', { body: unknown });
    for (let i = 0; i < LOGIN_ATTEMPT_LIMIT; i += 1) {
      await fails('INVALID_CREDENTIALS', '/api/auth/login', { body: { ...DEMO_USER, password: 'wrong' } });
    }
    const limited = await fails('RATE_LIMITED', '/api/auth/login', { body: DEMO_USER });
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get('retry-after'))).toBeGreaterThan(0);
    await fails('RATE_LIMITED', '/api/auth/signup', { body: { ...signup, email: RATE_LIMITED_EMAIL } });
  });

  it('can force errors and offline for designed states', async () => {
    mockControls.setScenario({ error: 'UPSTREAM_UNAVAILABLE' });
    await fails('UPSTREAM_UNAVAILABLE', '/api/auth/me');
    mockControls.setScenario({ offline: true });
    await expect(fetch(`${BASE}/api/auth/me`)).rejects.toThrow();
  });
});

describe('catalogue mocks', () => {
  it('serves airports, routes and the fleet with computed capacities', async () => {
    expect((await ok(AirportsResponseSchema, '/api/airports')).airports).toHaveLength(8);
    const { routes } = await ok(RoutesResponseSchema, '/api/routes');
    const jets = routes.filter((r) => r.aircraftTypeCode === 'JET-189').map((r) => r.id);
    expect(jets.sort()).toEqual(['CGP-DAC', 'CXB-DAC', 'DAC-CGP', 'DAC-CXB']);
    const fleet = await ok(FleetResponseSchema, '/api/fleet');
    expect(fleet.types.map((t) => seatCapacity(t.layout))).toEqual([78, 72, 182]);
    expect(LIVERY_IDS).toEqual(liveryIds);
  });

  it.each([
    ['CXB', 182],
    ['ZYL', 78],
    ['RJH', 72],
  ])('searches DAC-%s and returns a %i-seat map', async (to, count) => {
    const search = await ok(SearchResponseSchema, searchUrl(to));
    const id = search.flights[0]?.id ?? '';
    await ok(FlightDetailSchema, `/api/flights/${id}`);
    const map = await ok(SeatMapResponseSchema, `/api/flights/${id}/seats`);
    expect(map.seats).toHaveLength(count);
    expect(map.seats).toHaveLength(seatCapacity(getAircraftType(map.aircraft.typeCode).layout));
    if (to === 'ZYL') {
      expect(map.seats.filter((s) => s.row === 20).map((s) => s.seatNo)).toEqual(['20C', '20D']);
    }
  });

  it('serves a fare calendar, empty past days and errors', async () => {
    const url = `/api/flights/calendar?from=DAC&to=CXB&start=${tomorrow}&days=60`;
    expect((await ok(FareCalendarResponseSchema, url)).days).toHaveLength(60);
    const past = await ok(SearchResponseSchema, '/api/flights/search?from=DAC&to=CXB&date=2020-01-01');
    expect(past.flights).toEqual([]);
    await fails('VALIDATION', searchUrl('DAC'));
    await fails('NOT_FOUND', `/api/flights/${crypto.randomUUID()}`);
  });
});

describe('booking mocks', () => {
  async function pickSeats(count: number) {
    const search = await ok(SearchResponseSchema, searchUrl('CXB'));
    const flightId = search.flights[0]?.id ?? '';
    const map = await ok(SeatMapResponseSchema, `/api/flights/${flightId}/seats`);
    const free = map.seats.filter((s) => s.status === 'available');
    return { flightId, seatNos: free.slice(0, count).map((s) => s.seatNo) };
  }
  const hold = async () => ok(HoldSchema, '/api/holds', { body: await pickSeats(1), headers: key() }, 201);

  it('requires login and an idempotency key for holds', async () => {
    const body = await pickSeats(1);
    await fails('UNAUTHORIZED', '/api/holds', { body, headers: key() });
    await login();
    await fails('VALIDATION', '/api/holds', { body });
  });

  it('holds seats idempotently, reports taken seats and limits holds', async () => {
    await login();
    const body = await pickSeats(1);
    const headers = key();
    const first = await ok(HoldSchema, '/api/holds', { body, headers }, 201);
    expect((await ok(HoldSchema, '/api/holds', { body, headers })).holdId).toBe(first.holdId);
    const next = await pickSeats(2);
    await fails('IDEMPOTENCY_CONFLICT', '/api/holds', { body: next, headers });
    mockControls.takeSeats(next.flightId, next.seatNos.slice(0, 1));
    const taken = await fails('SEAT_TAKEN', '/api/holds', { body: next, headers: key() });
    expect(SeatTakenDetailsSchema.parse(taken.error.details).suggestions).toHaveLength(3);
    await hold();
    await fails('HOLD_LIMIT_REACHED', '/api/holds', { body: await pickSeats(1), headers: key() });
    expect((await call(`/api/holds/${first.holdId}`, { method: 'DELETE' })).status).toBe(204);
    expect((await ok(HoldsResponseSchema, '/api/holds')).holds).toHaveLength(1);
  });

  async function book() {
    await login();
    const held = await hold();
    const body = {
      holdId: held.holdId,
      passengers: [
        {
          type: 'ADT',
          fullName: 'Nusrat Jahan',
          seatNo: held.seats[0]?.seatNo,
          document: { type: 'NID', number: '1234567890' },
        },
      ],
      contact: { email: DEMO_USER.email, phone: '01712345678' },
    };
    const booking = await ok(BookingSchema, '/api/bookings', { body, headers: key() }, 201);
    expect(booking.price.totalPoisha).toBe(held.seats[0]?.pricePoisha);
    await ok(InitPaymentResponseSchema, '/api/payments/init', { body: { pnr: booking.pnr }, headers: key() });
    const status = `/api/payments/status?pnr=${booking.pnr}`;
    expect((await ok(PaymentStatusResponseSchema, status)).final).toBe(false);
    return { booking, settled: await ok(PaymentStatusResponseSchema, status) };
  }

  it('books, pays, issues a boarding pass and cancels', async () => {
    const { booking, settled } = await book();
    expect(settled).toMatchObject({ final: true, bookingStatus: 'CONFIRMED' });
    await ok(BoardingPassResponseSchema, `/api/boarding-pass/${booking.pnr}`);
    await ok(BookingSchema, `/api/bookings/${booking.pnr}`);
    expect((await ok(BookingsResponseSchema, '/api/bookings')).bookings).toHaveLength(1);
    const url = `/api/bookings/${booking.pnr}`;
    expect((await ok(BookingSchema, url, { method: 'DELETE' })).status).toBe('CANCELLED');
  });

  it('reports a failed payment and refuses a boarding pass', async () => {
    mockControls.setScenario({ payment: 'fail' });
    const { booking, settled } = await book();
    expect(settled).toMatchObject({ final: true, paymentStatus: 'FAILED' });
    await fails('INVALID_STATE', `/api/boarding-pass/${booking.pnr}`);
  });

  it('expires holds', async () => {
    await login();
    await hold();
    mockControls.expireHolds();
    expect((await ok(HoldsResponseSchema, '/api/holds')).holds).toEqual([]);
  });
});

// Runs last: it checks everything collected above.
describe('display strings', () => {
  it('never returns a user-facing value containing the jet type number', () => {
    expect(shown.length).toBeGreaterThan(1000);
    expect(shown.filter((s) => s.includes('189') || s.includes('১৮৯'))).toEqual([]);
  });
});
