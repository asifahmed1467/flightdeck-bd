/**
 * Seat Score: 0-100 plus reasons. Reasons carry a stable `key` + `params` so the UI renders
 * them from the dictionaries (e.g. "seatScore.sun.morning" with { side: 'left' }).
 * The engine (Phase 3) reads the layout zones in src/config/fleet and the route bearing.
 */
import { z } from 'zod';

import { LocalizedTextSchema } from './common';

export const SEAT_SCORE_FACTORS = ['view', 'noise', 'legroom', 'comfort', 'sun', 'landmark'] as const;
export const SeatScoreFactorSchema = z.enum(SEAT_SCORE_FACTORS);
export type SeatScoreFactor = z.infer<typeof SeatScoreFactorSchema>;

/** Dictionary keys for reasons, grouped by factor. */
export const SEAT_SCORE_REASON_KEYS = [
  'seatScore.view.clear',
  'seatScore.view.wing',
  'seatScore.view.propeller',
  'seatScore.view.noWindow',
  'seatScore.noise.propeller',
  'seatScore.noise.engine',
  'seatScore.noise.quiet',
  'seatScore.legroom.exit',
  'seatScore.legroom.bulkhead',
  'seatScore.legroom.posh',
  'seatScore.legroom.business',
  'seatScore.comfort.nearLavatory',
  'seatScore.comfort.nearGalley',
  'seatScore.comfort.limitedRecline',
  'seatScore.comfort.middleSeat',
  'seatScore.comfort.aisleAccess',
  'seatScore.sun.inSun',
  'seatScore.sun.shade',
  'seatScore.sun.night',
  'seatScore.landmark.visible',
] as const;
export const SeatScoreReasonKeySchema = z.enum(SEAT_SCORE_REASON_KEYS);
export type SeatScoreReasonKey = z.infer<typeof SeatScoreReasonKeySchema>;

export const SeatScoreReasonSchema = z.object({
  factor: SeatScoreFactorSchema,
  key: SeatScoreReasonKeySchema,
  /** Signed contribution to the score, in points. */
  points: z.int().min(-50).max(50),
  /** Interpolation values, e.g. { side: 'left', period: 'morning' }. */
  params: z.record(z.string(), z.union([z.string(), z.number()])),
  /** Landmark name, when factor = landmark. */
  landmark: LocalizedTextSchema.optional(),
  /** True for sun and landmark reasons: the flight path can vary. */
  bestEffort: z.boolean(),
});
export type SeatScoreReason = z.infer<typeof SeatScoreReasonSchema>;

export const SeatScoreSchema = z.object({
  score: z.int().min(0).max(100),
  /** Most important first. */
  reasons: z.array(SeatScoreReasonSchema),
});
export type SeatScore = z.infer<typeof SeatScoreSchema>;
