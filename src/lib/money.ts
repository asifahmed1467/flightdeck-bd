// Money helpers. Amounts are always integer poisha (৳1 = 100 poisha), currency BDT.
// Shared by client and server code: no server imports.
import { toBanglaDigits } from './numerals';

export type MoneyLocale = 'en' | 'bn';
export type Poisha = number | bigint;

export const CURRENCY = 'BDT' as const;
export const POISHA_PER_TAKA = 100;

function toBigInt(poisha: Poisha): bigint {
  if (typeof poisha === 'bigint') return poisha;
  if (!Number.isSafeInteger(poisha)) {
    throw new RangeError(`Money must be an integer number of poisha, got ${String(poisha)}`);
  }
  return BigInt(poisha);
}

/** South Asian grouping: last three digits, then groups of two (1,23,45,678). */
function groupLakh(digits: string): string {
  if (digits.length <= 3) return digits;
  const head = digits.slice(0, -3);
  const tail = digits.slice(-3);
  return `${head.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${tail}`;
}

/**
 * Formats integer poisha as Bangladeshi taka: `৳1,25,000`, `৳15,999.50`, `-৳500`.
 * Poisha are shown only when non-zero. `bn` uses Bangla numerals (`৳১,২৫,০০০`).
 * Throws RangeError for non-integers: money is never rounded silently.
 */
export function formatBDT(poisha: Poisha, locale: MoneyLocale = 'en'): string {
  const value = toBigInt(poisha);
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const taka = abs / 100n;
  const rest = abs % 100n;
  const amount = groupLakh(taka.toString()) + (rest === 0n ? '' : `.${rest.toString().padStart(2, '0')}`);
  const text = `${negative ? '-' : ''}৳${amount}`;
  return locale === 'bn' ? toBanglaDigits(text) : text;
}

/** Whole taka to poisha (for admin inputs and seed data). */
export function takaToPoisha(taka: number): number {
  if (!Number.isSafeInteger(taka)) {
    throw new RangeError(`takaToPoisha expects whole taka, got ${String(taka)}; pass poisha instead`);
  }
  return taka * POISHA_PER_TAKA;
}
