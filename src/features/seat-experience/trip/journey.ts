/** The five moments of a flight, from the real departure and arrival times. Pure. */
import type { Seat } from '@/contracts/seat-map';

export const STAGES = ['taxi', 'takeoff', 'cruise', 'descent', 'landing'] as const;
export type Stage = (typeof STAGES)[number];

export interface JourneyStage {
  stage: Stage;
  /** UTC instant, ISO. Approximate: taxi at departure, landing at arrival. */
  at: string;
}

export function journey(depAt: string, arrAt: string): JourneyStage[] {
  const dep = Date.parse(depAt);
  const length = Math.max(0, Date.parse(arrAt) - dep);
  const minute = 60_000;
  const climb = Math.min(10 * minute, length * 0.2);
  const approach = Math.min(15 * minute, length * 0.3);
  const offsets: Record<Stage, number> = {
    taxi: 0,
    takeoff: climb,
    cruise: length / 2,
    descent: length - approach,
    landing: length,
  };
  return STAGES.map((stage) => ({ stage, at: new Date(dep + offsets[stage]).toISOString() }));
}

const STAGE_LOUDNESS: Record<Stage, number> = {
  taxi: 0.55,
  takeoff: 1,
  cruise: 0.75,
  descent: 0.65,
  landing: 0.9,
};

/** 0..1: louder beside the propellers or engines, and at take-off power. */
export function humLevel(seat: Seat, engineRows: readonly number[], stage: Stage): number {
  let place = 0.5;
  if (seat.features.includes('propeller') || seat.features.includes('engine')) place = 1;
  else if (engineRows.length > 0) {
    const distance = Math.min(...engineRows.map((row) => Math.abs(row - seat.row)));
    place = Math.max(0.35, 0.85 - distance * 0.05);
  }
  return place * STAGE_LOUDNESS[stage];
}
