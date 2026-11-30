import { describe, expect, it } from 'vitest';

import { getAircraftType, layoutSeats } from '../config/fleet';
import { AIRPORTS, ROUTES } from '../config/network';
import { SeatScoreSchema, type SeatScoreReasonKey } from '../contracts/seat-score';
import { createSeatScorer, midpointOf, type ScoreFlight, solarPosition, sunSideOf } from './seat-score';

function airport(iata: string) {
  const found = AIRPORTS.find((a) => a.iata === iata);
  if (!found) throw new Error(iata);
  return found;
}

function flight(routeId: string, depAt: string): ScoreFlight {
  const route = ROUTES.find((r) => r.id === routeId);
  if (!route) throw new Error(routeId);
  return {
    layout: getAircraftType(route.aircraftTypeCode).layout,
    bearingDeg: route.bearingDeg,
    depAt: new Date(depAt),
    blockMinutes: route.blockMinutes,
    midpoint: midpointOf(airport(route.origin.iata), airport(route.destination.iata)),
    landmarks: route.landmarks,
  };
}

function score(context: ScoreFlight, seatNo: string) {
  const seat = layoutSeats(context.layout).find((s) => s.seatNo === seatNo);
  if (!seat) throw new Error(seatNo);
  return createSeatScorer(context)(seat);
}

const keys = (context: ScoreFlight, seatNo: string): SeatScoreReasonKey[] =>
  score(context, seatNo).reasons.map((r) => r.key);
const reason = (context: ScoreFlight, seatNo: string, factor: string) =>
  score(context, seatNo).reasons.find((r) => r.factor === factor);

// Dhaka is UTC+6.
const MORNING = '2026-12-02T02:00:00Z'; // 08:00
const AFTERNOON = '2026-12-02T09:30:00Z'; // 15:30
const NIGHT = '2026-12-02T15:00:00Z'; // 21:00
const MONSOON_MORNING = '2027-07-02T02:00:00Z';

describe('solar position', () => {
  const dhaka = { lat: 23.8, lng: 90.4 };

  it('puts the sun south-east on a December morning and south-west in the afternoon', () => {
    const morning = solarPosition(new Date(MORNING), dhaka);
    expect(morning.azimuthDeg).toBeGreaterThan(115);
    expect(morning.azimuthDeg).toBeLessThan(135);
    expect(morning.elevationDeg).toBeGreaterThan(15);
    const afternoon = solarPosition(new Date(AFTERNOON), dhaka);
    expect(afternoon.azimuthDeg).toBeGreaterThan(220);
    expect(afternoon.azimuthDeg).toBeLessThan(245);
  });

  it('matches the solstice noon elevation', () => {
    // 90 - 23.8 + 23.44 = 89.6 degrees around local solar noon on 21 June.
    expect(solarPosition(new Date('2027-06-21T05:59:00Z'), dhaka).elevationDeg).toBeGreaterThan(87);
  });

  it('is below the horizon at night', () => {
    expect(solarPosition(new Date(NIGHT), dhaka).elevationDeg).toBeLessThan(0);
  });

  it('compares azimuth with heading', () => {
    expect(sunSideOf(90, 0)).toBe('right');
    expect(sunSideOf(270, 0)).toBe('left');
    expect(sunSideOf(10, 350)).toBe('right');
    expect(sunSideOf(2, 0)).toBeNull(); // dead ahead
    expect(sunSideOf(182, 0)).toBeNull(); // dead astern
  });
});

describe('Seat Score', () => {
  const jet = flight('DAC-CXB', MORNING);
  const tp78 = flight('DAC-ZYL', MORNING);
  const tp72 = flight('DAC-JSR', MORNING);

  it.each([jet, tp78, tp72])('scores every seat within 0-100, most important reason first', (context) => {
    const scorer = createSeatScorer(context);
    for (const seat of layoutSeats(context.layout)) {
      const result = SeatScoreSchema.parse(scorer(seat));
      const weights = result.reasons.map((r) => Math.abs(r.points));
      expect(weights).toEqual([...weights].sort((a, b) => b - a));
    }
  });

  it('rates the view: clear window, wing, propeller, no window', () => {
    expect(keys(jet, '5A')).toContain('seatScore.view.clear');
    expect(keys(jet, '16A')).toContain('seatScore.view.wing');
    expect(keys(tp78, '6A')).toContain('seatScore.view.propeller');
    expect(keys(jet, '5C')).toContain('seatScore.view.noWindow');
  });

  it.each([
    { context: tp78, loud: ['5A', '6B', '7D'], quiet: '15A' },
    { context: tp72, loud: ['3A', '4B', '5D'], quiet: '14A' },
  ])('marks the propeller rows as the loudest', ({ context, loud, quiet }) => {
    for (const seatNo of loud) {
      expect(reason(context, seatNo, 'noise')?.key).toBe('seatScore.noise.propeller');
    }
    expect(reason(context, quiet, 'noise')?.key).toBe('seatScore.noise.quiet');
  });

  it('marks the jet engine, wing and rear rows as noisy', () => {
    const noise = (seatNo: string) => reason(jet, seatNo, 'noise');
    expect(noise('12C')).toMatchObject({ key: 'seatScore.noise.engine', params: { zone: 'engine' } });
    expect(noise('18C')).toMatchObject({ key: 'seatScore.noise.engine', params: { zone: 'wing' } });
    expect(noise('30C')).toMatchObject({ key: 'seatScore.noise.engine', params: { zone: 'rear' } });
    expect(noise('5C')?.key).toBe('seatScore.noise.quiet');
    expect(noise('12C')?.points).toBeLessThan(noise('18C')?.points ?? 0);
  });

  it('rewards legroom once, by the best reason', () => {
    expect(reason(jet, '1A', 'legroom')?.key).toBe('seatScore.legroom.business');
    expect(reason(jet, '14B', 'legroom')?.key).toBe('seatScore.legroom.exit');
    expect(reason(jet, '3B', 'legroom')?.key).toBe('seatScore.legroom.posh');
    expect(reason(tp78, '19A', 'legroom')?.key).toBe('seatScore.legroom.exit');
    expect(reason(jet, '25B', 'legroom')).toBeUndefined();
    expect(score(jet, '14B').reasons.filter((r) => r.factor === 'legroom')).toHaveLength(1);
  });

  it('reports comfort problems', () => {
    expect(keys(jet, '31B')).toEqual(
      expect.arrayContaining([
        'seatScore.comfort.middleSeat',
        'seatScore.comfort.nearLavatory',
        'seatScore.comfort.nearGalley',
        'seatScore.comfort.limitedRecline',
      ]),
    );
    expect(keys(jet, '25C')).toContain('seatScore.comfort.aisleAccess');
    expect(score(jet, '5A').score).toBeGreaterThan(score(jet, '31B').score);
  });

  it('puts the morning sun on the left from Dhaka to Cox’s Bazar', () => {
    expect(reason(jet, '5A', 'sun')).toMatchObject({
      key: 'seatScore.sun.inSun',
      bestEffort: true,
      params: { side: 'left', sunSide: 'left', period: 'morning', season: 'winter' },
    });
    expect(reason(jet, '5F', 'sun')).toMatchObject({
      key: 'seatScore.sun.shade',
      params: { side: 'right', sunSide: 'left' },
    });
    expect(reason(jet, '5C', 'sun')).toBeUndefined();
  });

  it('flips the sun side on the way back and handles night', () => {
    const back = flight('CXB-DAC', MORNING);
    expect(reason(back, '5F', 'sun')?.key).toBe('seatScore.sun.inSun');
    const night = flight('DAC-CXB', NIGHT);
    expect(reason(night, '5A', 'sun')).toMatchObject({ key: 'seatScore.sun.night', points: 0 });
    expect(reason(night, '5F', 'sun')?.key).toBe('seatScore.sun.night');
  });

  it('shows a landmark only on its side, in season and in daylight', () => {
    expect(reason(jet, '5F', 'landmark')).toMatchObject({
      key: 'seatScore.landmark.visible',
      landmark: { en: 'Bay of Bengal' },
      params: { side: 'right', phase: 'descent' },
      bestEffort: true,
    });
    expect(reason(jet, '5A', 'landmark')).toBeUndefined();
    expect(reason(jet, '5D', 'landmark')).toBeUndefined();
    expect(reason(flight('DAC-CXB', NIGHT), '5F', 'landmark')).toBeUndefined();
    expect(reason(flight('DAC-SPD', MORNING), '15D', 'landmark')?.landmark?.en).toBe('Kanchenjunga');
    expect(reason(flight('DAC-SPD', MONSOON_MORNING), '15D', 'landmark')).toBeUndefined();
  });
});
