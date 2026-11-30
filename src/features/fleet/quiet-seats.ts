/** Seats for the fleet explorer, scored by the shared Seat Score engine. Pure. */
import { layoutSeats } from '@/config/fleet';
import { createSeatScorer } from '@/config/seat-score';
import type { AircraftType } from '@/contracts/flight';
import type { Seat } from '@/contracts/seat-map';

export function fleetSeats(type: AircraftType): Seat[] {
  // Noise and comfort depend only on the layout; the flight here is a stand-in.
  const score = createSeatScorer({
    layout: type.layout,
    bearingDeg: 0,
    depAt: new Date('2027-01-01T18:00:00Z'),
    blockMinutes: 60,
    midpoint: { lat: 23.7, lng: 90.4 },
    landmarks: [],
  });
  return layoutSeats(type.layout).map((seat) => ({
    ...seat,
    status: 'available',
    score: score(seat),
    pricePoisha: 0,
  }));
}

/** The seat with the least noise; ties go to comfort, then the front. */
export function quietestSeat(seats: readonly Seat[]): Seat | null {
  const points = (seat: Seat, factor: 'noise' | 'comfort') =>
    seat.score.reasons.reduce((sum, r) => (r.factor === factor ? sum + r.points : sum), 0);
  return (
    [...seats].sort(
      (a, b) =>
        points(b, 'noise') - points(a, 'noise') ||
        points(b, 'comfort') - points(a, 'comfort') ||
        a.row - b.row,
    )[0] ?? null
  );
}
