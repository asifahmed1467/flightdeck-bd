import type { CabinClass } from '@/contracts/common';

/** Boarding starts this many minutes before departure. */
export const BOARDING_MINUTES = 40;
/** The gate closes this many minutes before departure. */
export const GATE_CLOSES_MINUTES = 20;

/** Boarding group printed on the pass, by cabin class. */
export const BOARDING_GROUPS = { BIZ: 'PRIORITY', POSH: 'PRIORITY', STD: '1', LITE: '2' } as const satisfies Record<
  CabinClass,
  string
>;
