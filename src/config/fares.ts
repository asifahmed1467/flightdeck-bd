/**
 * Sample fares (PLAN.md §1), integer poisha: seeded into the database (then admin-editable) and
 * used by the mocks. Client-safe.
 */
import type { CabinClass } from '../contracts/common';
import type { FareClass, PriceBreakdown, PriceLine } from '../contracts/flight';

const lite: FareClass = {
  code: 'LITE',
  name: { en: 'Economy Lite', bn: 'ইকোনমি লাইট' },
  cabinBagKg: 7,
  checkedBagKg: 0,
  changeFeePoisha: null,
  refundable: false,
  priorityBoarding: false,
  meal: 'none',
  lounge: false,
};

export const FARE_CLASSES: readonly FareClass[] = [
  lite,
  {
    ...lite,
    code: 'STD',
    name: { en: 'Economy Standard', bn: 'ইকোনমি স্ট্যান্ডার্ড' },
    checkedBagKg: 20,
    changeFeePoisha: 100_000,
  },
  {
    ...lite,
    code: 'POSH',
    name: { en: 'Economy Posh', bn: 'ইকোনমি পশ' },
    checkedBagKg: 30,
    changeFeePoisha: 0,
    refundable: true,
    priorityBoarding: true,
    meal: 'snack',
  },
  {
    code: 'BIZ',
    name: { en: 'Business', bn: 'বিজনেস' },
    cabinBagKg: 10,
    checkedBagKg: 40,
    changeFeePoisha: 150_000,
    refundable: true,
    priorityBoarding: true,
    meal: 'meal',
    lounge: true,
  },
];

export const BASE_POISHA: Record<CabinClass, number> = {
  LITE: 499_900,
  STD: 649_900,
  POSH: 899_900,
  BIZ: 1_599_900,
};

export const SAMPLE_FEES: PriceLine[] = [
  { code: 'TRAVEL_TAX', label: { en: 'Domestic travel tax', bn: 'অভ্যন্তরীণ ভ্রমণ কর' }, amountPoisha: 50_000 },
  { code: 'AIRPORT_FEE', label: { en: 'Airport fee', bn: 'বিমানবন্দর ফি' }, amountPoisha: 23_000 },
];

/** `multiplierPct` is the demand multiplier as an integer percentage (100 = base fare). */
export function adultPrice(classCode: CabinClass, multiplierPct: number): PriceBreakdown {
  const basePoisha = Math.round((BASE_POISHA[classCode] * multiplierPct) / 10_000) * 100;
  const totalPoisha = SAMPLE_FEES.reduce((sum, t) => sum + t.amountPoisha, basePoisha);
  return { basePoisha, taxes: SAMPLE_FEES, totalPoisha };
}

/** Public holidays and rush days (Eid dates are approximate: they follow the moon). */
export const HOLIDAYS: Readonly<Partial<Record<string, { en: string; bn: string }>>> = {
  '2026-12-16': { en: 'Victory Day', bn: 'বিজয় দিবস' },
  '2026-12-25': { en: 'Christmas Day', bn: 'বড়দিন' },
  '2027-02-21': { en: 'International Mother Language Day', bn: 'আন্তর্জাতিক মাতৃভাষা দিবস' },
  '2027-03-10': { en: 'Eid-ul-Fitr rush', bn: 'ঈদুল ফিতরের ভিড়' },
  '2027-03-26': { en: 'Independence Day', bn: 'স্বাধীনতা দিবস' },
  '2027-04-14': { en: 'Pohela Boishakh', bn: 'পহেলা বৈশাখ' },
};
