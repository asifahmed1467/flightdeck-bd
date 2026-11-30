import { describe, expect, it } from 'vitest';

import { PriceBreakdownSchema, type PriceLine } from '../contracts/flight';
import { daysToDeparture, demandMultiplierPct, priceAdult } from './pricing';

const quiet = { loadFactorPct: 0, daysToDeparture: 30, holidaySurchargePct: 0 };
const fees: PriceLine[] = [
  { code: 'TRAVEL_TAX', label: { en: 'Tax', bn: 'কর' }, amountPoisha: 50_000 },
  { code: 'AIRPORT_FEE', label: { en: 'Fee', bn: 'ফি' }, amountPoisha: 23_000 },
];

describe('demandMultiplierPct', () => {
  it('is the base fare on a quiet day weeks ahead', () => {
    expect(demandMultiplierPct(quiet)).toBe(100);
  });

  it.each([
    [49, 100],
    [50, 110],
    [74, 110],
    [75, 125],
    [89, 125],
    [90, 140],
    [100, 140],
  ])('at %i%% load is %i', (loadFactorPct, expected) => {
    expect(demandMultiplierPct({ ...quiet, loadFactorPct })).toBe(expected);
  });

  it.each([
    [0, 135],
    [2, 135],
    [3, 120],
    [6, 120],
    [7, 105],
    [20, 105],
    [21, 100],
    [44, 100],
    [45, 95],
  ])('%i days ahead is %i', (days, expected) => {
    expect(demandMultiplierPct({ ...quiet, daysToDeparture: days })).toBe(expected);
  });

  it('adds the holiday surcharge and stays within bounds', () => {
    expect(demandMultiplierPct({ ...quiet, holidaySurchargePct: 30 })).toBe(130);
    const peak = { loadFactorPct: 99, daysToDeparture: 0, holidaySurchargePct: 120 };
    expect(demandMultiplierPct(peak)).toBe(220);
  });
});

describe('daysToDeparture', () => {
  it('counts Dhaka calendar days, not 24-hour periods', () => {
    // 23:30 Dhaka on 1 Dec -> 00:30 Dhaka on 2 Dec is one day.
    expect(daysToDeparture(new Date('2026-12-01T17:30:00Z'), new Date('2026-12-01T18:30:00Z'))).toBe(1);
    // 00:30 -> 23:30 Dhaka on the same day is zero.
    expect(daysToDeparture(new Date('2026-12-01T18:30:00Z'), new Date('2026-12-02T17:30:00Z'))).toBe(0);
  });

  it('never goes negative', () => {
    expect(daysToDeparture(new Date('2026-12-05T00:00:00Z'), new Date('2026-12-01T00:00:00Z'))).toBe(0);
  });
});

describe('priceAdult', () => {
  it('returns base, fee lines and the total in integer poisha', () => {
    const price = priceAdult(499_900, 100, fees);
    expect(price).toEqual({ basePoisha: 499_900, taxes: fees, totalPoisha: 572_900 });
    expect(PriceBreakdownSchema.parse(price)).toEqual(price);
  });

  it('rounds the multiplied base to whole taka', () => {
    expect(priceAdult(499_900, 125, []).basePoisha).toBe(624_900);
    expect(priceAdult(333_333, 110, []).basePoisha % 100).toBe(0);
  });

  it('refuses non-integer money', () => {
    expect(() => priceAdult(100.5, 100, [])).toThrow(RangeError);
  });
});
