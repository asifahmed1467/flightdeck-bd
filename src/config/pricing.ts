/**
 * Dynamic pricing (PLAN.md §1): base fare x demand multiplier, with taxes and fees as separate
 * lines. Pure integer arithmetic, shared by the server and the mocks. Client-safe.
 */
import type { PriceBreakdown, PriceLine } from '../contracts/flight';
import { dhakaDateKey, dhakaDayStartUtc } from '../lib/time';

export type DemandInput = {
  /** Seats sold across the whole flight, 0-100. */
  loadFactorPct: number;
  /** Dhaka calendar days from today to the departure day. */
  daysToDeparture: number;
  /** From the holiday / Eid calendar for the departure day; 0 on ordinary days. */
  holidaySurchargePct: number;
};

export const MIN_MULTIPLIER_PCT = 80;
export const MAX_MULTIPLIER_PCT = 220;

/** [from load factor %, added points], highest first. */
const LOAD_STEPS = [
  [90, 40],
  [75, 25],
  [50, 10],
] as const;

/** [fewer than n days ahead, added points], nearest first. */
const URGENCY_STEPS = [
  [3, 35],
  [7, 20],
  [21, 5],
  [45, 0],
] as const;
const EARLY_BIRD_POINTS = -5;

/** The demand multiplier as an integer percentage (100 = base fare). */
export function demandMultiplierPct(input: DemandInput): number {
  const load = LOAD_STEPS.find(([from]) => input.loadFactorPct >= from)?.[1] ?? 0;
  const urgency = URGENCY_STEPS.find(([under]) => input.daysToDeparture < under)?.[1] ?? EARLY_BIRD_POINTS;
  const total = 100 + load + urgency + input.holidaySurchargePct;
  return Math.min(MAX_MULTIPLIER_PCT, Math.max(MIN_MULTIPLIER_PCT, total));
}

export function daysToDeparture(now: Date, departure: Date): number {
  const day = (date: Date) => dhakaDayStartUtc(dhakaDateKey(date)).getTime();
  return Math.max(0, Math.round((day(departure) - day(now)) / 86_400_000));
}

/** One adult's price: the multiplied base (whole taka) plus every fee line. */
export function priceAdult(
  basePoisha: number,
  multiplierPct: number,
  fees: readonly PriceLine[],
): PriceBreakdown {
  if (![basePoisha, multiplierPct, ...fees.map((f) => f.amountPoisha)].every(Number.isSafeInteger)) {
    throw new RangeError('Money and multipliers must be integers');
  }
  const base = Math.round((basePoisha * multiplierPct) / 10_000) * 100;
  const totalPoisha = fees.reduce((sum, fee) => sum + fee.amountPoisha, base);
  return { basePoisha: base, taxes: [...fees], totalPoisha };
}
