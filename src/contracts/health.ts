/**
 * GET /api/health -> 200 HealthResponse when the database and Redis answer, otherwise 503 with the
 * same shape. With `Authorization: Bearer <CRON_SECRET>` the answer also lists which feature
 * groups are configured (names only, never values).
 */
import { z } from 'zod';

import { InstantSchema } from './common';

export const CheckStatusSchema = z.enum(['ok', 'down', 'unconfigured']);
export type CheckStatus = z.infer<typeof CheckStatusSchema>;

export const HealthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  checks: z.object({ database: CheckStatusSchema, redis: CheckStatusSchema }),
  checkedAt: InstantSchema,
  configured: z.record(z.string(), z.boolean()).optional(),
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;
