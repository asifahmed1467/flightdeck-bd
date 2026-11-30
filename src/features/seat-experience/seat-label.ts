import type { Seat } from '@/contracts/seat-map';
import type { Locale } from '@/i18n/config';
import { format, type Dictionary } from '@/i18n/dictionary';
import { formatBDT } from '@/lib/money';
import { toBanglaDigits } from '@/lib/numerals';

/** Digits in the reader's numerals (column letters stay Latin). */
export function localDigits(value: string | number, locale: Locale): string {
  return locale === 'bn' ? toBanglaDigits(String(value)) : String(value);
}

export type DisplayStatus = Seat['status'] | 'selected';

/**
 * Screen-reader label, e.g.
 * "Seat 7F, window, Economy Posh, score 92, ৳8,999, available".
 */
export function seatLabel(seat: Seat, status: DisplayStatus, t: Dictionary, locale: Locale): string {
  const copy = t.seatMap;
  const position = (['window', 'middle', 'aisle'] as const).find((p) => seat.features.includes(p));
  return [
    format(copy.seat, { seat: localDigits(seat.seatNo, locale) }),
    position ? copy.positions[position] : null,
    copy.classes[seat.classCode],
    seat.features.includes('exit') ? copy.exitRow : null,
    format(copy.score, { score: localDigits(seat.score.score, locale) }),
    formatBDT(seat.pricePoisha, locale),
    copy.status[status],
  ]
    .filter(Boolean)
    .join(', ');
}
