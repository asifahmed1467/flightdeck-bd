import { describe, expect, it } from 'vitest';

import type { CabinClass } from '@/contracts/common';
import type { Seat } from '@/contracts/seat-map';

import { upgradeFor } from './upgrade-model';

const seat = (
  seatNo: string,
  classCode: CabinClass,
  pricePoisha: number,
  score = 50,
  extra: Partial<Seat> = {},
): Seat =>
  ({
    seatNo,
    classCode,
    pricePoisha,
    status: 'available',
    features: [],
    score: { score, reasons: [] },
    ...extra,
  }) as unknown as Seat;

const mine = seat('20A', 'LITE', 500_000);

describe('upgradeFor', () => {
  it('offers the best seat of the next cabin up, with the price difference', () => {
    const seats = [mine, seat('9A', 'STD', 650_000, 60), seat('9C', 'STD', 650_000, 80), seat('1A', 'BIZ', 1_600_000, 99)];
    expect(upgradeFor(seats, mine, ['20A'], false)).toEqual({ seat: seats[2], extraPoisha: 150_000 });
  });

  it('skips a cabin with nothing free', () => {
    const seats = [mine, seat('9A', 'STD', 650_000, 60, { status: 'booked' }), seat('1A', 'BIZ', 1_600_000)];
    expect(upgradeFor(seats, mine, ['20A'], false)?.seat.seatNo).toBe('1A');
  });

  it('never offers an exit row when children travel', () => {
    const seats = [mine, seat('9A', 'STD', 650_000, 60, { features: ['exit'] })];
    expect(upgradeFor(seats, mine, ['20A'], true)).toBeNull();
  });

  it('offers nothing above the top cabin or for an already chosen seat', () => {
    const top = seat('1A', 'BIZ', 1_600_000);
    expect(upgradeFor([top, seat('1C', 'BIZ', 1_600_000)], top, ['1A'], false)).toBeNull();
    expect(upgradeFor([mine, seat('9A', 'STD', 650_000)], mine, ['20A', '9A'], false)).toBeNull();
  });
});
