/** Which better cabin to offer for a chosen seat. Pure. */
import { CABIN_CLASSES } from '@/contracts/common';
import type { Seat } from '@/contracts/seat-map';

export interface Upgrade {
  seat: Seat;
  /** How much more the better seat costs than the chosen one. */
  extraPoisha: number;
}

/**
 * The next cabin up that has a free seat, and its best seat: highest Seat Score, then the
 * lower price. Exit rows are never offered when children or infants travel.
 */
export function upgradeFor(
  seats: readonly Seat[],
  current: Seat,
  selected: readonly string[],
  minors: boolean,
): Upgrade | null {
  for (const classCode of CABIN_CLASSES.slice(CABIN_CLASSES.indexOf(current.classCode) + 1)) {
    const [best] = seats
      .filter(
        (s) =>
          s.classCode === classCode &&
          s.status === 'available' &&
          !selected.includes(s.seatNo) &&
          !(minors && s.features.includes('exit')),
      )
      .sort((a, b) => b.score.score - a.score.score || a.pricePoisha - b.pricePoisha);
    if (best && best.pricePoisha >= current.pricePoisha) {
      return { seat: best, extraPoisha: best.pricePoisha - current.pricePoisha };
    }
  }
  return null;
}
