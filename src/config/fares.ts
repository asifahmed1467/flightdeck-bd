/**
 * Sample fares (PLAN.md §1), integer poisha: seeded into the database (then admin-editable) and
 * used by the mocks. Client-safe.
 */
import type { CabinClass } from '../contracts/common';
import type { FareClass, PriceBreakdown, PriceLine } from '../contracts/flight';
import { priceAdult } from './pricing';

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
export const adultPrice = (classCode: CabinClass, multiplierPct: number): PriceBreakdown =>
  priceAdult(BASE_POISHA[classCode], multiplierPct, SAMPLE_FEES);

export type Holiday = { name: { en: string; bn: string }; surchargePct: number };

const day = (en: string, bn: string, surchargePct: number): Holiday => ({ name: { en, bn }, surchargePct });
const fitr = day('Eid-ul-Fitr rush', 'ঈদুল ফিতরের ভিড়', 60);
const adha = day('Eid-ul-Adha rush', 'ঈদুল আজহার ভিড়', 60);

/**
 * Sample holiday / Eid calendar by Dhaka day: seeded into the `holidays` table (then
 * admin-editable) and used by the mocks. Eid dates are approximate: they follow the moon.
 */
export const HOLIDAYS: Readonly<Partial<Record<string, Holiday>>> = {
  '2026-12-16': day('Victory Day', 'বিজয় দিবস', 30),
  '2026-12-25': day('Christmas Day', 'বড়দিন', 20),
  '2027-02-21': day('International Mother Language Day', 'আন্তর্জাতিক মাতৃভাষা দিবস', 15),
  '2027-03-08': fitr,
  '2027-03-09': fitr,
  '2027-03-10': fitr,
  '2027-03-11': fitr,
  '2027-03-12': fitr,
  '2027-03-26': day('Independence Day', 'স্বাধীনতা দিবস', 20),
  '2027-04-14': day('Pohela Boishakh', 'পহেলা বৈশাখ', 25),
  '2027-05-15': adha,
  '2027-05-16': adha,
  '2027-05-17': adha,
  '2027-05-18': adha,
  '2027-05-19': adha,
};
