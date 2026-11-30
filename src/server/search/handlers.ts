/** Search, fare calendar and airport routes (contracts: search.ts, flight.ts). */
import { fareCalendar, searchFlights } from '../../config/search-results';
import { addDays } from '../../config/schedule';
import { AirportsResponseSchema } from '../../contracts/flight';
import {
  FareCalendarQuerySchema,
  FareCalendarResponseSchema,
  SearchQuerySchema,
  SearchResponseSchema,
} from '../../contracts/search';
import { dhakaDateKey } from '../../lib/time';
import { isAppError } from '../errors';
import { createBreaker, type RetryOptions, withTimeout } from '../resilience';
import type { CacheStore } from '../cache';
import type { Database } from '../db/types';
import { clientIp, enforceRateLimit, type RateLimitStore, type RateRule } from '../security/rate-limit';
import { withApi } from '../with-api';
import { CACHE_TIMEOUT_MS, createLoader } from './loader';
import { loadAirports, loadRouteSnapshot, type RouteSnapshot, type RouteWindow } from './repository';

// Generous: many Bangladeshi mobile users share an address (carrier-grade NAT).
export const SEARCH_RATE_RULES = {
  search: { name: 'search-ip', limit: 120, windowSeconds: 60 },
  calendar: { name: 'calendar-ip', limit: 60, windowSeconds: 60 },
  airports: { name: 'airports-ip', limit: 120, windowSeconds: 60 },
} as const satisfies Record<string, RateRule>;

/** Availability and prices move, so route data stays fresh only briefly. */
const ROUTE_FRESH_SECONDS = 30;
const AIRPORTS_FRESH_SECONDS = 300;
/** Days beyond this are never on sale; avoids database reads for far-off dates. */
const HORIZON_DAYS = 365;

export type SearchDeps = {
  db: () => Database;
  cache: CacheStore;
  rateLimit: RateLimitStore;
  now?: () => Date;
  retry?: RetryOptions;
};

const EMPTY: RouteSnapshot = { records: [], fareClasses: [], fees: [], holidays: {} };

const queryOf = (req: Request) => Object.fromEntries(new URL(req.url).searchParams);

const reply = (body: unknown) => Response.json(body, { headers: { 'cache-control': 'no-store' } });

export function createSearchHandlers(deps: SearchDeps) {
  const now = deps.now ?? (() => new Date());
  const redisBreaker = createBreaker({ clock: () => now().getTime() });
  const load = createLoader({ ...deps, now, redisBreaker });

  /** Unlike login, search stays open when the limiter cannot reach Redis. */
  async function limit(rule: RateRule, req: Request): Promise<void> {
    // Being over the limit is an answer from Redis, not a Redis failure.
    const count = () =>
      enforceRateLimit(deps.rateLimit, rule, clientIp(req)).then(
        () => undefined,
        (error: unknown) => {
          if (isAppError(error) && error.code === 'RATE_LIMITED') return error;
          throw error;
        },
      );
    const limited = await redisBreaker
      .run(() => withTimeout(count(), CACHE_TIMEOUT_MS))
      .catch(() => undefined);
    if (limited) throw limited;
  }

  /** The part of [start, end) that can still have flights on sale. */
  async function snapshot({ from, to, start, end }: RouteWindow): Promise<RouteSnapshot> {
    const today = dhakaDateKey(now());
    const horizon = addDays(today, HORIZON_DAYS);
    const window = { from, to, start: start > today ? start : today, end: end < horizon ? end : horizon };
    if (window.start >= window.end) return EMPTY;
    return load(
      { key: `route:${from}-${to}:${window.start}:${window.end}`, freshSeconds: ROUTE_FRESH_SECONDS },
      (db) => loadRouteSnapshot(db, window),
    );
  }

  return {
    airports: withApi(async (req) => {
      await limit(SEARCH_RATE_RULES.airports, req);
      const airports = await load({ key: 'airports', freshSeconds: AIRPORTS_FRESH_SECONDS }, loadAirports);
      return reply(AirportsResponseSchema.parse({ airports }));
    }),

    search: withApi(async (req) => {
      await limit(SEARCH_RATE_RULES.search, req);
      const query = SearchQuerySchema.parse(queryOf(req));
      const { from, to, date } = query;
      const data = await snapshot({ from, to, start: date, end: addDays(date, 1) });
      const flights = searchFlights(data.records, {
        now: now(),
        fees: data.fees,
        holidaySurchargePct: data.holidays[date]?.surchargePct ?? 0,
        seatsNeeded: query.adults + query.children,
        cabin: query.cabin,
      });
      const shown = new Set(flights.flatMap((f) => f.fares.map((fare) => fare.classCode)));
      return reply(
        SearchResponseSchema.parse({
          query,
          flights,
          fareClasses: data.fareClasses.filter((c) => shown.has(c.code)),
        }),
      );
    }),

    calendar: withApi(async (req) => {
      await limit(SEARCH_RATE_RULES.calendar, req);
      const { from, to, start, days } = FareCalendarQuerySchema.parse(queryOf(req));
      const dates = Array.from({ length: days }, (_, i) => addDays(start, i));
      const data = await snapshot({ from, to, start, end: addDays(start, days) });
      // Past days are not queried, so their holiday flag is simply absent.
      const calendar = fareCalendar({ dates, now: now(), ...data });
      return reply(FareCalendarResponseSchema.parse({ from, to, days: calendar }));
    }),
  };
}
