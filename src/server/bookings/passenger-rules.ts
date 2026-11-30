/** Rules across passengers that the contract cannot express on one field. */
import type { z } from 'zod';

import type { CreateBookingRequestSchema } from '../../contracts/booking';
import type { ValidationIssue } from '../../contracts/errors';
import { MAX_PASSENGERS } from '../../contracts/search';
import { dhakaDateKey } from '../../lib/time';
import { AppError } from '../errors';

export type BookingInput = z.output<typeof CreateBookingRequestSchema>;

/** Age limits on the departure day: infants (on a lap) under 2, children under 12. */
const AGE_LIMIT = { INF: 2, CHD: 12 } as const;

/** Whole years between two "YYYY-MM-DD" days. */
function ageOn(dob: string, day: string): number {
  const years = Number(day.slice(0, 4)) - Number(dob.slice(0, 4));
  return day.slice(5) < dob.slice(5) ? years - 1 : years;
}

export function checkPassengers(
  input: BookingInput,
  heldSeatNos: readonly string[],
  depAt: string,
  now: Date,
): void {
  const issues: ValidationIssue[] = [];
  const add = (path: string, rule: NonNullable<ValidationIssue['rule']>) =>
    issues.push({ path, code: 'custom', rule });
  const count = (type: string) => input.passengers.filter((p) => p.type === type).length;
  const adults = count('ADT');
  if (adults < 1) add('passengers', 'search.adults.min');
  if (adults + count('CHD') > MAX_PASSENGERS) add('passengers', 'passenger.count.max');
  if (count('INF') > adults) add('passengers', 'search.infants.perAdult');

  // Seated passengers take exactly the held seats, one each.
  const chosen = input.passengers.flatMap((p) => p.seatNo ?? []);
  const held = new Set(heldSeatNos);
  const matches =
    chosen.length === held.size &&
    new Set(chosen).size === chosen.length &&
    chosen.every((seatNo) => held.has(seatNo));
  if (!matches) add('passengers', 'seat.seatNo.invalid');

  const today = dhakaDateKey(now);
  const departure = dhakaDateKey(depAt);
  input.passengers.forEach((p, i) => {
    if (!p.dob) return;
    const tooOld = p.type !== 'ADT' && ageOn(p.dob, departure) >= AGE_LIMIT[p.type];
    if (p.dob > today || tooOld) add(`passengers.${i}.dob`, 'passenger.dob.invalid');
  });

  if (issues.length > 0) throw new AppError('VALIDATION', { details: { issues } });
}
