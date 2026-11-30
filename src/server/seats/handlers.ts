/** Flight detail and seat map routes (contracts: flight.ts, seat-map.ts). */
import { layoutSeats } from '../../config/fleet';
import { IdSchema } from '../../contracts/common';
import { FlightDetailSchema } from '../../contracts/flight';
import { flightChannel } from '../../contracts/realtime';
import { type SeatStatus, SeatMapResponseSchema } from '../../contracts/seat-map';
import { sessionUser } from '../auth/session';
import type { CacheStore } from '../cache';
import type { Database } from '../db/types';
import { AppError } from '../errors';
import { heldSeats, userHoldIds } from '../holds/locks';
import type { HoldStore } from '../holds/store';
import type { ExpireBookings } from '../holds/sweep';
import { createBreaker, type RetryOptions, withTimeout } from '../resilience';
import { CACHE_TIMEOUT_MS, createLoader } from '../search/loader';
import { type FlightData, loadFlight } from '../search/repository';
import { clientIp, type RateLimitStore, type RateRule } from '../security/rate-limit';
import { createSoftLimit } from '../security/soft-limit';
import { withApi } from '../with-api';
import { detailOf, seatsOf } from './view';

export const FLIGHT_RATE_RULES = {
  detail: { name: 'flight-ip', limit: 120, windowSeconds: 60 },
  // Generous: clients without realtime poll this, and mobile users share addresses.
  seats: { name: 'seats-ip', limit: 240, windowSeconds: 60 },
} as const satisfies Record<string, RateRule>;

/** Sold seats show up quickly; the hold itself always re-checks the database. */
const FLIGHT_FRESH_SECONDS = 5;
const EXPIRE_PER_READ = 5;

export type FlightContext = { params: Promise<{ id: string }> };

export type FlightDeps = {
  db: () => Database;
  cache: CacheStore;
  rateLimit: RateLimitStore;
  holds: HoldStore;
  expireBookings?: ExpireBookings;
  now?: () => Date;
  retry?: RetryOptions;
};

const reply = (body: unknown) => Response.json(body, { headers: { 'cache-control': 'no-store' } });

export function createFlightHandlers(deps: FlightDeps) {
  const now = deps.now ?? (() => new Date());
  const redisBreaker = createBreaker({ clock: () => now().getTime() });
  const load = createLoader({ ...deps, now, redisBreaker });
  const limit = createSoftLimit(deps.rateLimit, redisBreaker, CACHE_TIMEOUT_MS);

  async function flightFor(context: FlightContext): Promise<FlightData> {
    const id = IdSchema.safeParse((await context.params).id);
    if (!id.success) throw new AppError('NOT_FOUND');
    const key = `flight:${id.data}`;
    const data = await load({ key, freshSeconds: FLIGHT_FRESH_SECONDS }, async (db) => {
      // Best effort: the map is still served if this fails.
      await deps.expireBookings?.({ flightId: id.data }, EXPIRE_PER_READ)?.catch((error: unknown) => {
        console.warn('[seats] booking expiry failed', error);
      });
      return loadFlight(db, id.data);
    });
    if (!data) throw new AppError('NOT_FOUND');
    return data;
  }

  /** Seat number -> hold id. Empty when Redis cannot be read: the map still shows sold seats. */
  async function holdsOn(data: FlightData): Promise<Map<string, string>> {
    const flightId = data.record.id;
    const seatNos = layoutSeats(data.aircraftType.layout).map((s) => s.seatNo);
    const held = await redisBreaker
      .run(() => withTimeout(heldSeats(deps.holds, [{ flightId, seatNos }]), CACHE_TIMEOUT_MS))
      .catch((error: unknown) => {
        console.warn('[seats] holds unavailable', error);
        return undefined;
      });
    return held?.get(flightId) ?? new Map<string, string>();
  }

  /** The viewer's own hold ids. The map is public, so any failure means "nobody". */
  async function ownHolds(req: Request): Promise<Set<string>> {
    try {
      const user = await sessionUser(deps.db, req, now());
      if (!user) return new Set();
      return new Set(await withTimeout(userHoldIds(deps.holds, user.id), CACHE_TIMEOUT_MS));
    } catch (error) {
      console.warn('[seats] own holds unavailable', error);
      return new Set();
    }
  }

  return {
    detail: withApi<FlightContext>(async (req, context) => {
      await limit(FLIGHT_RATE_RULES.detail, clientIp(req));
      const data = await flightFor(context);
      const held = await holdsOn(data);
      return reply(FlightDetailSchema.parse(detailOf(data, now(), held.keys())));
    }),

    seats: withApi<FlightContext>(async (req, context) => {
      await limit(FLIGHT_RATE_RULES.seats, clientIp(req));
      const data = await flightFor(context);
      const held = await holdsOn(data);
      const mine = held.size > 0 ? await ownHolds(req) : new Set<string>();
      const sold = new Set(data.soldSeats);
      const statusOf = (seatNo: string): SeatStatus => {
        if (sold.has(seatNo)) return 'booked';
        const holdId = held.get(seatNo);
        if (!holdId) return 'available';
        return mine.has(holdId) ? 'heldByMe' : 'held';
      };
      return reply(
        SeatMapResponseSchema.parse({
          flightId: data.record.id,
          aircraft: data.record.aircraft,
          aircraftType: data.aircraftType,
          seats: seatsOf(data, now()).map((seat) => ({ ...seat, status: statusOf(seat.seatNo) })),
          channel: flightChannel(data.record.id),
        }),
      );
    }),
  };
}
