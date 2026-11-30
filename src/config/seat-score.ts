/**
 * Seat Score engine: 0-100 plus reasons for every seat of one flight. Pure and client-safe, so
 * the server (src/server/seat-score.ts) and the API mocks score seats identically.
 *
 * Reason params (the UI interpolates them from its dictionaries):
 * - noise.propeller / noise.engine: `zone` ('propeller' | 'nearPropeller' | 'engine' | 'wing' | 'rear')
 * - legroom.*: `pitchInches`
 * - sun.*: `side` (this seat), `period`, `season`; inSun and shade also `sunSide`
 * - landmark.visible: `side`, `phase`, plus `landmark` on the reason
 */
import type { AircraftLayout, Landmark } from '../contracts/flight';
import type { SeatScore, SeatScoreReason, SeatScoreReasonKey } from '../contracts/seat-score';
import { dhakaParts } from '../lib/time';
import type { LayoutSeat } from './fleet/seats';

export type LatLng = { lat: number; lng: number };
export type Side = 'left' | 'right';
export type Season = 'winter' | 'summer' | 'monsoon';
export type DayPeriod = 'morning' | 'midday' | 'afternoon' | 'evening' | 'night';

export type ScoreFlight = {
  layout: AircraftLayout;
  /** Heading of the route, degrees clockwise from true north. */
  bearingDeg: number;
  depAt: Date;
  blockMinutes: number;
  /** Route midpoint, where the sun position is computed. */
  midpoint: LatLng;
  landmarks: readonly Landmark[];
};

const BASE_SCORE = 60;
/** Jet rows this close to the back are noisier (airflow and rear cabin). */
const REAR_ROWS = 5;
/** Within this angle of dead ahead or astern, neither side gets the sun. */
const SUN_CENTRE_DEG = 10;
/** A sun this high does not shine through the side windows. */
const SUN_OVERHEAD_DEG = 75;
/** Share of the block time at which each flight phase is seen. */
const PHASE_AT = { climb: 0.15, cruise: 0.5, descent: 0.85 } as const;

const rad = (deg: number) => (deg * Math.PI) / 180;
const deg = (radians: number) => (radians * 180) / Math.PI;
const wrap360 = (angle: number) => ((angle % 360) + 360) % 360;

/** Great-circle midpoint. */
export function midpointOf(a: LatLng, b: LatLng): LatLng {
  const [p1, p2, dl] = [rad(a.lat), rad(b.lat), rad(b.lng - a.lng)];
  const x = Math.cos(p2) * Math.cos(dl);
  const y = Math.cos(p2) * Math.sin(dl);
  const lat = Math.atan2(Math.sin(p1) + Math.sin(p2), Math.hypot(Math.cos(p1) + x, y));
  const lng = rad(a.lng) + Math.atan2(y, Math.cos(p1) + x);
  return { lat: deg(lat), lng: deg(lng) };
}

/**
 * Solar azimuth (clockwise from true north) and elevation, using the Astronomical Almanac's
 * low-precision formulae (well within a degree, far finer than choosing a side needs).
 */
export function solarPosition(at: Date, { lat, lng }: LatLng) {
  const days = at.getTime() / 86_400_000 - 10_957.5; // since J2000.0
  const meanLng = wrap360(280.46 + 0.9856474 * days);
  const anomaly = rad(wrap360(357.528 + 0.9856003 * days));
  const ecliptic = rad(meanLng + 1.915 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly));
  const obliquity = rad(23.439 - 0.0000004 * days);
  const rightAscension = Math.atan2(Math.cos(obliquity) * Math.sin(ecliptic), Math.cos(ecliptic));
  const declination = Math.asin(Math.sin(obliquity) * Math.sin(ecliptic));
  const siderealDeg = wrap360(280.46061837 + 360.98564736629 * days + lng);
  const hourAngle = rad(siderealDeg) - rightAscension;
  const phi = rad(lat);
  const elevation = Math.asin(
    Math.sin(phi) * Math.sin(declination) + Math.cos(phi) * Math.cos(declination) * Math.cos(hourAngle),
  );
  const azimuth = Math.atan2(
    -Math.sin(hourAngle),
    Math.tan(declination) * Math.cos(phi) - Math.sin(phi) * Math.cos(hourAngle),
  );
  return { azimuthDeg: wrap360(deg(azimuth)), elevationDeg: deg(elevation) };
}

/** Which side of an aircraft on this heading faces the sun; null when it is ahead or astern. */
export function sunSideOf(azimuthDeg: number, headingDeg: number): Side | null {
  const relative = wrap360(azimuthDeg - headingDeg);
  const offCentre = Math.min(relative % 180, 180 - (relative % 180));
  if (offCentre < SUN_CENTRE_DEG) return null;
  return relative < 180 ? 'right' : 'left';
}

/** Bangladesh seasons by Dhaka month. */
export function seasonOf(month: number): Season {
  return month >= 11 || month <= 2 ? 'winter' : month <= 5 ? 'summer' : 'monsoon';
}

function periodOf(hour: number): DayPeriod {
  return hour < 11 ? 'morning' : hour < 14 ? 'midday' : hour < 17 ? 'afternoon' : 'evening';
}

type Add = (key: SeatScoreReasonKey, points: number, extra?: Partial<SeatScoreReason>) => void;

function scoreView(seat: LayoutSeat, add: Add) {
  if (seat.position !== 'window') add('seatScore.view.noWindow', -6);
  else if (seat.features.includes('propeller')) add('seatScore.view.propeller', -5);
  else if (seat.features.includes('wing')) add('seatScore.view.wing', -3);
  else add('seatScore.view.clear', 14);
}

type NoiseZone = { zone: 'propeller' | 'nearPropeller' | 'engine' | 'wing' | 'rear'; points: number };

function noiseZone(layout: AircraftLayout, row: number): NoiseZone | null {
  if (layout.propRows.length > 0) {
    if (layout.propRows.includes(row)) return { zone: 'propeller', points: -14 };
    const beside = layout.propRows.some((prop) => Math.abs(prop - row) === 1);
    return beside ? { zone: 'nearPropeller', points: -6 } : null;
  }
  if (layout.engineRows.includes(row)) return { zone: 'engine', points: -10 };
  if (row > layout.rows.length - REAR_ROWS) return { zone: 'rear', points: -7 };
  return layout.wingRows.includes(row) ? { zone: 'wing', points: -5 } : null;
}

function scoreNoise(layout: AircraftLayout, seat: LayoutSeat, add: Add) {
  const noise = noiseZone(layout, seat.row);
  if (!noise) {
    add('seatScore.noise.quiet', 6);
    return;
  }
  const factor = layout.propRows.length > 0 ? 'propeller' : 'engine';
  add(`seatScore.noise.${factor}`, noise.points, { params: { zone: noise.zone } });
}

/** One legroom reason: the strongest that applies. */
function scoreLegroom(layout: AircraftLayout, seat: LayoutSeat, add: Add) {
  const pitchInches = layout.rows.find((r) => r.row === seat.row)?.pitchInches;
  const extra = pitchInches === undefined ? {} : { params: { pitchInches } };
  if (seat.classCode === 'BIZ') add('seatScore.legroom.business', 20, extra);
  else if (seat.features.includes('exit')) add('seatScore.legroom.exit', 14, extra);
  else if (seat.classCode === 'POSH') add('seatScore.legroom.posh', 8, extra);
  else if (seat.features.includes('bulkhead')) add('seatScore.legroom.bulkhead', 4, extra);
}

function scoreComfort(seat: LayoutSeat, add: Add) {
  if (seat.position === 'middle') add('seatScore.comfort.middleSeat', -10);
  if (seat.position === 'aisle') add('seatScore.comfort.aisleAccess', 6);
  if (seat.features.includes('nearLavatory')) add('seatScore.comfort.nearLavatory', -8);
  if (seat.features.includes('nearGalley')) add('seatScore.comfort.nearGalley', -3);
  if (seat.features.includes('limitedRecline')) add('seatScore.comfort.limitedRecline', -5);
}

/** Computes the sun once per flight, then scores any seat of its layout. */
export function createSeatScorer(flight: ScoreFlight): (seat: LayoutSeat) => SeatScore {
  const { layout, bearingDeg, depAt, blockMinutes, midpoint } = flight;
  const { month, hour } = dhakaParts(depAt);
  const season = seasonOf(month);
  const sun = solarPosition(depAt, midpoint);
  const night = sun.elevationDeg <= 0;
  const period = night ? 'night' : periodOf(hour);
  const sunSide = night || sun.elevationDeg > SUN_OVERHEAD_DEG ? null : sunSideOf(sun.azimuthDeg, bearingDeg);

  const landmarks = flight.landmarks.filter((landmark) => {
    if (landmark.months.length > 0 && !landmark.months.includes(month)) return false;
    const seenAt = new Date(depAt.getTime() + blockMinutes * PHASE_AT[landmark.phase] * 60_000);
    return solarPosition(seenAt, midpoint).elevationDeg > 0;
  });

  return (seat) => {
    const reasons: SeatScoreReason[] = [];
    const add: Add = (key, points, extra = {}) => {
      const factor = key.split('.')[1] as SeatScoreReason['factor'];
      reasons.push({ factor, key, points, params: {}, bestEffort: false, ...extra });
    };

    scoreView(seat, add);
    scoreNoise(layout, seat, add);
    scoreLegroom(layout, seat, add);
    scoreComfort(seat, add);

    // Sun and sights are about what comes through your own window.
    if (seat.position === 'window') {
      const params = { side: seat.side, period, season };
      if (night) add('seatScore.sun.night', 0, { params, bestEffort: true });
      else if (sunSide) {
        const extra = { params: { ...params, sunSide }, bestEffort: true };
        // Direct sun is mild in winter and hot in summer.
        const glare = season === 'summer' ? -5 : season === 'winter' ? -2 : -3;
        if (seat.side === sunSide) add('seatScore.sun.inSun', glare, extra);
        else add('seatScore.sun.shade', 3, extra);
      }
      for (const { side, name, phase } of landmarks) {
        if (side !== seat.side) continue;
        // Monsoon cloud often hides the ground.
        add('seatScore.landmark.visible', season === 'monsoon' ? 5 : 9, {
          params: { side, phase },
          landmark: name,
          bestEffort: true,
        });
      }
    }

    const total = reasons.reduce((sum, r) => sum + r.points, BASE_SCORE);
    reasons.sort((a, b) => Math.abs(b.points) - Math.abs(a.points));
    return { score: Math.max(0, Math.min(100, total)), reasons };
  };
}
