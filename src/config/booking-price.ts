/**
 * The price of a whole booking, shared by the server and the mocks. Pure integer arithmetic.
 * Adults and children pay their seat's adult price (base + fees); a lap infant pays a share of
 * the flight's lowest base fare and no fees.
 */
import type { PriceLine } from '../contracts/flight';

export const INFANT_FARE_PCT = 10;

const BASE_LABEL = { en: 'Base fare', bn: 'মূল ভাড়া' };

/** Whole taka, from the unmultiplied lowest base fare of the flight. */
export function infantFarePoisha(lowestBasePoisha: number): number {
  return Math.round((lowestBasePoisha * INFANT_FARE_PCT) / 10_000) * 100;
}

export type SeatedPrice = { basePoisha: number; taxes: readonly PriceLine[] };

export function bookingPrice(seated: readonly SeatedPrice[], infants: number, infantPoisha: number) {
  const base = seated.reduce((sum, p) => sum + p.basePoisha, infants * infantPoisha);
  const fees = new Map<string, PriceLine>();
  for (const { taxes } of seated) {
    for (const tax of taxes) {
      const total = (fees.get(tax.code)?.amountPoisha ?? 0) + tax.amountPoisha;
      fees.set(tax.code, { ...tax, amountPoisha: total });
    }
  }
  const lines: PriceLine[] = [{ code: 'BASE', label: BASE_LABEL, amountPoisha: base }, ...fees.values()];
  const totalPoisha = lines.reduce((sum, line) => sum + line.amountPoisha, 0);
  if (!Number.isSafeInteger(totalPoisha)) throw new RangeError('Money must be integer poisha');
  return { lines, totalPoisha, currency: 'BDT' as const };
}
