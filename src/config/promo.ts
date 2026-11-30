/**
 * Promo codes, shared by the server (which applies them) and the checkout page (which previews
 * them). Pure integer arithmetic. A discount is a price line with a negative amount, so a
 * booking's total stays the sum of its lines everywhere it is stored, paid or shown.
 */
import type { PriceLine } from '../contracts/flight';

interface Promo {
  /** Percent off the booking total. */
  percent: number;
}

/** The only valid codes. Codes are matched without regard to case or surrounding spaces. */
export const PROMO_CODES: Readonly<Record<string, Promo>> = { ASIF: { percent: 10 } };

const PREFIX = 'PROMO_';
const bnDigits = (n: number) => String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'.charAt(Number(d)));

export const normalizePromo = (code: string) => code.trim().toUpperCase();

export function findPromo(code: string | null | undefined): { code: string; percent: number } | null {
  if (!code) return null;
  const key = normalizePromo(code);
  const promo = Object.hasOwn(PROMO_CODES, key) ? PROMO_CODES[key] : undefined;
  return promo ? { code: key, percent: promo.percent } : null;
}

/** Discount on a total, rounded to whole taka (100 poisha). */
export function promoDiscountPoisha(totalPoisha: number, percent: number): number {
  return Math.round((totalPoisha * percent) / 10_000) * 100;
}

/** The promo line on a price, if it has one. */
export function promoLineOf(lines: readonly PriceLine[]): PriceLine | undefined {
  return lines.find((line) => line.code.startsWith(PREFIX));
}

/** The code behind a price's promo line, e.g. "ASIF". */
export function promoCodeOf(lines: readonly PriceLine[]): string | null {
  return promoLineOf(lines)?.code.slice(PREFIX.length) ?? null;
}

/** Adds the code's discount line to a price. Unknown or empty codes leave the price unchanged. */
export function applyPromo<P extends { lines: readonly PriceLine[]; totalPoisha: number }>(
  price: P,
  code: string | null | undefined,
): P {
  const promo = findPromo(code);
  if (!promo || promoLineOf(price.lines)) return price;
  const off = promoDiscountPoisha(price.totalPoisha, promo.percent);
  if (off <= 0) return price;
  const line: PriceLine = {
    code: `${PREFIX}${promo.code}`,
    label: {
      en: `Promo ${promo.code} (${String(promo.percent)}% off)`,
      bn: `প্রোমো ${promo.code} (${bnDigits(promo.percent)}% ছাড়)`,
    },
    amountPoisha: -off,
  };
  return { ...price, lines: [...price.lines, line], totalPoisha: price.totalPoisha - off };
}
