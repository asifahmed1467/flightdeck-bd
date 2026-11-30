/**
 * Search and fare calendar.
 *
 * GET /api/flights/search?from=DAC&to=CXB&date=2026-12-18&adults=1&children=0&infants=0
 *     -> SearchResponse | VALIDATION
 * GET /api/flights/calendar?from=DAC&to=CXB&start=2026-12-01&days=30
 *     -> FareCalendarResponse | VALIDATION
 *
 * Query values arrive as strings; the schemas coerce them. Past dates return no flights
 * (not an error); the UI should not offer them.
 */
import { z } from 'zod';

import { CabinClassSchema, DateKeySchema, IataSchema, LocalizedTextSchema, PoishaSchema } from './common';
import { FareClassSchema, FlightSummarySchema } from './flight';
import { issue } from './issues';

export const MAX_PASSENGERS = 9; // adults + children per booking (infants sit on laps)

const adults = z.coerce
  .number()
  .int()
  .min(1, issue('search.adults.min'))
  .max(MAX_PASSENGERS, issue('search.passengers.max'));
const others = z.coerce.number().int().min(0).max(MAX_PASSENGERS, issue('search.passengers.max'));

type Counts = { adults: number; children: number; infants: number };

/** Cross-field passenger rules, shared by search and booking. */
export function checkPassengerCounts(p: Counts, ctx: z.RefinementCtx): void {
  if (p.adults + p.children > MAX_PASSENGERS) {
    ctx.addIssue({ code: 'custom', path: ['children'], message: 'search.passengers.max' });
  }
  if (p.infants > p.adults) {
    ctx.addIssue({ code: 'custom', path: ['infants'], message: 'search.infants.perAdult' });
  }
}

export const PassengerCountsSchema = z
  .object({ adults: adults.default(1), children: others.default(0), infants: others.default(0) })
  .superRefine(checkPassengerCounts);
export type PassengerCounts = z.infer<typeof PassengerCountsSchema>;

const RouteQuerySchema = z.object({ from: IataSchema, to: IataSchema });

export const SearchQuerySchema = z
  .object({
    ...RouteQuerySchema.shape,
    date: DateKeySchema,
    cabin: CabinClassSchema.optional(),
    adults: adults.default(1),
    children: others.default(0),
    infants: others.default(0),
  })
  .superRefine((q, ctx) => {
    if (q.from === q.to) ctx.addIssue({ code: 'custom', path: ['to'], message: 'search.airport.same' });
    checkPassengerCounts(q, ctx);
  });
export type SearchQuery = z.input<typeof SearchQuerySchema>;

export const SearchResponseSchema = z.object({
  query: z.object({
    from: IataSchema,
    to: IataSchema,
    date: DateKeySchema,
    adults: z.int(),
    children: z.int(),
    infants: z.int(),
  }),
  /** Sorted by departure time. Empty array = no flights that day (render the empty state). */
  flights: z.array(FlightSummarySchema),
  /** Rules and bag allowances for each class shown in the results. */
  fareClasses: z.array(FareClassSchema),
});
export type SearchResponse = z.infer<typeof SearchResponseSchema>;

export const FareCalendarQuerySchema = z
  .object({
    ...RouteQuerySchema.shape,
    start: DateKeySchema,
    days: z.coerce.number().int().min(1).max(60).default(30),
  })
  .refine((q) => q.from !== q.to, { path: ['to'], error: 'search.airport.same' });
export type FareCalendarQuery = z.input<typeof FareCalendarQuerySchema>;

export const FareCalendarDaySchema = z.object({
  date: DateKeySchema,
  /** Lowest adult total that day; null = no flights or sold out. */
  lowestFarePoisha: PoishaSchema.nullable(),
  flightCount: z.int().nonnegative(),
  /** Relative price level for the heat strip. */
  level: z.enum(['low', 'normal', 'high', 'none']),
  /** Eid / public holiday rush flag. */
  holiday: LocalizedTextSchema.nullable(),
});
export type FareCalendarDay = z.infer<typeof FareCalendarDaySchema>;

export const FareCalendarResponseSchema = z.object({
  from: IataSchema,
  to: IataSchema,
  days: z.array(FareCalendarDaySchema),
});
export type FareCalendarResponse = z.infer<typeof FareCalendarResponseSchema>;
