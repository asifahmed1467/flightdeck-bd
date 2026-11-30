/** What one window seat sees. Pure. */
import type { AircraftType } from '@/contracts/flight';
import type { Seat } from '@/contracts/seat-map';

export interface WindowSight {
  /** Facing forward, the nose is to your right at a left window, so scenery drifts left. */
  drift: 'left' | 'right';
  wing: boolean;
  propeller: boolean;
  sunInView: boolean;
  /** -0.5 (front edge of the wing) to 0.5 (rear edge); positive puts the wing towards the nose. */
  wingOffset: number;
}

export function windowSight(seat: Seat, layout: AircraftType['layout']): WindowSight {
  const rows = layout.wingRows;
  const first = rows[0] ?? seat.row;
  const last = rows.at(-1) ?? seat.row;
  const along = last > first ? (seat.row - first) / (last - first) : 0.5;
  const propeller = seat.features.includes('propeller');
  return {
    drift: seat.side === 'left' ? 'left' : 'right',
    wing: propeller || seat.features.includes('wing'),
    propeller,
    sunInView: seat.score.reasons.some((r) => r.key === 'seatScore.sun.inSun'),
    wingOffset: Math.min(0.5, Math.max(-0.5, along - 0.5)),
  };
}
