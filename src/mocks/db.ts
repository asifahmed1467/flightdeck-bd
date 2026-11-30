/**
 * In-memory state of the mock API. In the browser it is persisted to localStorage so a reload
 * keeps the account, session, holds and bookings. All data is fake: never use a real password.
 */
import type { User } from '@/contracts/auth';
import type { Booking } from '@/contracts/booking';
import type { ErrorCode } from '@/contracts/errors';
import type { Hold } from '@/contracts/hold';
import type { PaymentStatus } from '@/contracts/payment';
import type { Preferences, SavedPassenger } from '@/contracts/profile';
import type { SeatEvent } from '@/contracts/realtime';
import type { Refund } from '@/contracts/trips';

/** The seeded account. */
export const DEMO_USER = { email: 'demo@example.com', password: 'nokshi-demo-1' } as const;
/** Signing up or logging in with this address always returns RATE_LIMITED. */
export const RATE_LIMITED_EMAIL = 'ratelimited@example.com';
export const LOGIN_ATTEMPT_LIMIT = 5;

/** `passwordHash` is null only for the seeded account, which uses DEMO_USER.password. */
export type MockUser = { user: User; passwordHash: string | null };
export type MockPayment = { status: PaymentStatus; polls: number };
export type MockScenario = {
  /** Artificial latency, to see loading states. */
  delayMs?: number;
  /** Every request fails like a lost connection. */
  offline?: boolean;
  /** Every request answers with this error. */
  error?: ErrorCode;
  /** How payments end. */
  payment?: 'success' | 'fail';
};

type State = {
  users: MockUser[];
  sessionUserId: string | null;
  holds: Array<Hold & { userId: string }>;
  bookings: Array<{ userId: string; holdId: string; booking: Booking }>;
  payments: Partial<Record<string, MockPayment>>;
  idempotency: Partial<Record<string, { body: string; ref: string }>>;
  loginFailures: Partial<Record<string, { count: number; resetAt: number }>>;
  /** Seats taken by "someone else" through the controls, per flight id. */
  taken: Partial<Record<string, string[]>>;
  scenario: MockScenario;
  /** Refunds owed, by PNR. */
  refunds: Partial<Record<string, Refund[]>>;
  /** Changes waiting for review, by PNR. */
  pendingChanges: Partial<Record<string, { flightId: string; duePoisha: number; createdAt: string }>>;
  /** By user id. */
  preferences: Partial<Record<string, Preferences>>;
  savedPassengers: Array<SavedPassenger & { userId: string }>;
};

const STORAGE_KEY = 'nokshi.mocks.v1';

const fresh = (): State => ({
  users: [
    {
      user: {
        id: '11111111-1111-4111-8111-111111111111',
        email: DEMO_USER.email,
        nameEn: 'Nusrat Jahan',
        nameBn: 'নুসরাত জাহান',
        phone: '+8801712345678',
        locale: 'en',
        createdAt: '2026-11-01T04:00:00.000Z',
      },
      passwordHash: null,
    },
  ],
  sessionUserId: null,
  holds: [],
  bookings: [],
  payments: {},
  idempotency: {},
  loginFailures: {},
  taken: {},
  scenario: {},
  refunds: {},
  pendingChanges: {},
  preferences: {},
  savedPassengers: [],
});

let storage: Storage | null = null;
export let state: State = fresh();
const listeners = new Set<(event: SeatEvent) => void>();

export function persist(): void {
  storage?.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function attachStorage(target: Storage): void {
  storage = target;
  const saved = target.getItem(STORAGE_KEY);
  if (!saved) return;
  try {
    state = { ...fresh(), ...(JSON.parse(saved) as Partial<State>) };
  } catch {
    target.removeItem(STORAGE_KEY);
  }
}

export async function hashPassword(password: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(password));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function publishSeatEvent(
  name: SeatEvent['name'],
  flightId: string,
  seatNos: string[],
  holdId: string | null,
): void {
  if (seatNos.length === 0) return;
  const event: SeatEvent = { name, flightId, seatNos, holdId, at: new Date().toISOString() };
  for (const listener of listeners) listener(event);
}

export const seatNosOf = (hold: Hold) => hold.seats.map((s) => s.seatNo);

/** Drops expired holds, expires their unpaid bookings and publishes the release. */
export function sweepHolds(now: Date): void {
  const expired = state.holds.filter((h) => new Date(h.expiresAt) <= now);
  if (expired.length === 0) return;
  state.holds = state.holds.filter((h) => !expired.includes(h));
  for (const hold of expired) {
    for (const entry of state.bookings) {
      if (entry.holdId === hold.holdId && ['HELD', 'PENDING_PAYMENT'].includes(entry.booking.status)) {
        entry.booking = { ...entry.booking, status: 'EXPIRED', payBy: null };
      }
    }
    publishSeatEvent('seat.released', hold.flightId, seatNosOf(hold), hold.holdId);
  }
  persist();
}

export function bookedSeats(flightId: string): string[] {
  return state.bookings
    .filter((b) => b.booking.flight.id === flightId && b.booking.status === 'CONFIRMED')
    .flatMap((b) => b.booking.passengers.flatMap((p) => p.seatNo ?? []));
}

/** Seats of a flight held by anyone (or "taken" through the controls). */
export function heldSeats(flightId: string, exceptUserId?: string | null): string[] {
  const held = state.holds
    .filter((h) => h.flightId === flightId && h.userId !== exceptUserId)
    .flatMap(seatNosOf);
  return [...held, ...(state.taken[flightId] ?? [])];
}

/** Test and demo controls (also `window.__nokshiMocks` in the browser). */
export const mockControls = {
  reset(): void {
    state = fresh();
    persist();
  },
  setScenario(scenario: MockScenario): void {
    state.scenario = scenario;
    persist();
  },
  /** Another passenger grabs seats: the seat map and holds react, and listeners are told. */
  takeSeats(flightId: string, seatNos: string[]): void {
    state.taken[flightId] = [...(state.taken[flightId] ?? []), ...seatNos];
    publishSeatEvent('seat.held', flightId, seatNos, null);
    persist();
  },
  expireHolds(): void {
    for (const hold of state.holds) hold.expiresAt = new Date(0).toISOString();
    sweepHolds(new Date());
  },
  /** Stands in for the realtime channel; returns an unsubscribe function. */
  onSeatEvent(listener: (event: SeatEvent) => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
