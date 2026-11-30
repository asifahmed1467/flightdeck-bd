/**
 * Turns flight records into the search and fare calendar shapes. The server and the mocks both use
 * this, so prices, availability, ordering and heat levels cannot drift apart. Pure, client-safe.
 */
import { CABIN_CLASSES, type CabinClass } from '../contracts/common';
import type { FlightSummary, PriceLine } from '../contracts/flight';
import type { FareCalendarDay } from '../contracts/search';
import { dhakaDateKey } from '../lib/time';
import type { Holiday } from './fares';
import { daysToDeparture, demandMultiplierPct, priceAdult } from './pricing';

export type FlightRecord = Omit<FlightSummary, 'fares' | 'lowestFarePoisha'> & {
  loadFactorPct: number;
  classes: { classCode: CabinClass; basePoisha: number; seatsLeft: number }[];
};

export type PricingContext = {
  now: Date;
  fees: readonly PriceLine[];
  holidaySurchargePct: number;
  /** Seated passengers searching (adults + children). */
  seatsNeeded: number;
};

/** Only future flights that are still on sale are listed. */
export function isBookable(flight: Pick<FlightSummary, 'depAt' | 'status'>, now: Date): boolean {
  const open = flight.status === 'SCHEDULED' || flight.status === 'DELAYED';
  return open && Date.parse(flight.depAt) > now.getTime();
}

/** Fees in a stable order (travel tax first), whatever order the source returned. */
const orderFees = (fees: readonly PriceLine[]): PriceLine[] =>
  [...fees].sort((a, b) => b.code.localeCompare(a.code));

export function buildFlightSummary(record: FlightRecord, context: PricingContext): FlightSummary {
  const { loadFactorPct, classes, ...flight } = record;
  const multiplier = demandMultiplierPct({
    loadFactorPct,
    daysToDeparture: daysToDeparture(context.now, new Date(flight.depAt)),
    holidaySurchargePct: context.holidaySurchargePct,
  });
  const fees = orderFees(context.fees);
  const open = isBookable(flight, context.now);
  const fares = CABIN_CLASSES.flatMap((code) => classes.filter((c) => c.classCode === code)).map(
    ({ classCode, basePoisha, seatsLeft }) => ({
      classCode,
      available: open && seatsLeft >= context.seatsNeeded,
      seatsLeft,
      adult: priceAdult(basePoisha, multiplier, fees),
    }),
  );
  const prices = fares.filter((f) => f.available).map((f) => f.adult.totalPoisha);
  return { ...flight, fares, lowestFarePoisha: prices.length > 0 ? Math.min(...prices) : null };
}

/** Bookable flights, priced, filtered by cabin and sorted by departure time. */
export function searchFlights(
  records: readonly FlightRecord[],
  context: PricingContext & { cabin?: CabinClass | undefined },
): FlightSummary[] {
  return records
    .filter((r) => isBookable(r, context.now))
    .map((r) => buildFlightSummary(r, context))
    .filter((f) => !context.cabin || f.fares.some((x) => x.classCode === context.cabin && x.available))
    .sort((a, b) => Date.parse(a.depAt) - Date.parse(b.depAt) || a.flightNo.localeCompare(b.flightNo));
}

function levelOf(price: number | null, sorted: readonly number[]): FareCalendarDay['level'] {
  if (price === null) return 'none';
  const at = (q: number) => sorted[Math.floor((sorted.length - 1) * q)] ?? 0;
  return price <= at(0.25) ? 'low' : price > at(0.75) ? 'high' : 'normal';
}

export type CalendarInput = {
  /** Consecutive Dhaka days, in order. */
  dates: readonly string[];
  records: readonly FlightRecord[];
  now: Date;
  fees: readonly PriceLine[];
  holidays: Readonly<Partial<Record<string, Holiday>>>;
};

export function fareCalendar({ dates, records, now, fees, holidays }: CalendarInput): FareCalendarDay[] {
  const byDate = new Map<string, FlightRecord[]>();
  for (const record of records) {
    const date = dhakaDateKey(record.depAt);
    const list = byDate.get(date);
    if (list) list.push(record);
    else byDate.set(date, [record]);
  }
  const rows = dates.map((date) => {
    const holiday = holidays[date];
    const flights = searchFlights(byDate.get(date) ?? [], {
      now,
      fees,
      holidaySurchargePct: holiday?.surchargePct ?? 0,
      seatsNeeded: 1,
    });
    const prices = flights.flatMap((f) => f.lowestFarePoisha ?? []);
    return {
      date,
      lowestFarePoisha: prices.length > 0 ? Math.min(...prices) : null,
      flightCount: flights.length,
      holiday: holiday?.name ?? null,
    };
  });
  const sorted = rows.flatMap((r) => r.lowestFarePoisha ?? []).sort((a, b) => a - b);
  return rows.map((r) => ({ ...r, level: levelOf(r.lowestFarePoisha, sorted) }));
}
