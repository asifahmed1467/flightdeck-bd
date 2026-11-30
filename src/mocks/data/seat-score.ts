/**
 * Placeholder Seat Score for mocks, so the UI has realistic scores and reasons. The real engine
 * (src/server/seat-score.ts, Phase 3) computes the sun position; this one only guesses it.
 */
import type { LayoutSeat } from '@/config/fleet';
import type { Landmark } from '@/contracts/flight';
import type { SeatScore, SeatScoreReason, SeatScoreReasonKey } from '@/contracts/seat-score';

export function mockSeatScore(seat: LayoutSeat, depHourDhaka: number, landmarks: Landmark[]): SeatScore {
  const reasons: SeatScoreReason[] = [];
  const add = (key: SeatScoreReasonKey, points: number, extra: Partial<SeatScoreReason> = {}) => {
    const factor = key.split('.')[1] as SeatScoreReason['factor'];
    reasons.push({ factor, key, points, params: {}, bestEffort: false, ...extra });
  };
  const has = (feature: LayoutSeat['features'][number]) => seat.features.includes(feature);
  const window = seat.position === 'window';

  if (!window) add('seatScore.view.noWindow', -6);
  else if (has('propeller')) add('seatScore.view.propeller', -4);
  else if (has('wing')) add('seatScore.view.wing', -2);
  else add('seatScore.view.clear', 14);

  if (has('propeller')) add('seatScore.noise.propeller', -12);
  else if (has('engine')) add('seatScore.noise.engine', -8);
  else add('seatScore.noise.quiet', 6);

  if (seat.classCode === 'BIZ') add('seatScore.legroom.business', 20);
  else if (has('exit')) add('seatScore.legroom.exit', 12);
  else if (seat.classCode === 'POSH') add('seatScore.legroom.posh', 8);
  else if (has('bulkhead')) add('seatScore.legroom.bulkhead', 4);

  if (seat.position === 'middle') add('seatScore.comfort.middleSeat', -10);
  if (seat.position === 'aisle') add('seatScore.comfort.aisleAccess', 6);
  if (has('nearLavatory')) add('seatScore.comfort.nearLavatory', -8);
  if (has('nearGalley')) add('seatScore.comfort.nearGalley', -3);
  if (has('limitedRecline')) add('seatScore.comfort.limitedRecline', -5);

  if (window) {
    const period = depHourDhaka < 12 ? 'morning' : depHourDhaka < 18 ? 'afternoon' : 'night';
    const sunSide = period === 'morning' ? 'left' : 'right';
    const params = { side: seat.side, period };
    if (period === 'night') add('seatScore.sun.night', 0, { params, bestEffort: true });
    else if (seat.side === sunSide) add('seatScore.sun.inSun', -3, { params, bestEffort: true });
    else add('seatScore.sun.shade', 3, { params, bestEffort: true });
    for (const { side, name } of landmarks) {
      if (side !== seat.side) continue;
      add('seatScore.landmark.visible', 9, { params: { side }, landmark: name, bestEffort: true });
    }
  }

  const total = reasons.reduce((sum, r) => sum + r.points, 60);
  reasons.sort((a, b) => Math.abs(b.points) - Math.abs(a.points));
  return { score: Math.max(0, Math.min(100, total)), reasons };
}
